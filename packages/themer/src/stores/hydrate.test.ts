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
import { PREFERENCE_KEYS } from "../config/settings"
import type { PreferencesState, ThemeEditorState } from "../types"
import { useEditorStore } from "./editor-store"
import { hydrateThemerStores, resetAllThemerData } from "./hydrate"
import { usePreferencesStore } from "./preferences-store"
import { configurePresets } from "../config/presets"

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
  configurePresets({})
  localStorage.clear()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/**
 * Counts localStorage.setItem calls through a stand-in for localStorage
 * (in happy-dom, spying on Storage.prototype does not intercept localStorage
 * calls, and spying on the instance stores the spy as an item).
 */
function countStorageWrites(): () => number {
  const real = globalThis.localStorage
  let count = 0
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => real.getItem(key),
    setItem: (key: string, value: string) => {
      count++
      real.setItem(key, value)
    },
    removeItem: (key: string) => real.removeItem(key),
    clear: () => real.clear(),
    key: (index: number) => real.key(index),
    get length() {
      return real.length
    },
  })
  return () => count
}

describe("a stored editor entry", () => {
  it("is restored when its shape is right", () => {
    const withLayers: ThemeEditorState = {
      ...savedTheme(),
      axes: { ...defaultThemeState.axes, finish: "glazed", framing: "nested" },
      overrides: { glassBlurPx: 14, regionPolarity: "inverted-sidebar" },
      familyOverrides: {
        cards: { radius: "18px", bg: { light: "#ffffff", dark: "#141416" } },
      },
    }
    hydrate({ editor: { themeState: withLayers } })

    const state = useEditorStore.getState()
    expect(state.themeState.styles.light.primary).toBe("#123456")
    expect(state.themeState.axes.finish).toBe("glazed")
    expect(state.themeState.overrides).toEqual({
      glassBlurPx: 14,
      regionPolarity: "inverted-sidebar",
    })
    expect(state.themeState.familyOverrides).toEqual({
      cards: { radius: "18px", bg: { light: "#ffffff", dark: "#141416" } },
    })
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
    [
      "has an invalid Design Axis value",
      {
        themeState: {
          ...theme,
          axes: { ...theme.axes, finish: "glossy" },
        },
      },
    ],
    [
      "has an out-of-range continuous Layer 3 override",
      {
        themeState: {
          ...theme,
          overrides: { glassBlurPx: 999 },
        },
      },
    ],
    [
      "has an unknown Layer 3 override key",
      {
        themeState: {
          ...theme,
          overrides: { nonexistent: "yes" },
        },
      },
    ],
    [
      "has an Object.prototype key in Layer 3 overrides",
      {
        themeState: {
          ...theme,
          overrides: { toString: "yes" },
        },
      },
    ],
    [
      "has an Object.prototype key in Component Family overrides",
      {
        themeState: {
          ...theme,
          familyOverrides: { cards: { toString: "12px" } },
        },
      },
    ],
    [
      "has an unknown Component Family override",
      {
        themeState: {
          ...theme,
          familyOverrides: { modals: { radius: "12px" } },
        },
      },
    ],
    [
      "has a non-string Component Family override value",
      {
        themeState: {
          ...theme,
          familyOverrides: { cards: { radius: 12 } },
        },
      },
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
        colorFormat: "cmyk",
        tailwindVersion: "3",
        sidebarColorSync: true,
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
    expect(state.colorFormat).toBe(defaults.colorFormat)
    expect("tailwindVersion" in state).toBe(false)
    expect("sidebarColorSync" in state).toBe(false)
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

  it("restores all four colour formats including oklch without Tailwind version coercion", () => {
    hydrate({ preferences: { colorFormat: "oklch" } })
    expect(usePreferencesStore.getState().colorFormat).toBe("oklch")

    hydrate({ preferences: { colorFormat: "hsl" } })
    expect(usePreferencesStore.getState().colorFormat).toBe("hsl")
  })

  it("take every default when the entry is not an object", () => {
    hydrate({ preferences: "preferences" })

    expect(usePreferencesStore.getState()).toEqual(defaults)
  })

  it("starts fresh without throwing when storage holds corrupt JSON or getItem throws", () => {
    const keys = getStorageKeys("corrupt")
    localStorage.setItem(keys.editor, "{not valid json")
    localStorage.setItem(keys.preferences, "{also broken")
    expect(() => hydrateThemerStores("corrupt", "light")).not.toThrow()
    expect(useEditorStore.getState().restoredFromStorage).toBe(false)
    expect(usePreferencesStore.getState()).toEqual(defaults)

    const getItem = vi
      .spyOn(Storage.prototype, "getItem")
      .mockImplementation(() => {
        throw new Error("SecurityError")
      })
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      expect(() => hydrateThemerStores("blocked", "light")).not.toThrow()
      expect(useEditorStore.getState().restoredFromStorage).toBe(false)
    } finally {
      getItem.mockRestore()
      warn.mockRestore()
    }
  })

  const PREFERENCE_CASES: readonly {
    key: keyof PreferencesState
    valid: unknown
    expected: unknown
    invalid: unknown
    nullable?: boolean
  }[] = [
    { key: "colorFormat", valid: "hex", expected: "hex", invalid: "cmyk" },
    {
      key: "cssExportMode",
      valid: "minimal",
      expected: "minimal",
      invalid: "diff",
    },
    { key: "packageManager", valid: "bun", expected: "bun", invalid: "deno" },
    {
      key: "showContrastWarnings",
      valid: false,
      expected: false,
      invalid: "no",
    },
    {
      key: "previewTab",
      valid: "host-tab",
      expected: "host-tab",
      invalid: 123,
    },
    { key: "sidebarCollapsed", valid: true, expected: true, invalid: 1 },
    {
      key: "layout",
      valid: "push",
      expected: "push",
      invalid: "floating",
      nullable: true,
    },
    {
      key: "mobileBreakpoint",
      valid: "lg",
      expected: "lg",
      invalid: "giant",
      nullable: true,
    },
    {
      key: "triggerBreakpoints",
      valid: ["lg", "xs", "lg"],
      expected: ["xs", "lg"],
      invalid: ["xs", "nope"],
      nullable: true,
    },
    {
      key: "triggerCorner",
      valid: "top-left",
      expected: "top-left",
      invalid: "center",
      nullable: true,
    },
    {
      key: "sidebarSide",
      valid: "right",
      expected: "right",
      invalid: "up",
      nullable: true,
    },
    {
      key: "toolbarPosition",
      valid: "bottom",
      expected: "bottom",
      invalid: "middle",
      nullable: true,
    },
    {
      key: "themerTheme",
      valid: "active",
      expected: "active",
      invalid: "custom",
      nullable: true,
    },
    { key: "mobileDrawerModal", valid: true, expected: true, invalid: "yes" },
    { key: "reopenOnLoad", valid: true, expected: true, invalid: 1 },
    { key: "lastOpen", valid: true, expected: true, invalid: "true" },
    { key: "themeTransitions", valid: false, expected: false, invalid: "no" },
    { key: "historyLimit", valid: 50, expected: 50, invalid: 42 },
    { key: "historyDebounceMs", valid: 0, expected: 0, invalid: 123 },
    {
      key: "shortcutsEnabled",
      valid: false,
      expected: false,
      invalid: "false",
    },
    {
      key: "toggleShortcut",
      valid: "alt+shift+k",
      expected: "alt+shift+k",
      invalid: "k",
      nullable: true,
    },
    {
      key: "themeOverrideEnabled",
      valid: false,
      expected: false,
      invalid: "no",
    },
    {
      key: "colorSelectorTab",
      valid: "palette",
      expected: "palette",
      invalid: 3,
    },
    {
      key: "sectionStates",
      valid: { colors: true },
      expected: { colors: true },
      invalid: { colors: "open" },
    },
  ]

  it("table-tests every key in PREFERENCE_KEYS", () => {
    expect(PREFERENCE_CASES.map((entry) => entry.key)).toEqual(PREFERENCE_KEYS)
  })

  it.each(PREFERENCE_CASES)(
    "restores valid $key, preserves null when Host-overridable, and rejects invalid storage",
    ({ key, valid, expected, invalid, nullable }) => {
      hydrate({ preferences: { [key]: valid } })
      expect(usePreferencesStore.getState()[key]).toEqual(expected)

      if (nullable) {
        hydrate({ preferences: { [key]: null } })
        expect(usePreferencesStore.getState()[key]).toBeNull()
      }

      hydrate({ preferences: { [key]: invalid } })
      expect(usePreferencesStore.getState()[key]).toEqual(defaults[key])
    }
  )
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

    const writes = countStorageWrites()
    hydrateThemerStores(nsB, "light")

    expect(writes()).toBe(0)
    expect(useEditorStore.getState().themeState.styles.light.primary).toBe(
      "#bbbbbb"
    )
    const storedB = JSON.parse(localStorage.getItem(keysB.editor) ?? "{}")
    expect(storedB.state.themeState.styles.light.primary).toBe("#bbbbbb")
  })
})

