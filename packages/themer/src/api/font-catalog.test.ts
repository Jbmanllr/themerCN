import { afterEach, describe, expect, it, vi } from "vitest"

import { FALLBACK_FONTS } from "../utils/font-catalog-data"
import {
  createFontCatalog,
  GOOGLE_FONTS_METADATA_URL,
  type FontCatalogFetch,
} from "./font-catalog"

// The font picker must stay usable offline and when Google misbehaves: the
// key is optional local configuration, never a reason for the editor to break.

const url = (query: string) =>
  new URL(`http://localhost/dev/themer/google-fonts?${query}`)

const googleCatalog = {
  kind: "webfonts#webfontList",
  items: [
    {
      kind: "webfonts#webfont",
      family: "Only On Google",
      category: "serif",
      variants: ["regular"],
      subsets: ["latin"],
      version: "v1",
      lastModified: "2026-01-01",
      files: {},
    },
  ],
}

const googleMetadata = {
  familyMetadataList: [
    {
      family: "Public Catalog Sans",
      category: "Sans Serif",
      fonts: { "400": {}, "400i": {}, "700": {} },
      axes: [],
    },
  ],
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const familiesOf = async (response: Response) =>
  ((await response.json()).fonts as { family: string }[]).map(
    (font) => font.family
  )

// What Google answers for each mode, as the fetch adapter returns it.
const googleAnswer = (key: string | undefined) =>
  key
    ? Response.json(googleCatalog)
    : new Response(`)]}'\n${JSON.stringify(googleMetadata)}`)
const googleFamily = (key: string | undefined) =>
  key ? "Only On Google" : "Public Catalog Sans"

// A Google that never answers: like the real fetch, it rejects only when
// its request is aborted.
const hangingFetch = () =>
  vi.fn<FontCatalogFetch>(
    (_input, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(init.signal?.reason)
        )
      })
  )

const DAY_MS = 24 * 60 * 60 * 1000

