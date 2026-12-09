// @vitest-environment happy-dom
// @vitest-environment-options { "settings": { "handleDisabledFileLoadingAsSuccess": true } }

// The round trip of a saved Theme: what the editor and preferences stores and
// the colour-mode provider save is what the head script restores on reload.
// Each test saves through the stores' public actions and the provider, as a
// Host app's page does, then runs the head script built for a namespace on a
// fresh document sharing that localStorage, as the browser does on reload,
// and checks what that page shows: its restore sheet, `.dark` class and font
// links. A store or the provider changing the shape, key or version it saves
// without the head script following fails here. The saving is shared with the
// head-script tests (saved-entries.test-helper.tsx); hand-built entries
// (malformed data, other versions, unsafe values) stay in
// utils/theme-script.test.ts.
import { beforeEach, expect, it } from "vitest"

import {
  COLOR_MODE_RECORD,
  colorModeRecordHost,
  HEAD_FONT_LINK_ATTRIBUTE,
  RESTORE_STYLE_ID,
} from "./config/constants"
import { getThemerHeadScript } from "./head-script"
import {
  saveColorMode,
  saveThemeOverride,
  saveThemeStyles,
} from "./saved-entries.test-helper"
import { useEditorStore } from "./stores/editor-store"
import type { ThemerColorMode } from "./types"

beforeEach(() => {
  localStorage.clear()
  delete colorModeRecordHost()[COLOR_MODE_RECORD]
})

// The stores hydrate once per namespace, so each test saves under its own.
let namespaceCount = 0
const nextNamespace = (name: string) => `${name}-${++namespaceCount}`

interface SavedTheme {
  namespace: string
  primary: { light: string; dark: string }
  mode: ThemerColorMode
  themeOverrideEnabled?: boolean
}

/** Saves a Theme the way a Host app's page does: through the stores' public
 *  actions and the colour-mode provider. */
async function saveTheme({
  namespace,
  primary,
  mode,
  themeOverrideEnabled = true,
}: SavedTheme) {
  saveThemeOverride(namespace, themeOverrideEnabled)
  saveThemeStyles(namespace, {
    color: {
      light: {
        primary: primary.light,
        background: "oklch(1 0 0)",
      },
      dark: {
        primary: primary.dark,
        background: "oklch(0.15 0 0)",
      },
    },
    typography: {
      fonts: {
        sans: "Inter, sans-serif",
        heading: "Playfair Display, serif",
        serif: "Lora, serif",
        mono: "JetBrains Mono, monospace",
      },
    },
    finish: {
      shadows: {
        blur: "12px",
        light: { color: "hsl(240 10% 20%)" },
        dark: { color: "hsl(240 10% 2%)" },
      },
    },
  })
  await saveColorMode(namespace, mode)
}

/** Reloads: runs the head script built for `namespace` on a fresh document
 *  that shares this page's localStorage, and returns that document. */
function reload(namespace: string): Document {
  const fresh = document.implementation.createHTMLDocument("")
  new Function(
    "document",
    "window",
    getThemerHeadScript({ storageNamespace: namespace })
  )(fresh, {})
  return fresh
}

/** The custom properties declared by the restore sheet for `selector` plus `:root:root` common tokens. */
function restoredTokens(page: Document, selector: string) {
  const css = page.getElementById(RESTORE_STYLE_ID)?.textContent ?? ""
  const parseBlock = (sel: string) => {
    const start = css.indexOf(`${sel} {`)
    if (start === -1) return {}
    const body = css.slice(start + sel.length + 2, css.indexOf("}", start))
    return Object.fromEntries(
      [...body.matchAll(/--([\w-]+): ([^;]*);/g)].map(([, key, value]) => [
        key,
        value,
      ])
    )
  }
  return {
    ...parseBlock(COMMON_RULE),
    ...parseBlock(selector),
  }
}

const COMMON_RULE = ":root:root"
const LIGHT_RULE = ':root:root, [data-ui-mode="light"][data-ui-mode="light"]'
const DARK_RULE = '.dark.dark, [data-ui-mode="dark"][data-ui-mode="dark"]'

const linkedFamilies = (page: Document) =>
  [...page.head.querySelectorAll(`link[${HEAD_FONT_LINK_ATTRIBUTE}]`)].map(
    (link) => link.getAttribute(HEAD_FONT_LINK_ATTRIBUTE)
  )

it("restores the saved Theme's tokens for both modes", async () => {
  const namespace = nextNamespace("shop")
  await saveTheme({
    namespace,
    primary: { light: "#123456", dark: "#abcdef" },
    mode: "light",
  })

  const page = reload(namespace)

  const light = restoredTokens(page, LIGHT_RULE)
  const dark = restoredTokens(page, DARK_RULE)
  expect(light).toMatchObject({
    primary: "#123456",
    background: "oklch(1 0 0)",
    "font-sans": "Inter, sans-serif",
  })
  expect(light["shadow-md"]).toContain("12px")
  expect(light["shadow-md"]).toContain("hsl(240 10% 20%)")
  expect(light["shadow-color"]).toBeUndefined()
  expect(light["shadow-blur"]).toBeUndefined()
  expect(dark).toMatchObject({
    primary: "#abcdef",
    background: "oklch(0.15 0 0)",
  })
  expect(dark["shadow-md"]).toContain("12px")
  expect(dark["shadow-md"]).toContain("hsl(240 10% 2%)")
  expect(dark["shadow-color"]).toBeUndefined()
  expect(dark["shadow-blur"]).toBeUndefined()
  expect(page.documentElement.classList.contains("dark")).toBe(false)
})

