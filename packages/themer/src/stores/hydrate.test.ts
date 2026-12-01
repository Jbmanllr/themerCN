// @vitest-environment happy-dom
// Proves hydration trusts nothing it reads: a stored entry at the current
// version whose shape is wrong (hand-edited, or written by a bug) never
// reaches the stores. The editor starts fresh, as with nothing stored; the
// preferences keep their valid fields and take the defaults for the rest.
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  EDITOR_STATE_VERSION,
  PREFERENCES_VERSION,
  getStorageKeys,
} from "../config/constants"
import { defaultThemeState } from "../config/defaults"
import { COLOR_FORMATS_BY_TAILWIND } from "../config/settings"
import type { ThemeEditorState } from "../types"
import { useEditorStore } from "./editor-store"
import { hydrateThemerStores } from "./hydrate"
import { usePreferencesStore } from "./preferences-store"

let namespaces = 0

/** Stores the entries under a namespace of their own, then hydrates from it. */
function hydrate(entries: { editor?: unknown; preferences?: unknown }) {
  const namespace = `hydrate-test-${namespaces++}`
  const keys = getStorageKeys(namespace)
  if (entries.editor !== undefined) {
    localStorage.setItem(
      keys.editor,
      JSON.stringify({ state: entries.editor, version: EDITOR_STATE_VERSION })
    )
  }
  if (entries.preferences !== undefined) {
    localStorage.setItem(
      keys.preferences,
      JSON.stringify({
        state: entries.preferences,
        version: PREFERENCES_VERSION,
      })
    )
  }
  hydrateThemerStores(namespace, "light")
}

/** A Theme a user saved: the default with one edited colour. */
function savedTheme(): ThemeEditorState {
  return {
    ...defaultThemeState,
    styles: {
      light: { ...defaultThemeState.styles.light, primary: "#123456" },
      dark: { ...defaultThemeState.styles.dark },
    },
  }
}

afterEach(() => {
  localStorage.clear()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe("a stored editor entry", () => {
  it("is restored when its shape is right", () => {
    hydrate({ editor: { themeState: savedTheme() } })

    const state = useEditorStore.getState()
    expect(state.themeState.styles.light.primary).toBe("#123456")
    expect(state.restoredFromStorage).toBe(true)
  })

  const theme = savedTheme()

  // A Preset may set a built-in style to undefined (PartialThemeStyleProps),
  // which JSON then leaves out: the Theme a correct build saved.
  it("is restored when a built-in style is unset", () => {
    const withoutBackground = Object.fromEntries(
      Object.entries(theme.styles.light).filter(([key]) => key !== "background")
    )
    hydrate({
      editor: {
        themeState: {
          ...theme,
          styles: { ...theme.styles, light: withoutBackground },
        },
      },
    })

    const state = useEditorStore.getState()
    expect(state.themeState.styles.light.primary).toBe("#123456")
    expect(state.themeState.styles.light.background).toBeUndefined()
    expect(state.restoredFromStorage).toBe(true)
  })

  it("is ignored with one development warning, and none in production", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})

    hydrate({ editor: { themeState: { currentMode: "light" } } })
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/^\[themercn\]/))

    vi.stubEnv("NODE_ENV", "production")
    hydrate({ editor: { themeState: { currentMode: "light" } } })
    expect(warn).toHaveBeenCalledTimes(1)

    // Nothing stored is no warning either.
    vi.unstubAllEnvs()
    hydrate({})
    expect(warn).toHaveBeenCalledTimes(1)
  })

  it.each<[string, unknown]>([
    ["is not an object", "themeState"],
    ["has no Theme", {}],
    ["has a Theme without styles", { themeState: { currentMode: "light" } }],
    [
      "has a mode that is not an object",
      { themeState: { ...theme, styles: { ...theme.styles, dark: null } } },
    ],
    [
      "has a style that is not a string",
      {
        themeState: {
          ...theme,
          styles: { ...theme.styles, dark: { ...theme.styles.dark, ring: 4 } },
        },
      },
    ],
    [
      "has an unknown colour mode",
      { themeState: { ...theme, currentMode: "sepia" } },
    ],
    [
      "has a Theme without a Preset id",
      { themeState: { ...theme, preset: undefined } },
    ],
    [
      "has HSL adjustments that are not numbers",
      { themeState: { ...theme, hslAdjustments: { hueShift: "10" } } },
    ],
    [
      "has a checkpoint that is not a Theme",
      { themeState: theme, themeCheckpoint: { styles: 1 } },
    ],
    [
      "has a Preset baseline without styles",
      { themeState: theme, presetBaseline: { preset: "default" } },
    ],
  ])("is ignored when it %s", (_case, stored) => {
    vi.spyOn(console, "warn").mockImplementation(() => {})
    hydrate({ editor: stored })

    const state = useEditorStore.getState()
    expect(state.themeState.styles).toEqual(defaultThemeState.styles)
    expect(state.themeState.currentMode).toBe("light")
    expect(state.restoredFromStorage).toBe(false)
  })
})

