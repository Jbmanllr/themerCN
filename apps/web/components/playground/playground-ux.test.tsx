import type * as React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

const capturedCarouselOpts: Array<Record<string, unknown> | undefined> = []
const capturedCommandOnSelects: Array<{
  label: string
  onSelect: (() => void) | undefined
}> = []

vi.mock("@workspace/ui/components/carousel", async () => {
  const actual = await vi.importActual<
    typeof import("@workspace/ui/components/carousel")
  >("@workspace/ui/components/carousel")
  return {
    ...actual,
    Carousel: (props: React.ComponentProps<typeof actual.Carousel>) => {
      capturedCarouselOpts.push(
        props.opts as Record<string, unknown> | undefined
      )
      return actual.Carousel(props)
    },
  }
})

vi.mock("@workspace/ui/components/command", async () => {
  const actual = await vi.importActual<
    typeof import("@workspace/ui/components/command")
  >("@workspace/ui/components/command")
  return {
    ...actual,
    CommandDialog: ({ children }: { children?: React.ReactNode }) => (
      <div data-testid="mock-command-dialog">{children}</div>
    ),
    CommandItem: (props: React.ComponentProps<typeof actual.CommandItem>) => {
      const label = renderToStaticMarkup(<>{props.children}</>)
      capturedCommandOnSelects.push({
        label,
        onSelect: props.onSelect ? () => props.onSelect?.(label) : undefined,
      })
      return <div data-mock-command-item="">{props.children}</div>
    },
  }
})

vi.mock("@workspace/ui/lib/portal-container", async () => {
  const actual = await vi.importActual<
    typeof import("@workspace/ui/lib/portal-container")
  >("@workspace/ui/lib/portal-container")
  return {
    ...actual,
    PortalContainerContext: ({
      children,
    }: {
      value: HTMLElement | null
      children?: React.ReactNode
    }) => <div data-mock-portal-scope="dark-island">{children}</div>,
  }
})

import { LiveThemeIsland } from "@/components/playground/live-theme-island"
import {
  navigateToPlaygroundTarget,
  syncDocumentDirection,
} from "@/components/playground/playground-shell"
import { SectionMedia } from "@/components/playground/section-media-feedback"
import { SectionOverlays } from "@/components/playground/section-overlays"
import { filterPlaygroundCatalog } from "@/lib/design-system"

