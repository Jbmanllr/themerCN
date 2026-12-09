import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { cleanHtmlAttributes } from "@/lib/brand/clean"
import {
  CSS_CASCADE_LAYERS,
  DESIGN_AXIS_CATALOG,
  DESIGN_LAYERS,
  OBSERVED_THEME_ATTRIBUTES,
  SCOPE_CASCADE_COMPONENTS,
  THEME_DOMAINS,
  TIER2_FAMILY_PREFIXES,
  TIER3_COMPONENT_PREFIXES,
  getLiveDocumentThemeSnapshot,
  openMountedThemer,
  parseFramingTuple,
  subscribeLiveDocumentTheme,
  useLiveDocumentTheme,
} from "@/lib/live-theme-attrs"

function ThemeProbe() {
  const theme = useLiveDocumentTheme()
  return createElement("div", {
    "data-mode-readout": theme.colorMode,
    "data-finish-readout": theme.finish,
    "data-shell-readout": theme.shell,
    "data-framing-readout": `${theme.framingTuple.envelope}/${theme.framingTuple.header}/${theme.framingTuple.footer}`,
    "data-families-count": String(theme.families.length),
  })
}

describe("live-theme-attrs", () => {
  it("parses canonical 3-token framing tuples regardless of token order and falls back safely", () => {
    expect(parseFramingTuple("e-unified h-integrated f-integrated")).toEqual({
      envelope: "unified",
      header: "integrated",
      footer: "integrated",
    })
    expect(parseFramingTuple("  f-sleeve   e-split  h-integrated ")).toEqual({
      envelope: "split",
      header: "integrated",
      footer: "sleeve",
    })
    expect(parseFramingTuple("e-nested h-integrated f-nested")).toEqual({
      envelope: "nested",
      header: "integrated",
      footer: "nested",
    })
    // Empty, partial, or malformed strings fall back to Clean defaults without throwing.
    expect(parseFramingTuple("")).toEqual({
      envelope: "unified",
      header: "integrated",
      footer: "integrated",
    })
    expect(parseFramingTuple("e-open invalid-token")).toEqual({
      envelope: "open",
      header: "integrated",
      footer: "integrated",
    })
  })

  it("returns Clean defaults on SSR via useLiveDocumentTheme and getLiveDocumentThemeSnapshot", () => {
    const snapA = getLiveDocumentThemeSnapshot()
    const snapB = getLiveDocumentThemeSnapshot()
    expect(snapA).toBe(snapB)
    expect(snapA.colorMode).toBe("light")
    expect(snapA.shell).toBe("auto")
    expect(snapA.families).toEqual([])
    expect(snapA.finish).toBe(cleanHtmlAttributes["data-ui-finish"])
    expect(snapA.framing).toBe(cleanHtmlAttributes["data-ui-framing"])
    expect(snapA.controlShape).toBe(
      cleanHtmlAttributes["data-ui-control-shape"]
    )
    expect(snapA.cornerShape).toBe(cleanHtmlAttributes["data-ui-corner-shape"])
    expect(snapA.material).toBe(cleanHtmlAttributes["data-ui-material"])
    expect(snapA.contour).toBe(cleanHtmlAttributes["data-ui-contour"])
    expect(snapA.bevel).toBe(cleanHtmlAttributes["data-ui-bevel"])
    expect(snapA.fieldFill).toBe(cleanHtmlAttributes["data-ui-field-fill"])
    expect(snapA.density).toBe(cleanHtmlAttributes["data-ui-density"])
    expect(snapA.contrast).toBe(cleanHtmlAttributes["data-ui-contrast"])
    expect(snapA.motion).toBe(cleanHtmlAttributes["data-ui-motion"])
    expect(snapA.stateResponse).toBe(
      cleanHtmlAttributes["data-ui-state-response"]
    )
    expect(snapA.focus).toBe(cleanHtmlAttributes["data-ui-focus"])
    expect(snapA.borderStyle).toBe(cleanHtmlAttributes["data-ui-border-style"])
    expect(snapA.regionPolarity).toBe("matched")
    expect(snapA.tracking).toBe(cleanHtmlAttributes["data-ui-tracking"])
    expect(snapA.typeScale).toBe(cleanHtmlAttributes["data-ui-type-scale"])

    const ssrHtml = renderToStaticMarkup(createElement(ThemeProbe))
    expect(ssrHtml).toContain('data-mode-readout="light"')
    expect(ssrHtml).toContain('data-finish-readout="hairline"')
    expect(ssrHtml).toContain('data-shell-readout="auto"')
    expect(ssrHtml).toContain(
      'data-framing-readout="unified/integrated/integrated"'
    )
    expect(ssrHtml).toContain('data-families-count="0"')
  })

  it("shares one ref-counted MutationObserver, caches snapshot references by signature, and disconnects cleanly", () => {
    const attrs = new Map<string, string>(Object.entries(cleanHtmlAttributes))
    let observeCount = 0
    let disconnectCount = 0
    let observedFilter: string[] | undefined
    const observerCallbacks: Array<() => void> = []

    class FakeMutationObserver {
      constructor(cb: () => void) {
        observerCallbacks.push(cb)
      }
      observe(_target: unknown, opts?: { attributeFilter?: string[] }) {
        observeCount += 1
        observedFilter = opts?.attributeFilter
      }
      disconnect() {
        disconnectCount += 1
      }
    }

    const fakeRoot = {
      getAttribute: (name: string) => attrs.get(name) ?? null,
      classList: {
        contains: (token: string) =>
          (attrs.get("class") ?? "").split(/\s+/).includes(token),
      },
    }

    vi.stubGlobal("document", { documentElement: fakeRoot })
    vi.stubGlobal("MutationObserver", FakeMutationObserver)

    try {
      const first = getLiveDocumentThemeSnapshot()
      const second = getLiveDocumentThemeSnapshot()
      expect(first).toBe(second)

      const listenerA = vi.fn()
      const listenerB = vi.fn()
      const unsubA = subscribeLiveDocumentTheme(listenerA)
      const unsubB = subscribeLiveDocumentTheme(listenerB)

      expect(observeCount).toBe(1)
      expect(observedFilter).toEqual([...OBSERVED_THEME_ATTRIBUTES])
      expect(OBSERVED_THEME_ATTRIBUTES).toHaveLength(20)

      const triggerMutation = () => {
        for (const cb of observerCallbacks) cb()
      }

      // Unchanged attributes do not notify listeners or break reference equality.
      triggerMutation()
      expect(listenerA).toHaveBeenCalledTimes(0)
      expect(getLiveDocumentThemeSnapshot()).toBe(first)

      // Mutating dark class, finish, framing, shell, and families updates snapshot and notifies once.
      attrs.set("class", "font-inter dark")
      attrs.set("data-ui-finish", "glazed")
      attrs.set("data-ui-framing", "e-split h-integrated f-sleeve")
      attrs.set("data-ui-shell", "floating")
      attrs.set("data-ui-families", "cards-framing-nested overlays-material")
      triggerMutation()

      expect(listenerA).toHaveBeenCalledTimes(1)
      expect(listenerB).toHaveBeenCalledTimes(1)

      const updated = getLiveDocumentThemeSnapshot()
      expect(updated).not.toBe(first)
      expect(getLiveDocumentThemeSnapshot()).toBe(updated)
      expect(updated.colorMode).toBe("dark")
      expect(updated.finish).toBe("glazed")
      expect(updated.shell).toBe("floating")
      expect(updated.framingTuple).toEqual({
        envelope: "split",
        header: "integrated",
        footer: "sleeve",
      })
      expect(updated.families).toEqual([
        "cards-framing-nested",
        "overlays-material",
      ])

      // Late subscriber arriving between DOM mutation and MutationObserver microtask must not suppress notifications.
      attrs.set("data-ui-density", "comfortable")
      expect(getLiveDocumentThemeSnapshot().density).toBe("comfortable")
      const listenerC = vi.fn()
      const unsubC = subscribeLiveDocumentTheme(listenerC)
      triggerMutation()
      expect(listenerA).toHaveBeenCalledTimes(2)
      expect(listenerB).toHaveBeenCalledTimes(2)
      expect(listenerC).toHaveBeenCalledTimes(1)

      unsubA()
      expect(disconnectCount).toBe(0)
      unsubB()
      expect(disconnectCount).toBe(0)
      unsubC()
      expect(disconnectCount).toBe(1)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("opens the mounted Themer via external [data-themer-trigger] or falls back to Ctrl+Shift+E on window", () => {
    // SSR no-op
    expect(openMountedThemer()).toBe(false)

    // Prefers [data-themer-trigger] outside [data-themer-ui]
    const innerClick = vi.fn()
    const outerClick = vi.fn()
    const dispatchEvent = vi.fn()
    vi.stubGlobal("document", {
      querySelectorAll: () => [
        {
          closest: (selector: string) =>
            selector === "[data-themer-ui]" ? {} : null,
          click: innerClick,
        },
        {
          closest: () => null,
          click: outerClick,
        },
      ],
    })
    vi.stubGlobal("window", { dispatchEvent })

    try {
      expect(openMountedThemer()).toBe(true)
      expect(innerClick).not.toHaveBeenCalled()
      expect(outerClick).toHaveBeenCalledTimes(1)
      expect(dispatchEvent).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }

    // Falls back to Ctrl+Shift+E keydown event on window when no external trigger exists
    const dispatched: Array<Record<string, unknown>> = []
    class FakeKeyboardEvent {
      readonly type: string
      readonly key: string
      readonly code: string
      readonly ctrlKey: boolean
      readonly shiftKey: boolean
      constructor(type: string, init: Record<string, unknown>) {
        this.type = type
        this.key = String(init.key ?? "")
        this.code = String(init.code ?? "")
        this.ctrlKey = Boolean(init.ctrlKey)
        this.shiftKey = Boolean(init.shiftKey)
      }
    }
    vi.stubGlobal("document", { querySelectorAll: () => [] })
    vi.stubGlobal("KeyboardEvent", FakeKeyboardEvent)
    vi.stubGlobal("window", {
      dispatchEvent: (event: Record<string, unknown>) => {
        dispatched.push(event)
        return true
      },
    })

    try {
      expect(openMountedThemer()).toBe(true)
      expect(dispatched).toHaveLength(1)
      expect(dispatched[0]).toMatchObject({
        type: "keydown",
        key: "e",
        code: "KeyE",
        ctrlKey: true,
        shiftKey: true,
      })
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("exports complete architecture catalogs with zero runtime themercn imports", () => {
    expect(THEME_DOMAINS.map((domain) => domain.id)).toEqual([
      "color",
      "typography",
      "framing",
      "finish",
      "interaction",
    ])
    expect(DESIGN_LAYERS).toHaveLength(3)
    expect(DESIGN_AXIS_CATALOG.length).toBeGreaterThanOrEqual(18)

    // 7 named CSS @layer bands + Unlayered Author CSS = 8 cascade bands in priority order
    expect(CSS_CASCADE_LAYERS.map((band) => band.id)).toEqual([
      "theme",
      "base",
      "components",
      "utilities",
      "themer-shadow-base",
      "themer-bridge",
      "themer-shadow-variants",
      "unlayered",
    ])

    // 10 Tier 2 plural Family prefixes and 17 curated Tier 3 singular Component prefixes
    expect(TIER2_FAMILY_PREFIXES).toHaveLength(10)
    expect(TIER3_COMPONENT_PREFIXES).toHaveLength(17)
    expect(SCOPE_CASCADE_COMPONENTS.map((comp) => comp.id)).toEqual([
      "card",
      "section",
      "button",
      "badge",
      "input",
      "alert",
      "dialog",
    ])

    const source = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), "live-theme-attrs.ts"),
      "utf8"
    )
    expect(source).not.toMatch(/from\s+["']themercn/)
    expect(source).not.toMatch(/import\(\s*["']themercn/)
  })
})
