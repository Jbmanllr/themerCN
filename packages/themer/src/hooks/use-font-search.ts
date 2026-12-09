import { useCallback, useContext, useMemo } from "react"
import {
  QueryClientContext,
  useInfiniteQuery,
  type InfiniteData,
  type UseInfiniteQueryResult,
} from "@tanstack/react-query"
import { isOneOf, isRecord } from "../config/settings"
import type {
  FilterFontCategory,
  FontCategory,
  FontInfo,
  PaginatedFontsResponse,
} from "../types/fonts"
import {
  FALLBACK_CATALOG,
  filterAndPaginateFonts,
} from "../utils/font-catalog-data"

type UseFontSearchParams = {
  endpoint?: string
  query: string
  category?: FilterFontCategory
  limit?: number
  enabled?: boolean
}

const FONT_CATALOG_CACHE_MS = 1000 * 60 * 60 * 24
const ABSOLUTE_URL_RE = /^[a-zA-Z][a-zA-Z\d+\-.]*:|^\/\//

/** The endpoint answered, but not with a page: carries the HTTP status. */
class FontCatalogResponseError extends Error {
  constructor(readonly status: number) {
    super(`The font catalog endpoint answered ${status}.`)
    this.name = "FontCatalogResponseError"
  }
}

/** The fetch itself failed: no answer reached the browser. */
class FontCatalogNetworkError extends Error {
  constructor(cause: unknown) {
    super("The font catalog endpoint could not be reached.", { cause })
    this.name = "FontCatalogNetworkError"
  }
}

/** The endpoint answered HTTP 200, but its JSON body violated the catalog contract. */
class FontCatalogContractError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "FontCatalogContractError"
  }
}

function isAbortError(error: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true
  if (error instanceof DOMException && error.name === "AbortError") return true
  return error instanceof Error && error.name === "AbortError"
}

function isTerminalCatalogError(error: unknown): boolean {
  return (
    (error instanceof FontCatalogResponseError && error.status < 500) ||
    error instanceof FontCatalogContractError
  )
}

/**
 * One retry, and only for a failure a second try can fix: a network error
 * or a 5xx. A 4xx (a disabled route's 404 included) or malformed 200 payload
 * is final. Overrides the Themer's query client default.
 */
function retryCatalogFailure(failureCount: number, error: unknown) {
  if (failureCount >= 1) return false
  if (error instanceof FontCatalogNetworkError) return true
  return error instanceof FontCatalogResponseError && error.status >= 500
}

function buildFontSearchUrl(
  endpoint: string,
  params: {
    query: string
    category: FilterFontCategory
    limit: number
    offset: number
  }
): string {
  const isAbsolute = ABSOLUTE_URL_RE.test(endpoint)
  const isProtocolRelative = endpoint.startsWith("//")
  const url = isAbsolute
    ? new URL(isProtocolRelative ? `https:${endpoint}` : endpoint)
    : new URL(endpoint, "http://localhost")
  url.hash = ""
  url.searchParams.set("q", params.query)
  url.searchParams.set("limit", String(params.limit))
  url.searchParams.set("offset", String(params.offset))
  if (params.category !== "all") {
    url.searchParams.set("category", params.category)
  } else {
    url.searchParams.delete("category")
  }
  if (isProtocolRelative) {
    return `//${url.host}${url.pathname}${url.search}`
  }
  return isAbsolute ? url.toString() : `${url.pathname}${url.search}`
}

const FONT_CATEGORIES = [
  "sans-serif",
  "serif",
  "display",
  "handwriting",
  "monospace",
] as const satisfies readonly FontCategory[]

const isFontCategory = isOneOf(FONT_CATEGORIES)

function isValidFontInfo(raw: unknown): raw is FontInfo {
  if (!isRecord(raw)) return false
  if (typeof raw.family !== "string" || raw.family.length === 0) return false
  if (!isFontCategory(raw.category)) return false
  if (
    !Array.isArray(raw.variants) ||
    !raw.variants.every((v) => typeof v === "string")
  ) {
    return false
  }
  return typeof raw.variable === "boolean"
}

function parsePaginatedFontsResponse(
  raw: unknown
): PaginatedFontsResponse | null {
  if (!isRecord(raw)) return null
  if (!Array.isArray(raw.fonts) || !raw.fonts.every(isValidFontInfo)) {
    return null
  }
  if (
    typeof raw.total !== "number" ||
    !Number.isFinite(raw.total) ||
    raw.total < 0
  ) {
    return null
  }
  if (
    typeof raw.offset !== "number" ||
    !Number.isFinite(raw.offset) ||
    raw.offset < 0
  ) {
    return null
  }
  if (
    typeof raw.limit !== "number" ||
    !Number.isFinite(raw.limit) ||
    raw.limit <= 0
  ) {
    return null
  }
  if (typeof raw.hasMore !== "boolean") return null
  return {
    fonts: raw.fonts.map((font) => ({
      family: font.family,
      category: font.category,
      variants: font.variants,
      variable: font.variable,
    })),
    total: raw.total,
    offset: raw.offset,
    limit: raw.limit,
    hasMore: raw.hasMore,
  }
}

type FontSearchPages = InfiniteData<PaginatedFontsResponse, number>