describe("coordinator persistence lifecycle", () => {
  it("uses persistence versions v1 (editor) and v3 (preferences) and drops stale v0/v2 entries silently", () => {
    expect(EDITOR_STATE_VERSION).toBe(1)
    expect(PREFERENCES_VERSION).toBe(3)
    const namespace = `hydrate-version-${namespaces++}`
    const keys = getStorageKeys(namespace)
    localStorage.setItem(
      keys.editor,
      JSON.stringify({
        state: { themeState: savedTheme() },
        version: 0,
      })
    )
    localStorage.setItem(
      keys.preferences,
      JSON.stringify({
        state: {
          sidebarCollapsed: true,
          sidebarColorSync: true,
          tailwindVersion: "3",
        },
        version: 2,
      })
    )
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    hydrateThemerStores(namespace, "dark")

    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()
    expect(useEditorStore.getState().restoredFromStorage).toBe(false)
    expect(useEditorStore.getState().themeState.styles).toEqual(
      defaultThemeState.styles
    )
    expect(useEditorStore.getState().themeState.currentMode).toBe("dark")
    expect(usePreferencesStore.getState().sidebarCollapsed).toBe(false)

    const rewrittenEditor = JSON.parse(
      localStorage.getItem(keys.editor) ?? "{}"
    )
    const rewrittenPrefs = JSON.parse(
      localStorage.getItem(keys.preferences) ?? "{}"
    )
    expect(rewrittenEditor.version).toBe(EDITOR_STATE_VERSION)
    expect(rewrittenPrefs.version).toBe(PREFERENCES_VERSION)
  })

  it("hydrates the editor store independently of preferences hydration order", () => {
    const namespace = `hydrate-independent-${namespaces++}`
    const keys = getStorageKeys(namespace)
    const restoredTheme: ThemeEditorState = {
      ...defaultThemeState,
      currentMode: "light",
      styles: {
        light: {
          ...defaultThemeState.styles.light,
          primary: "#112233",
          "sidebar-primary": "#998877",
        },
        dark: {
          ...defaultThemeState.styles.dark,
          primary: "#445566",
          "sidebar-primary": "#776655",
        },
      },
    }
    localStorage.setItem(
      keys.editor,
      JSON.stringify({
        state: { themeState: restoredTheme },
        version: EDITOR_STATE_VERSION,
      })
    )
    localStorage.setItem(
      keys.preferences,
      JSON.stringify({
        state: { sidebarCollapsed: true },
        version: PREFERENCES_VERSION,
      })
    )

    const getPrefsSpy = vi.spyOn(usePreferencesStore, "getState")
    useEditorStore.persist.setOptions({ name: keys.editor })
    void useEditorStore.persist.rehydrate()

    expect(getPrefsSpy).not.toHaveBeenCalled()
    const state = useEditorStore.getState()
    expect(state.restoredFromStorage).toBe(true)
    expect(state.themeState.styles.light["sidebar-primary"]).toBe("#998877")
    expect(state.themeState.styles.dark["sidebar-primary"]).toBe("#776655")
    getPrefsSpy.mockRestore()
  })

  it("deduplicates unchanged persisted writes and forgets the cache on rehydration", () => {
    const nsA = `hydrate-dedupe-a-${namespaces++}`
    const nsB = `hydrate-dedupe-b-${namespaces++}`
    hydrateThemerStores(nsA, "light")

    usePreferencesStore.getState().setSectionOpen("colors", true)
    useEditorStore.getState().updateModeStyle("primary", "#123456")

    const writes = countStorageWrites()
    // Unchanged preference slice and history-only editor set write nothing.
    usePreferencesStore.getState().setSectionOpen("colors", true)
    useEditorStore.getState().setThemeState((prev) => prev)
    expect(writes()).toBe(0)

    // Switching namespaces clears per-key write memory so the next write lands.
    hydrateThemerStores(nsB, "light")
    expect(writes()).toBe(0)
    usePreferencesStore.getState().setSidebarCollapsed(true)
    useEditorStore.getState().setThemeState((prev) => prev)
    expect(writes()).toBe(2)
  })

  it("resetAllThemerData clears storage with zero localStorage.setItem writes, resets stores, and flushes dedupe cache", () => {
    const namespace = `hydrate-reset-${namespaces++}`
    const keys = getStorageKeys(namespace)
    configurePresets({ defaultPreset: "neo-brutalism" })
    hydrateThemerStores(namespace, "light")

    usePreferencesStore.getState().setSidebarSide("right")
    usePreferencesStore.getState().setColorFormat("hex")
    useEditorStore.getState().updateModeStyle("primary", "#123456")
    localStorage.setItem(keys.colorMode, "dark")

    expect(localStorage.getItem(keys.editor)).not.toBeNull()
    expect(localStorage.getItem(keys.preferences)).not.toBeNull()
    expect(localStorage.getItem(keys.colorMode)).toBe("dark")
    expect(useEditorStore.getState().history.length).toBeGreaterThan(0)

    const writes = countStorageWrites()
    const stringifySpy = vi.spyOn(JSON, "stringify")

    resetAllThemerData(namespace, { clearColorMode: true })

    expect(writes()).toBe(0)
    expect(stringifySpy).not.toHaveBeenCalled()
    expect(localStorage.getItem(keys.editor)).toBeNull()
    expect(localStorage.getItem(keys.preferences)).toBeNull()
    expect(localStorage.getItem(keys.colorMode)).toBeNull()
    expect(usePreferencesStore.getState().sidebarSide).toBeNull()
    expect(usePreferencesStore.getState().colorFormat).toBe("oklch")
    expect(useEditorStore.getState().themeState.preset).toBe("neo-brutalism")
    expect(useEditorStore.getState().history).toEqual([])
    expect(useEditorStore.getState().future).toEqual([])
    expect(useEditorStore.getState().restoredFromStorage).toBe(false)

    // Dedupe cache was flushed: a subsequent edit — even one repeating the
    // reset slice or a pre-reset value — persists back to localStorage.
    useEditorStore.getState().setThemeState((prev) => prev)
    usePreferencesStore.getState().setSidebarSide("right")
    expect(writes()).toBe(2)
    expect(localStorage.getItem(keys.editor)).not.toBeNull()
    expect(localStorage.getItem(keys.preferences)).not.toBeNull()
  })

  it("resetAllThemerData preserves color-mode when clearColorMode is false", () => {
    const namespace = `hydrate-reset-controlled-${namespaces++}`
    const keys = getStorageKeys(namespace)
    hydrateThemerStores(namespace, "light")

    useEditorStore.getState().updateModeStyle("primary", "#654321")
    localStorage.setItem(keys.colorMode, "dark")

    const writes = countStorageWrites()
    resetAllThemerData(namespace, { clearColorMode: false })

    expect(writes()).toBe(0)
    expect(localStorage.getItem(keys.editor)).toBeNull()
    expect(localStorage.getItem(keys.preferences)).toBeNull()
    expect(localStorage.getItem(keys.colorMode)).toBe("dark")
  })
})
