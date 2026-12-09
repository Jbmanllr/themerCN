// @vitest-environment happy-dom

// The pre-paint script (getThemerHeadScript) runs before React, on whatever the
// Host app's page already has. It must read the keys the editor really writes,
// do nothing without a saved edit (the Host's own CSS stays), paint the saved
// Theme in whichever mode the page is in (a Host-controlled `.dark` class may
// be set after it runs), restore the `.dark` class only when an uncontrolled
// Themer saved one, and ask Google only for families Google serves. The text
// is run here the way a browser runs it. Valid saved entries are written by
// the editor and preferences stores and the colour-mode provider
// (saved-entries.test-helper.tsx). Entries are built by hand only for
// unreadable content, preferences without the override, and hostile keys and
// values that the head script must drop itself (the editor store's import
// action does not filter them).
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"

import {
  DEFAULT_STORAGE_NAMESPACE,
  EDITOR_STATE_VERSION,
  HEAD_FONT_LINK_ATTRIBUTE,
  PREFERENCES_VERSION,
  RESTORE_ATTRS_RECORD,
  getStorageKeys,
  type RestoreAttrsRecordHost,
} from "../config/constants"
import {
  saveColorMode as saveColorModeOf,
  saveThemeOverride,
  saveThemeStyles,
} from "../saved-entries.test-helper"
import { useEditorStore } from "../stores/editor-store"
import type { ImportedThemePayload } from "../types/editor"
import type { ThemeFontSlots, ThemeMode } from "../types/theme"

const STORAGE_KEYS = getStorageKeys()
import {
  acquireGoogleFont,
  clearThemeFonts,
  buildFontCssUrl,
  setThemeFonts,
} from "./font-links"
import { getThemeFonts } from "./font-names"
import { generateThemeScript } from "./theme-script"

/** Saves `styles` as the Theme, with `mode` as the editor's mode, through
 *  the editor store. */
function saveTheme(payload: ImportedThemePayload, mode: ThemeMode = "light") {
  saveThemeStyles(DEFAULT_STORAGE_NAMESPACE, payload, mode)
}

/** Saves an uncontrolled colour mode through the colour-mode provider. */
const saveColorMode = (mode: ThemeMode) =>
  saveColorModeOf(DEFAULT_STORAGE_NAMESPACE, mode)

/** Writes an editor entry by hand, to inject hostile data into resolvedRestore
 *  that the schema-agnostic head script must drop. */
function saveEditorByHand(resolvedRestore: unknown) {
  localStorage.setItem(
    STORAGE_KEYS.editor,
    JSON.stringify({
      state: { resolvedRestore },
      version: EDITOR_STATE_VERSION,
    })
  )
}

/** A variable of the page, as the cascade resolves it on <html>. */
function rootVar(name: string) {
  return getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim()
}

const primary = () => rootVar("--primary")

function setDark(dark: boolean) {
  document.documentElement.classList.toggle("dark", dark)
}

function runScript() {
  new Function(generateThemeScript())()
}

function fontLinks() {
  return [...document.head.querySelectorAll("link")].map((link) =>
    decodeURIComponent(link.getAttribute("href") ?? "")
  )
}

const styles: ImportedThemePayload = {
  color: {
    light: { primary: "#111111" },
    dark: { primary: "#eeeeee" },
  },
  typography: {
    fonts: { sans: "Inter, sans-serif" },
  },
}

beforeAll(() => {
  // The test reads the <link> the script adds; it must not fetch Google.
  const { settings } = (
    window as unknown as {
      happyDOM: {
        settings: {
          disableCSSFileLoading: boolean
          handleDisabledFileLoadingAsSuccess: boolean
        }
      }
    }
  ).happyDOM
  settings.disableCSSFileLoading = true
  settings.handleDisabledFileLoadingAsSuccess = true
})

