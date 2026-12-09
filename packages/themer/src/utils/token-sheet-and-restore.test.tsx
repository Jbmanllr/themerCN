// @vitest-environment happy-dom
// @vitest-environment-options { "settings": { "handleDisabledFileLoadingAsSuccess": true } }
// TDD contract test for Ticket #265 (Lockstep B):
// - Managed dual-mode `<style data-themer-tokens>` with (0,2,0) blocks,
//   opposing-mode `initial` resets, island-only `color-scheme`, neutral
//   `letter-spacing` omission, and zero inline `html.style` Theme writes.
// - Unified transient `previewThemeState` rendering through `startThemedDocument`.
// - Root token-revision seam (`subscribeRootTokenUpdates` / `getRootTokenRevision`)
//   wired into `useRootComputedStyle` with `<html> observers === 1`.
// - Cross-mode shadow-color parse memoization.
// - Schema-agnostic `resolvedRestore` (`{ common, light, dark, attrs, fonts }`),
//   `data-ui-shell` + canonically sorted `data-ui-families` (`<= 19 / 20` attrs),
//   and simplified `generateThemeScript` (zero embedded font-name lists).
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { createStore } from "zustand/vanilla"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  DEFAULT_CUSTOM_SHADOW_SCALE,
  defaultThemeState,
} from "../config/defaults"
import {
  EDITOR_STATE_VERSION,
  HEAD_FONT_LINK_ATTRIBUTE,
  RESTORE_STYLE_ID,
  THEMER_TOKENS_ATTRIBUTE,
  getStorageKeys,
} from "../config/constants"
import { useRootComputedStyle } from "../hooks/html-attribute-observer"
import type { CustomShadowScale, ThemeState } from "../types"
import { KNOWN_DATA_UI_ATTRIBUTES } from "../types/design-axes"
import {
  applyThemeToElement,
  getRootTokenRevision,
  removeThemeFromElement,
  startThemedDocument,
  subscribeRootTokenUpdates,
} from "./apply-theme"
import * as colorConverter from "./color-converter"
import { buildResolvedRestore, computeThemeAttributes } from "./derive-surface"
import { getModeShadowMap } from "./shadows"
import { generateThemeScript } from "./theme-script"

