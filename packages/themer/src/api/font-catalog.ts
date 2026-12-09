// Font catalog response for the editor's font picker. The Next Adapter's
// route (src/next/server.ts) returns it only when the Host enabled it; this
// file does no gating.
//
// Contract:
// - This package reads no environment: the host passes the Google Fonts key.
//   With a key, the official Fonts API list answers; without one, the public
//   catalog behind fonts.google.com. The key is never part of the response
//   body.
// - The route always answers. A Google request that takes over 5 seconds is
//   aborted. If Google fails either way, the bundled FALLBACK_CATALOG
//   answers, so the picker works offline.
// - The transformed catalog, prepared with its lower-cased family names, is
//   held in memory for a day, per key, so a keystroke neither downloads,
//   parses nor lower-cases it again. After a failure the bundled list
//   (prepared once per module load) answers for 60 seconds without calling
//   Google.
// - The picker also asks this catalog whether a theme's family is a Google
//   font (its "Custom font" badge), so the full list matters, not only the
//   first page.
// - GET ?q=&category=&limit=&offset= returns
//   { fonts, total, offset, limit, hasMore }. Paging is clamped by
//   filterAndPaginateFonts (utils/font-catalog-data.ts): limit 1-100 (default
//   50), offset >= 0, both truncated; a non-finite value falls back to the
//   default.
//
// See: packages/themer/README.md ("Font catalog").

import type {
  FontCategory,
  GoogleFont,
  GoogleFontsAPIResponse,
} from "../types/fonts"
import {
  FALLBACK_CATALOG,
  filterAndPaginateFonts,
  prepareFontCatalog,
  type PreparedFontCatalog,
} from "../utils/font-catalog-data"

export const GOOGLE_FONTS_API_URL =
  "https://www.googleapis.com/webfonts/v1/webfonts"

/** Google's public, keyless catalog (the one fonts.google.com renders). */
export const GOOGLE_FONTS_METADATA_URL =
  "https://fonts.google.com/metadata/fonts"

/** How long a fetched catalog answers (also Next's revalidate for the keyed fetch). */
const CATALOG_TTL_SECONDS = 24 * 60 * 60
/** A Google request, its response body included, is aborted after this. */
const GOOGLE_TIMEOUT_MS = 5_000
/** After a failure, the bundled list answers this long without calling Google. */
const FAILURE_BACKOFF_MS = 60_000

type FontFetchOptions = RequestInit & {
  next?: {
    revalidate?: number | false
  }
}

export type FontCatalogFetch = (
  input: string,
  init?: FontFetchOptions
) => Promise<Response>

type FontCatalogOptions = {
  fetch?: FontCatalogFetch
  now?: () => number
}

type FontCatalog = {
  response: (
    url: URL,
    googleFontsApiKey: string | undefined
  ) => Promise<Response>
}

type GoogleFontsMetadata = {
  familyMetadataList: Array<{
    family: string
    category: string
    fonts: Record<string, unknown>
    axes?: unknown[]
  }>
}

const METADATA_CATEGORIES: Record<string, FontCategory> = {
  "sans serif": "sans-serif",
  serif: "serif",
  monospace: "monospace",
  display: "display",
  handwriting: "handwriting",
}

function normalizeKeyedVariants(variants: readonly string[]): string[] {
  const seen = new Set<string>()
  const normalized: string[] = []
  for (const variant of variants) {
    const mapped =
      variant === "regular" || variant === "italic" ? "400" : variant
    if (!/^\d+$/u.test(mapped) || seen.has(mapped)) continue
    seen.add(mapped)
    normalized.push(mapped)
  }
  return normalized
}

function transformGoogleFontsResponse(
  response: GoogleFontsAPIResponse
): PreparedFontCatalog {
  return prepareFontCatalog(response.items, (font: GoogleFont) => ({
    family: font.family,
    category: font.category,
    variants: normalizeKeyedVariants(font.variants),
    variable: (font.axes?.length ?? 0) > 0,
  }))
}

function transformGoogleFontsMetadata(
  metadata: GoogleFontsMetadata
): PreparedFontCatalog {
  return prepareFontCatalog(metadata.familyMetadataList, (font) => ({
    family: font.family,
    category: METADATA_CATEGORIES[font.category.toLowerCase()] ?? "sans-serif",
    // Keys are "400", "400i", "700"...: keep the upright weights, the
    // format getDefaultWeights reads.
    variants: Object.keys(font.fonts).filter((key) => /^\d+$/u.test(key)),
    variable: (font.axes?.length ?? 0) > 0,
  }))
}

async function fetchGoogleFontsCatalog(
  fetchImpl: FontCatalogFetch,
  googleFontsApiKey: string,
  options?: FontFetchOptions
): Promise<PreparedFontCatalog> {
  const response = await fetchImpl(
    `${GOOGLE_FONTS_API_URL}?key=${encodeURIComponent(googleFontsApiKey)}&capability=VF`,
    options
  )

  if (!response.ok) {
    throw new Error(`Google Fonts API error: ${response.status}`)
  }

  return transformGoogleFontsResponse(
    (await response.json()) as GoogleFontsAPIResponse
  )
}

