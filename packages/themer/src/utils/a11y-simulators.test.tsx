// @vitest-environment happy-dom
// @vitest-environment-options { "settings": { "enableIframePageLoading": true, "handleDisabledFileLoadingAsSuccess": true } }
// Proves all 4 non-destructive OS A11y simulators (`reducedMotion`,
// `reducedTransparency`, `moreContrast`, `forcedColors`):
// - `data-themer-sim-*` namespace (ADR 0004) + lazy `<style data-themer-sim>`
//   mounted only while >= 1 simulator is active and removed when all are off.
// - `@scope (:root) to ([data-themer])` + `body > :not([data-themer])` variable
//   isolation protecting `[data-themer]` in both `default` and `active` modes.
// - Fluent 2 `--ui-stroke-transparent` -> WHCM text / `CanvasText` contract.
// - Workspace Preview canvas/portals, Live iframe, and Overlay/Push/Toolbar
//   scoping; zero `EditorStore` mutation; auto-reset on `close()` and unmount.
// - Zero extra `apply-theme` CSSOM walks or override sheet writes when toggling
//   `<style data-themer-sim>`.
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  A11Y_SIMULATOR_ATTRIBUTES,
  THEMER_SIM_ATTRIBUTE,
} from "../config/constants"
import {
  DEFAULT_CUSTOM_SHADOW_SCALE,
  defaultThemeState,
} from "../config/defaults"
import { Themer } from "../index"
import { useEditorStore } from "../stores/editor-store"
import { usePreferencesStore } from "../stores/preferences-store"
import { useThemerUIStore } from "../stores/themer-ui-store"
import { DEFAULT_A11Y_SIMULATORS } from "../types/guardrails"
import {
  THEMER_OVERRIDES_ATTRIBUTE,
  applyThemeToElement,
  removeThemeFromElement,
} from "./apply-theme"
import {
  buildA11ySimulatorCss,
  getA11ySimulatorAttributeProps,
  hasActiveA11ySimulators,
  syncA11ySimulatorsToDocument,
} from "./a11y-simulators"

vi.mock("../generated/themer-css", () => ({
  THEMER_CSS:
    "@scope ([data-themer]) to ([data-themer-host]) { .stand-in { color: red } }",
}))

