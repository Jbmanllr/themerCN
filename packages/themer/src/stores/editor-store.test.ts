// @vitest-environment happy-dom
// Proves the editor store's contract: the undo rules (configurable historyLimit
// defaulting to DEFAULT_HISTORY_LIMIT, historyDebounceMs defaulting to
// DEFAULT_HISTORY_DEBOUNCE_MS, mode-only changes not recorded,
// redo dropped on any recorded edit), preset apply and reset, the
// shared-style and CSS import actions, default-preset adoption,
// refreshUntouchedPreset, Host extra colours in the theme, and the stored
// entry.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { defaultHSLAdjustments, defaultThemeState } from "../config/defaults"
import { EDITOR_STATE_VERSION, getStorageKeys } from "../config/constants"
import {
  DEFAULT_HISTORY_DEBOUNCE_MS,
  DEFAULT_HISTORY_LIMIT,
} from "../config/settings"
import { configurePresets, resolvePresetStyles } from "../config/presets"
import {
  isOnPreset,
  selectCanRedo,
  selectIsOnPreset,
} from "../selectors/editor-selectors"
import type { EditorStore, ThemeEditorState } from "../types"
import { useEditorStore } from "./editor-store"
import { hydrateThemerStores } from "./hydrate"
import { usePreferencesStore } from "./preferences-store"

const store = useEditorStore

/** The unsaved mark. */
function hasUnsavedChanges(state: EditorStore) {
  return !isOnPreset(state.themeState)
}

function setRadius(value: string) {
  store.getState().setThemeState((prev) => ({
    ...prev,
    styles: {
      ...prev.styles,
      light: { ...prev.styles.light, radius: value },
    },
  }))
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date("2026-10-03T12:00:00Z"))
  configurePresets({})
  usePreferencesStore.getState().resetPreferences()
  store.setState({
    themeState: defaultThemeState,
    themeCheckpoint: null,
    presetBaseline: null,
    history: [],
    future: [],
    restoredFromStorage: false,
  })
})