async function fetchGoogleFontsMetadataCatalog(
  fetchImpl: FontCatalogFetch,
  options?: FontFetchOptions
): Promise<PreparedFontCatalog> {
  const response = await fetchImpl(GOOGLE_FONTS_METADATA_URL, options)
  if (!response.ok) {
    throw new Error(`Google Fonts metadata error: ${response.status}`)
  }
  // The public metadata endpoint may carry the `)]}'` JSON-hijacking guard prefix.
  const text = (await response.text()).replace(/^\)\]\}'\s*/u, "")
  return transformGoogleFontsMetadata(JSON.parse(text) as GoogleFontsMetadata)
}

/**
 * Creates an isolated server font catalog with its own in-memory cache,
 * in-flight request deduplication, clock, and HTTP transport.
 */
export function createFontCatalog(
  options: FontCatalogOptions = {}
): FontCatalog {
  // Delegate to the live globalThis.fetch / Date.now when not injected so
  // runtime stubs and counters installed after module load still observe calls.
  const fetchImpl: FontCatalogFetch =
    options.fetch ?? ((input, init) => globalThis.fetch(input, init))
  const now = options.now ?? (() => Date.now())

  // What answers per source (the key, or "" for the keyless catalog), and until
  // when: Google's catalog for a day, or the bundled list during a back-off.
  const catalogs = new Map<
    string,
    { catalog: PreparedFontCatalog; expires: number }
  >()
  // The download in flight per source: requests that arrive meanwhile (the
  // picker asks about several families at once) share it.
  const requests = new Map<string, Promise<PreparedFontCatalog>>()

  async function fetchCatalog(
    googleFontsApiKey: string
  ): Promise<PreparedFontCatalog> {
    // A timer rather than AbortSignal.timeout, so it can be cleared once the
    // body is read.
    const controller = new AbortController()
    const timer = setTimeout(
      () =>
        controller.abort(
          new Error(
            `Google Fonts did not answer within ${GOOGLE_TIMEOUT_MS} ms.`
          )
        ),
      GOOGLE_TIMEOUT_MS
    )
    try {
      return googleFontsApiKey
        ? await fetchGoogleFontsCatalog(fetchImpl, googleFontsApiKey, {
            signal: controller.signal,
            next: { revalidate: CATALOG_TTL_SECONDS },
          })
        : // The metadata response (~2.7 MB) is over Next's 2 MB fetch-cache
          // limit; the memory cache holds it instead.
          await fetchGoogleFontsMetadataCatalog(fetchImpl, {
            signal: controller.signal,
            cache: "no-store",
          })
    } finally {
      clearTimeout(timer)
    }
  }

  function remember(
    source: string,
    served: PreparedFontCatalog,
    ttlMs: number
  ) {
    catalogs.set(source, { catalog: served, expires: now() + ttlMs })
    return served
  }

  function catalog(googleFontsApiKey: string): Promise<PreparedFontCatalog> {
    const cached = catalogs.get(googleFontsApiKey)
    if (cached && cached.expires > now()) {
      return Promise.resolve(cached.catalog)
    }

    let request = requests.get(googleFontsApiKey)
    if (!request) {
      request = fetchCatalog(googleFontsApiKey)
        .then((fetched) =>
          remember(googleFontsApiKey, fetched, CATALOG_TTL_SECONDS * 1000)
        )
        .catch((error: unknown) => {
          console.warn(
            "[themercn] Google Fonts catalog unavailable, using the bundled list.",
            error
          )
          return remember(
            googleFontsApiKey,
            FALLBACK_CATALOG,
            FAILURE_BACKOFF_MS
          )
        })
        .finally(() => {
          requests.delete(googleFontsApiKey)
        })
      requests.set(googleFontsApiKey, request)
    }
    return request
  }

  return {
    async response(url, googleFontsApiKey) {
      const served = await catalog(googleFontsApiKey ?? "")

      const params = url.searchParams
      const rawLimit = params.get("limit")
      const rawOffset = params.get("offset")
      return Response.json(
        filterAndPaginateFonts(served, {
          category: params.get("category") ?? "all",
          limit: rawLimit ? Number(rawLimit) : 50,
          offset: rawOffset ? Number(rawOffset) : 0,
          query: params.get("q") ?? "",
        })
      )
    },
  }
}

const defaultFontCatalog = createFontCatalog()

/**
 * Answers the picker's GET with a page of the font catalog as JSON. Always
 * resolves with a 200 JSON body: a Google failure or timeout is logged with
 * console.warn and served from the bundled list instead of surfacing as an
 * error. `googleFontsApiKey` is the host's optional key; empty or undefined
 * selects the keyless public catalog.
 */
export function fontCatalogResponse(
  url: URL,
  googleFontsApiKey: string | undefined
): Promise<Response> {
  return defaultFontCatalog.response(url, googleFontsApiKey)
}