;(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | null = null
let container: HTMLDivElement | null = null
let namespace = 0

async function mountThemer(props: React.ComponentProps<typeof Themer> = {}) {
  ;(
    window as unknown as {
      happyDOM: { setViewport(size: { width: number; height: number }): void }
    }
  ).happyDOM.setViewport({ width: 1440, height: 900 })
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
  await act(async () =>
    root?.render(
      <Themer
        storageNamespace={`a11y-sim-test-${++namespace}`}
        defaultPreset="clean"
        {...props}
      />
    )
  )
}

beforeEach(() => {
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  usePreferencesStore.setState(usePreferencesStore.getInitialState(), true)
  useThemerUIStore.setState(useThemerUIStore.getInitialState(), true)
  localStorage.clear()
  document.documentElement.className = ""
  document.documentElement.removeAttribute("style")
  for (const attr of document.documentElement.getAttributeNames()) {
    if (attr.startsWith("data-themer-sim-") || attr.startsWith("data-ui-")) {
      document.documentElement.removeAttribute(attr)
    }
  }
  for (const style of document.head.querySelectorAll(
    `style[${THEMER_SIM_ATTRIBUTE}]`
  )) {
    style.remove()
  }
})

afterEach(async () => {
  if (root) {
    await act(async () => root?.unmount())
    root = null
  }
  container?.remove()
  container = null
  document.body.innerHTML = ""
  removeThemeFromElement(document.documentElement)
  vi.restoreAllMocks()
})

describe("a11y-simulators CSS and DOM contract", () => {
  it("builds scoped document CSS isolating [data-themer] and mapping --ui-stroke-transparent under forced-colors", () => {
    const docCss = buildA11ySimulatorCss("document")

    // Host rules stop at [data-themer] and put var overrides on body > :not([data-themer]).
    expect(docCss).toContain("@scope (:root) to ([data-themer])")
    expect(docCss).toContain("body > :not([data-themer])")
    // Workspace Preview rules stop at [data-themer-surface].
    expect(docCss).toContain(
      "@scope ([data-themer-preview-canvas], [data-themer-preview-portals]) to ([data-themer-surface])"
    )
    // All 4 ADR 0004 attributes present, zero legacy unowned data-sim-*.
    for (const attr of Object.values(A11Y_SIMULATOR_ATTRIBUTES)) {
      expect(docCss).toContain(attr)
    }
    expect(docCss).not.toMatch(/data-sim-/)
    // Fluent 2 forced-colors transparent stroke contract uses canonical --ui-stroke-transparent.
    expect(docCss).toContain("--ui-stroke-transparent")
    expect(docCss).toContain("CanvasText")
    expect(docCss).not.toContain("--color-transparent-stroke")

    const frameCss = buildA11ySimulatorCss("frame")
    expect(frameCss).toContain("data-themer-sim-forced-colors")
    expect(frameCss).toContain("--ui-stroke-transparent")
    expect(frameCss).not.toContain("body > :not([data-themer])")

    // More Contrast must be non-cyclic (reads --ui-border-width-base, never self-referencing --border-width)
    // and bind `color: var(--foreground)` so inherited Host text updates alongside custom properties.
    for (const css of [docCss, frameCss]) {
      expect(css).not.toMatch(/--border-width:\s*max\([^)]*var\(--border-width/)
      expect(css).toContain(
        "--border-width: max(1px, var(--ui-border-width-base, 1px));"
      )
      expect(css).toContain("color: var(--foreground);")
      expect(css).not.toContain('data-frame-part="section-break"')
      expect(css).not.toContain("data-section-break")
      expect(css).toContain('[data-section-tone="inverted"]')
      expect(css).toContain('[data-cell][data-pattern="hatched"]')
      expect(css).toContain('[data-cell][data-pattern="dotted"]')
      expect(css).toContain("outline: 3px solid var(--foreground) !important;")
    }
  })

  it("mounts <style data-themer-sim> lazily only when active and removes it when all 4 are off", () => {
    expect(hasActiveA11ySimulators(DEFAULT_A11Y_SIMULATORS)).toBe(false)
    expect(getA11ySimulatorAttributeProps(DEFAULT_A11Y_SIMULATORS)).toEqual({
      "data-themer-sim-reduced-motion": undefined,
      "data-themer-sim-reduced-transparency": undefined,
      "data-themer-sim-contrast-more": undefined,
      "data-themer-sim-forced-colors": undefined,
    })

    syncA11ySimulatorsToDocument(
      document,
      DEFAULT_A11Y_SIMULATORS,
      "document",
      true
    )
    expect(
      document.head.querySelector(`style[${THEMER_SIM_ATTRIBUTE}]`)
    ).toBeNull()

    const active = {
      ...DEFAULT_A11Y_SIMULATORS,
      reducedMotion: true,
      forcedColors: true,
    }
    syncA11ySimulatorsToDocument(document, active, "document", true)
    expect(
      document.head.querySelector(`style[${THEMER_SIM_ATTRIBUTE}]`)
    ).not.toBeNull()
    expect(
      document.documentElement.hasAttribute("data-themer-sim-reduced-motion")
    ).toBe(true)
    expect(
      document.documentElement.hasAttribute("data-themer-sim-forced-colors")
    ).toBe(true)
    expect(
      document.documentElement.hasAttribute("data-themer-sim-contrast-more")
    ).toBe(false)

    // Turning all off removes both attributes and <style data-themer-sim>.
    syncA11ySimulatorsToDocument(
      document,
      DEFAULT_A11Y_SIMULATORS,
      "document",
      true
    )
    expect(
      document.head.querySelector(`style[${THEMER_SIM_ATTRIBUTE}]`)
    ).toBeNull()
    expect(
      document.documentElement.hasAttribute("data-themer-sim-reduced-motion")
    ).toBe(false)
    expect(
      document.documentElement.hasAttribute("data-themer-sim-forced-colors")
    ).toBe(false)
  })

  it("triggers ZERO extra CSSOM walks or override sheet writes when toggling <style data-themer-sim>", () => {
    const shadowedTheme = {
      ...defaultThemeState,
      finish: {
        ...defaultThemeState.finish,
        shadows: {
          ...DEFAULT_CUSTOM_SHADOW_SCALE,
          offsetX: "3px",
          light: { ...DEFAULT_CUSTOM_SHADOW_SCALE.light, opacity: "0.3" },
        },
      },
    }
    applyThemeToElement(shadowedTheme, document.documentElement)
    const overrideStyle = document.head.querySelector<HTMLStyleElement>(
      `style[${THEMER_OVERRIDES_ATTRIBUTE}]`
    )
    expect(overrideStyle).not.toBeNull()

    const arrayFromSpy = vi.spyOn(Array, "from")
    const textSpy = vi.spyOn(overrideStyle!, "textContent", "set")

    // Toggle simulator ON, then perform a Theme apply -> 0 CSSOM walks, 0 override writes!
    syncA11ySimulatorsToDocument(
      document,
      { ...DEFAULT_A11Y_SIMULATORS, forcedColors: true },
      "document",
      true
    )
    applyThemeToElement(
      {
        ...shadowedTheme,
        color: {
          ...shadowedTheme.color,
          light: {
            ...shadowedTheme.color.light,
            primary: "oklch(0.4 0.1 240)",
          },
        },
      },
      document.documentElement
    )

    // Toggle simulator OFF, then perform another Theme apply -> still 0 CSSOM walks / override writes!
    syncA11ySimulatorsToDocument(
      document,
      DEFAULT_A11Y_SIMULATORS,
      "document",
      true
    )
    applyThemeToElement(
      {
        ...shadowedTheme,
        color: {
          ...shadowedTheme.color,
          light: {
            ...shadowedTheme.color.light,
            primary: "oklch(0.45 0.1 240)",
          },
        },
      },
      document.documentElement
    )

    const styleSheetWalks = arrayFromSpy.mock.calls.filter(
      ([arg]) => arg === document.styleSheets
    )
    expect(styleSheetWalks).toHaveLength(0)
    expect(textSpy).not.toHaveBeenCalled()
  })
})

describe("<Themer> OS A11y simulator scoping & lifecycle", () => {
  it.each(["default", "active"] as const)(
    "applies simulators on Overlay host page without mutating EditorStore or [data-themer] (themerTheme=%s) and auto-resets on close",
    async (themerTheme) => {
      await mountThemer({ layout: "overlay", themerTheme })
      await act(async () => useThemerUIStore.getState().open())

      const editorBefore = useEditorStore.getState().themeState
      const historyBefore = useEditorStore.getState().history.length

      await act(async () => {
        useThemerUIStore.getState().setA11ySimulator("reducedMotion", true)
        useThemerUIStore
          .getState()
          .setA11ySimulator("reducedTransparency", true)
        useThemerUIStore.getState().setA11ySimulator("moreContrast", true)
        useThemerUIStore.getState().setA11ySimulator("forcedColors", true)
      })

      // EditorStore is completely untouched (non-destructive).
      expect(useEditorStore.getState().themeState).toBe(editorBefore)
      expect(useEditorStore.getState().history).toHaveLength(historyBefore)

      // Host <html> receives all 4 data-themer-sim-* attributes and <style data-themer-sim>.
      expect(
        document.head.querySelector(`style[${THEMER_SIM_ATTRIBUTE}]`)
      ).not.toBeNull()
      for (const attr of Object.values(A11Y_SIMULATOR_ATTRIBUTES)) {
        expect(document.documentElement.hasAttribute(attr)).toBe(true)
      }

      // [data-themer] root carries zero data-themer-sim-* attributes and keeps its themerTheme.
      const themerRoot = document.querySelector("[data-themer]")!
      expect(themerRoot.getAttribute("data-themer-theme")).toBe(themerTheme)
      for (const attr of Object.values(A11Y_SIMULATOR_ATTRIBUTES)) {
        expect(themerRoot.hasAttribute(attr)).toBe(false)
      }

      // Closing the Themer resets all 4 flags, strips attributes, and removes <style data-themer-sim>.
      await act(async () => useThemerUIStore.getState().close())
      expect(useThemerUIStore.getState().a11ySimulators).toEqual(
        DEFAULT_A11Y_SIMULATORS
      )
      expect(
        document.head.querySelector(`style[${THEMER_SIM_ATTRIBUTE}]`)
      ).toBeNull()
      for (const attr of Object.values(A11Y_SIMULATOR_ATTRIBUTES)) {
        expect(document.documentElement.hasAttribute(attr)).toBe(false)
      }
    }
  )

  it("targets [data-themer-preview-canvas] and [data-themer-preview-portals] in Workspace without touching <html> or [data-themer-portals], and cleans up on unmount", async () => {
    await mountThemer({ layout: "workspace" })
    await act(async () => {
      usePreferencesStore.getState().setPreviewTab("colors")
      useThemerUIStore.getState().open()
      useThemerUIStore.getState().setA11ySimulator("forcedColors", true)
    })

    const previewCanvas = document.querySelector(
      "[data-themer-preview-canvas]"
    )!
    const previewPortals = document.querySelector(
      "[data-themer-preview-portals]"
    )!
    const themerPortals = document.querySelector("[data-themer-portals]")!

    expect(previewCanvas.hasAttribute("data-themer-sim-forced-colors")).toBe(
      true
    )
    expect(previewPortals.hasAttribute("data-themer-sim-forced-colors")).toBe(
      true
    )
    expect(themerPortals.hasAttribute("data-themer-sim-forced-colors")).toBe(
      false
    )
    expect(
      document.documentElement.hasAttribute("data-themer-sim-forced-colors")
    ).toBe(false)
    expect(
      document.head.querySelector(`style[${THEMER_SIM_ATTRIBUTE}]`)
    ).not.toBeNull()

    // Unmounting <Themer> resets simulator flags and removes <style data-themer-sim>.
    await act(async () => root?.unmount())
    root = null
    expect(useThemerUIStore.getState().a11ySimulators).toEqual(
      DEFAULT_A11Y_SIMULATORS
    )
    expect(
      document.head.querySelector(`style[${THEMER_SIM_ATTRIBUTE}]`)
    ).toBeNull()
  })

  it("syncs OS A11y simulators into the Live preview iframe document and cleans them up on reset", async () => {
    const fetchSettings = (
      window as unknown as {
        happyDOM: {
          settings: {
            fetch: {
              interceptor: {
                beforeAsyncRequest: (context: {
                  window: { Response: typeof Response }
                }) => Promise<Response>
              } | null
            }
          }
        }
      }
    ).happyDOM.settings.fetch
    const previousInterceptor = fetchSettings.interceptor
    fetchSettings.interceptor = {
      beforeAsyncRequest: async ({ window: requester }) =>
        new requester.Response("<!doctype html><html><body></body></html>", {
          headers: { "content-type": "text/html" },
        }),
    }

    try {
      await mountThemer({ layout: "workspace" })
      await act(async () => {
        usePreferencesStore.getState().setPreviewTab("live")
        useThemerUIStore.getState().open()
      })

      const iframe = await vi.waitFor(() => {
        const found = document.querySelector("iframe")
        if (!found?.contentDocument?.documentElement) {
          throw new Error("no live frame")
        }
        return found
      })
      await act(async () => iframe.dispatchEvent(new Event("load")))
      const frameDoc = iframe.contentDocument!

      // Default all-off: zero simulator sheet or attributes in Live iframe.
      expect(
        frameDoc.head.querySelector(`style[${THEMER_SIM_ATTRIBUTE}]`)
      ).toBeNull()

      await act(async () => {
        useThemerUIStore.getState().setA11ySimulator("moreContrast", true)
        useThemerUIStore.getState().setA11ySimulator("reducedMotion", true)
      })
      expect(
        frameDoc.head.querySelector(`style[${THEMER_SIM_ATTRIBUTE}]`)
      ).not.toBeNull()
      expect(
        frameDoc.documentElement.hasAttribute("data-themer-sim-contrast-more")
      ).toBe(true)
      expect(
        frameDoc.documentElement.hasAttribute("data-themer-sim-reduced-motion")
      ).toBe(true)

      await act(async () => useThemerUIStore.getState().resetA11ySimulators())
      expect(
        frameDoc.head.querySelector(`style[${THEMER_SIM_ATTRIBUTE}]`)
      ).toBeNull()
      expect(
        frameDoc.documentElement.hasAttribute("data-themer-sim-contrast-more")
      ).toBe(false)
      expect(
        frameDoc.documentElement.hasAttribute("data-themer-sim-reduced-motion")
      ).toBe(false)
    } finally {
      fetchSettings.interceptor = previousInterceptor
    }
  })
})
