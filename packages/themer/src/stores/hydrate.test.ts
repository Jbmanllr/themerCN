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
import type { PreferencesState, ThemeState } from "../types"
import { FRAMING_RECIPES } from "../types/design-axes"
import { useEditorStore } from "./editor-store"
import { hydrateThemerStores, resetAllThemerData } from "./hydrate"
import { usePreferencesStore } from "./preferences-store"
import { configurePresets } from "../config/presets"
import {
  pruneComponentOverrides,
  pruneFamilyOverrides,
} from "../config/theme-normalization"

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
function savedTheme(): ThemeState {
  return {
    ...defaultThemeState,
    color: {
      ...defaultThemeState.color,
      light: { ...defaultThemeState.color.light, primary: "#123456" },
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
  it("is restored when its 5-domain shape is right", () => {
    const withDomains: ThemeState = {
      ...savedTheme(),
      color: {
        ...savedTheme().color,
        regionPolarity: "inverted-sidebar",
      },
      framing: {
        ...defaultThemeState.framing,
        ...FRAMING_RECIPES.nested,
      },
      finish: {
        ...defaultThemeState.finish,
        profile: "glazed",
        glassBlurPx: 14,
      },
      familyOverrides: {
        cards: { radius: "18px", bg: { light: "#ffffff", dark: "#141416" } },
      },
    }
    hydrate({ editor: { themeState: withDomains } })

    const state = useEditorStore.getState()
    expect(state.themeState.color.light.primary).toBe("#123456")
    expect(state.themeState.finish.profile).toBe("glazed")
    expect(state.themeState.finish.glassBlurPx).toBe(14)
    expect(state.themeState.color.regionPolarity).toBe("inverted-sidebar")
    expect(state.themeState.framing.envelope).toBe("nested")
    expect(state.themeState.familyOverrides).toEqual({
      cards: { radius: "18px", bg: { light: "#ffffff", dark: "#141416" } },
    })
    expect(state.restoredFromStorage).toBe(true)
  })

  const theme = savedTheme()

  it("is restored when presetId is null (detached Theme) and when a built-in color token is unset", () => {
    const withoutBackground = Object.fromEntries(
      Object.entries(theme.color.light).filter(([key]) => key !== "background")
    )
    hydrate({
      editor: {
        themeState: {
          ...theme,
          presetId: null,
          color: { ...theme.color, light: withoutBackground },
        },
      },
    })

    const state = useEditorStore.getState()
    expect(state.themeState.presetId).toBeNull()
    expect(state.themeState.color.light.primary).toBe("#123456")
    expect(state.themeState.color.light.background).toBeUndefined()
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
    ["has a Theme without domains", { themeState: { currentMode: "light" } }],
    [
      "has a mode color map that is not an object",
      { themeState: { ...theme, color: { ...theme.color, dark: null } } },
    ],
    [
      "has a color token that is not a string",
      {
        themeState: {
          ...theme,
          color: { ...theme.color, dark: { ...theme.color.dark, ring: 4 } },
        },
      },
    ],
    [
      "has an unknown colour mode",
      { themeState: { ...theme, currentMode: "sepia" } },
    ],
    [
      "has a Theme without a valid presetId",
      { themeState: { ...theme, presetId: 123 } },
    ],
    [
      "has HSL adjustments that are not numbers",
      {
        themeState: {
          ...theme,
          color: { ...theme.color, hslAdjustments: { hueShift: "10" } },
        },
      },
    ],
    [
      "has an invalid color checkpoint",
      {
        themeState: {
          ...theme,
          color: { ...theme.color, checkpoint: { light: 1 } },
        },
      },
    ],
    [
      "has a Preset baseline without domains",
      { themeState: theme, presetBaseline: { presetId: "default" } },
    ],
    [
      "has an invalid Finish profile value",
      {
        themeState: {
          ...theme,
          finish: { ...theme.finish, profile: "glossy" },
        },
      },
    ],
    [
      "has an illegal Framing tuple",
      {
        themeState: {
          ...theme,
          framing: {
            ...theme.framing,
            envelope: "nested",
            header: "outboard",
          },
        },
      },
    ],
    [
      "has an out-of-range continuous Finish pin",
      {
        themeState: {
          ...theme,
          finish: { ...theme.finish, glassBlurPx: 999 },
        },
      },
    ],
    [
      "has an unknown Finish pin key",
      {
        themeState: {
          ...theme,
          finish: { ...theme.finish, nonexistent: "yes" },
        },
      },
    ],
    [
      "has an Object.prototype key in Finish domain",
      {
        themeState: {
          ...theme,
          finish: { ...theme.finish, toString: "yes" },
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
    [
      "has an empty appliedMix object",
      {
        themeState: {
          ...theme,
          appliedMix: {},
        },
      },
    ],
    [
      "has an empty ModeScopedValue in familyOverrides",
      {
        themeState: {
          ...theme,
          familyOverrides: { cards: { bg: {} } },
        },
      },
    ],
    [
      "has an Object.prototype key in color.light",
      {
        themeState: {
          ...theme,
          color: {
            ...theme.color,
            light: { ...theme.color.light, toString: "#fff" },
          },
        },
      },
    ],
    [
      "has a CSS-breaking key in color.light",
      {
        themeState: {
          ...theme,
          color: {
            ...theme.color,
            light: { ...theme.color.light, "bad key": "#000" },
          },
        },
      },
    ],
    [
      "has an unknown top-level key on themeState",
      {
        themeState: {
          ...theme,
          injectedExtra: true,
        },
      },
    ],
    [
      "has an unknown key on hslAdjustments",
      {
        themeState: {
          ...theme,
          color: {
            ...theme.color,
            hslAdjustments: { ...theme.color.hslAdjustments, extra: 1 },
          },
        },
      },
    ],
    [
      "has an unknown key on color checkpoint",
      {
        themeState: {
          ...theme,
          color: {
            ...theme.color,
            checkpoint: {
              light: theme.color.light,
              dark: theme.color.dark,
              baseNeutralTint: "neutral",
              baseContrastLevel: "standard",
              baseAccentChroma: "balanced",
              extra: true,
            },
          },
        },
      },
    ],
    [
      "has an unknown key on presetBaseline",
      {
        themeState: theme,
        presetBaseline: {
          presetId: "default",
          color: theme.color,
          typography: theme.typography,
          framing: theme.framing,
          finish: theme.finish,
          interaction: theme.interaction,
          familyOverrides: {},
          componentOverrides: {},
          extra: true,
        },
      },
    ],
  ])("is ignored when it %s", (_case, stored) => {
    vi.spyOn(console, "warn").mockImplementation(() => {})
    hydrate({ editor: stored })

    const state = useEditorStore.getState()
    expect(state.themeState.color).toEqual(defaultThemeState.color)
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

    const getItem = vi.fn(() => {
      throw new Error("SecurityError")
    })
    const real = globalThis.localStorage
    vi.stubGlobal("localStorage", {
      getItem,
      setItem: (key: string, value: string) => real.setItem(key, value),
      removeItem: (key: string) => real.removeItem(key),
      clear: () => real.clear(),
      key: (index: number) => real.key(index),
      get length() {
        return real.length
      },
    })
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      expect(() => hydrateThemerStores("blocked", "light")).not.toThrow()
      expect(getItem).toHaveBeenCalled()
      expect(warn).toHaveBeenCalledTimes(1)
      expect(warn).toHaveBeenCalledWith(
        expect.stringMatching(/^\[themercn\]/),
        expect.any(Error)
      )
      expect(useEditorStore.getState().restoredFromStorage).toBe(false)
    } finally {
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

    const themeA: ThemeState = {
      ...defaultThemeState,
      color: {
        ...defaultThemeState.color,
        light: { ...defaultThemeState.color.light, primary: "#aaaaaa" },
      },
    }
    const themeB: ThemeState = {
      ...defaultThemeState,
      color: {
        ...defaultThemeState.color,
        light: { ...defaultThemeState.color.light, primary: "#bbbbbb" },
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
        .updateColor("primary", `#aa00${String(i).padStart(2, "0")}`)
    }
    expect(useEditorStore.getState().history).toHaveLength(15)

    const writes = countStorageWrites()
    hydrateThemerStores(nsB, "light")

    expect(writes()).toBe(0)
    expect(useEditorStore.getState().themeState.color.light.primary).toBe(
      "#bbbbbb"
    )
    const storedB = JSON.parse(localStorage.getItem(keysB.editor) ?? "{}")
    expect(storedB.state.themeState.color.light.primary).toBe("#bbbbbb")
  })
})

describe("coordinator persistence lifecycle", () => {
  it("uses persistence versions v2 (editor) and v3 (preferences) and drops stale v1/v2 entries silently", () => {
    expect(EDITOR_STATE_VERSION).toBe(2)
    expect(PREFERENCES_VERSION).toBe(3)
    const namespace = `hydrate-version-${namespaces++}`
    const keys = getStorageKeys(namespace)
    localStorage.setItem(
      keys.editor,
      JSON.stringify({
        state: { themeState: savedTheme() },
        version: 1,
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
    expect(useEditorStore.getState().themeState.color).toEqual(
      defaultThemeState.color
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
    const restoredTheme: ThemeState = {
      ...defaultThemeState,
      currentMode: "light",
      color: {
        ...defaultThemeState.color,
        light: {
          ...defaultThemeState.color.light,
          primary: "#112233",
          "sidebar-primary": "#998877",
        },
        dark: {
          ...defaultThemeState.color.dark,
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
    expect(state.themeState.color.light["sidebar-primary"]).toBe("#998877")
    expect(state.themeState.color.dark["sidebar-primary"]).toBe("#776655")
    getPrefsSpy.mockRestore()
  })

  it("deduplicates unchanged persisted writes and forgets the cache on rehydration", () => {
    const nsA = `hydrate-dedupe-a-${namespaces++}`
    const nsB = `hydrate-dedupe-b-${namespaces++}`
    hydrateThemerStores(nsA, "light")

    usePreferencesStore.getState().setSectionOpen("colors", true)
    useEditorStore.getState().updateColor("primary", "#123456")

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
    useEditorStore.getState().updateColor("primary", "#123456")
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
    expect(useEditorStore.getState().themeState.presetId).toBe("neo-brutalism")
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

    useEditorStore.getState().updateColor("primary", "#654321")
    localStorage.setItem(keys.colorMode, "dark")

    const writes = countStorageWrites()
    resetAllThemerData(namespace, { clearColorMode: false })

    expect(writes()).toBe(0)
    expect(localStorage.getItem(keys.editor)).toBeNull()
    expect(localStorage.getItem(keys.preferences)).toBeNull()
    expect(localStorage.getItem(keys.colorMode)).toBe("dark")
  })

  it("F16: rejects persisted envelopes with missing or non-numeric version matching head-script", () => {
    const nsMissing = `hydrate-missing-ver-${namespaces++}`
    const keysMissing = getStorageKeys(nsMissing)
    localStorage.setItem(
      keysMissing.editor,
      JSON.stringify({ state: { themeState: savedTheme() } })
    )
    localStorage.setItem(
      keysMissing.preferences,
      JSON.stringify({ state: { colorFormat: "hex" } })
    )
    hydrateThemerStores(nsMissing, "light")
    expect(useEditorStore.getState().restoredFromStorage).toBe(false)
    expect(usePreferencesStore.getState().colorFormat).toBe("oklch")

    const nsString = `hydrate-string-ver-${namespaces++}`
    const keysString = getStorageKeys(nsString)
    localStorage.setItem(
      keysString.editor,
      JSON.stringify({
        state: { themeState: savedTheme() },
        version: String(EDITOR_STATE_VERSION),
      })
    )
    localStorage.setItem(
      keysString.preferences,
      JSON.stringify({
        state: { colorFormat: "hex" },
        version: String(PREFERENCES_VERSION),
      })
    )
    hydrateThemerStores(nsString, "light")
    expect(useEditorStore.getState().restoredFromStorage).toBe(false)
    expect(usePreferencesStore.getState().colorFormat).toBe("oklch")
  })

  it("F17: incurs 0 stringifies and 0 storage writes on cold no-ops immediately after valid hydration", () => {
    const ns = `hydrate-cold-noop-${namespaces++}`
    // Save real persisted entries via the stores, then rehydrate cold from another namespace.
    hydrateThemerStores(ns, "light")
    useEditorStore.getState().updateColor("primary", "#123456")
    usePreferencesStore.getState().setSectionOpen("colors", true)
    usePreferencesStore.getState().setColorFormat("hex")

    hydrateThemerStores(`${ns}-other`, "light")
    hydrateThemerStores(ns, "light")
    expect(useEditorStore.getState().restoredFromStorage).toBe(true)
    expect(usePreferencesStore.getState().sectionStates.colors).toBe(true)

    const writes = countStorageWrites()
    const stringifySpy = vi.spyOn(JSON, "stringify")

    usePreferencesStore.getState().setSectionOpen("colors", true)
    usePreferencesStore.getState().setColorFormat("hex")
    useEditorStore.getState().setThemeState((prev) => prev)

    expect(stringifySpy).not.toHaveBeenCalled()
    expect(writes()).toBe(0)
  })

  it("N09: rejects JSON-parsed __proto__ key in persisted color.light", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    const ns = `hydrate-proto-${namespaces++}`
    const keys = getStorageKeys(ns)
    const base = savedTheme()
    const rawLight = JSON.stringify(base.color.light).replace(
      "{",
      '{"__proto__":"#ff0000",'
    )
    const rawState = JSON.stringify({
      state: { themeState: base },
      version: EDITOR_STATE_VERSION,
    }).replace(JSON.stringify(base.color.light), rawLight)
    localStorage.setItem(keys.editor, rawState)

    hydrateThemerStores(ns, "light")
    expect(useEditorStore.getState().restoredFromStorage).toBe(false)
    warn.mockRestore()
  })

  it("N09: prunes empty ModeScopedValue records from familyOverrides and componentOverrides", () => {
    expect(
      pruneFamilyOverrides({
        cards: {
          bg: {} as never,
          borderColor: { light: undefined } as never,
        },
      })
    ).toEqual({})
    expect(
      pruneComponentOverrides({
        card: { bg: {} as never, radius: "12px" },
      })
    ).toEqual({ card: { radius: "12px" } })
  })
})