it("restores a Theme saved in dark mode with the .dark class before first paint", async () => {
  const namespace = nextNamespace("dark")
  await saveTheme({
    namespace,
    primary: { light: "#123456", dark: "#abcdef" },
    mode: "dark",
  })

  const page = reload(namespace)

  expect(page.documentElement.classList.contains("dark")).toBe(true)
})

it("links each of the saved Theme's Google font families once, the heading font included", async () => {
  const namespace = nextNamespace("fonts")
  await saveTheme({
    namespace,
    primary: { light: "#123456", dark: "#abcdef" },
    mode: "light",
  })

  const page = reload(namespace)

  expect(linkedFamilies(page).sort()).toEqual([
    "Inter",
    "JetBrains Mono",
    "Lora",
    "Playfair Display",
  ])
})

it("restores nothing for a Theme saved with the theme override off", async () => {
  const namespace = nextNamespace("off")
  await saveTheme({
    namespace,
    primary: { light: "#123456", dark: "#abcdef" },
    mode: "light",
    themeOverrideEnabled: false,
  })

  const page = reload(namespace)

  expect(page.getElementById(RESTORE_STYLE_ID)).toBeNull()
  expect(linkedFamilies(page)).toEqual([])
})

it("keeps a second storage namespace's Theme and colour mode separate", async () => {
  const first = nextNamespace("first")
  const second = nextNamespace("second")
  await saveTheme({
    namespace: first,
    primary: { light: "#111111", dark: "#222222" },
    mode: "dark",
  })
  await saveTheme({
    namespace: second,
    primary: { light: "#333333", dark: "#444444" },
    mode: "light",
  })

  const firstPage = reload(first)
  const secondPage = reload(second)

  expect(restoredTokens(firstPage, LIGHT_RULE).primary).toBe("#111111")
  expect(restoredTokens(firstPage, DARK_RULE).primary).toBe("#222222")
  expect(firstPage.documentElement.classList.contains("dark")).toBe(true)
  expect(restoredTokens(secondPage, LIGHT_RULE).primary).toBe("#333333")
  expect(restoredTokens(secondPage, DARK_RULE).primary).toBe("#444444")
  expect(secondPage.documentElement.classList.contains("dark")).toBe(false)
})

it("restores saved Layer 2 axes, Layer 3 overrides, and Component Family overrides before first paint", async () => {
  const namespace = nextNamespace("layers")
  await saveTheme({
    namespace,
    primary: { light: "#123456", dark: "#abcdef" },
    mode: "light",
  })
  const editor = useEditorStore.getState()
  editor.updateFinish({ profile: "glazed" })
  editor.setFrameRecipe("nested")
  editor.setRegionPolarity("inverted-sidebar")
  editor.setFamilyOverride("cards", "radius", "22px")
  editor.setFamilyOverride("cards", "bg", {
    light: "#fafafa",
    dark: "#18181b",
  })
  editor.setFamilyOverride("cards", "framing", "segmented")
  editor.setFamilyOverride("buttons", "bevel", "machined")
  editor.setFamilyOverride("overlays", "material", "liquid-glass")
  editor.updateFraming({ shell: "floating" })

  const page = reload(namespace)
  const lightTokens = restoredTokens(page, LIGHT_RULE)
  const darkTokens = restoredTokens(page, DARK_RULE)

  expect(lightTokens["material-blur"]).toBe("12px")
  expect(darkTokens["material-blur"]).toBe("12px")
  expect(lightTokens["cards-radius"]).toBe("22px")
  expect(darkTokens["cards-radius"]).toBe("22px")
  expect(lightTokens["cards-bg"]).toBe("#fafafa")
  expect(darkTokens["cards-bg"]).toBe("#18181b")
  expect(lightTokens["surface-tray"]).not.toBe(darkTokens["surface-tray"])

  // All 16 always + 3 conditional (region-polarity, shell, families) = 19 validated data-ui-* attributes restored.
  const uiAttrs = page.documentElement
    .getAttributeNames()
    .filter((name) => name.startsWith("data-ui-"))
  expect(uiAttrs).toHaveLength(19)
  expect(page.documentElement.getAttribute("data-ui-finish")).toBe("glazed")
  expect(page.documentElement.getAttribute("data-ui-framing")).toBe(
    "e-nested h-nested f-nested"
  )
  expect(page.documentElement.getAttribute("data-ui-region-polarity")).toBe(
    "inverted-sidebar"
  )
  expect(page.documentElement.getAttribute("data-ui-shell")).toBe("floating")
  expect(page.documentElement.getAttribute("data-ui-families")).toBe(
    "buttons-bevel buttons-bevel-machined cards-e-split cards-f-segmented cards-framing cards-h-segmented overlays-material overlays-material-liquid-glass"
  )
  expect(page.documentElement.getAttribute("data-ui-mode")).toBeNull()
})