describe("Playground UX fixes (A-F12, A-F13, N-14, N-15)", () => {
  it("excludes [data-island-portals] from flex gap with class='contents' and scopes PortalContainerContext outside the nested light card (N-14)", () => {
    const html = renderToStaticMarkup(<LiveThemeIsland />)

    expect(html).toMatch(
      /<div[^>]*data-island-portals=""[^>]*class="[^"]*\bcontents\b[^"]*"|<div[^>]*class="[^"]*\bcontents\b[^"]*"[^>]*data-island-portals=""/
    )

    const scopeMatch = html.match(
      /<div data-mock-portal-scope="dark-island">([\s\S]*?)<\/div><div data-ui-mode="light"/
    )
    expect(scopeMatch).not.toBeNull()
    expect(scopeMatch?.[1]).toContain(
      'data-testid="dark-island-popover-trigger"'
    )
    expect(scopeMatch?.[1]).toContain(
      'data-testid="dark-island-select-trigger"'
    )
    expect(scopeMatch?.[1]).not.toContain("playground-nested-light-island")
  })

  it("passes active direction into Carousel opts for RTL scrolling (A-F13)", () => {
    capturedCarouselOpts.length = 0
    const emptyFilter = filterPlaygroundCatalog("")

    renderToStaticMarkup(<SectionMedia filter={emptyFilter} direction="ltr" />)
    renderToStaticMarkup(<SectionMedia filter={emptyFilter} direction="rtl" />)

    expect(capturedCarouselOpts).toEqual([
      expect.objectContaining({ direction: "ltr" }),
      expect.objectContaining({ direction: "rtl" }),
    ])
  })

  it("wires SectionOverlays Quick Jump and CommandDialog items to onNavigate (A-F12)", () => {
    capturedCommandOnSelects.length = 0
    const onNavigate = vi.fn()
    renderToStaticMarkup(
      <SectionOverlays
        filter={filterPlaygroundCatalog("")}
        onNavigate={onNavigate}
      />
    )

    const selectByText = (snippet: string) => {
      const match = capturedCommandOnSelects.find((item) =>
        item.label.includes(snippet)
      )
      expect(match, `CommandItem matching ${snippet}`).toBeDefined()
      expect(match?.onSelect, `onSelect for ${snippet}`).toBeDefined()
      match?.onSelect?.()
    }

    selectByText("#sec-ai")
    selectByText("01 · Framing")
    selectByText("02 · AI")
    selectByText("07 · Overlays")

    expect(onNavigate.mock.calls.map(([id]) => id)).toEqual([
      "sec-ai",
      "sec-framing",
      "sec-ai",
      "sec-overlays",
    ])
  })

  it("clears filter when navigating to a filtered-out destination, closes mobile sidebar, updates activeSection, and scrolls to target (A-F12)", () => {
    const scrollIntoView = vi.fn()
    const rafCallbacks: Array<() => void> = []
    vi.stubGlobal("document", {
      getElementById: (id: string) =>
        id === "sec-data" || id === "live-theme-island" || id === "sec-framing"
          ? { scrollIntoView }
          : null,
    })
    vi.stubGlobal("requestAnimationFrame", (cb: () => void) => {
      rafCallbacks.push(cb)
      return 1
    })

    try {
      const clearFilter = vi.fn()
      const setActiveSection = vi.fn()
      const closeMobileSidebar = vi.fn()

      // Filtered-out section clears query, updates active section, closes mobile sidebar, and defers scroll to rAF.
      const filtered = filterPlaygroundCatalog("button")
      expect(filtered.matchedSectionIds.has("sec-data")).toBe(false)
      navigateToPlaygroundTarget({
        targetId: "sec-data",
        filter: filtered,
        clearFilter,
        setActiveSection,
        closeMobileSidebar,
      })

      expect(clearFilter).toHaveBeenCalledTimes(1)
      expect(setActiveSection).toHaveBeenCalledWith("sec-data")
      expect(closeMobileSidebar).toHaveBeenCalledTimes(1)
      expect(scrollIntoView).not.toHaveBeenCalled()
      for (const cb of rafCallbacks) cb()
      expect(scrollIntoView).toHaveBeenCalledTimes(1)

      // Live Theme Island clears active filter without overriding activeSection.
      clearFilter.mockClear()
      setActiveSection.mockClear()
      closeMobileSidebar.mockClear()
      scrollIntoView.mockClear()
      rafCallbacks.length = 0

      navigateToPlaygroundTarget({
        targetId: "live-theme-island",
        filter: filtered,
        clearFilter,
        setActiveSection,
        closeMobileSidebar,
      })
      expect(clearFilter).toHaveBeenCalledTimes(1)
      expect(setActiveSection).not.toHaveBeenCalled()
      expect(closeMobileSidebar).toHaveBeenCalledTimes(1)
      for (const cb of rafCallbacks) cb()
      expect(scrollIntoView).toHaveBeenCalledTimes(1)

      // Navigating to #sec-framing while filtering a framing component clears the filter
      // because #sec-framing (FramingComposer) unmounts during search filtering.
      clearFilter.mockClear()
      setActiveSection.mockClear()
      closeMobileSidebar.mockClear()
      scrollIntoView.mockClear()
      rafCallbacks.length = 0

      navigateToPlaygroundTarget({
        targetId: "sec-framing",
        filter: filterPlaygroundCatalog("accordion"),
        clearFilter,
        setActiveSection,
        closeMobileSidebar,
      })
      expect(clearFilter).toHaveBeenCalledTimes(1)
      expect(setActiveSection).toHaveBeenCalledWith("sec-framing")
      expect(closeMobileSidebar).toHaveBeenCalledTimes(1)
      for (const cb of rafCallbacks) cb()
      expect(scrollIntoView).toHaveBeenCalledTimes(1)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("syncs RTL direction onto document.documentElement and restores previous dir cleanly (N-15)", () => {
    const attrs = new Map<string, string>()
    const root = {
      getAttribute: (name: string) => attrs.get(name) ?? null,
      setAttribute: (name: string, value: string) => {
        attrs.set(name, value)
      },
      removeAttribute: (name: string) => {
        attrs.delete(name)
      },
    }

    // Default LTR does not mutate <html>.
    const cleanupLtr = syncDocumentDirection("ltr", root)
    expect(attrs.has("dir")).toBe(false)
    cleanupLtr?.()
    expect(attrs.has("dir")).toBe(false)

    // Toggling to RTL sets dir="rtl", and cleanup removes it when previously unset.
    const cleanupRtl = syncDocumentDirection("rtl", root)
    expect(attrs.get("dir")).toBe("rtl")
    cleanupRtl?.()
    expect(attrs.has("dir")).toBe(false)

    // Preserves an existing dir="ltr" attribute on restore.
    attrs.set("dir", "ltr")
    const cleanupRestored = syncDocumentDirection("rtl", root)
    expect(attrs.get("dir")).toBe("rtl")
    cleanupRestored?.()
    expect(attrs.get("dir")).toBe("ltr")
  })
})