afterEach(() => {
  usePreferencesStore.getState().resetPreferences()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/**
 * Hydrates the editor store from empty storage under the default namespace,
 * keeping the state set in beforeEach: persist writes nothing before a
 * hydration, so a test of what a set stores starts here.
 */
function hydrateEmpty() {
  const { themeState } = store.getState()
  localStorage.clear()
  hydrateThemerStores("themercn", themeState.currentMode)
  store.setState({ themeState })
}

/**
 * Counts localStorage.setItem calls from here on, through a stand-in for
 * localStorage that forwards every call (a spy on the storage instance would
 * be stored as an item).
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

describe("undo history", () => {
  it("batches changes within the debounce window into one entry", () => {
    setRadius("1rem")
    vi.advanceTimersByTime(DEFAULT_HISTORY_DEBOUNCE_MS - 100)
    setRadius("2rem")
    expect(store.getState().history).toHaveLength(1)

    vi.advanceTimersByTime(DEFAULT_HISTORY_DEBOUNCE_MS)
    setRadius("3rem")
    expect(store.getState().history).toHaveLength(2)

    store.getState().undo()
    expect(store.getState().themeState.styles.light.radius).toBe("2rem")
    store.getState().undo()
    expect(store.getState().themeState.styles.light.radius).toBe(
      defaultThemeState.styles.light.radius
    )
    store.getState().redo()
    expect(store.getState().themeState.styles.light.radius).toBe("2rem")
  })

  it("drops redo on an edit batched into the last entry", () => {
    setRadius("1rem")
    vi.advanceTimersByTime(DEFAULT_HISTORY_DEBOUNCE_MS)
    setRadius("2rem")
    vi.advanceTimersByTime(DEFAULT_HISTORY_DEBOUNCE_MS)
    store.getState().undo()
    store.getState().undo()
    store.getState().redo()
    expect(store.getState().future).toHaveLength(1)

    // Inside the window of the entry redo just recorded: batched, not new.
    vi.advanceTimersByTime(DEFAULT_HISTORY_DEBOUNCE_MS - 100)
    setRadius("4rem")
    expect(store.getState().history).toHaveLength(1)
    expect(store.getState().future).toEqual([])
    expect(selectCanRedo(store.getState())).toBe(false)
  })

  it(`keeps at most ${DEFAULT_HISTORY_LIMIT} entries`, () => {
    for (let i = 0; i < DEFAULT_HISTORY_LIMIT + 5; i++) {
      setRadius(`${i}px`)
      vi.advanceTimersByTime(DEFAULT_HISTORY_DEBOUNCE_MS)
    }
    expect(store.getState().history).toHaveLength(DEFAULT_HISTORY_LIMIT)
  })

  it("does not record a change of mode only", () => {
    store.getState().setThemeState((prev) => ({
      ...prev,
      currentMode: "dark",
    }))
    store.getState().setCurrentMode("light")
    expect(store.getState().history).toHaveLength(0)
  })

  it("records a history-only set without touching the stored entry", () => {
    hydrateEmpty()
    setRadius("1rem")
    vi.advanceTimersByTime(DEFAULT_HISTORY_DEBOUNCE_MS)
    setRadius("2rem")
    store.getState().undo()
    const { themeState, history } = store.getState()
    const writes = countStorageWrites()

    store.getState().setThemeState((prev) => prev)

    const state = store.getState()
    expect(state.themeState).toBe(themeState)
    expect(state.history).toHaveLength(history.length + 1)
    expect(state.future).toEqual([])
    expect(writes()).toBe(0)
  })

  it("stores a new Theme state equal in content to the last, once", () => {
    hydrateEmpty()
    setRadius("1rem")
    const writes = countStorageWrites()

    store.getState().setThemeState((prev) => ({ ...prev }))

    expect(writes()).toBe(1)
  })

  it("changes nothing on an undo or a redo with nothing to restore", () => {
    const before = store.getState()

    store.getState().undo()
    store.getState().redo()

    expect(store.getState()).toBe(before)
  })

  it("keeps the current mode when undoing", () => {
    setRadius("1rem")
    store.getState().setCurrentMode("dark")
    store.getState().undo()
    expect(store.getState().themeState.currentMode).toBe("dark")
  })
})

describe("presets", () => {
  it("applies resolved styles with an undo entry and a new checkpoint", () => {
    store.getState().applyThemePreset("neo-brutalism")
    const state = store.getState()
    expect(state.themeState.preset).toBe("neo-brutalism")
    expect(state.themeState.styles).toEqual(
      resolvePresetStyles("neo-brutalism")
    )
    expect(state.themeCheckpoint).toBe(state.themeState)
    expect(state.history).toHaveLength(1)
    expect(hasUnsavedChanges(state)).toBe(false)
  })

  it("ignores an unknown preset id", () => {
    store.getState().applyThemePreset("no-such-preset")
    expect(store.getState().themeState).toBe(defaultThemeState)
  })

  it("reports unsaved changes against the resolved preset", () => {
    store.getState().applyThemePreset("neo-brutalism")
    store.getState().updateCommonStyle("radius", "2rem")
    expect(hasUnsavedChanges(store.getState())).toBe(true)
  })

  it("resets to the preset and clears history", () => {
    store.getState().applyThemePreset("neo-brutalism")
    store.getState().updateCommonStyle("radius", "2rem")
    store.getState().resetToCurrentPreset()
    const state = store.getState()
    expect(state.themeState.styles).toEqual(
      resolvePresetStyles("neo-brutalism")
    )
    expect(state.history).toHaveLength(0)
  })

  it("resets a stale preset id to the host's default preset", () => {
    configurePresets({ defaultPreset: "neo-brutalism" })
    store.setState({
      themeState: { ...defaultThemeState, preset: "removed-host-preset" },
    })
    store.getState().resetToCurrentPreset()
    expect(store.getState().themeState.preset).toBe("neo-brutalism")
  })
})

describe("isOnPreset", () => {
  it("counts a missing HSL adjustment as neutral", () => {
    store.getState().applyThemePreset("neo-brutalism")
    const withoutHsl = { ...store.getState().themeState }
    delete withoutHsl.hslAdjustments
    expect(isOnPreset(withoutHsl)).toBe(true)
    expect(
      isOnPreset({
        ...withoutHsl,
        hslAdjustments: { ...defaultHSLAdjustments, hueShift: 10 },
      })
    ).toBe(false)
  })

  it("follows a Host Preset re-registration with no Theme change", () => {
    const brand = (primary: string) => ({
      id: "brand",
      label: "Brand",
      styles: { light: { primary }, dark: {} },
    })
    configurePresets({ presets: [brand("#111111")] })
    store.getState().applyThemePreset("brand")
    expect(selectIsOnPreset(store.getState())).toBe(true)

    configurePresets({ presets: [brand("#222222")] })
    expect(selectIsOnPreset(store.getState())).toBe(false)

    configurePresets({ presets: [brand("#111111")] })
    expect(selectIsOnPreset(store.getState())).toBe(true)
  })

  it("detects per-mode shadow-opacity edits independently", () => {
    expect(selectIsOnPreset(store.getState())).toBe(true)
    store.getState().updateModeStyle("shadow-opacity", "0.4")
    expect(store.getState().themeState.styles.light["shadow-opacity"]).toBe(
      "0.4"
    )
    expect(store.getState().themeState.styles.dark["shadow-opacity"]).toBe(
      "0.25"
    )
    expect(selectIsOnPreset(store.getState())).toBe(false)

    store.getState().setCurrentMode("dark")
    store.getState().updateModeStyle("shadow-opacity", "0.5")
    expect(store.getState().themeState.styles.dark["shadow-opacity"]).toBe(
      "0.5"
    )
    expect(store.getState().themeState.styles.light["shadow-opacity"]).toBe(
      "0.4"
    )
  })
})

describe("updateCommonStyle", () => {
  it("writes the value to both modes in one undo entry", () => {
    store.getState().updateCommonStyle("letter-spacing", "0.02em")
    const { styles } = store.getState().themeState
    expect(styles.light["letter-spacing"]).toBe("0.02em")
    expect(styles.dark["letter-spacing"]).toBe("0.02em")
    expect(store.getState().history).toHaveLength(1)
  })

  it("builds on the latest state, not a stale snapshot", () => {
    store.getState().updateCommonStyle("radius", "1rem")
    store.getState().updateCommonStyle("shadow-blur", "8px")
    const { styles } = store.getState().themeState
    expect(styles.dark.radius).toBe("1rem")
    expect(styles.dark["shadow-blur"]).toBe("8px")
  })
})

describe("updateModeStyle", () => {
  it("writes the value to the mode the editor shows, in one undo entry", () => {
    const before = store.getState().themeState.styles
    store.getState().setCurrentMode("dark")

    store.getState().updateModeStyle("primary", "#123456")

    const { styles } = store.getState().themeState
    expect(styles.dark.primary).toBe("#123456")
    expect(styles.light.primary).toBe(before.light.primary)
    expect(store.getState().history).toHaveLength(1)
  })

  it("sets a Host extra colour as it sets a built-in one", () => {
    store.getState().updateModeStyle("signal", "#ff8800")
    const { styles } = store.getState().themeState
    expect(styles.light.signal).toBe("#ff8800")
    expect(styles.dark.signal).toBeUndefined()
  })
})

describe("setHslAdjustments", () => {
  const hue60 = { hueShift: 60, saturationScale: 1, lightnessScale: 1 }

  it("adjusts from the Theme as it was before the first adjustment", () => {
    store.getState().updateModeStyle("primary", "#ff0000")
    const before = store.getState().themeState.styles

    store.getState().setHslAdjustments(hue60)
    const once = store.getState().themeState.styles.light.primary
    expect(once).not.toBe("#ff0000")
    expect(store.getState().themeState.hslAdjustments).toEqual(hue60)

    // A second step recomputes from the same base: it does not compound.
    store.getState().setHslAdjustments(hue60)
    expect(store.getState().themeState.styles.light.primary).toBe(once)

    store.getState().setHslAdjustments(defaultHSLAdjustments)
    expect(store.getState().themeState.styles).toEqual(before)
  })

  it("takes a new base once an edit follows a return to neutral", () => {
    store.getState().setHslAdjustments(hue60)
    store.getState().setHslAdjustments(defaultHSLAdjustments)
    store.getState().updateModeStyle("primary", "#00ff00")

    store.getState().setHslAdjustments(hue60)
    store.getState().setHslAdjustments(defaultHSLAdjustments)
    expect(store.getState().themeState.styles.light.primary).toBe("#00ff00")
  })
})

describe("importThemeStyles", () => {
  it("merges onto the current styles with history, checkpoint and HSL reset", () => {
    store.setState({
      themeState: {
        ...defaultThemeState,
        hslAdjustments: { hueShift: 30, saturationScale: 1, lightnessScale: 1 },
      },
    })
    setRadius("2rem")
    vi.advanceTimersByTime(DEFAULT_HISTORY_DEBOUNCE_MS)

    store.getState().importThemeStyles({
      light: { primary: "#111111", "font-sans": "Inter, sans-serif" },
      dark: { primary: "#eeeeee" },
    })
    const state = store.getState()
    expect(state.themeState.styles.light.radius).toBe("2rem")
    expect(state.themeState.styles.light.primary).toBe("#111111")
    expect(state.themeState.styles.dark.primary).toBe("#eeeeee")
    // Shared keys declared only in :root reach dark too.
    expect(state.themeState.styles.dark["font-sans"]).toBe("Inter, sans-serif")
    expect(state.themeState.hslAdjustments).toEqual(defaultHSLAdjustments)
    expect(state.themeCheckpoint).toBe(state.themeState)
    expect(state.history).toHaveLength(2)
  })

  it("starts from the default preset when replacing", () => {
    setRadius("2rem")
    store
      .getState()
      .importThemeStyles({ light: { primary: "#111111" } }, { replace: true })
    const { styles } = store.getState().themeState
    expect(styles.light.radius).toBe(
      resolvePresetStyles("default").light.radius
    )
    expect(styles.light.primary).toBe("#111111")
  })

  it("applies imported Layer 2 axes, Layer 3 overrides, Family Overrides, and preset atomically in one undo entry", () => {
    store.getState().importThemeStyles(
      {
        light: { primary: "#2244ff", "shadow-opacity": "0.08" },
        dark: { primary: "#88aaff", "shadow-opacity": "0.35" },
        axes: { framing: "detached", finish: "glazed" },
        overrides: { borderWidth: "2px", framePad: "10px" },
        familyOverrides: {
          cards: { radius: "18px", framing: "sleeve" },
          buttons: { fontWeight: "700" },
        },
        preset: "luminous",
      },
      { replace: true }
    )
    const state = store.getState()
    expect(state.themeState.preset).toBe("luminous")
    expect(state.themeState.axes.framing).toBe("detached")
    expect(state.themeState.axes.finish).toBe("glazed")
    expect(state.themeState.overrides.borderWidth).toBe("2px")
    expect(state.themeState.familyOverrides.cards).toEqual({
      radius: "18px",
      framing: "sleeve",
    })
    expect(state.themeState.familyOverrides.buttons?.fontWeight).toBe("700")
    expect(state.themeState.styles.light["shadow-opacity"]).toBe("0.08")
    expect(state.themeState.styles.dark["shadow-opacity"]).toBe("0.35")
    expect(state.history).toHaveLength(1)

    // Single undo reverts all 3 layers atomically.
    store.getState().undo()
    expect(store.getState().themeState.axes.framing).toBe("unified")
    expect(store.getState().themeState.familyOverrides).toEqual({})
  })
})

describe("adoptDefaultPreset", () => {
  it("starts a fresh store on the host preset without an undo entry", () => {
    store.getState().adoptDefaultPreset("neo-brutalism")
    const state = store.getState()
    expect(state.themeState.preset).toBe("neo-brutalism")
    expect(state.history).toHaveLength(0)
    expect(state.themeCheckpoint).toBe(state.themeState)
    expect(state.presetBaseline).toEqual({
      preset: "neo-brutalism",
      styles: state.themeState.styles,
      axes: state.themeState.axes,
      overrides: state.themeState.overrides,
      familyOverrides: state.themeState.familyOverrides,
    })
    expect(hasUnsavedChanges(state)).toBe(false)
  })

  it("leaves a fresh store alone for an unknown Preset id", () => {
    const before = store.getState()
    store.getState().adoptDefaultPreset("no-such-preset")
    expect(store.getState()).toBe(before)
  })

  it("leaves a restored or edited store alone", () => {
    store.setState({ restoredFromStorage: true })
    store.getState().adoptDefaultPreset("neo-brutalism")
    expect(store.getState().themeState.preset).toBe("default")

    store.setState({ restoredFromStorage: false })
    setRadius("2rem")
    store.getState().adoptDefaultPreset("neo-brutalism")
    expect(store.getState().themeState.preset).toBe("default")
  })
})

describe("a fresh store", () => {
  beforeEach(() => {
    store.setState(store.getInitialState(), true)
  })

  it("starts on its default Theme's own Preset baseline", () => {
    const { themeState, presetBaseline } = store.getState()
    expect(presetBaseline).toEqual({
      preset: themeState.preset,
      styles: themeState.styles,
      axes: themeState.axes,
      overrides: themeState.overrides,
      familyOverrides: themeState.familyOverrides,
    })
    expect(hasUnsavedChanges(store.getState())).toBe(false)
  })

  it("has nothing for the refresh of its untouched Preset to set", () => {
    const sets = vi.fn()
    const unsubscribe = store.subscribe(sets)
    store.getState().refreshUntouchedPreset()
    unsubscribe()

    expect(sets).not.toHaveBeenCalled()
  })
})

describe("host extra colours in the theme", () => {
  const brand = {
    id: "brand",
    label: "Brand",
    styles: {
      light: { primary: "#111111", signal: "#3457FF" },
      dark: { signal: "#6E86FF" },
    },
  }
  const plain = {
    id: "plain",
    label: "Plain",
    styles: { light: { primary: "#222222" }, dark: {} },
  }

  beforeEach(() => {
    configurePresets({ presets: [brand, plain] })
  })

  it("carries a preset's extras and leaves them absent on a preset without", () => {
    store.getState().applyThemePreset("brand")
    expect(store.getState().themeState.styles.light.signal).toBe("#3457FF")
    expect(store.getState().themeState.styles.dark.signal).toBe("#6E86FF")

    store.getState().applyThemePreset("plain")
    const { light, dark } = store.getState().themeState.styles
    expect("signal" in light).toBe(false)
    expect("signal" in dark).toBe(false)
  })

  it("undoes an extra edit and counts it as unsaved", () => {
    store.getState().applyThemePreset("plain")
    vi.advanceTimersByTime(DEFAULT_HISTORY_DEBOUNCE_MS)
    store.getState().setThemeState((prev) => ({
      ...prev,
      styles: {
        ...prev.styles,
        light: { ...prev.styles.light, success: "#3F6B4A" },
      },
    }))
    expect(hasUnsavedChanges(store.getState())).toBe(true)

    store.getState().undo()
    expect("success" in store.getState().themeState.styles.light).toBe(false)
    expect(hasUnsavedChanges(store.getState())).toBe(false)
  })
})

describe("refreshUntouchedPreset", () => {
  const v1 = {
    id: "brand",
    label: "Brand",
    styles: { light: { destructive: "#FF927F" }, dark: {} },
  }
  const v2 = {
    ...v1,
    styles: { light: { destructive: "#B23A2A", signal: "#3457FF" }, dark: {} },
  }

  // A restored session: the preset was applied (which records the baseline
  // refreshUntouchedPreset compares with), then the page reloaded.
  function restoreOn(
    preset: typeof v1,
    edit?: (s: ThemeEditorState) => ThemeEditorState
  ) {
    configurePresets({ presets: [preset] })
    store.getState().applyThemePreset(preset.id)
    const applied: ThemeEditorState = {
      ...store.getState().themeState,
      currentMode: "dark",
    }
    store.setState({
      themeState: edit ? edit(applied) : structuredClone(applied),
      themeCheckpoint: applied,
      history: [],
      restoredFromStorage: true,
    })
  }

  it("brings an unedited stored preset up to its changed source", () => {
    restoreOn(v1)
    configurePresets({ presets: [v2] })
    store.getState().refreshUntouchedPreset()

    const { themeState, themeCheckpoint, presetBaseline, history } =
      store.getState()
    expect(themeState.styles.light.destructive).toBe("#B23A2A")
    expect(themeState.styles.light.signal).toBe("#3457FF")
    expect(themeState.currentMode).toBe("dark")
    expect(themeCheckpoint).toBe(themeState)
    expect(presetBaseline?.preset).toBe("brand")
    expect(presetBaseline?.styles).toEqual(themeState.styles)
    expect(history).toEqual([])
  })

  it("leaves an edited theme alone", () => {
    restoreOn(v1, (state) => ({
      ...state,
      styles: {
        ...state.styles,
        light: { ...state.styles.light, primary: "#000000" },
      },
    }))
    configurePresets({ presets: [v2] })
    store.getState().refreshUntouchedPreset()

    const { light } = store.getState().themeState.styles
    expect(light.destructive).toBe("#FF927F")
    expect(light.primary).toBe("#000000")
  })

  it("seeds the baseline of a stored theme that already is its preset", () => {
    configurePresets({ presets: [v1] })
    store.setState({
      themeState: {
        ...defaultThemeState,
        preset: "brand",
        styles: structuredClone(resolvePresetStyles("brand")),
      },
      presetBaseline: null,
      restoredFromStorage: true,
    })
    store.getState().refreshUntouchedPreset()
    expect(store.getState().presetBaseline?.preset).toBe("brand")

    configurePresets({ presets: [v2] })
    store.getState().refreshUntouchedPreset()
    expect(store.getState().themeState.styles.light.destructive).toBe("#B23A2A")
  })

  it("keeps an imported theme", () => {
    restoreOn(v1)
    store.getState().importThemeStyles({ light: { primary: "#FF0000" } })
    configurePresets({ presets: [v2] })
    store.getState().refreshUntouchedPreset()

    const { light } = store.getState().themeState.styles
    expect(light.primary).toBe("#FF0000")
    expect(light.destructive).toBe("#FF927F")
  })

  it("keeps a state undo restored", () => {
    restoreOn(v1)
    store.getState().importThemeStyles({ light: { primary: "#FF0000" } })
    vi.advanceTimersByTime(DEFAULT_HISTORY_DEBOUNCE_MS)
    setRadius("2rem")
    store.getState().undo()
    expect(store.getState().themeState.styles.light.primary).toBe("#FF0000")

    configurePresets({ presets: [v2] })
    store.getState().refreshUntouchedPreset()
    expect(store.getState().themeState.styles.light.primary).toBe("#FF0000")
  })

  it("keeps an edit after HSL returns to neutral", () => {
    restoreOn(v1)
    store.getState().updateCommonStyle("radius", "2rem")
    store.getState().setThemeState((prev) => ({
      ...prev,
      styles: {
        ...prev.styles,
        light: { ...prev.styles.light, primary: "#000000" },
      },
    }))
    // The HSL controls adjust the edited theme, then come back to neutral:
    // the styles equal the checkpoint again.
    store.getState().setHslAdjustments({
      hueShift: 30,
      saturationScale: 1,
      lightnessScale: 1,
    })
    store.getState().setHslAdjustments(defaultHSLAdjustments)

    configurePresets({ presets: [v2] })
    store.getState().refreshUntouchedPreset()
    const { light } = store.getState().themeState.styles
    expect(light.primary).toBe("#000000")
    expect(light.radius).toBe("2rem")
  })
})

describe("the stored entry", () => {
  const brand = {
    id: "brand",
    label: "Brand",
    styles: { light: { primary: "#111111" }, dark: {} },
  }

  /** The keys of the stored entry's state under `namespace`. */
  function storedKeys(namespace = "themercn") {
    const raw = localStorage.getItem(getStorageKeys(namespace).editor)
    return raw === null ? null : Object.keys(JSON.parse(raw).state)
  }

  function seed(namespace: string, themeState: ThemeEditorState) {
    localStorage.setItem(
      getStorageKeys(namespace).editor,
      JSON.stringify({ state: { themeState }, version: EDITOR_STATE_VERSION })
    )
  }

  beforeEach(() => {
    configurePresets({ presets: [brand] })
  })

  afterEach(() => {
    localStorage.clear()
    hydrateThemerStores("themercn", "light")
  })

  it("stores the Theme and resolvedRestore alone after each action that puts a Preset on it", () => {
    store.getState().adoptDefaultPreset("neo-brutalism")
    expect(storedKeys()).toEqual(["themeState", "resolvedRestore"])

    store.getState().applyThemePreset("brand")
    expect(storedKeys()).toEqual(["themeState", "resolvedRestore"])

    store.getState().updateCommonStyle("radius", "2rem")
    store.getState().resetToCurrentPreset()
    expect(storedKeys()).toEqual(["themeState", "resolvedRestore"])

    configurePresets({
      presets: [
        { ...brand, styles: { light: { primary: "#222222" }, dark: {} } },
      ],
    })
    store.getState().refreshUntouchedPreset()
    expect(store.getState().themeState.styles.light.primary).toBe("#222222")
    expect(storedKeys()).toEqual(["themeState", "resolvedRestore"])
  })

  it("stores the Theme and resolvedRestore alone once a stored Theme gets its baseline", () => {
    store.setState({
      themeState: {
        ...defaultThemeState,
        preset: "brand",
        styles: structuredClone(resolvePresetStyles("brand")),
      },
    })
    store.setState({ themeCheckpoint: store.getState().themeState })

    store.getState().refreshUntouchedPreset()

    expect(store.getState().presetBaseline?.preset).toBe("brand")
    expect(storedKeys()).toEqual(["themeState", "resolvedRestore"])
  })

  it("restores a Theme stored alone so the next set stores it alone again", () => {
    const themeState: ThemeEditorState = {
      ...defaultThemeState,
      preset: "brand",
      styles: structuredClone(resolvePresetStyles("brand")),
    }
    seed("first", themeState)
    seed("second", themeState)

    // A load, then a storageNamespace switch.
    for (const namespace of ["first", "second"]) {
      hydrateThemerStores(namespace, themeState.currentMode)
      const restored = store.getState()
      expect(restored.themeCheckpoint).toBe(restored.themeState)
      expect(restored.presetBaseline?.styles).toBe(restored.themeState.styles)

      // The first write after a hydration always reaches storage.
      store.getState().setThemeState((prev) => prev)

      expect(storedKeys(namespace)).toEqual(["themeState", "resolvedRestore"])
    }
  })
})

