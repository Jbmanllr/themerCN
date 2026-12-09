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

  it("wires AbortSignal to fetch and aborts stale in-flight requests on unmount without retry (N08)", async () => {
    let capturedSignal: AbortSignal | undefined
    const fetchSpy = vi.fn<
      (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
    >((_input, init) => {
      capturedSignal = init?.signal ?? undefined
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("The operation was aborted.", "AbortError"))
        })
      })
    })
    vi.stubGlobal("fetch", fetchSpy)

    const client = new QueryClient({
      defaultOptions: { queries: { retryDelay: 0 } },
    })
    function Probe() {
      useFontSearch({ endpoint: "/fonts-abort", query: "inter" })
      return null
    }
    const root = createRoot(document.createElement("div"))
    roots.push(root)
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <Probe />
        </QueryClientProvider>
      )
    )
    expect(capturedSignal).toBeInstanceOf(AbortSignal)
    expect(capturedSignal?.aborted).toBe(false)

    await act(async () => root.unmount())
    expect(capturedSignal?.aborted).toBe(true)
    expect(fetchSpy).toHaveBeenCalledTimes(1)
  })

  it("preserves existing query params and strips fragments on relative and absolute endpoints (F20)", async () => {
    const emptyPage: PaginatedFontsResponse = {
      fonts: [],
      total: 0,
      offset: 0,
      limit: 20,
      hasMore: false,
    }
    const fetchSpy = vi.fn<(url: string) => Promise<Response>>(async () =>
      Response.json(emptyPage)
    )
    vi.stubGlobal("fetch", fetchSpy)

    await search({
      endpoint: "/api/fonts?tenant=acme#v1",
      query: "inter",
      category: "sans-serif",
      limit: 20,
    })
    const relativeUrl = String(fetchSpy.mock.calls[0]?.[0])
    expect(relativeUrl.startsWith("/api/fonts?")).toBe(true)
    expect(relativeUrl).not.toContain("#")
    expect(relativeUrl.split("?")).toHaveLength(2)
    const parsedRel = new URL(relativeUrl, "http://host")
    expect(Object.fromEntries(parsedRel.searchParams)).toEqual({
      tenant: "acme",
      q: "inter",
      limit: "20",
      offset: "0",
      category: "sans-serif",
    })

    await search({
      endpoint: "https://cdn.example/fonts?locale=fr#top",
      query: "lora",
      limit: 10,
    })
    const absoluteUrl = String(fetchSpy.mock.calls[1]?.[0])
    expect(absoluteUrl.startsWith("https://cdn.example/fonts?")).toBe(true)
    expect(absoluteUrl).not.toContain("#")
    const parsedAbs = new URL(absoluteUrl)
    expect(Object.fromEntries(parsedAbs.searchParams)).toEqual({
      locale: "fr",
      q: "lora",
      limit: "10",
      offset: "0",
    })
  })

  it("rejects malformed HTTP 200 payloads without retrying or throwing in useCatalogLacksFamily (F19)", async () => {
    const malformedBodies: Array<() => Response> = [
      () => Response.json({ error: "unauthorized" }),
      () =>
        Response.json({
          fonts: [{}],
          total: 1,
          offset: 0,
          limit: 20,
          hasMore: false,
        }),
      () =>
        Response.json({
          fonts: [
            {
              family: "Bad Category Font",
              category: "not-a-category",
              variants: ["400"],
              variable: false,
            },
          ],
          total: 1,
          offset: 0,
          limit: 20,
          hasMore: false,
        }),
      () => new Response("<html>not json</html>", { status: 200 }),
      () =>
        Response.json({
          fonts: [],
          total: 10,
          offset: 0,
          limit: 0,
          hasMore: true,
        }),
    ]

    for (const [index, makeResponse] of malformedBodies.entries()) {
      const fetchSpy = vi.fn(async () => makeResponse())
      vi.stubGlobal("fetch", fetchSpy)
      const seen = await mountSearch(
        { endpoint: `/fonts-bad-${index}`, query: "inter" },
        { retry: true }
      )
      await vi.waitFor(() => expect(seen.current?.isError).toBe(true))
      expect(fetchSpy).toHaveBeenCalledTimes(1)
    }

    // useCatalogLacksFamily returns false without throwing on malformed 200.
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ error: "bad" }))
    )
    const seenBadge = { current: null as boolean | null }
    function BadgeProbe() {
      seenBadge.current = useCatalogLacksFamily("/fonts-bad-badge", "Inter")
      return null
    }
    const client = new QueryClient({
      defaultOptions: { queries: { retryDelay: 0 } },
    })
    const root = createRoot(document.createElement("div"))
    roots.push(root)
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <BadgeProbe />
        </QueryClientProvider>
      )
    )
    await vi.waitFor(() =>
      expect(
        client
          .getQueryCache()
          .getAll()
          .some((q) => q.state.status === "error")
      ).toBe(true)
    )
    expect(seenBadge.current).toBe(false)
  })

  it("caches terminal 4xx errors across remounts while allowing explicit refetch (F18)", async () => {
    const fetch404 = vi.fn(
      async () => new Response("disabled", { status: 404 })
    )
    vi.stubGlobal("fetch", fetch404)
    const client = new QueryClient({
      defaultOptions: { queries: { retryDelay: 0 } },
    })

    const seen: { current: Search | null } = { current: null }
    function Probe() {
      seen.current = useFontSearch({
        endpoint: "/fonts-404-cache",
        query: "inter",
      })
      return null
    }

    const mountOnce = async () => {
      const root = createRoot(document.createElement("div"))
      roots.push(root)
      await act(async () =>
        root.render(
          <QueryClientProvider client={client}>
            <Probe />
          </QueryClientProvider>
        )
      )
      return root
    }

    const firstRoot = await mountOnce()
    await vi.waitFor(() => expect(seen.current?.isError).toBe(true))
    expect(fetch404).toHaveBeenCalledTimes(1)

    await act(async () => firstRoot.unmount())

    // Remounting on the same QueryClient must issue 0 repeat requests.
    await mountOnce()
    await act(async () => {
      await Promise.resolve()
    })
    expect(seen.current?.isError).toBe(true)
    expect(fetch404).toHaveBeenCalledTimes(1)

    // Explicit Retry button (`refetch()`) still triggers a fresh request.
    await act(async () => {
      await seen.current?.refetch()
    })
    expect(fetch404).toHaveBeenCalledTimes(2)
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

  it("treats absence on page 0 as inconclusive when hasMore is true (F26)", async () => {
    const pageWithMore: PaginatedFontsResponse = {
      fonts: Array.from({ length: 50 }, (_, index) => ({
        family: `Noto Sans Sub ${index}`,
        category: "sans-serif",
        variants: ["400"],
        variable: false,
      })),
      total: 60,
      offset: 0,
      limit: 50,
      hasMore: true,
    }
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json(pageWithMore))
    )

    const seen = { current: null as boolean | null, answered: false }
    function Probe() {
      seen.current = useCatalogLacksFamily("/fonts-many", "Noto Sans")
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
    await vi.waitFor(() => expect(seen.answered).toBe(true))
    expect(seen.current).toBe(false)
  })
})