describe.each([
  ["without a key", undefined],
  ["with a key", "key"],
])("createFontCatalog resilience %s", (_mode, key) => {
  it("gives up on a hanging Google after 5 seconds and serves the bundled list", async () => {
    vi.useFakeTimers()
    vi.spyOn(console, "warn").mockImplementation(() => undefined)
    const catalog = createFontCatalog({ fetch: hangingFetch() })

    let settled = false
    const pending = catalog.response(url("q=inter"), key).finally(() => {
      settled = true
    })

    await vi.advanceTimersByTimeAsync(4_999)
    expect(settled).toBe(false)
    await vi.advanceTimersByTimeAsync(1)

    const response = await pending
    expect(response.status).toBe(200)
    expect(await familiesOf(response)).toContain("Inter")
  })

  it("holds Google's catalog in memory for a day", async () => {
    let time = 1_000
    const fetch = vi.fn<FontCatalogFetch>(async () => googleAnswer(key))
    const catalog = createFontCatalog({ fetch, now: () => time })

    await catalog.response(url(""), key)
    time += DAY_MS - 1_000
    const cached = await catalog.response(url(""), key)

    expect(fetch).toHaveBeenCalledTimes(1)
    expect(await familiesOf(cached)).toEqual([googleFamily(key)])

    time += 2_000
    await catalog.response(url(""), key)
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it("serves the bundled list for 60 seconds after a failure without calling Google", async () => {
    let time = 1_000
    vi.spyOn(console, "warn").mockImplementation(() => undefined)
    const fetch = vi
      .fn<FontCatalogFetch>()
      .mockRejectedValue(new TypeError("offline"))
    const catalog = createFontCatalog({ fetch, now: () => time })

    await catalog.response(url("q=inter"), key)
    expect(fetch).toHaveBeenCalledTimes(1)

    fetch.mockImplementation(async () => googleAnswer(key))
    time += 59_000
    const backedOff = await catalog.response(url("q=inter"), key)
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(await familiesOf(backedOff)).toContain("Inter")

    time += 1_000
    const retried = await catalog.response(url(""), key)
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(await familiesOf(retried)).toEqual([googleFamily(key)])
  })
})

describe("createFontCatalog", () => {
  it("uses the public catalog without a key, sending no key", async () => {
    const fetch = vi
      .fn<FontCatalogFetch>()
      .mockResolvedValue(
        new Response(`)]}'\n${JSON.stringify(googleMetadata)}`)
      )
    const catalog = createFontCatalog({ fetch })

    const body = await (
      await catalog.response(url("q=public"), undefined)
    ).json()

    expect(fetch.mock.calls[0]?.[0]).toBe(GOOGLE_FONTS_METADATA_URL)
    expect(body.fonts).toEqual([
      {
        family: "Public Catalog Sans",
        category: "sans-serif",
        variants: ["400", "700"],
        variable: false,
      },
    ])

    // Held in memory: a second request does not fetch again.
    await catalog.response(url("q=public"), undefined)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it("shares one public catalog download between requests that arrive together", async () => {
    const fetch = vi.fn<FontCatalogFetch>(
      async () => new Response(`)]}'\n${JSON.stringify(googleMetadata)}`)
    )
    const catalog = createFontCatalog({ fetch })

    const [first, second] = await Promise.all([
      catalog.response(url("q=public"), undefined),
      catalog.response(url("q=public"), undefined),
    ])

    expect(fetch).toHaveBeenCalledTimes(1)
    expect((await second.json()).fonts).toEqual((await first.json()).fonts)
  })

  it("serves the bundled catalog offline without a key", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined)
    const catalog = createFontCatalog({
      fetch: vi
        .fn<FontCatalogFetch>()
        .mockRejectedValue(new TypeError("offline")),
    })

    const body = await (
      await catalog.response(url("q=inter&category=all"), undefined)
    ).json()

    expect(body.fonts.map((font: { family: string }) => font.family)).toContain(
      "Inter"
    )
    expect(body.total).toBeLessThan(FALLBACK_FONTS.length)
  })

  it("filters by query, whatever its case, and category together, paging the matches", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined)
    const catalog = createFontCatalog({
      fetch: vi
        .fn<FontCatalogFetch>()
        .mockRejectedValue(new TypeError("offline")),
    })

    const body = await (
      await catalog.response(
        url("q=%20MONO%20&category=monospace&limit=2&offset=1"),
        undefined
      )
    ).json()

    const matches = FALLBACK_FONTS.filter(
      (font) => font.category === "monospace" && /mono/iu.test(font.family)
    ).map((font) => font.family)
    expect(matches.length).toBeGreaterThan(3)
    expect(body).toEqual({
      fonts: expect.any(Array),
      total: matches.length,
      offset: 1,
      limit: 2,
      hasMore: true,
    })
    expect(body.fonts.map((font: { family: string }) => font.family)).toEqual(
      matches.slice(1, 3)
    )
  })

  it("uses Google's catalog when the key works, sending the key only to Google", async () => {
    const fetch = vi
      .fn<FontCatalogFetch>()
      .mockResolvedValue(Response.json(googleCatalog))
    const catalog = createFontCatalog({ fetch })

    const body = await (
      await catalog.response(url("category=serif"), "secret key")
    ).json()

    expect(fetch.mock.calls[0]?.[0]).toMatch(
      /^https:\/\/www\.googleapis\.com\/.*key=secret%20key/u
    )
    expect(body.fonts).toEqual([
      expect.objectContaining({ family: "Only On Google", category: "serif" }),
    ])
    expect(JSON.stringify(body)).not.toContain("secret")
  })

  it("requests capability=VF, normalizes regular/italic variants to 400, and detects variable axes in keyed catalog (F21/N06)", async () => {
    const keyedCatalog = {
      kind: "webfonts#webfontList",
      items: [
        {
          kind: "webfonts#webfont",
          family: "Static Serif",
          category: "serif",
          variants: ["300", "regular", "italic", "700", "700italic"],
          subsets: ["latin"],
          version: "v1",
          lastModified: "2026-01-01",
          files: {},
        },
        {
          kind: "webfonts#webfont",
          family: "Italic Only",
          category: "display",
          variants: ["italic"],
          subsets: ["latin"],
          version: "v1",
          lastModified: "2026-01-01",
          files: {},
        },
        {
          kind: "webfonts#webfont",
          family: "Flex Sans",
          category: "sans-serif",
          variants: ["100", "regular", "700"],
          subsets: ["latin"],
          version: "v1",
          lastModified: "2026-01-01",
          files: {},
          axes: [{ tag: "wght", start: 100, end: 900 }],
        },
      ],
    }
    const fetch = vi
      .fn<FontCatalogFetch>()
      .mockResolvedValue(Response.json(keyedCatalog))
    const catalog = createFontCatalog({ fetch })

    const body = await (await catalog.response(url(""), "secret key")).json()

    expect(fetch.mock.calls[0]?.[0]).toContain("capability=VF")
    expect(body.fonts).toEqual([
      {
        family: "Static Serif",
        category: "serif",
        variants: ["300", "400", "700"],
        variable: false,
      },
      {
        family: "Italic Only",
        category: "display",
        variants: ["400"],
        variable: false,
      },
      {
        family: "Flex Sans",
        category: "sans-serif",
        variants: ["100", "400", "700"],
        variable: true,
      },
    ])
  })

  it("falls back to the bundled catalog when Google fails", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined)
    const catalog = createFontCatalog({
      fetch: vi
        .fn<FontCatalogFetch>()
        .mockResolvedValue(new Response("quota", { status: 429 })),
    })

    const response = await catalog.response(url("q=inter"), "key")

    expect(response.status).toBe(200)
    expect(
      (await response.json()).fonts.map(
        (font: { family: string }) => font.family
      )
    ).toContain("Inter")
  })
})