beforeEach(() => {
  localStorage.clear()
  delete (window as RestoreAttrsRecordHost)[RESTORE_ATTRS_RECORD]
  document.documentElement.removeAttribute("style")
  document.documentElement.className = ""
  for (const name of document.documentElement.getAttributeNames()) {
    if (name.startsWith("data-ui-")) {
      document.documentElement.removeAttribute(name)
    }
  }
  document.head.innerHTML = ""
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe("generateThemeScript", () => {
  it("paints the saved Theme in the mode the page is in, whatever mode was saved", () => {
    saveTheme(styles, "dark")
    runScript()
    expect(primary()).toBe("#111111")

    // A Host's theme switcher (next-themes) sets the class after this script.
    setDark(true)
    expect(primary()).toBe("#eeeeee")

    setDark(false)
    expect(primary()).toBe("#111111")
  })

  it("paints the dark tokens on a page that is already dark", () => {
    setDark(true)
    saveTheme(styles)
    runScript()
    expect(primary()).toBe("#eeeeee")
  })

  it("restores the mode an uncontrolled Themer saved", async () => {
    await saveColorMode("dark")
    runScript()
    expect(document.documentElement.classList.contains("dark")).toBe(true)

    await saveColorMode("light")
    runScript()
    expect(document.documentElement.classList.contains("dark")).toBe(false)
  })

  it("runs again without stacking a second restore", () => {
    saveTheme(styles)
    runScript()
    saveTheme({ color: { light: { primary: "#222222" }, dark: {} } })
    runScript()
    expect(primary()).toBe("#222222")
    expect(document.head.querySelectorAll("style")).toHaveLength(1)
  })

  it("leaves the host's own CSS alone when nothing is saved", () => {
    document.documentElement.style.setProperty("--primary", "hotpink")
    runScript()
    expect(primary()).toBe("hotpink")
    expect(document.head.querySelector("style")).toBeNull()
    expect(fontLinks()).toEqual([])
  })

  it("leaves the host's own CSS alone when the theme override is off", () => {
    saveTheme(styles)
    saveThemeOverride(DEFAULT_STORAGE_NAMESPACE, false)
    runScript()
    expect(primary()).toBe("")
    expect(fontLinks()).toEqual([])
  })

  it("applies the edit when preferences say nothing about the override", () => {
    saveTheme(styles)
    // Hand-built: the preferences store always saves the override.
    localStorage.setItem(
      STORAGE_KEYS.preferences,
      JSON.stringify({ state: {}, version: PREFERENCES_VERSION })
    )
    runScript()
    expect(primary()).toBe("#111111")
  })

  it("leaves the dark class alone when no mode is saved (a Host-controlled mode)", () => {
    document.documentElement.classList.add("dark")
    saveTheme(styles)
    runScript()
    expect(document.documentElement.classList.contains("dark")).toBe(true)

    document.documentElement.classList.remove("dark")
    saveTheme(styles, "dark")
    runScript()
    expect(document.documentElement.classList.contains("dark")).toBe(false)
  })

  it("survives unreadable storage content without touching the page", () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined)
    // Hand-built: no store writes unreadable content.
    localStorage.setItem(STORAGE_KEYS.editor, "{not json")
    expect(runScript).not.toThrow()
    expect(primary()).toBe("")
    expect(document.documentElement.className).toBe("")
  })

  it("ignores a stored editor entry at another version and still restores a current Theme despite stale preferences", () => {
    localStorage.setItem(
      STORAGE_KEYS.editor,
      JSON.stringify({
        state: {
          themeState: {
            currentMode: "light",
            color: { light: { primary: "rgb(5, 5, 5)" }, dark: {} },
          },
        },
        version: EDITOR_STATE_VERSION + 1,
      })
    )
    runScript()
    expect(document.getElementById("themercn-restore")).toBeNull()

    saveTheme({ color: { light: { primary: "rgb(5, 5, 5)" }, dark: {} } })
    localStorage.setItem(
      STORAGE_KEYS.preferences,
      JSON.stringify({
        state: { themeOverrideEnabled: false },
        version: PREFERENCES_VERSION + 1,
      })
    )
    runScript()
    expect(document.getElementById("themercn-restore")?.textContent).toContain(
      "--primary: rgb(5, 5, 5);"
    )
  })

  it("switches a font link to the family's default weight once, on error", () => {
    saveTheme(styles)
    runScript()
    const [link] = document.head.querySelectorAll("link")
    link?.dispatchEvent(new Event("error"))
    expect(link?.getAttribute("href")).toBe(
      "https://fonts.googleapis.com/css2?family=Inter&display=swap"
    )
    link?.setAttribute("href", "kept")
    link?.dispatchEvent(new Event("error"))
    expect(link?.getAttribute("href")).toBe("kept")
    link?.setAttribute(
      "href",
      "https://fonts.googleapis.com/css2?family=Inter&display=swap"
    )

    // The registry recognises the fallback href too.
    const release = acquireGoogleFont("Inter", { doc: document })
    expect(document.head.querySelectorAll("link")).toHaveLength(1)
    release()
  })

  it("drops each unsafe key and value in both modes, keeping the rest", () => {
    // Hand-built to inject hostile keys and values the head script must
    // drop: the editor store's import action checks neither, and the CSS
    // import dialog can feed it such a value.
    saveEditorByHand({
      attrs: {},
      common: {},
      light: {
        primary: "red} body{display:none",
        secondary: "blue/* x */",
        accent: "#123456",
        "bad key": "#000000",
        muted: "#222222",
      },
      dark: { primary: "#eeeeee", border: "x;y", ring: "#333333" },
      fonts: { light: [], dark: [] },
    })
    runScript()
    expect([primary(), rootVar("--secondary"), rootVar("--accent")]).toEqual([
      "",
      "",
      "#123456",
    ])
    expect(rootVar("--muted")).toBe("#222222")
    expect(getComputedStyle(document.body).display).not.toBe("none")

    setDark(true)
    expect([primary(), rootVar("--border"), rootVar("--ring")]).toEqual([
      "#eeeeee",
      "",
      "#333333",
    ])
  })

  it("restores validated data-ui-* attributes and derived resolvedRestore vars while rejecting hostile names and values", () => {
    localStorage.setItem(
      STORAGE_KEYS.editor,
      JSON.stringify({
        state: {
          themeState: {
            currentMode: "light",
            color: {
              light: { primary: "#111111" },
              dark: { primary: "#eeeeee" },
            },
          },
          resolvedRestore: {
            attrs: {
              "data-ui-finish": "glazed",
              "data-ui-framing": "nested",
              "data-ui-isolate": "true",
              "data-ui-unknown": "bogus",
              "data-themer-evil": "1",
              onclick: "alert(1)",
              class: "injected",
              "data-ui-UPPER": "bad",
              "data-ui-bad-val": "foo;bar",
            },
            common: {
              "material-blur": "12px",
              "card-radius": "20px",
              "bad key": "10px",
              "unsafe-val": "10px} body{display:none",
            },
            light: {
              "surface-tray":
                "color-mix(in oklab, var(--card) 72%, transparent)",
            },
            dark: {
              "surface-tray":
                "color-mix(in oklab, var(--card) 74%, transparent)",
            },
          },
        },
        version: EDITOR_STATE_VERSION,
      })
    )

    runScript()

    expect(document.documentElement.getAttribute("data-ui-finish")).toBe(
      "glazed"
    )
    expect(document.documentElement.getAttribute("data-ui-framing")).toBe(
      "nested"
    )
    expect(document.documentElement.getAttribute("data-ui-isolate")).toBeNull()
    expect(document.documentElement.getAttribute("data-ui-unknown")).toBeNull()
    expect(document.documentElement.getAttribute("data-themer-evil")).toBeNull()
    expect(document.documentElement.getAttribute("onclick")).toBeNull()
    expect(document.documentElement.className).toBe("")
    expect(document.documentElement.getAttribute("data-ui-UPPER")).toBeNull()
    expect(document.documentElement.getAttribute("data-ui-bad-val")).toBeNull()

    const css = document.getElementById("themercn-restore")?.textContent ?? ""
    expect(css).toContain("--material-blur: 12px;")
    expect(css).toContain("--card-radius: 20px;")
    expect(css).toContain(
      "--surface-tray: color-mix(in oklab, var(--card) 72%, transparent);"
    )
    expect(css).toContain(
      "--surface-tray: color-mix(in oklab, var(--card) 74%, transparent);"
    )
    expect(css).not.toContain("bad key")
    expect(css).not.toContain("unsafe-val")
  })

  it("writes zero data-ui-* attributes when theme override is off", () => {
    saveTheme(styles)
    saveThemeOverride(DEFAULT_STORAGE_NAMESPACE, false)
    runScript()

    expect(
      document.documentElement
        .getAttributeNames()
        .filter((name) => name.startsWith("data-ui-"))
    ).toEqual([])
    expect(
      (window as RestoreAttrsRecordHost)[RESTORE_ATTRS_RECORD]
    ).toBeUndefined()
  })

  it("snapshots preexisting Host data-ui-* attributes into window memory before mutating <html> and preserves the original baseline across reruns", () => {
    document.documentElement.setAttribute("data-ui-finish", "hairline")
    document.documentElement.setAttribute(
      "data-ui-framing",
      "e-unified h-integrated f-integrated"
    )
    saveEditorByHand({
      attrs: {
        "data-ui-finish": "glazed",
        "data-ui-framing": "e-nested h-nested f-nested",
        "data-ui-shell": "floating",
      },
      common: {},
      light: { primary: "#123456" },
      dark: {},
      fonts: { light: [], dark: [] },
    })

    runScript()
    expect(document.documentElement.getAttribute("data-ui-finish")).toBe(
      "glazed"
    )
    expect(document.documentElement.getAttribute("data-ui-shell")).toBe(
      "floating"
    )
    expect((window as RestoreAttrsRecordHost)[RESTORE_ATTRS_RECORD]).toEqual({
      "data-ui-finish": "hairline",
      "data-ui-framing": "e-unified h-integrated f-integrated",
      "data-ui-shell": null,
    })

    // Running again with a different Theme keeps the original Host values, never overwriting with "glazed".
    saveEditorByHand({
      attrs: {
        "data-ui-finish": "molded",
        "data-ui-shell": "inset",
      },
      common: {},
      light: { primary: "#654321" },
      dark: {},
      fonts: { light: [], dark: [] },
    })
    runScript()
    expect((window as RestoreAttrsRecordHost)[RESTORE_ATTRS_RECORD]).toEqual({
      "data-ui-finish": "hairline",
      "data-ui-framing": "e-unified h-integrated f-integrated",
      "data-ui-shell": null,
    })
  })

  it("escapes hostile storageNamespace characters so inline <script> cannot break out", () => {
    const hostileNamespace = "x</script><!--&a\u2028b\u2029"
    const script = generateThemeScript({ storageNamespace: hostileNamespace })

    expect(script).not.toContain("</script")
    expect(script).not.toContain("<!--")
    expect(script).not.toContain("\u2028")
    expect(script).not.toContain("\u2029")

    const keys = getStorageKeys(hostileNamespace)
    localStorage.setItem(
      keys.editor,
      JSON.stringify({
        state: {
          resolvedRestore: {
            attrs: {},
            common: {},
            light: { primary: "#123456" },
            dark: {},
            fonts: { light: [], dark: [] },
          },
        },
        version: EDITOR_STATE_VERSION,
      })
    )

    new Function(script)()
    expect(primary()).toBe("#123456")
  })

  it("skips non-primitive resolvedRestore entries without aborting pre-paint restore", () => {
    saveEditorByHand({
      attrs: {},
      common: {},
      light: {
        primary: { toString: null, valueOf: null },
        secondary: {},
        muted: ["#000"],
        accent: "#123456",
      },
      dark: {},
      fonts: { light: ["Inter"], dark: [] },
    })

    expect(runScript).not.toThrow()
    expect(primary()).toBe("")
    expect(rootVar("--secondary")).toBe("")
    expect(rootVar("--muted")).toBe("")
    expect(rootVar("--accent")).toBe("#123456")
    expect(fontLinks()).toEqual([
      "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap",
    ])
  })

  it("drops unbalanced delimiters, url(), and @import in resolvedRestore values", () => {
    saveEditorByHand({
      attrs: {},
      common: {
        "bad-paren": "color-mix(in oklab, red",
        "bad-bracket": "foo[bar",
        "bad-quote": '"unclosed',
        "bad-url": "url(https://evil.example/x.png)",
        "bad-import": "@import 'https://evil.example/x.css'",
        "good-mix": "color-mix(in oklab, var(--card) 72%, transparent)",
      },
      light: { primary: "#123456" },
      dark: {},
      fonts: { light: [], dark: [] },
    })

    runScript()
    const css = document.getElementById("themercn-restore")?.textContent ?? ""
    expect(css).not.toContain("bad-paren")
    expect(css).not.toContain("bad-bracket")
    expect(css).not.toContain("bad-quote")
    expect(css).not.toContain("bad-url")
    expect(css).not.toContain("bad-import")
    expect(css).toContain(
      "--good-mix: color-mix(in oklab, var(--card) 72%, transparent);"
    )
    expect(primary()).toBe("#123456")
  })

  it("scopes single-mode Host-owned optional tokens off .dark / light :root matching buildTokenSheetCss (BR-2)", () => {
    saveEditorByHand({
      attrs: {},
      common: {},
      light: { primary: "#123456" },
      dark: { primary: "#abcdef" },
      lightOnly: { brand: "#2563eb" },
      darkOnly: { accent2: "#f59e0b" },
      fonts: { light: [], dark: [] },
    })

    runScript()
    const css = document.getElementById("themercn-restore")?.textContent ?? ""
    // Light-only extra color is scoped to `:root:not(.dark)` + `:where([data-ui-mode="dark"])`, never writing `initial` onto `.dark.dark`.
    expect(css).toContain(
      ':root:not(.dark), [data-ui-mode="light"][data-ui-mode="light"] {\n  --brand: #2563eb;\n}'
    )
    expect(css).toContain(
      ':where([data-ui-mode="dark"]) {\n  --brand: initial;\n}'
    )
    const darkBlock =
      css.match(
        /\.dark\.dark, \[data-ui-mode="dark"\]\[data-ui-mode="dark"\] \{[\s\S]*?\}/
      )?.[0] ?? ""
    expect(darkBlock).not.toContain("--brand: initial;")
    expect(darkBlock).toContain("--accent2: #f59e0b;")

    // Dark-only extra color leaves light `:root` untouched and resets light islands at `(0,0,0)`.
    const lightBlock =
      css.match(
        /:root:root, \[data-ui-mode="light"\]\[data-ui-mode="light"\] \{[\s\S]*?\}/
      )?.[0] ?? ""
    expect(lightBlock).not.toContain("--accent2: initial;")
    expect(css).toContain(
      ':where([data-ui-mode="light"]) {\n  --accent2: initial;\n}'
    )
  })
})