;(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

const roots: Root[] = []
const cleanups: (() => void)[] = []

beforeEach(() => {
  localStorage.clear()
  document.head.innerHTML = ""
  document.body.innerHTML = ""
  document.documentElement.className = ""
  document.documentElement.removeAttribute("style")
  for (const attr of document.documentElement.getAttributeNames()) {
    if (attr.startsWith("data-ui-")) {
      document.documentElement.removeAttribute(attr)
    }
  }
})

afterEach(async () => {
  for (const root of roots.splice(0)) await act(async () => root.unmount())
  for (const cleanup of cleanups.splice(0)) cleanup()
  document.head.innerHTML = ""
  document.body.innerHTML = ""
  vi.restoreAllMocks()
})

describe("Managed <style data-themer-tokens> & live [data-ui-mode] islands (#265)", () => {
  it("writes zero inline properties on <html>, emits (0,2,0) blocks with opposing-mode initial resets, scopes color-scheme to [data-ui-mode], and omits neutral letter-spacing", () => {
    const themed: ThemeState = {
      ...defaultThemeState,
      color: {
        ...defaultThemeState.color,
        light: {
          ...defaultThemeState.color.light,
          primary: "oklch(0.85 0.17 85)", // yellow ink -> triggers light-only --ui-link-color
        },
        dark: {
          ...defaultThemeState.color.dark,
          primary: "#60a5fa",
        },
      },
      familyOverrides: {
        cards: {
          bg: { dark: "#111214" }, // dark-only override
        },
      },
    }

    applyThemeToElement(themed, document.documentElement)

    // Zero inline Theme property writes on <html>.
    expect(document.documentElement.getAttribute("style")).toBeNull()

    const tokenSheet = document.head.querySelector(
      `style[${THEMER_TOKENS_ATTRIBUTE}]`
    )
    expect(tokenSheet).not.toBeNull()
    const css = tokenSheet?.textContent ?? ""

    // Three (0,2,0) blocks + island-only color-scheme (never on :root:root / .dark.dark).
    expect(css).toContain(":root:root {")
    expect(css).toContain(
      ':root:root, [data-ui-mode="light"][data-ui-mode="light"] {'
    )
    expect(css).toContain(
      '.dark.dark, [data-ui-mode="dark"][data-ui-mode="dark"] {'
    )
    expect(css).toContain('[data-ui-mode="light"] { color-scheme: light; }')
    expect(css).toContain('[data-ui-mode="dark"] { color-scheme: dark; }')
    expect(css).not.toMatch(/:root:root\s*\{[^}]*color-scheme:/)
    expect(css).not.toMatch(/\.dark\.dark[^{]*\{[^}]*color-scheme:/)

    // Neutral default letter-spacing ("0em") is omitted as bare CSS property.
    expect(css).not.toMatch(/^\s*letter-spacing:\s*0em;/m)

    // Opposing-mode `initial` resets prevent leakage across live theme islands.
    const lightBlock = css.slice(
      css.indexOf(':root:root, [data-ui-mode="light"][data-ui-mode="light"] {'),
      css.indexOf('.dark.dark, [data-ui-mode="dark"][data-ui-mode="dark"] {')
    )
    const darkBlock = css.slice(
      css.indexOf('.dark.dark, [data-ui-mode="dark"][data-ui-mode="dark"] {')
    )
    expect(lightBlock).toContain("--ui-link-color: var(--foreground);")
    expect(darkBlock).toContain("--ui-link-color: initial;")
    expect(lightBlock).toContain("--cards-bg: initial;")
    expect(darkBlock).toContain("--cards-bg: #111214;")

    // Non-neutral letter-spacing IS emitted on :root:root.
    applyThemeToElement(
      {
        ...themed,
        typography: { ...themed.typography, letterSpacing: "0.04em" },
      },
      document.documentElement
    )
    expect(tokenSheet?.textContent).toMatch(/^\s*letter-spacing:\s*0\.04em;/m)

    // Removing the theme removes <style data-themer-tokens>.
    removeThemeFromElement(document.documentElement)
    expect(
      document.head.querySelector(`style[${THEMER_TOKENS_ATTRIBUTE}]`)
    ).toBeNull()
  })

  it("renders previewThemeState live through startThemedDocument with zero extra subscriptions and skips token-sheet writes on mode toggle", () => {
    const initial: ThemeState = {
      ...defaultThemeState,
      color: {
        ...defaultThemeState.color,
        light: { ...defaultThemeState.color.light, primary: "#111111" },
        dark: { ...defaultThemeState.color.dark, primary: "#eeeeee" },
      },
    }
    const preview: ThemeState = {
      ...initial,
      color: {
        ...initial.color,
        light: { ...initial.color.light, primary: "#ff0055" },
      },
    }
    const store = createStore<{
      themeState: ThemeState
      previewThemeState: ThemeState | null
    }>(() => ({ themeState: initial, previewThemeState: null }))

    cleanups.push(startThemedDocument(document, store))
    const sheet = document.head.querySelector(
      `style[${THEMER_TOKENS_ATTRIBUTE}]`
    )!
    expect(sheet.textContent).toContain("--primary: #111111;")

    // Mode toggle produces identical dual-mode token CSS -> 0 token-sheet writes, 0 revision bumps.
    const revBeforeToggle = getRootTokenRevision(document)
    store.setState({ themeState: { ...initial, currentMode: "dark" } })
    expect(getRootTokenRevision(document)).toBe(revBeforeToggle)

    // Setting previewThemeState immediately previews live on the managed token sheet.
    store.setState({ previewThemeState: preview })
    expect(sheet.textContent).toContain("--primary: #ff0055;")
    expect(getRootTokenRevision(document)).toBe(revBeforeToggle + 1)

    // Clearing previewThemeState restores committed themeState.
    store.setState({ previewThemeState: null })
    expect(sheet.textContent).toContain("--primary: #111111;")
  })

  it("emits equal mode-bound tokens and var()-bearing derived surfaces on BOTH mode blocks (S2-F03), rejects unsafe CSS before diffing (Neon P1#3), and avoids clobbering Host extra colors on untouched modes (S2-F04)", () => {
    const themed: ThemeState = {
      ...defaultThemeState,
      color: {
        ...defaultThemeState.color,
        light: {
          ...defaultThemeState.color.light,
          primary: "#ff0000", // equal in both modes -> must appear in BOTH light and dark blocks
          secondary: "url(https://evil.example/x.png)", // unsafe -> dropped BEFORE diffing -> light gets initial!
          accent: "rgb(1, 2", // unbalanced paren -> dropped
          "light-only-extra": "#22c55e", // Host extra color set in light only
        },
        dark: {
          ...defaultThemeState.color.dark,
          primary: "#ff0000",
          secondary: "#334155",
          "dark-only-extra": "#f97316", // Host extra color set in dark only
        },
      },
    }

    applyThemeToElement(themed, document.documentElement)
    const css =
      document.head.querySelector(`style[${THEMER_TOKENS_ATTRIBUTE}]`)
        ?.textContent ?? ""

    const commonEnd = css.indexOf(
      ':root:root, [data-ui-mode="light"][data-ui-mode="light"] {'
    )
    const darkStart = css.indexOf(
      '.dark.dark, [data-ui-mode="dark"][data-ui-mode="dark"] {'
    )
    const commonBlock = css.slice(0, commonEnd)
    const lightBlock = css.slice(commonEnd, darkStart)
    const darkEnd = css.indexOf("\n}", darkStart) + 2
    const darkBlock = css.slice(darkStart, darkEnd)

    // S2-F03 / S5-F02: Equal raw colors & var()-bearing derived surfaces appear in BOTH light and dark blocks.
    expect(commonBlock).not.toContain("--primary:")
    expect(lightBlock).toContain("--primary: #ff0000;")
    expect(darkBlock).toContain("--primary: #ff0000;")
    expect(commonBlock).not.toContain("--surface-hairline:")
    expect(lightBlock).toContain("--surface-hairline:")
    expect(darkBlock).toContain("--surface-hairline:")
    expect(commonBlock).not.toContain("--ui-state-hover:")
    expect(lightBlock).toContain("--ui-state-hover:")
    expect(darkBlock).toContain("--ui-state-hover:")

    // Neon P1#3: Unsafe light values are dropped BEFORE computing opposing-mode initial resets.
    expect(css).not.toContain("url(")
    expect(css).not.toContain("rgb(1, 2")
    expect(lightBlock).toContain("--secondary: initial;")
    expect(darkBlock).toContain("--secondary: #334155;")

    // S2-F04: Single-mode Host extra color edits never clobber the untouched mode's root with `initial`.
    expect(css).toContain(
      ':root:not(.dark), [data-ui-mode="light"][data-ui-mode="light"] {\n  --light-only-extra: #22c55e;\n}'
    )
    expect(darkBlock).not.toContain("--light-only-extra: initial;")
    expect(css).toContain(
      ':where([data-ui-mode="dark"]) {\n  --light-only-extra: initial;\n}'
    )

    expect(darkBlock).toContain("--dark-only-extra: #f97316;")
    expect(lightBlock).not.toContain("--dark-only-extra: initial;")
    expect(css).toContain(
      ':where([data-ui-mode="light"]) {\n  --dark-only-extra: initial;\n}'
    )
  })
})

describe("Root token-revision seam wired into useRootComputedStyle (#265)", () => {
  it("notifies useRootComputedStyle when managed token sheet updates while keeping <html> MutationObservers at 1", async () => {
    const observeSpy = vi.spyOn(MutationObserver.prototype, "observe")
    const observed: string[] = []

    function Reader() {
      const val = useRootComputedStyle({
        select: (computed) => computed.getPropertyValue("--primary").trim(),
        fallback: "",
      })
      observed.push(val)
      return <div data-testid="reader">{val}</div>
    }

    const store = createStore<{
      themeState: ThemeState
      previewThemeState: ThemeState | null
    }>(() => ({
      themeState: {
        ...defaultThemeState,
        color: {
          ...defaultThemeState.color,
          light: { ...defaultThemeState.color.light, primary: "#123456" },
        },
      },
      previewThemeState: null,
    }))

    cleanups.push(startThemedDocument(document, store))

    const container = document.createElement("div")
    document.body.append(container)
    const root = createRoot(container)
    roots.push(root)
    await act(async () => root.render(<Reader />))
    expect(container.textContent).toBe("#123456")

    // Only 1 MutationObserver on <html>.
    const htmlObservers = observeSpy.mock.calls.filter(
      ([target]) => target === document.documentElement
    )
    expect(htmlObservers).toHaveLength(1)

    // Subscriber hook tracks token-sheet updates cleanly.
    const listener = vi.fn()
    const unsub = subscribeRootTokenUpdates(document, listener)
    await act(async () => {
      store.setState({
        themeState: {
          ...store.getState().themeState,
          color: {
            ...store.getState().themeState.color,
            light: {
              ...store.getState().themeState.color.light,
              primary: "#654321",
            },
          },
        },
      })
    })
    unsub()

    expect(listener).toHaveBeenCalledTimes(1)
    expect(container.textContent).toBe("#654321")
  })
})

describe("Cross-mode shadow-color memoization (#265)", () => {
  it("parses a shared light/dark shadow colour at most once across both modes", () => {
    const spy = vi.spyOn(colorConverter, "colorToHslChannels")
    const uniqueColor = "oklch(0.31 0.09 247)"
    const scale: CustomShadowScale = {
      ...DEFAULT_CUSTOM_SHADOW_SCALE,
      light: { color: uniqueColor, opacity: "0.10" },
      dark: { color: uniqueColor, opacity: "0.45" },
    }
    getModeShadowMap(scale, "light")
    getModeShadowMap(scale, "dark")
    expect(spy).toHaveBeenCalledTimes(1)
  })
})

describe("Root data-ui-shell, data-ui-page & data-ui-families inventory + schema-agnostic resolvedRestore (#265)", () => {
  it("caps KNOWN_DATA_UI_ATTRIBUTES at 20 (16 always + 4 conditional) and emits sorted data-ui-families + conditional data-ui-shell + data-ui-page", () => {
    expect(KNOWN_DATA_UI_ATTRIBUTES).toHaveLength(20)
    expect(KNOWN_DATA_UI_ATTRIBUTES).toContain("data-ui-shell")
    expect(KNOWN_DATA_UI_ATTRIBUTES).toContain("data-ui-page")
    expect(KNOWN_DATA_UI_ATTRIBUTES).toContain("data-ui-families")
    expect(KNOWN_DATA_UI_ATTRIBUTES).not.toContain("data-ui-mode")
    expect(KNOWN_DATA_UI_ATTRIBUTES).not.toContain("data-ui-isolate")
    expect(KNOWN_DATA_UI_ATTRIBUTES).not.toContain("data-ui-card-framing")

    const themed: ThemeState = {
      ...defaultThemeState,
      color: {
        ...defaultThemeState.color,
        regionPolarity: "inverted-sidebar",
      },
      framing: {
        ...defaultThemeState.framing,
        shell: "floating",
        page: "rails",
      },
      familyOverrides: {
        overlays: { material: "frosted" },
        cards: { framing: "nested" },
        buttons: { bevel: "machined" },
      },
    }

    const attrs = computeThemeAttributes(themed)
    expect(Object.keys(attrs)).toHaveLength(20)
    expect(attrs["data-ui-shell"]).toBe("floating")
    expect(attrs["data-ui-page"]).toBe("rails")
    expect(attrs["data-ui-families"]).toBe(
      "buttons-bevel buttons-bevel-machined cards-e-nested cards-f-nested cards-framing cards-h-nested overlays-material overlays-material-frosted"
    )
    expect(attrs["data-ui-families"]).toMatch(/^[a-z0-9-]+(?: [a-z0-9-]+)*$/)
  })

  it("builds complete schema-agnostic resolvedRestore with fonts and runs simplified head-script without font-name tables", () => {
    const themed: ThemeState = {
      ...defaultThemeState,
      color: {
        ...defaultThemeState.color,
        light: { ...defaultThemeState.color.light, primary: "#224466" },
        dark: { ...defaultThemeState.color.dark, primary: "#99bbdd" },
      },
      typography: {
        ...defaultThemeState.typography,
        fonts: {
          ...defaultThemeState.typography.fonts,
          sans: "Inter, sans-serif",
          heading: "Playfair Display, serif",
        },
        darkFonts: {
          heading: "JetBrains Mono, monospace",
        },
      },
      framing: { ...defaultThemeState.framing, shell: "inset" },
      familyOverrides: {
        cards: { framing: "segmented" },
      },
    }

    const restore = buildResolvedRestore(themed)
    expect(restore.common["letter-spacing"]).toBe("0em")
    expect(restore.light.primary).toBe("#224466")
    expect(restore.dark.primary).toBe("#99bbdd")
    expect(restore.fonts.light).toEqual(["Inter", "Playfair Display"])
    expect(restore.fonts.dark).toEqual(["Inter", "JetBrains Mono"])
    expect(restore.attrs["data-ui-shell"]).toBe("inset")
    expect(restore.attrs["data-ui-families"]).toBe(
      "cards-e-split cards-f-segmented cards-framing cards-h-segmented"
    )

    // Head script is schema-agnostic: drops embedded generic/local font lists and 5-domain traversal.
    const script = generateThemeScript({ storageNamespace: "t265" })
    expect(script).not.toContain("data-themer")
    expect(script).not.toContain("fangsong")
    expect(script).not.toContain("Helvetica Neue")

    // Execute head script against a payload containing ONLY resolvedRestore (no themeState!).
    const keys = getStorageKeys("t265")
    localStorage.setItem(
      keys.editor,
      JSON.stringify({
        state: { resolvedRestore: restore },
        version: EDITOR_STATE_VERSION,
      })
    )
    localStorage.setItem(keys.colorMode, "dark")

    new Function(script)()

    expect(document.documentElement.classList.contains("dark")).toBe(true)
    expect(document.documentElement.getAttribute("data-ui-shell")).toBe("inset")
    expect(document.documentElement.getAttribute("data-ui-families")).toBe(
      "cards-e-split cards-f-segmented cards-framing cards-h-segmented"
    )
    const restoreCss =
      document.getElementById(RESTORE_STYLE_ID)?.textContent ?? ""
    expect(restoreCss).toContain(
      ':root:root, [data-ui-mode="light"][data-ui-mode="light"] {'
    )
    expect(restoreCss).toContain(
      '.dark.dark, [data-ui-mode="dark"][data-ui-mode="dark"] {'
    )
    expect(restoreCss).toContain(
      '[data-ui-mode="light"] { color-scheme: light; }'
    )
    expect(restoreCss).toContain(
      '[data-ui-mode="dark"] { color-scheme: dark; }'
    )
    expect(restoreCss).toContain("--letter-spacing: 0em;")
    expect(restoreCss).not.toMatch(/^\s*letter-spacing:\s*0em;/m)
    expect(restoreCss).toContain("--primary: #99bbdd;")

    // Only dark mode's pre-extracted Google font families are linked (not light-only Playfair Display!).
    const linked = [
      ...document.head.querySelectorAll(`link[${HEAD_FONT_LINK_ATTRIBUTE}]`),
    ].map((l) => l.getAttribute(HEAD_FONT_LINK_ATTRIBUTE))
    expect(linked).toEqual(["Inter", "JetBrains Mono"])
  })
})