/**
 * Searches the font catalog for the font picker. With an `endpoint` (the
 * Host's `fontCatalogEndpoint`) it pages through
 * `GET ?q=&category=&limit=&offset=` → `{ fonts, total, offset, limit, hasMore }`;
 * the Host's route owns API keys and gating. Without one it searches the
 * bundled list (FALLBACK_CATALOG, prepared once per module load) in the
 * browser, with the same paging.
 * A failed request is retried once for a network error or a 5xx answer, never
 * for a 4xx or malformed 200 payload; terminal 4xx responses stay cached for
 * 24 hours across remounts.
 *
 * `select` derives a caller's answer from the cached pages (the badge
 * lookup, `useCatalogLacksFamily`). react-query re-runs it only when the
 * pages or the function change, so pass a stable function.
 */
export function useFontSearch<TData>(
  params: UseFontSearchParams & { select: (pages: FontSearchPages) => TData }
): UseInfiniteQueryResult<TData>
export function useFontSearch(
  params: UseFontSearchParams
): UseInfiniteQueryResult<FontSearchPages>
export function useFontSearch<TData>({
  endpoint,
  query,
  category = "all",
  limit = 20,
  enabled = true,
  select,
}: UseFontSearchParams & { select?: (pages: FontSearchPages) => TData }) {
  return useInfiniteQuery({
    queryKey: ["themer-fonts", endpoint, query, category, limit],
    queryFn: async ({ pageParam, signal }): Promise<PaginatedFontsResponse> => {
      if (!endpoint) {
        return filterAndPaginateFonts(FALLBACK_CATALOG, {
          query,
          category,
          limit,
          offset: pageParam,
        })
      }

      const requestUrl = buildFontSearchUrl(endpoint, {
        query,
        category,
        limit,
        offset: pageParam,
      })

      let response: Response
      try {
        response = await fetch(requestUrl, { signal })
      } catch (error) {
        if (isAbortError(error, signal)) throw error
        throw new FontCatalogNetworkError(error)
      }
      if (!response.ok) {
        throw new FontCatalogResponseError(response.status)
      }

      let raw: unknown
      try {
        raw = await response.json()
      } catch (error) {
        if (isAbortError(error, signal)) throw error
        throw new FontCatalogContractError(
          "The font catalog endpoint returned invalid JSON."
        )
      }

      const validated = parsePaginatedFontsResponse(raw)
      if (!validated) {
        throw new FontCatalogContractError(
          "The font catalog endpoint returned a malformed page."
        )
      }
      return validated
    },
    initialPageParam: 0,
    getNextPageParam: (lastPage) =>
      lastPage.hasMore ? lastPage.offset + lastPage.limit : undefined,
    staleTime: FONT_CATALOG_CACHE_MS,
    gcTime: FONT_CATALOG_CACHE_MS,
    retry: retryCatalogFailure,
    retryOnMount: (query) =>
      !isTerminalCatalogError(query.state.error) ||
      Date.now() - query.state.errorUpdatedAt >= FONT_CATALOG_CACHE_MS,
    refetchOnReconnect: (query) =>
      !isTerminalCatalogError(query.state.error) ||
      Date.now() - query.state.errorUpdatedAt >= FONT_CATALOG_CACHE_MS,
    refetchOnWindowFocus: false,
    enabled,
    select,
  })
}

/**
 * The "Custom font" badge's lookup: true once the font catalog has answered
 * conclusively (`hasMore === false`) and names no family equal to `family`,
 * ignoring case. One cached useFontSearch query per family (limit 50, 24 h
 * stale time); `null` asks nothing and answers false.
 *
 * The match is decided once per response, in useFontSearch's `select`:
 * react-query re-runs it only when the cached pages or the family change, so
 * a re-render of the caller (opening the picker, typing in its search)
 * lower-cases nothing.
 */
export function useCatalogLacksFamily(
  endpoint: string | undefined,
  family: string | null
): boolean {
  const namesFamily = useCallback(
    function catalogNamesFamily(data: FontSearchPages) {
      const wanted = family?.toLowerCase()
      if (
        data.pages.some((page) =>
          page.fonts.some((font) => font.family.toLowerCase() === wanted)
        )
      ) {
        return true
      }
      // If more substring matches remain beyond page 0, absence is inconclusive
      // (a custom Host endpoint may not rank exact matches ahead of partials).
      const lastPage = data.pages.at(-1)
      return lastPage?.hasMore === true
    },
    [family]
  )
  const lookup = useFontSearch({
    endpoint,
    query: family ?? "",
    limit: 50,
    enabled: family !== null,
    select: namesFamily,
  })
  return lookup.isSuccess && !lookup.data
}

/**
 * Reads already-cached `["themer-fonts"]` pages from the surrounding
 * `QueryClientProvider` (when present) without issuing any network fetch or
 * creating a second client cache (ADR 0002). Returns `undefined` when disabled,
 * when no provider is mounted, or when no pages have been cached yet.
 */
export function useCachedFontCatalog(
  enabled: boolean
): readonly FontInfo[] | undefined {
  const queryClient = useContext(QueryClientContext)
  return useMemo(() => {
    if (!enabled || !queryClient) return undefined
    const cached = queryClient.getQueriesData<FontSearchPages>({
      queryKey: ["themer-fonts"],
    })
    if (cached.length === 0) return undefined
    const byFamily = new Map<string, FontInfo>()
    for (const [, data] of cached) {
      if (!data?.pages) continue
      for (const page of data.pages) {
        for (const font of page.fonts) {
          if (!byFamily.has(font.family)) {
            byFamily.set(font.family, font)
          }
        }
      }
    }
    return byFamily.size > 0 ? [...byFamily.values()] : undefined
  }, [enabled, queryClient])
}