describe("stored preferences", () => {
  const defaults = usePreferencesStore.getInitialState()

  it("keep their valid fields and take the defaults for the others", () => {
    hydrate({
      preferences: {
        sidebarCollapsed: true,
        packageManager: "bun",
        previewTab: "host-tab",
        sectionStates: { "colors-sidebar": true },
        tailwindVersion: "5",
        colorFormat: "cmyk",
        layout: "floating",
        mobileBreakpoint: "giant",
        triggerBreakpoints: ["xs", "nope"],
        triggerCorner: "center",
        sidebarSide: "up",
        toolbarPosition: "middle",
        mobileDrawerModal: "yes",
        reopenOnLoad: 1,
        lastOpen: "true",
        themeTransitions: "yes",
        historyLimit: 42,
        historyDebounceMs: 123,
        shortcutsEnabled: "false",
        toggleShortcut: "k",
        themeOverrideEnabled: "no",
        colorSelectorTab: 3,
        removedPreference: 1,
      },
    })

    const state = usePreferencesStore.getState()
    expect(state.sidebarCollapsed).toBe(true)
    expect(state.packageManager).toBe("bun")
    expect(state.previewTab).toBe("host-tab")
    expect(state.sectionStates).toEqual({ "colors-sidebar": true })
    expect(state.tailwindVersion).toBe(defaults.tailwindVersion)
    expect(state.colorFormat).toBe(defaults.colorFormat)
    expect(state.layout).toBeNull()
    expect(state.mobileBreakpoint).toBeNull()
    expect(state.triggerBreakpoints).toBeNull()
    expect(state.triggerCorner).toBeNull()
    expect(state.sidebarSide).toBeNull()
    expect(state.toolbarPosition).toBeNull()
    expect(state.mobileDrawerModal).toBe(false)
    expect(state.reopenOnLoad).toBe(false)
    expect(state.lastOpen).toBe(false)
    expect(state.themeTransitions).toBe(true)
    expect(state.historyLimit).toBe(30)
    expect(state.historyDebounceMs).toBe(500)
    expect(state.shortcutsEnabled).toBe(true)
    expect(state.toggleShortcut).toBeNull()
    expect(state.themeOverrideEnabled).toBe(true)
    expect(state.colorSelectorTab).toBe(defaults.colorSelectorTab)
    expect(Object.keys(state)).toEqual(Object.keys(defaults))
  })

  // Tailwind 3 has no oklch: the store's rule holds for a restored pair too,
  // whether the stored format was oklch or fell back to the oklch default.
  it.each(["oklch", "cmyk"])(
    "never restore Tailwind 3 with oklch (stored format %s)",
    (colorFormat) => {
      hydrate({ preferences: { tailwindVersion: "3", colorFormat } })

      const state = usePreferencesStore.getState()
      expect(state.tailwindVersion).toBe("3")
      expect(state.colorFormat).toBe("hsl")
      expect(COLOR_FORMATS_BY_TAILWIND[state.tailwindVersion]).toContain(
        state.colorFormat
      )
    }
  )

  it("take the default open states when one of them is not a boolean", () => {
    hydrate({ preferences: { sectionStates: { colors: "open" } } })

    expect(usePreferencesStore.getState().sectionStates).toEqual({})
  })

  it("take every default when the entry is not an object", () => {
    hydrate({ preferences: "preferences" })

    expect(usePreferencesStore.getState()).toEqual(defaults)
  })
})

describe("namespace switching and historyLimit isolation", () => {
  it("does not overwrite incoming namespace storage or write to localStorage when historyLimit drops on switch", () => {
    const nsA = `hydrate-ns-a-${namespaces++}`
    const nsB = `hydrate-ns-b-${namespaces++}`
    const keysA = getStorageKeys(nsA)
    const keysB = getStorageKeys(nsB)

    const themeA: ThemeEditorState = {
      ...defaultThemeState,
      styles: {
        light: { ...defaultThemeState.styles.light, primary: "#aaaaaa" },
        dark: { ...defaultThemeState.styles.dark },
      },
    }
    const themeB: ThemeEditorState = {
      ...defaultThemeState,
      styles: {
        light: { ...defaultThemeState.styles.light, primary: "#bbbbbb" },
        dark: { ...defaultThemeState.styles.dark },
      },
    }

    localStorage.setItem(
      keysA.editor,
      JSON.stringify({
        state: { themeState: themeA },
        version: EDITOR_STATE_VERSION,
      })
    )
    localStorage.setItem(
      keysA.preferences,
      JSON.stringify({
        state: { historyLimit: 50, historyDebounceMs: 0 },
        version: PREFERENCES_VERSION,
      })
    )
    localStorage.setItem(
      keysB.editor,
      JSON.stringify({
        state: { themeState: themeB },
        version: EDITOR_STATE_VERSION,
      })
    )
    localStorage.setItem(
      keysB.preferences,
      JSON.stringify({
        state: { historyLimit: 10 },
        version: PREFERENCES_VERSION,
      })
    )

    hydrateThemerStores(nsA, "light")
    for (let i = 0; i < 15; i++) {
      useEditorStore
        .getState()
        .updateModeStyle("primary", `#aa00${String(i).padStart(2, "0")}`)
    }
    expect(useEditorStore.getState().history).toHaveLength(15)

    const setItemSpy = vi.spyOn(Storage.prototype, "setItem")
    hydrateThemerStores(nsB, "light")

    expect(setItemSpy).not.toHaveBeenCalled()
    expect(useEditorStore.getState().themeState.styles.light.primary).toBe(
      "#bbbbbb"
    )
    const storedB = JSON.parse(localStorage.getItem(keysB.editor) ?? "{}")
    expect(storedB.state.themeState.styles.light.primary).toBe("#bbbbbb")
  })

  it("preserves in-memory undo history above 30 when resetPreferences resets historyLimit to 30", () => {
    const ns = `hydrate-reset-prefs-${namespaces++}`
    hydrateThemerStores(ns, "light")
    usePreferencesStore.setState({ historyLimit: 50, historyDebounceMs: 0 })

    for (let i = 0; i < 35; i++) {
      useEditorStore
        .getState()
        .updateModeStyle("primary", `#bb00${String(i).padStart(2, "0")}`)
    }
    expect(useEditorStore.getState().history).toHaveLength(35)

    usePreferencesStore.getState().resetPreferences()

    expect(usePreferencesStore.getState().historyLimit).toBe(30)
    expect(useEditorStore.getState().history).toHaveLength(35)
  })
})
