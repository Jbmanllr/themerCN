// @vitest-environment happy-dom
// The font picker's catalogue: the bundled list, searched in the browser,
// when the Host gives no endpoint; otherwise the Host's endpoint, through the
// documented contract `GET ?q=&category=&limit=&offset=`
// → `{ fonts, total, offset, limit, hasMore }`, plus the "Custom font"
// badge's case-insensitive lookup (`useCatalogLacksFamily`).
import {
  QueryClient,
  QueryClientProvider,
  useQueryClient,
} from "@tanstack/react-query"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { PaginatedFontsResponse } from "../types/fonts"
import { useCatalogLacksFamily, useFontSearch } from "./use-font-search"

;(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

type Search = ReturnType<typeof useFontSearch>

const roots: Root[] = []

async function mountSearch(
  params: Parameters<typeof useFontSearch>[0],
  { retry = false }: { retry?: boolean } = {}
) {
  const seen: { current: Search | null } = { current: null }
  function Probe() {
    seen.current = useFontSearch(params)
    return null
  }
  const root = createRoot(document.createElement("div"))
  roots.push(root)
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: retry ? undefined : false, retryDelay: 0 },
    },
  })
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>
    )
  )
  return seen
}

async function search(params: Parameters<typeof useFontSearch>[0]) {
  const seen = await mountSearch(params)
  await vi.waitFor(() => expect(seen.current?.isSuccess).toBe(true))
  return seen.current!.data!.pages
}

/** The badge hook's answer once its lookup has settled. */
async function lacks(family: string | null) {
  const seen = { current: null as boolean | null, answered: false }
  function Probe() {
    seen.current = useCatalogLacksFamily(undefined, family)
    // Read while rendering: true once this render saw the catalog's answer.
    seen.answered = useQueryClient()
      .getQueryCache()
      .getAll()
      .some((query) => query.state.status === "success")
    return null
  }
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const root = createRoot(document.createElement("div"))
  roots.push(root)
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>
    )
  )
  if (family === null) expect(client.isFetching()).toBe(0)
  else await vi.waitFor(() => expect(seen.answered).toBe(true))
  return seen.current
}

afterEach(async () => {
  for (const root of roots.splice(0)) await act(async () => root.unmount())
  vi.unstubAllGlobals()
})

describe("useFontSearch", () => {
  it("searches the bundled list without any request when no endpoint is set", async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal("fetch", fetchSpy)

    const [page] = await search({ query: "playfair", category: "serif" })

    expect(fetchSpy).not.toHaveBeenCalled()
    expect(page?.fonts.map((font) => font.family)).toEqual(["Playfair Display"])
    expect(page).toMatchObject({ total: 1, offset: 0, hasMore: false })
  })

  it("pages through the bundled list", async () => {
    vi.stubGlobal("fetch", vi.fn())

    const seen = await mountSearch({ query: "", limit: 10 })
    await vi.waitFor(() => expect(seen.current?.isSuccess).toBe(true))

    const first = seen.current!.data!.pages[0]
    expect(first?.fonts).toHaveLength(10)
    expect(first?.offset).toBe(0)
    expect(first?.hasMore).toBe(true)
    expect(first?.total).toBeGreaterThan(10)

    await act(async () => {
      await seen.current!.fetchNextPage()
    })
    await vi.waitFor(() => expect(seen.current?.data?.pages).toHaveLength(2))
    const second = seen.current!.data!.pages[1]
    expect(second?.offset).toBe(10)
    expect(second?.fonts).toHaveLength(10)
    expect(second?.fonts[0]?.family).not.toBe(first?.fonts[0]?.family)
  })

  it("queries the Host's endpoint with the documented parameters", async () => {
    const body: PaginatedFontsResponse = {
      fonts: [
        {
          family: "Host Font",
          category: "serif",
          variants: ["400"],
          variable: false,
        },
      ],
      total: 1,
      offset: 0,
      limit: 15,
      hasMore: false,
    }
    const fetchSpy = vi.fn<(url: string) => Promise<Response>>(async () =>
      Response.json(body)
    )
    vi.stubGlobal("fetch", fetchSpy)

    const [page] = await search({
      endpoint: "/fonts",
      query: "host",
      category: "serif",
      limit: 15,
    })

    const url = new URL(String(fetchSpy.mock.calls[0]?.[0]), "http://host")
    expect(url.pathname).toBe("/fonts")
    expect(Object.fromEntries(url.searchParams)).toEqual({
      q: "host",
      category: "serif",
      limit: "15",
      offset: "0",
    })
    expect(page).toEqual(body)
  })

  it("does not retry 4xx responses and retries 5xx responses once", async () => {
    const fetch404 = vi.fn(
      async () => new Response("not found", { status: 404 })
    )
    vi.stubGlobal("fetch", fetch404)
    const seen404 = await mountSearch(
      { endpoint: "/fonts-404", query: "a" },
      { retry: true }
    )
    await vi.waitFor(() => expect(seen404.current?.isError).toBe(true))
    expect(fetch404).toHaveBeenCalledTimes(1)

    const fetch500 = vi.fn(
      async () => new Response("server error", { status: 500 })
    )
    vi.stubGlobal("fetch", fetch500)
    const seen500 = await mountSearch(
      { endpoint: "/fonts-500", query: "b" },
      { retry: true }
    )
    await vi.waitFor(() => expect(seen500.current?.isError).toBe(true))
    expect(fetch500).toHaveBeenCalledTimes(2)
  })
})

describe("useCatalogLacksFamily", () => {
  it("finds a catalog family whatever its case", async () => {
    expect(await lacks("Inter")).toBe(false)
    expect(await lacks("inter")).toBe(false)
    expect(await lacks("INTER")).toBe(false)
  })

  it("reports a family the catalog does not name", async () => {
    expect(await lacks("Not A Catalog Font")).toBe(true)
  })

  it("asks nothing and reports nothing without a family", async () => {
    expect(await lacks(null)).toBe(false)
  })
})