// The head script links the pre-extracted Google font families persisted in
// `resolvedRestore.fonts` (built once by `buildResolvedRestore` via
// `utils/font-names.ts`), so each row runs the real script on a saved Theme
// and compares against `getThemeFonts`: both must name the row's families,
// and the script must link the URLs the font link registry builds, which the
// registry then adopts (one link per family). Each row saves its fonts in
// light through the editor store, which keeps the dark fonts equal to them
// and fills the unset slots with the default Preset's system families.
type FontRow = {
  name: string
  fonts: Partial<ThemeFontSlots>
  families: string[]
}

const FONT_ROWS: FontRow[] = [
  {
    name: "links the URL the font link registry builds",
    fonts: { sans: "Inter, sans-serif" },
    families: ["Inter"],
  },
  {
    name: "a quoted name",
    fonts: { sans: '"DM Sans", sans-serif' },
    families: ["DM Sans"],
  },
  {
    name: "a quoted name with inner spaces, trimmed after removing its quotes",
    fonts: {
      sans: '" Inter ", sans-serif',
      mono: "' Fira Code'",
    },
    families: ["Inter", "Fira Code"],
  },
  {
    name: "system families",
    fonts: {
      sans: "ui-sans-serif, system-ui",
      serif: "Georgia, serif",
      mono: "Menlo, monospace",
      heading: "inherit",
    },
    families: [],
  },
  {
    name: "upper-case generic keywords",
    fonts: {
      sans: "SYSTEM-UI, sans-serif",
      serif: "Serif",
      mono: "MONOSPACE",
      heading: "Sans-Serif",
    },
    families: [],
  },
  {
    name: "a var(...) stack",
    fonts: { sans: "var(--font-dm-sans), sans-serif" },
    families: [],
  },
  {
    name: "empty values",
    fonts: { sans: "", heading: "", mono: '""' },
    families: [],
  },
  {
    name: "mixed stacks",
    fonts: {
      sans: "DM Sans, sans-serif",
      serif: "var(--font-fraunces), serif",
      mono: "fangsong",
      heading: "emoji, serif",
    },
    families: ["DM Sans"],
  },
  {
    name: "the heading font set",
    fonts: {
      sans: "Inter, sans-serif",
      heading: "Playfair Display, serif",
      serif: "Lora, serif",
      mono: "Fira Code, monospace",
    },
    families: ["Inter", "Playfair Display", "Lora", "Fira Code"],
  },
  {
    name: "the heading font unset",
    fonts: { sans: "Inter, sans-serif", serif: "Lora, serif" },
    families: ["Inter", "Lora"],
  },
  {
    name: "the heading font naming the sans family, linked once",
    fonts: { sans: "Inter, sans-serif", heading: "Inter" },
    families: ["Inter"],
  },
]

describe("head script font links match the Theme fonts module", () => {
  afterEach(() => {
    clearThemeFonts(document)
  })

  it.each(FONT_ROWS)("$name", ({ fonts, families }) => {
    saveTheme({ typography: { fonts } })
    runScript()
    runScript()

    const links = [...document.head.querySelectorAll("link")]
    const linked = links.map((link) => ({
      family: link.getAttribute(HEAD_FONT_LINK_ATTRIBUTE),
      href: link.getAttribute("href"),
    }))
    const themeFonts = getThemeFonts(
      useEditorStore.getState().themeState.typography
    ).families
    expect(themeFonts).toEqual(families)
    expect(linked).toEqual(
      themeFonts.map((family) => ({ family, href: buildFontCssUrl(family) }))
    )

    // The Themer loads: the registry adopts every head-script link.
    setThemeFonts(document, themeFonts)
    const adopted = [...document.head.querySelectorAll("link")]
    expect(adopted).toHaveLength(links.length)
    adopted.forEach((link, index) => expect(link).toBe(links[index]))
  })
})