describe("configurable undo history limit and debounce (#194)", () => {
  it("caps recorded undo history to historyLimit and trims in-memory history immediately when lowered", () => {
    store.getState().setHistoryLimit(50)
    for (let i = 0; i < 15; i++) {
      vi.advanceTimersByTime(600)
      store
        .getState()
        .updateModeStyle("primary", `#0000${String(i).padStart(2, "0")}`)
    }
    expect(store.getState().history).toHaveLength(15)

    // Lowering historyLimit trims existing history immediately to the most recent 10 entries.
    store.getState().setHistoryLimit(10)
    expect(store.getState().history).toHaveLength(10)

    // Subsequent edits stay capped at 10.
    vi.advanceTimersByTime(600)
    store.getState().updateModeStyle("primary", "#112233")
    expect(store.getState().history).toHaveLength(10)
  })

  it("batches rapid edits using historyDebounceMs and records every edit separately at 0 ms", () => {
    // 0 ms: every edit creates its own undo entry, even within the same millisecond.
    usePreferencesStore.getState().setHistoryDebounceMs(0)
    store.getState().updateModeStyle("primary", "#111111")
    store.getState().updateModeStyle("primary", "#222222")
    store.getState().updateModeStyle("primary", "#333333")
    expect(store.getState().history).toHaveLength(3)

    // 1500 ms: edits 800 ms apart batch into one entry; 1600 ms apart creates a new entry.
    store.setState({ history: [], future: [] })
    usePreferencesStore.getState().setHistoryDebounceMs(1500)
    store.getState().updateModeStyle("primary", "#444444")
    vi.advanceTimersByTime(800)
    store.getState().updateModeStyle("primary", "#555555")
    expect(store.getState().history).toHaveLength(1)

    vi.advanceTimersByTime(1600)
    store.getState().updateModeStyle("primary", "#666666")
    expect(store.getState().history).toHaveLength(2)
  })
})

