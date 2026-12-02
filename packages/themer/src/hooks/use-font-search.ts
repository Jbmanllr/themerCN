import { useCallback } from "react"
import {
  useInfiniteQuery,
  type InfiniteData,
  type UseInfiniteQueryResult,
} from "@tanstack/react-query"
import type { FilterFontCategory, PaginatedFontsResponse } from "../types/fonts"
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

/**
 * One retry, and only for a failure a second try can fix: a network error
 * or a 5xx. A 4xx (a disabled route's 404 included) is final. Overrides the
 * Themer's query client default.
 */
function retryCatalogFailure(failureCount: number, error: unknown) {
  if (failureCount >= 1) return false
  if (error instanceof FontCatalogNetworkError) return true
  return error instanceof FontCatalogResponseError && error.status >= 500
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
 * for a 4xx.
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
    queryFn: async ({ pageParam }): Promise<PaginatedFontsResponse> => {
      if (!endpoint) {
        return filterAndPaginateFonts(FALLBACK_CATALOG, {
          query,
          category,
          limit,
          offset: pageParam,
        })
      }

      const searchParams = new URLSearchParams({
        q: query,
        limit: String(limit),
        offset: String(pageParam),
      })

      if (category !== "all") {
        searchParams.set("category", category)
      }

      let response: Response
      try {
        response = await fetch(`${endpoint}?${searchParams.toString()}`)
      } catch (error) {
        throw new FontCatalogNetworkError(error)
      }
      if (!response.ok) {
        throw new FontCatalogResponseError(response.status)
      }

      return response.json() as Promise<PaginatedFontsResponse>
    },
    initialPageParam: 0,
    getNextPageParam: (lastPage) =>
      lastPage.hasMore ? lastPage.offset + lastPage.limit : undefined,
    staleTime: 1000 * 60 * 60 * 24,
    retry: retryCatalogFailure,
    enabled,
    select,
  })
}

/**
 * The "Custom font" badge's lookup: true once the font catalog has answered
 * and names no family equal to `family`, ignoring case. One cached
 * useFontSearch query per family (limit 50, 24 h stale time); `null` asks
 * nothing and answers false.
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
      return data.pages.some((page) =>
        page.fonts.some((font) => font.family.toLowerCase() === wanted)
      )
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