describe("3-layer Design Axes, Layer 3 overrides, Family Overrides & Harmonize (#229)", () => {
  it("setDesignAxis auto-clears dependent child overrides in one store commit while preserving orthogonal overrides", () => {
    store.getState().setExpertOverride("material", "liquid-glass")
    store.getState().setExpertOverride("glassBlurPx", 22)
    store.getState().setExpertOverride("regionPolarity", "inverted-sidebar")
    store.getState().setExpertOverride("focusRing", "soft-glow")

    const listener = vi.fn()
    const unsubscribe = store.subscribe(listener)
    try {
      store.getState().setDesignAxis("finish", "graphic")
    } finally {
      unsubscribe()
    }

    expect(listener).toHaveBeenCalledTimes(1)
    const { axes, overrides } = store.getState().themeState
    expect(axes.finish).toBe("graphic")
    expect(overrides.material).toBeUndefined()
    expect(overrides.glassBlurPx).toBeUndefined()
    expect("material" in overrides).toBe(false)
    expect(overrides.regionPolarity).toBe("inverted-sidebar")
    expect(overrides.focusRing).toBe("soft-glow")

    // preserveOverrides keeps dependent child overrides intact.
    store.getState().setExpertOverride("elevation", "soft")
    store
      .getState()
      .setDesignAxis("finish", "molded", { preserveOverrides: true })
    expect(store.getState().themeState.axes.finish).toBe("molded")
    expect(store.getState().themeState.overrides.elevation).toBe("soft")
  })

  it("clears stateResponse when motion switches to instant and writes C8 geometric font stack", () => {
    store.getState().setExpertOverride("stateResponse", "lift")
    store.getState().setDesignAxis("motion", "fluid")
    expect(store.getState().themeState.overrides.stateResponse).toBe("lift")

    store.getState().setDesignAxis("motion", "instant")
    expect(store.getState().themeState.overrides.stateResponse).toBeUndefined()

    store.getState().setDesignAxis("typographyPairing", "geometric")
    const { styles } = store.getState().themeState
    expect(styles.light["font-sans"]).toContain("Inter")
    expect(styles.light["font-serif"]).toContain("Source Serif 4")
    expect(styles.light["font-mono"]).toContain("Geist Mono")
    expect(styles.dark["font-mono"]).toBe(styles.light["font-mono"])

    // Editing a font manually flips typographyPairing to "custom".
    store.getState().updateCommonStyle("font-sans", "Lora, serif")
    expect(store.getState().themeState.axes.typographyPairing).toBe("custom")

    // Re-selecting any Flagship Preset's declared typographyPairing never flips its fonts.
    for (const presetId of [
      "clean",
      "classic",
      "editorial",
      "cockpit",
      "luminous",
      "tactile",
      "ink",
    ] as const) {
      store.getState().applyThemePreset(presetId)
      const before = store.getState().themeState
      store
        .getState()
        .setDesignAxis("typographyPairing", before.axes.typographyPairing)
      const after = store.getState().themeState
      expect(after.styles.light["font-sans"]).toBe(
        before.styles.light["font-sans"]
      )
      expect(after.styles.light["font-heading"]).toBe(
        before.styles.light["font-heading"]
      )
      expect(after.styles.light["font-serif"]).toBe(
        before.styles.light["font-serif"]
      )
      expect(after.styles.light["font-mono"]).toBe(
        before.styles.light["font-mono"]
      )
    }
  })

  it("recomputes colours deterministically from themeCheckpoint for neutralTint, contrastLevel, and accentChroma", () => {
    const initialStyles = structuredClone(store.getState().themeState.styles)

    store.getState().setDesignAxis("neutralTint", "warm")
    expect(store.getState().themeState.styles.light.border).not.toBe(
      initialStyles.light.border
    )
    expect(selectIsOnPreset(store.getState())).toBe(false)

    // Returning neutralTint to default restores exact original preset styles.
    store.getState().setDesignAxis("neutralTint", "neutral")
    expect(store.getState().themeState.styles).toEqual(initialStyles)
    expect(selectIsOnPreset(store.getState())).toBe(true)

    // accentChroma override + reset round-trips cleanly.
    store.getState().setExpertOverride("accentChroma", "monochrome")
    expect(selectIsOnPreset(store.getState())).toBe(false)
    store.getState().resetExpertOverride("accentChroma")
    expect(store.getState().themeState.overrides).toEqual({})
    expect(store.getState().themeState.styles).toEqual(initialStyles)
    expect(selectIsOnPreset(store.getState())).toBe(true)
  })

  it("syncs sidebar tokens inside the same commit when regionPolarity is synced-sidebar", () => {
    store.getState().updateModeStyle("background", "#f5f5f4")
    expect(store.getState().themeState.styles.light.sidebar).not.toBe("#f5f5f4")

    store.getState().setExpertOverride("regionPolarity", "synced-sidebar")
    expect(store.getState().themeState.styles.light.sidebar).toBe("#f5f5f4")

    store.getState().updateModeStyle("primary", "#224488")
    expect(store.getState().themeState.styles.light["sidebar-primary"]).toBe(
      "#224488"
    )
  })

  it("manages sparse Component Family overrides, prunes empty objects, and round-trips undo/redo", () => {
    expect(selectIsOnPreset(store.getState())).toBe(true)
    store.getState().setFamilyOverride("cards", "radius", "20px")
    store.getState().setFamilyOverride("cards", "framing", "nested")
    store.getState().setFamilyOverride("buttons", "shadow", {
      light: "none",
      dark: "0 0 #0000",
    })
    expect(selectIsOnPreset(store.getState())).toBe(false)
    expect(store.getState().themeState.familyOverrides).toEqual({
      cards: { radius: "20px", framing: "nested" },
      buttons: { shadow: { light: "none", dark: "0 0 #0000" } },
    })

    // Resetting individual keys prunes the family when empty.
    store.getState().resetFamilyOverride("cards", "radius")
    expect(store.getState().themeState.familyOverrides.cards).toEqual({
      framing: "nested",
    })
    store.getState().resetFamilyOverride("cards", "framing")
    expect("cards" in store.getState().themeState.familyOverrides).toBe(false)

    // Resetting all family overrides returns back to Preset.
    vi.advanceTimersByTime(DEFAULT_HISTORY_DEBOUNCE_MS)
    store.getState().resetAllFamilyOverrides()
    expect(store.getState().themeState.familyOverrides).toEqual({})
    expect(selectIsOnPreset(store.getState())).toBe(true)

    // Undo restores buttons override.
    store.getState().undo()
    expect(store.getState().themeState.familyOverrides).toEqual({
      buttons: { shadow: { light: "none", dark: "0 0 #0000" } },
    })

    store.getState().resetFamilyOverrides("buttons")
    expect(store.getState().themeState.familyOverrides).toEqual({})
  })

  it("resetOverridesForAxis clears all overrides tied to that axis", () => {
    store.getState().setExpertOverride("material", "frosted")
    store.getState().setExpertOverride("elevation", "diffused")
    store.getState().setExpertOverride("focusRing", "high-contrast")

    store.getState().resetOverridesForAxis("finish")
    expect(store.getState().themeState.overrides).toEqual({
      focusRing: "high-contrast",
    })
  })

  it("applyHarmonizePatch commits atomically as one non-debounced undo entry", () => {
    store.getState().setDesignAxis("finish", "glazed")
    expect(store.getState().history).toHaveLength(1)
    // Inside the debounce window: applyHarmonizePatch MUST still push its own undo entry!
    vi.advanceTimersByTime(50)

    store.getState().applyHarmonizePatch({
      styles: { light: { primary: "#1d4ed8" }, dark: { primary: "#60a5fa" } },
      axes: { finish: "soft", framing: "nested" },
      overrides: { elevation: "soft", glassBlurPx: 0 },
      clearOverrides: ["glassBlurPx"],
      familyOverrides: { cards: { radius: "14px" } },
    })

    const state = store.getState()
    expect(state.history).toHaveLength(2)
    expect(state.future).toEqual([])
    expect(state.themeCheckpoint).toBe(state.themeState)
    expect(state.themeState.styles.light.primary).toBe("#1d4ed8")
    expect(state.themeState.styles.dark.primary).toBe("#60a5fa")
    expect(state.themeState.axes.finish).toBe("soft")
    expect(state.themeState.axes.framing).toBe("nested")
    expect(state.themeState.overrides).toEqual({ elevation: "soft" })
    expect(state.themeState.familyOverrides).toEqual({
      cards: { radius: "14px" },
    })

    // Single undo reverts the entire Harmonize patch cleanly.
    store.getState().undo()
    expect(store.getState().themeState.axes.finish).toBe("glazed")
    expect(store.getState().themeState.familyOverrides).toEqual({})
  })

  it("applyHarmonizePatch is a no-op on empty patches and resets non-neutral hslAdjustments when patching styles", () => {
    store.getState().setHslAdjustments({
      hueShift: 20,
      saturationScale: 1.1,
      lightnessScale: 0.95,
    })
    const beforeHistory = store.getState().history.length
    const beforeState = store.getState().themeState

    store.getState().applyHarmonizePatch({})
    expect(store.getState().history).toHaveLength(beforeHistory)
    expect(store.getState().themeState).toBe(beforeState)

    store.getState().applyHarmonizePatch({
      styles: { light: { primary: "oklch(0.35 0.12 240)" } },
    })
    expect(store.getState().history).toHaveLength(beforeHistory + 1)
    expect(store.getState().themeState.hslAdjustments).toEqual({
      hueShift: 0,
      saturationScale: 1,
      lightnessScale: 1,
    })
    expect(store.getState().themeCheckpoint).toBe(store.getState().themeState)
  })
})
