// @vitest-environment happy-dom
// Proves the v2 5-domain editor store's contract: undo rules (configurable
// historyLimit, historyDebounceMs, mode-only changes not recorded, redo dropped
// on any recorded edit), preset apply/reset, composable ApplyScope & appliedMix,
// 53-palette catalog, Brand Accent derivation, non-destructive synced-sidebar
// unbind, pin preservation, transient previewThemeState, CSS import,
// default-preset adoption, refreshUntouchedPreset, Host extra colours, and
// persistence.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import * as culori from "culori"
import { EDITOR_STATE_VERSION, getStorageKeys } from "../config/constants"
import { defaultHSLAdjustments, defaultThemeState } from "../config/defaults"
import { BUILT_IN_PALETTE_IDS } from "../config/palettes"
import { configurePresets, resolvePreset } from "../config/presets"
import {
  DEFAULT_HISTORY_DEBOUNCE_MS,
  DEFAULT_HISTORY_LIMIT,
} from "../config/settings"
import {
  isOnPreset,
  selectCanRedo,
  selectIsOnPreset,
} from "../selectors/editor-selectors"
import type { EditorStore, ThemePreset, ThemeState } from "../types"
import {
  APPLY_SCOPE_SURFACE_ARCHITECTURE,
  APPLY_SCOPE_VISUAL_IDENTITY,
} from "../types/design-axes"
import { resolveEffectiveColor } from "../utils/effective-color"
import { useEditorStore } from "./editor-store"
import { hydrateThemerStores } from "./hydrate"
import { usePreferencesStore } from "./preferences-store"

const store = useEditorStore

/** The unsaved mark. */
function hasUnsavedChanges(state: EditorStore) {
  return !isOnPreset(state.themeState)
}

function setRadius(value: string) {
  store.getState().updateFraming({ radius: value })
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date("2026-10-03T12:00:00Z"))
  configurePresets({})
  usePreferencesStore.getState().resetPreferences()
  store.setState({
    themeState: defaultThemeState,
    previewThemeState: null,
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
    expect(store.getState().themeState.framing.radius).toBe("2rem")
    store.getState().undo()
    expect(store.getState().themeState.framing.radius).toBe(
      defaultThemeState.framing.radius
    )
    store.getState().redo()
    expect(store.getState().themeState.framing.radius).toBe("2rem")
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
  it("applies resolved 5-domain preset with an undo entry and baseline", () => {
    store.getState().applyThemePreset("neo-brutalism")
    const state = store.getState()
    const expected = resolvePreset("neo-brutalism")
    expect(state.themeState.presetId).toBe("neo-brutalism")
    expect(state.themeState.color).toEqual(expected.color)
    expect(state.themeState.typography).toEqual(expected.typography)
    expect(state.themeState.framing).toEqual(expected.framing)
    expect(state.themeState.finish).toEqual(expected.finish)
    expect(state.themeState.interaction).toEqual(expected.interaction)
    expect(state.presetBaseline?.presetId).toBe("neo-brutalism")
    expect(state.history).toHaveLength(1)
    expect(hasUnsavedChanges(state)).toBe(false)
  })

  it("ignores an unknown preset id", () => {
    store.getState().applyThemePreset("no-such-preset")
    expect(store.getState().themeState).toBe(defaultThemeState)
  })

  it("reports unsaved changes against the resolved preset", () => {
    store.getState().applyThemePreset("neo-brutalism")
    store.getState().updateFraming({ radius: "2rem" })
    expect(hasUnsavedChanges(store.getState())).toBe(true)
  })

  it("resets to the preset in a single undoable history step", () => {
    store.getState().applyThemePreset("neo-brutalism")
    store.getState().updateFraming({ radius: "2rem" })
    const historyBeforeReset = store.getState().history.length

    store.getState().resetToCurrentPreset()
    const state = store.getState()
    expect(state.themeState.framing).toEqual(
      resolvePreset("neo-brutalism").framing
    )
    expect(state.history).toHaveLength(historyBeforeReset + 1)

    // Single undo brings back the edited radius.
    store.getState().undo()
    expect(store.getState().themeState.framing.radius).toBe("2rem")
  })

  it("resets a stale preset id to the host's default preset", () => {
    configurePresets({ defaultPreset: "neo-brutalism" })
    store.setState({
      themeState: { ...defaultThemeState, presetId: "removed-host-preset" },
    })
    store.getState().resetToCurrentPreset()
    expect(store.getState().themeState.presetId).toBe("neo-brutalism")
  })
})

describe("isOnPreset", () => {
  it("treats neutral HSL adjustments as matching and non-neutral as divergent", () => {
    store.getState().applyThemePreset("neo-brutalism")
    const current = store.getState().themeState
    expect(isOnPreset(current)).toBe(true)
    expect(
      isOnPreset({
        ...current,
        color: {
          ...current.color,
          hslAdjustments: { ...defaultHSLAdjustments, hueShift: 10 },
        },
      })
    ).toBe(false)
  })

  it("follows a Host Preset re-registration with no Theme change", () => {
    const brand = (primary: string): ThemePreset => ({
      id: "brand",
      label: "Brand",
      color: { light: { primary }, dark: {} },
    })
    configurePresets({ presets: [brand("#111111")] })
    store.getState().applyThemePreset("brand")
    expect(selectIsOnPreset(store.getState())).toBe(true)

    configurePresets({ presets: [brand("#222222")] })
    expect(selectIsOnPreset(store.getState())).toBe(false)

    configurePresets({ presets: [brand("#111111")] })
    expect(selectIsOnPreset(store.getState())).toBe(true)
  })

  it("detects per-mode shadow opacity edits independently", () => {
    expect(selectIsOnPreset(store.getState())).toBe(true)
    store.getState().updateShadowParam("shadow-opacity", "0.4")
    expect(store.getState().themeState.finish.shadows?.light.opacity).toBe(
      "0.4"
    )
    expect(store.getState().themeState.finish.shadows?.dark.opacity).toBe(
      "0.25"
    )
    expect(selectIsOnPreset(store.getState())).toBe(false)

    store.getState().setCurrentMode("dark")
    store.getState().updateShadowParam("shadow-opacity", "0.5")
    expect(store.getState().themeState.finish.shadows?.dark.opacity).toBe("0.5")
    expect(store.getState().themeState.finish.shadows?.light.opacity).toBe(
      "0.4"
    )
  })

  it("round-trips mode-divergent built-in presets (shadows and darkFonts) with isOnPreset intact", () => {
    for (const presetId of [
      "cosmic-night",
      "cyberpunk",
      "twitter",
      "doom-64",
    ] as const) {
      store.getState().applyThemePreset(presetId)
      expect(selectIsOnPreset(store.getState())).toBe(true)
    }
  })
})

describe("domain updates (typography, framing, finish, color)", () => {
  it("writes shared typography and framing updates in one undo entry", () => {
    store.getState().updateTypography({ letterSpacing: "0.02em" })
    expect(store.getState().themeState.typography.letterSpacing).toBe("0.02em")
    expect(store.getState().history).toHaveLength(1)
  })

  it("builds consecutive updates on the latest state, not a stale snapshot", () => {
    store.getState().updateFraming({ radius: "1rem" })
    store.getState().updateShadowParam("shadow-blur", "8px")
    expect(store.getState().themeState.framing.radius).toBe("1rem")
    expect(store.getState().themeState.finish.shadows?.blur).toBe("8px")
  })

  it("writes updateColor to the active mode only in one undo entry", () => {
    const before = store.getState().themeState.color
    store.getState().setCurrentMode("dark")

    store.getState().updateColor("primary", "#123456")

    const { color } = store.getState().themeState
    expect(color.dark.primary).toBe("#123456")
    expect(color.light.primary).toBe(before.light.primary)
    expect(store.getState().history).toHaveLength(1)
  })

  it("sets a Host extra colour as it sets a built-in one", () => {
    store.getState().updateColor("signal", "#ff8800")
    const { color } = store.getState().themeState
    expect(color.light.signal).toBe("#ff8800")
    expect(color.dark.signal).toBeUndefined()
  })

  it("supports sparse dark-mode font overrides and clearing them", () => {
    store.getState().updateFontSlot("sans", "Inter, sans-serif", "light")
    store.getState().updateFontSlot("sans", "Geist, sans-serif", "dark")
    expect(store.getState().themeState.typography.fonts.sans).toBe(
      "Inter, sans-serif"
    )
    expect(store.getState().themeState.typography.darkFonts?.sans).toBe(
      "Geist, sans-serif"
    )

    store.getState().clearDarkFontSlot("sans")
    expect(store.getState().themeState.typography.darkFonts).toBeUndefined()
  })
})

describe("setHslAdjustments and in-domain color.checkpoint", () => {
  const hue60 = { hueShift: 60, saturationScale: 1, lightnessScale: 1 }

  it("adjusts from the in-domain color.checkpoint and restores bit-identical authored colors on return to neutral", () => {
    store.getState().updateColor("primary", "#ff0000")
    const beforeLight = structuredClone(store.getState().themeState.color.light)
    const beforeDark = structuredClone(store.getState().themeState.color.dark)

    store.getState().setHslAdjustments(hue60)
    const once = store.getState().themeState.color.light.primary
    expect(once).not.toBe("#ff0000")
    expect(store.getState().themeState.color.hslAdjustments).toEqual(hue60)
    expect(store.getState().themeState.color.checkpoint).toBeDefined()

    // A second step recomputes from the same checkpoint: it does not compound.
    store.getState().setHslAdjustments(hue60)
    expect(store.getState().themeState.color.light.primary).toBe(once)

    store.getState().setHslAdjustments(defaultHSLAdjustments)
    expect(store.getState().themeState.color.light).toEqual(beforeLight)
    expect(store.getState().themeState.color.dark).toEqual(beforeDark)
    expect(store.getState().themeState.color.checkpoint).toBeUndefined()
  })

  it("takes a new base once an edit follows a return to neutral", () => {
    store.getState().setHslAdjustments(hue60)
    store.getState().setHslAdjustments(defaultHSLAdjustments)
    store.getState().updateColor("primary", "#00ff00")

    store.getState().setHslAdjustments(hue60)
    store.getState().setHslAdjustments(defaultHSLAdjustments)
    expect(store.getState().themeState.color.light.primary).toBe("#00ff00")
  })

  it("preserves color.checkpoint across undo and redo", () => {
    const basePrimary = store.getState().themeState.color.light.primary
    store.getState().setColorTransform("neutralTint", "warm")
    vi.advanceTimersByTime(DEFAULT_HISTORY_DEBOUNCE_MS)
    store.getState().setColorTransform("accentChroma", "vivid")

    expect(store.getState().themeState.color.checkpoint).toBeDefined()
    store.getState().undo()
    expect(store.getState().themeState.color.neutralTint).toBe("warm")
    expect(store.getState().themeState.color.checkpoint).toBeDefined()

    store.getState().redo()
    expect(store.getState().themeState.color.accentChroma).toBe("vivid")

    store.getState().setColorTransform("neutralTint", "neutral")
    store.getState().setColorTransform("accentChroma", "balanced")
    expect(store.getState().themeState.color.checkpoint).toBeUndefined()
    expect(store.getState().themeState.color.light.primary).toBe(basePrimary)
  })
})

describe("importThemeStyles", () => {
  it("merges onto the current 5-domain state with history and HSL reset", () => {
    store.setState({
      themeState: {
        ...defaultThemeState,
        color: {
          ...defaultThemeState.color,
          hslAdjustments: {
            hueShift: 30,
            saturationScale: 1,
            lightnessScale: 1,
          },
        },
      },
    })
    setRadius("2rem")
    vi.advanceTimersByTime(DEFAULT_HISTORY_DEBOUNCE_MS)

    store.getState().importThemeStyles({
      color: {
        light: { primary: "#111111" },
        dark: { primary: "#eeeeee" },
      },
      typography: {
        fonts: { sans: "Inter, sans-serif" },
      },
    })
    const state = store.getState()
    expect(state.themeState.framing.radius).toBe("2rem")
    expect(state.themeState.color.light.primary).toBe("#111111")
    expect(state.themeState.color.dark.primary).toBe("#eeeeee")
    expect(state.themeState.typography.fonts.sans).toBe("Inter, sans-serif")
    expect(state.themeState.color.hslAdjustments).toEqual(defaultHSLAdjustments)
    expect(state.history).toHaveLength(2)
  })

  it("starts from the default preset when replacing", () => {
    setRadius("2rem")
    store
      .getState()
      .importThemeStyles(
        { color: { light: { primary: "#111111" } } },
        { replace: true }
      )
    expect(store.getState().themeState.framing.radius).toBe(
      resolvePreset("default").framing.radius
    )
    expect(store.getState().themeState.color.light.primary).toBe("#111111")
  })

  it("applies imported domains, Family Overrides, and presetId atomically in one undo entry", () => {
    store.getState().importThemeStyles(
      {
        color: {
          light: { primary: "#2244ff" },
          dark: { primary: "#88aaff" },
        },
        framing: {
          envelope: "split",
          header: "integrated",
          footer: "detached",
          framePad: "10px",
        },
        finish: {
          profile: "glazed",
          borderWidth: "2px",
          shadows: {
            light: { opacity: "0.08" },
            dark: { opacity: "0.35" },
          },
        },
        familyOverrides: {
          cards: { radius: "18px", framing: "sleeve" },
          buttons: { fontWeight: "700" },
        },
        presetId: "luminous",
      },
      { replace: true }
    )
    const state = store.getState()
    expect(state.themeState.presetId).toBe("luminous")
    expect(state.themeState.framing.envelope).toBe("split")
    expect(state.themeState.framing.footer).toBe("detached")
    expect(state.themeState.finish.profile).toBe("glazed")
    expect(state.themeState.finish.borderWidth).toBe("2px")
    expect(state.themeState.familyOverrides.cards).toEqual({
      radius: "18px",
      framing: "sleeve",
    })
    expect(state.themeState.familyOverrides.buttons?.fontWeight).toBe("700")
    expect(state.themeState.finish.shadows?.light.opacity).toBe("0.08")
    expect(state.themeState.finish.shadows?.dark.opacity).toBe("0.35")
    expect(state.history).toHaveLength(1)

    // Single undo reverts all domains atomically.
    store.getState().undo()
    expect(store.getState().themeState.framing.envelope).toBe("unified")
    expect(store.getState().themeState.framing.footer).toBe("integrated")
    expect(store.getState().themeState.familyOverrides).toEqual({})
  })
})

describe("adoptDefaultPreset", () => {
  it("starts a fresh store on the host preset without an undo entry", () => {
    store.getState().adoptDefaultPreset("neo-brutalism")
    const state = store.getState()
    expect(state.themeState.presetId).toBe("neo-brutalism")
    expect(state.history).toHaveLength(0)
    expect(state.presetBaseline).toEqual({
      presetId: "neo-brutalism",
      color: state.themeState.color,
      typography: state.themeState.typography,
      framing: state.themeState.framing,
      finish: state.themeState.finish,
      interaction: state.themeState.interaction,
      familyOverrides: state.themeState.familyOverrides,
      componentOverrides: state.themeState.componentOverrides,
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
    expect(store.getState().themeState.presetId).toBe("default")

    store.setState({ restoredFromStorage: false })
    setRadius("2rem")
    store.getState().adoptDefaultPreset("neo-brutalism")
    expect(store.getState().themeState.presetId).toBe("default")
  })
})

describe("a fresh store", () => {
  beforeEach(() => {
    store.setState(store.getInitialState(), true)
  })

  it("starts on its default Theme's own Preset baseline", () => {
    const { themeState, presetBaseline } = store.getState()
    expect(presetBaseline).toEqual({
      presetId: themeState.presetId,
      color: themeState.color,
      typography: themeState.typography,
      framing: themeState.framing,
      finish: themeState.finish,
      interaction: themeState.interaction,
      familyOverrides: themeState.familyOverrides,
      componentOverrides: themeState.componentOverrides,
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
  const brand: ThemePreset = {
    id: "brand",
    label: "Brand",
    color: {
      light: { primary: "#111111", signal: "#3457FF" },
      dark: { signal: "#6E86FF" },
    },
  }
  const plain: ThemePreset = {
    id: "plain",
    label: "Plain",
    color: { light: { primary: "#222222" }, dark: {} },
  }

  beforeEach(() => {
    configurePresets({ presets: [brand, plain] })
  })

  it("carries a preset's extras and leaves them absent on a preset without", () => {
    store.getState().applyThemePreset("brand")
    expect(store.getState().themeState.color.light.signal).toBe("#3457FF")
    expect(store.getState().themeState.color.dark.signal).toBe("#6E86FF")

    store.getState().applyThemePreset("plain")
    const { light, dark } = store.getState().themeState.color
    expect("signal" in light).toBe(false)
    expect("signal" in dark).toBe(false)
  })

  it("undoes an extra edit and counts it as unsaved", () => {
    store.getState().applyThemePreset("plain")
    vi.advanceTimersByTime(DEFAULT_HISTORY_DEBOUNCE_MS)
    store.getState().updateColor("success", "#3F6B4A", "light")
    expect(hasUnsavedChanges(store.getState())).toBe(true)

    store.getState().undo()
    expect("success" in store.getState().themeState.color.light).toBe(false)
    expect(hasUnsavedChanges(store.getState())).toBe(false)
  })
})

describe("refreshUntouchedPreset", () => {
  const v1: ThemePreset = {
    id: "brand",
    label: "Brand",
    color: { light: { destructive: "#FF927F" }, dark: {} },
  }
  const v2: ThemePreset = {
    ...v1,
    color: { light: { destructive: "#B23A2A", signal: "#3457FF" }, dark: {} },
  }

  function restoreOn(
    preset: ThemePreset,
    edit?: (s: ThemeState) => ThemeState
  ) {
    configurePresets({ presets: [preset] })
    store.getState().applyThemePreset(preset.id)
    const applied: ThemeState = {
      ...store.getState().themeState,
      currentMode: "dark",
    }
    store.setState({
      themeState: edit ? edit(applied) : structuredClone(applied),
      history: [],
      restoredFromStorage: true,
    })
  }

  it("brings an unedited stored preset up to its changed source", () => {
    restoreOn(v1)
    configurePresets({ presets: [v2] })
    store.getState().refreshUntouchedPreset()

    const { themeState, presetBaseline, history } = store.getState()
    expect(themeState.color.light.destructive).toBe("#B23A2A")
    expect(themeState.color.light.signal).toBe("#3457FF")
    expect(themeState.currentMode).toBe("dark")
    expect(presetBaseline?.presetId).toBe("brand")
    expect(presetBaseline?.color).toEqual(themeState.color)
    expect(history).toEqual([])
  })

  it("leaves an edited theme alone", () => {
    restoreOn(v1, (state) => ({
      ...state,
      color: {
        ...state.color,
        light: { ...state.color.light, primary: "#000000" },
      },
    }))
    configurePresets({ presets: [v2] })
    store.getState().refreshUntouchedPreset()

    const { light } = store.getState().themeState.color
    expect(light.destructive).toBe("#FF927F")
    expect(light.primary).toBe("#000000")
  })

  it("seeds the baseline of a stored theme that already is its preset", () => {
    configurePresets({ presets: [v1] })
    const resolved = resolvePreset("brand")
    store.setState({
      themeState: {
        ...defaultThemeState,
        ...resolved,
        presetId: "brand",
      },
      presetBaseline: null,
      restoredFromStorage: true,
    })
    store.getState().refreshUntouchedPreset()
    expect(store.getState().presetBaseline?.presetId).toBe("brand")

    configurePresets({ presets: [v2] })
    store.getState().refreshUntouchedPreset()
    expect(store.getState().themeState.color.light.destructive).toBe("#B23A2A")
  })

  it("keeps an imported theme", () => {
    restoreOn(v1)
    store
      .getState()
      .importThemeStyles({ color: { light: { primary: "#FF0000" } } })
    configurePresets({ presets: [v2] })
    store.getState().refreshUntouchedPreset()

    const { light } = store.getState().themeState.color
    expect(light.primary).toBe("#FF0000")
    expect(light.destructive).toBe("#FF927F")
  })

  it("keeps a state undo restored", () => {
    restoreOn(v1)
    store
      .getState()
      .importThemeStyles({ color: { light: { primary: "#FF0000" } } })
    vi.advanceTimersByTime(DEFAULT_HISTORY_DEBOUNCE_MS)
    setRadius("2rem")
    store.getState().undo()
    expect(store.getState().themeState.color.light.primary).toBe("#FF0000")

    configurePresets({ presets: [v2] })
    store.getState().refreshUntouchedPreset()
    expect(store.getState().themeState.color.light.primary).toBe("#FF0000")
  })

  it("keeps an edit after HSL returns to neutral", () => {
    restoreOn(v1)
    store.getState().updateFraming({ radius: "2rem" })
    store.getState().updateColor("primary", "#000000", "light")
    store.getState().setHslAdjustments({
      hueShift: 30,
      saturationScale: 1,
      lightnessScale: 1,
    })
    store.getState().setHslAdjustments(defaultHSLAdjustments)

    configurePresets({ presets: [v2] })
    store.getState().refreshUntouchedPreset()
    const { color, framing } = store.getState().themeState
    expect(color.light.primary).toBe("#000000")
    expect(framing.radius).toBe("2rem")
  })
})

describe("the stored entry", () => {
  const brand: ThemePreset = {
    id: "brand",
    label: "Brand",
    color: { light: { primary: "#111111" }, dark: {} },
  }

  function storedKeys(namespace = "themercn") {
    const raw = localStorage.getItem(getStorageKeys(namespace).editor)
    return raw === null ? null : Object.keys(JSON.parse(raw).state)
  }

  function seed(namespace: string, themeState: ThemeState) {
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

    store.getState().updateFraming({ radius: "2rem" })
    store.getState().resetToCurrentPreset()
    expect(storedKeys()).toEqual(["themeState", "resolvedRestore"])

    configurePresets({
      presets: [
        { ...brand, color: { light: { primary: "#222222" }, dark: {} } },
      ],
    })
    store.getState().refreshUntouchedPreset()
    expect(store.getState().themeState.color.light.primary).toBe("#222222")
    expect(storedKeys()).toEqual(["themeState", "resolvedRestore"])
  })

  it("stores the Theme and resolvedRestore alone once a stored Theme gets its baseline", () => {
    const resolved = resolvePreset("brand")
    store.setState({
      themeState: {
        ...defaultThemeState,
        ...resolved,
        presetId: "brand",
      },
    })

    store.getState().refreshUntouchedPreset()

    expect(store.getState().presetBaseline?.presetId).toBe("brand")
    expect(storedKeys()).toEqual(["themeState", "resolvedRestore"])
  })

  it("restores a Theme stored alone so the next set stores it alone again", () => {
    const resolved = resolvePreset("brand")
    const themeState: ThemeState = {
      ...defaultThemeState,
      ...resolved,
      presetId: "brand",
    }
    seed("first", themeState)
    seed("second", themeState)

    for (const namespace of ["first", "second"]) {
      hydrateThemerStores(namespace, themeState.currentMode)
      const restored = store.getState()
      expect(restored.presetBaseline?.color).toBe(restored.themeState.color)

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
        .updateColor("primary", `#0000${String(i).padStart(2, "0")}`)
    }
    expect(store.getState().history).toHaveLength(15)

    // Lowering historyLimit trims existing history immediately to the most recent 10 entries.
    store.getState().setHistoryLimit(10)
    expect(store.getState().history).toHaveLength(10)

    // Subsequent edits stay capped at 10.
    vi.advanceTimersByTime(600)
    store.getState().updateColor("primary", "#112233")
    expect(store.getState().history).toHaveLength(10)
  })

  it("batches rapid edits using historyDebounceMs and records every edit separately at 0 ms", () => {
    usePreferencesStore.getState().setHistoryDebounceMs(0)
    store.getState().updateColor("primary", "#111111")
    store.getState().updateColor("primary", "#222222")
    store.getState().updateColor("primary", "#333333")
    expect(store.getState().history).toHaveLength(3)

    store.setState({ history: [], future: [] })
    usePreferencesStore.getState().setHistoryDebounceMs(1500)
    store.getState().updateColor("primary", "#444444")
    vi.advanceTimersByTime(800)
    store.getState().updateColor("primary", "#555555")
    expect(store.getState().history).toHaveLength(1)

    vi.advanceTimersByTime(1600)
    store.getState().updateColor("primary", "#666666")
    expect(store.getState().history).toHaveLength(2)
  })
})

describe("v2 orthogonal 5-domain contracts (#263)", () => {
  it("preserves Explicit Pins across ordinary Design Axis switches and clears them via single-undo resetRecipeDefaults", () => {
    store.getState().updateFinish({
      material: "liquid-glass",
      glassBlurPx: 22,
    })
    store.getState().setRegionPolarity("inverted-sidebar")
    store.getState().updateInteraction({ focusRing: "soft-glow" })

    const listener = vi.fn()
    const unsubscribe = store.subscribe(listener)
    try {
      store.getState().updateFinish({ profile: "graphic" })
    } finally {
      unsubscribe()
    }

    // Zero phantom cross-domain or child pin wipes on ordinary Design Axis edit!
    expect(listener).toHaveBeenCalledTimes(1)
    const { finish, color, interaction } = store.getState().themeState
    expect(finish.profile).toBe("graphic")
    expect(finish.material).toBe("liquid-glass")
    expect(finish.glassBlurPx).toBe(22)
    expect(color.regionPolarity).toBe("inverted-sidebar")
    expect(interaction.focusRing).toBe("soft-glow")

    // Single-undo resetRecipeDefaults("finish") clears only finish pins.
    const historyBefore = store.getState().history.length
    store.getState().resetRecipeDefaults("finish")
    expect(store.getState().history).toHaveLength(historyBefore + 1)
    expect(store.getState().themeState.finish.material).toBeUndefined()
    expect(store.getState().themeState.finish.glassBlurPx).toBeUndefined()
    expect(store.getState().themeState.interaction.focusRing).toBe("soft-glow")

    store.getState().undo()
    expect(store.getState().themeState.finish.material).toBe("liquid-glass")
    expect(store.getState().themeState.finish.glassBlurPx).toBe(22)
  })

  it("preserves stateResponse on motion switch and updates typography pairing cleanly", () => {
    store.getState().updateInteraction({ stateResponse: "lift" })
    store.getState().updateInteraction({ motion: "instant" })
    expect(store.getState().themeState.interaction.stateResponse).toBe("lift")

    store.getState().setTypographyPairing("geometric")
    const { fonts } = store.getState().themeState.typography
    expect(fonts.sans).toContain("Inter")
    expect(fonts.serif).toContain("Source Serif 4")
    expect(fonts.mono).toContain("Geist Mono")

    // Editing a font manually flips typography.pairing to "custom".
    store.getState().updateFontSlot("sans", "Lora, serif")
    expect(store.getState().themeState.typography.pairing).toBe("custom")

    // Re-selecting any Flagship Preset's declared pairing keeps its fonts.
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
      const before = store.getState().themeState.typography
      store.getState().setTypographyPairing(before.pairing)
      const after = store.getState().themeState.typography
      expect(after.fonts.sans).toBe(before.fonts.sans)
      expect(after.fonts.heading).toBe(before.fonts.heading)
      expect(after.fonts.serif).toBe(before.fonts.serif)
      expect(after.fonts.mono).toBe(before.fonts.mono)
    }
  })

  it("recomputes colours deterministically from color.checkpoint for neutralTint, contrastLevel, and accentChroma", () => {
    const initialLight = structuredClone(
      store.getState().themeState.color.light
    )

    store.getState().setColorTransform("neutralTint", "warm")
    expect(store.getState().themeState.color.light.border).not.toBe(
      initialLight.border
    )
    expect(selectIsOnPreset(store.getState())).toBe(false)

    // Returning neutralTint to default restores exact original preset colours.
    store.getState().setColorTransform("neutralTint", "neutral")
    expect(store.getState().themeState.color.light).toEqual(initialLight)
    expect(selectIsOnPreset(store.getState())).toBe(true)

    // accentChroma transform + return to balanced round-trips cleanly.
    store.getState().setColorTransform("accentChroma", "monochrome")
    expect(selectIsOnPreset(store.getState())).toBe(false)
    store.getState().setColorTransform("accentChroma", "balanced")
    expect(store.getState().themeState.color.light).toEqual(initialLight)
    expect(selectIsOnPreset(store.getState())).toBe(true)
  })

  it("keeps synced-sidebar non-destructive and auto-unbinds in a single undo step on direct sidebar edit", () => {
    const authoredSidebar = store.getState().themeState.color.light.sidebar
    store.getState().updateColor("background", "#f5f5f4")
    expect(store.getState().themeState.color.light.sidebar).toBe(
      authoredSidebar
    )

    // Enabling synced-sidebar NEVER mutates authored sidebar tokens.
    store.getState().setRegionPolarity("synced-sidebar")
    expect(store.getState().themeState.color.light.sidebar).toBe(
      authoredSidebar
    )
    expect(
      resolveEffectiveColor(store.getState().themeState, "light", "sidebar")
        .value
    ).toBe("#f5f5f4")

    store.getState().updateColor("primary", "#224488")
    expect(
      resolveEffectiveColor(
        store.getState().themeState,
        "light",
        "sidebar-primary"
      ).value
    ).toBe("#224488")

    // Directly editing a synced sidebar swatch auto-unbinds atomically in ONE undo step.
    const historyBefore = store.getState().history.length
    store.getState().updateColor("sidebar", "#111827")
    expect(store.getState().history).toHaveLength(historyBefore + 1)
    expect(store.getState().themeState.color.regionPolarity).toBe("matched")
    expect(store.getState().themeState.color.light.sidebar).toBe("#111827")
    expect(store.getState().themeState.color.light["sidebar-primary"]).toBe(
      "#224488"
    )

    store.getState().undo()
    expect(store.getState().themeState.color.regionPolarity).toBe(
      "synced-sidebar"
    )
    expect(store.getState().themeState.color.light.sidebar).toBe(
      authoredSidebar
    )
  })

  it("remixes composable ApplyScope subsets and collapses appliedMix on convergence", () => {
    store.getState().applyThemePreset("clean")
    const cleanFraming = store.getState().themeState.framing
    const cleanFinish = store.getState().themeState.finish

    // Apply only Visual Identity (color + typography) from editorial.
    store.getState().applyThemePreset("editorial", APPLY_SCOPE_VISUAL_IDENTITY)
    expect(store.getState().themeState.presetId).toBe("clean")
    expect(store.getState().themeState.framing).toBe(cleanFraming)
    expect(store.getState().themeState.finish).toBe(cleanFinish)
    expect(store.getState().themeState.color.paletteId).toBe("editorial")
    expect(store.getState().themeState.appliedMix).toEqual({
      color: "editorial",
      typography: "editorial",
    })

    // Apply Surface Architecture (framing + finish) from cockpit.
    store
      .getState()
      .applyThemePreset("cockpit", APPLY_SCOPE_SURFACE_ARCHITECTURE)
    expect(store.getState().themeState.appliedMix).toEqual({
      color: "editorial",
      typography: "editorial",
      framing: "cockpit",
      finish: "cockpit",
    })

    // Applying clean's domains back collapses appliedMix completely.
    store.getState().applyThemePreset("clean", APPLY_SCOPE_VISUAL_IDENTITY)
    store.getState().applyThemePreset("clean", APPLY_SCOPE_SURFACE_ARCHITECTURE)
    expect(store.getState().themeState.appliedMix).toBeUndefined()
  })

  it("applies any of the 53 built-in palettes via applyColorPalette and tracks appliedMix.color", () => {
    expect(BUILT_IN_PALETTE_IDS).toHaveLength(53)
    store.getState().applyThemePreset("clean")
    const beforeFraming = store.getState().themeState.framing

    store.getState().applyColorPalette("amber-minimal")
    expect(store.getState().themeState.color.paletteId).toBe("amber-minimal")
    expect(store.getState().themeState.framing).toBe(beforeFraming)
    expect(store.getState().themeState.appliedMix).toEqual({
      color: "amber-minimal",
    })

    // Applying clean's own palette back collapses appliedMix.
    store.getState().applyColorPalette("clean")
    expect(store.getState().themeState.appliedMix).toBeUndefined()
  })

  it("derives WCAG AA primary-foreground on applyBrandAccent without mutating destructive or neutrals", () => {
    store.getState().applyThemePreset("clean")
    const before = store.getState().themeState.color

    store.getState().applyBrandAccent("#facc15")
    const after = store.getState().themeState.color
    expect(after.light.destructive).toBe(before.light.destructive)
    expect(after.dark.destructive).toBe(before.dark.destructive)
    expect(after.light.background).toBe(before.light.background)
    expect(after.light.primary).not.toBe(before.light.primary)
    expect(
      culori.wcagContrast(
        after.light["primary-foreground"],
        after.light.primary
      )
    ).toBeGreaterThanOrEqual(4.5)
    expect(
      culori.wcagContrast(after.dark["primary-foreground"], after.dark.primary)
    ).toBeGreaterThanOrEqual(4.5)

    // Single undo restores the original palette cleanly.
    store.getState().undo()
    expect(store.getState().themeState.color).toEqual(before)
  })

  it("keeps previewThemeState transient (zero writes, zero history) and auto-clears on commit", () => {
    hydrateEmpty()
    const writes = countStorageWrites()
    const historyBefore = store.getState().history.length
    const preview: ThemeState = {
      ...defaultThemeState,
      presetId: "luminous",
    }

    store.getState().setPreviewThemeState(preview)
    expect(store.getState().previewThemeState).toBe(preview)
    expect(writes()).toBe(0)
    expect(store.getState().history).toHaveLength(historyBefore)

    // Real Theme commit clears previewThemeState automatically.
    store.getState().updateFraming({ radius: "1rem" })
    expect(store.getState().previewThemeState).toBeNull()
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

  it("applyHarmonizePatch commits atomically as one non-debounced undo entry", () => {
    store.getState().updateFinish({ profile: "glazed" })
    expect(store.getState().history).toHaveLength(1)
    vi.advanceTimersByTime(50)

    store.getState().applyHarmonizePatch({
      color: {
        light: { primary: "#1d4ed8" },
        dark: { primary: "#60a5fa" },
      },
      framing: { envelope: "nested" },
      finish: { profile: "soft", elevation: "soft" },
      familyOverrides: { cards: { radius: "14px" } },
    })

    const state = store.getState()
    expect(state.history).toHaveLength(2)
    expect(state.future).toEqual([])
    expect(state.themeState.color.light.primary).toBe("#1d4ed8")
    expect(state.themeState.color.dark.primary).toBe("#60a5fa")
    expect(state.themeState.finish.profile).toBe("soft")
    expect(state.themeState.finish.elevation).toBe("soft")
    expect(state.themeState.framing.envelope).toBe("nested")
    expect(state.themeState.familyOverrides).toEqual({
      cards: { radius: "14px" },
    })

    // Single undo reverts the entire Harmonize patch cleanly.
    store.getState().undo()
    expect(store.getState().themeState.finish.profile).toBe("glazed")
    expect(store.getState().themeState.familyOverrides).toEqual({})
  })

  it("applyHarmonizePatch is a no-op on empty patches and resets non-neutral hslAdjustments when patching colour", () => {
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
      color: { light: { primary: "oklch(0.35 0.12 240)" } },
    })
    expect(store.getState().history).toHaveLength(beforeHistory + 1)
    expect(store.getState().themeState.color.hslAdjustments).toEqual({
      hueShift: 0,
      saturationScale: 1,
      lightnessScale: 1,
    })
    expect(store.getState().themeState.color.checkpoint).toBeUndefined()
  })

  it("preserves color.dark on light-only applyHarmonizePatch and light-only importThemeStyles (S1/P9)", () => {
    store.getState().updateColor("primary", "#112233", "dark")
    store.getState().updateColor("card", "#090a0c", "dark")
    const darkBefore = { ...store.getState().themeState.color.dark }

    store.getState().applyHarmonizePatch({
      color: { light: { primary: "#003399" } },
    })
    expect(store.getState().themeState.color.light.primary).toBe("#003399")
    expect(store.getState().themeState.color.dark).toEqual(darkBefore)

    store.getState().importThemeStyles({
      color: { light: { background: "#fefefe", primary: "#123456" } },
    })
    expect(store.getState().themeState.color.light.background).toBe("#fefefe")
    expect(store.getState().themeState.color.dark).toEqual(darkBefore)
  })

  it("applyHarmonizePatch merges family override keys without clobbering siblings and deletes removed families (S2/P10)", () => {
    store.getState().setFamilyOverride("cards", "radius", "16px")
    store
      .getState()
      .setFamilyOverride("cards", "shadow", "inset 0 2px 4px #000")
    store
      .getState()
      .setFamilyOverride("overlays", "shadow", "inset 0 1px 2px #000")

    store.getState().applyHarmonizePatch({
      familyOverrides: {
        cards: { shadow: undefined },
        overlays: undefined,
      },
    })

    expect(store.getState().themeState.familyOverrides).toEqual({
      cards: { radius: "16px" },
    })
  })

  it("resetAllFamilyOverrides and resetAllScopeOverrides commit atomically in one undo entry (S6)", () => {
    store.getState().setFamilyOverride("cards", "radius", "18px")
    expect(store.getState().history).toHaveLength(1)
    vi.advanceTimersByTime(50)

    store.getState().resetAllFamilyOverrides()
    expect(store.getState().themeState.familyOverrides).toEqual({})
    expect(store.getState().history).toHaveLength(2)

    store.getState().undo()
    expect(store.getState().themeState.familyOverrides).toEqual({
      cards: { radius: "18px" },
    })

    store.getState().setComponentOverride("card", "radius", "24px")
    const beforeScopeReset = store.getState().history.length
    vi.advanceTimersByTime(50)

    store.getState().resetAllScopeOverrides()
    expect(store.getState().themeState.familyOverrides).toEqual({})
    expect(store.getState().themeState.componentOverrides).toEqual({})
    expect(store.getState().history).toHaveLength(beforeScopeReset + 1)

    store.getState().undo()
    expect(store.getState().themeState.familyOverrides).toEqual({
      cards: { radius: "18px" },
    })
    expect(store.getState().themeState.componentOverrides).toEqual({
      card: { radius: "24px" },
    })
  })

  it("resetRecipeDefaults clears framing radiusMode back to concentric (P6)", () => {
    store.getState().updateFraming({ radiusMode: "uniform" })
    expect(store.getState().themeState.framing.radiusMode).toBe("uniform")

    store.getState().resetRecipeDefaults("framing")
    expect(store.getState().themeState.framing.radiusMode).toBe("concentric")
  })
})

describe("audit remediation store contracts (F03, F04, F07, F08, F10, F11, N03, N10)", () => {
  it("F03: replace: true and applyThemeSnapshot start from neutral default baseline instead of Host defaultPreset", () => {
    configurePresets({ defaultPreset: "clean" })
    store.getState().applyThemePreset("clean")
    expect(store.getState().themeState.typography.headingWeight).toBe("500")
    expect(store.getState().themeState.framing.framePad).toBe("4px")
    expect(store.getState().themeState.finish.shadows).toBeDefined()

    // Importing a stock "default" payload with replace: true must NOT inherit Clean's pins/shadows.
    store.getState().importThemeStyles(
      {
        presetId: "default",
        color: {
          light: { ...defaultThemeState.color.light },
          dark: { ...defaultThemeState.color.dark },
        },
      },
      { replace: true }
    )
    const afterReplace = store.getState().themeState
    expect(afterReplace.presetId).toBe("default")
    expect(afterReplace.typography.headingWeight).toBeUndefined()
    expect(afterReplace.framing.framePad).toBeUndefined()
    expect(afterReplace.finish.shadows).toBeUndefined()
    expect(afterReplace.typography.darkFonts).toBeUndefined()
    expect(afterReplace.familyOverrides).toEqual({})
    expect(afterReplace.componentOverrides).toEqual({})
    expect(afterReplace.appliedMix).toBeUndefined()
    expect(isOnPreset(afterReplace)).toBe(true)

    // applyThemeSnapshot replaces atomically while preserving currentMode and omitting absent optional fields.
    store.getState().applyThemePreset("clean")
    store.getState().setCurrentMode("dark")
    store.getState().applyThemeSnapshot(defaultThemeState)
    const afterSnap = store.getState().themeState
    expect(afterSnap.currentMode).toBe("dark")
    expect(afterSnap.presetId).toBe("default")
    expect(afterSnap.typography.headingWeight).toBeUndefined()
    expect(afterSnap.finish.shadows).toBeUndefined()
    expect(isOnPreset(afterSnap)).toBe(true)
  })

  it("F04 & N03: routes inverted-sidebar/inverted-overlays edits to dark ownerMode and unbinds synced-sidebar on harmonize patch", () => {
    // inverted-overlays in light mode: updateColor("popover-foreground") edits color.dark.
    store.getState().setRegionPolarity("inverted-overlays")
    store.getState().setCurrentMode("light")
    const lightPopoverBefore =
      store.getState().themeState.color.light["popover-foreground"]

    store.getState().updateColor("popover-foreground", "#abcdef")
    expect(store.getState().themeState.color.dark["popover-foreground"]).toBe(
      "#abcdef"
    )
    expect(store.getState().themeState.color.light["popover-foreground"]).toBe(
      lightPopoverBefore
    )
    expect(
      resolveEffectiveColor(
        store.getState().themeState,
        "light",
        "popover-foreground"
      ).value
    ).toBe("#abcdef")

    // applyHarmonizePatch targeting light-mode inverted popover also routes to color.dark.
    store.getState().applyHarmonizePatch({
      color: { light: { popover: "#101010" } },
    })
    expect(store.getState().themeState.color.dark.popover).toBe("#101010")

    // inverted-sidebar in light mode: updateColor("sidebar") edits color.dark.sidebar.
    store.getState().setRegionPolarity("inverted-sidebar")
    const lightSidebarBefore = store.getState().themeState.color.light.sidebar
    store.getState().updateColor("sidebar", "#112233")
    expect(store.getState().themeState.color.dark.sidebar).toBe("#112233")
    expect(store.getState().themeState.color.light.sidebar).toBe(
      lightSidebarBefore
    )

    // synced-sidebar: applyHarmonizePatch editing sidebar-foreground unbinds atomically in 1 undo step.
    store.getState().applyThemePreset("editorial")
    store.getState().setRegionPolarity("synced-sidebar")
    const canvasBg = store.getState().themeState.color.light.background
    const historyBefore = store.getState().history.length

    store.getState().applyHarmonizePatch({
      color: { light: { "sidebar-foreground": "#001122" } },
    })
    const afterUnbind = store.getState()
    expect(afterUnbind.history).toHaveLength(historyBefore + 1)
    expect(afterUnbind.themeState.color.regionPolarity).toBe("matched")
    expect(afterUnbind.themeState.color.light["sidebar-foreground"]).toBe(
      "#001122"
    )
    expect(afterUnbind.themeState.color.light.sidebar).toBe(canvasBg)

    store.getState().undo()
    expect(store.getState().themeState.color.regionPolarity).toBe(
      "synced-sidebar"
    )
  })

  it("F07: preserves color.checkpoint and hslAdjustments on non-color Harmonize patches and empty-color CSS imports", () => {
    store.getState().applyThemePreset("clean")
    const originalPrimary = store.getState().themeState.color.light.primary
    store.getState().setHslAdjustments({
      hueShift: 45,
      saturationScale: 1.2,
      lightnessScale: 1,
    })
    const checkpointBefore = store.getState().themeState.color.checkpoint
    expect(checkpointBefore).toBeDefined()

    // Non-color Harmonize patch.
    store.getState().applyHarmonizePatch({ finish: { profile: "soft" } })
    expect(store.getState().themeState.finish.profile).toBe("soft")
    expect(store.getState().themeState.color.checkpoint).toBe(checkpointBefore)
    expect(store.getState().themeState.color.hslAdjustments.hueShift).toBe(45)

    // Empty-color sparse CSS import.
    store.getState().importThemeStyles({
      color: {},
      framing: { radius: "1rem" },
    })
    expect(store.getState().themeState.framing.radius).toBe("1rem")
    expect(store.getState().themeState.color.checkpoint).toBe(checkpointBefore)
    expect(store.getState().themeState.color.hslAdjustments.hueShift).toBe(45)

    // Returning HSL to neutral still restores authored colors cleanly.
    store.getState().setHslAdjustments(defaultHSLAdjustments)
    expect(store.getState().themeState.color.light.primary).toBe(
      originalPrimary
    )
    expect(store.getState().themeState.color.checkpoint).toBeUndefined()
  })

  it("F08 & N03: deep-merges familyOverrides, componentOverrides, finish.shadows, and darkFonts on sparse imports and supports componentOverrides deletion", () => {
    store.getState().setFamilyOverride("cards", "shadow", "0 2px 4px #000")
    store
      .getState()
      .setFamilyOverride("cards", "bg", { light: "#ffffff", dark: "#111111" })
    store.getState().setComponentOverride("card", "radius", "16px")
    store.getState().setComponentOverride("card", "shadow", "0 1px 2px #000")
    store.getState().updateShadowParam("shadow-blur", "12px")
    store.getState().updateShadowParam("shadow-color", "#123456", "light")
    store.getState().updateShadowParam("shadow-opacity", "0.2", "light")
    store.getState().updateFontSlot("sans", "Inter, sans-serif", "dark")
    store.getState().updateFontSlot("mono", "Fira Code, monospace", "dark")

    // Sparse replace: false import updates sibling keys and dark-only ModeScopedValue + partial shadow + darkFonts.
    store.getState().importThemeStyles({
      familyOverrides: {
        cards: { radius: "20px", bg: { dark: "#222222" } },
      },
      componentOverrides: {
        card: { pad: "14px" },
      },
      finish: {
        shadows: { offsetY: "6px" },
      },
      typography: {
        darkFonts: { serif: "Lora, serif" },
      },
    })

    const next = store.getState().themeState
    expect(next.familyOverrides.cards).toEqual({
      shadow: "0 2px 4px #000",
      radius: "20px",
      bg: { light: "#ffffff", dark: "#222222" },
    })
    expect(next.componentOverrides.card).toEqual({
      radius: "16px",
      shadow: "0 1px 2px #000",
      pad: "14px",
    })
    expect(next.finish.shadows?.blur).toBe("12px")
    expect(next.finish.shadows?.offsetY).toBe("6px")
    expect(next.finish.shadows?.light.color).toBe("#123456")
    expect(next.finish.shadows?.light.opacity).toBe("0.2")
    expect(next.typography.darkFonts).toEqual({
      sans: "Inter, sans-serif",
      mono: "Fira Code, monospace",
      serif: "Lora, serif",
    })

    // applyHarmonizePatch deletes individual componentOverride keys without clobbering siblings.
    store.getState().applyHarmonizePatch({
      componentOverrides: {
        card: { shadow: undefined },
      },
    })
    expect(store.getState().themeState.componentOverrides.card).toEqual({
      radius: "16px",
      pad: "14px",
    })
  })

  it("F10: does not coalesce a rapid debounced edit into a preceding atomic history entry", () => {
    store.getState().applyThemePreset("clean")
    const cleanRadius = store.getState().themeState.framing.radius
    expect(store.getState().history).toHaveLength(1)

    vi.advanceTimersByTime(50)
    store.getState().updateFraming({ radius: "1rem" })
    expect(store.getState().history).toHaveLength(2)

    // Subsequent rapid debounced edit still coalesces with the first radius edit.
    vi.advanceTimersByTime(50)
    store.getState().updateFraming({ radius: "1.5rem" })
    expect(store.getState().history).toHaveLength(2)

    // Single undo restores Clean's radius while staying on Clean.
    store.getState().undo()
    expect(store.getState().themeState.presetId).toBe("clean")
    expect(store.getState().themeState.framing.radius).toBe(cleanRadius)
  })

  it("F11: restores presetBaseline across undo and redo so refreshUntouchedPreset tracks untouched presets accurately", () => {
    const brandV1: ThemePreset = {
      id: "brand-a",
      label: "Brand A",
      color: { light: { primary: "#111111" } },
    }
    const brandV2: ThemePreset = {
      id: "brand-a",
      label: "Brand A",
      color: { light: { primary: "#222222" } },
    }
    configurePresets({ presets: [brandV1] })
    store.getState().applyThemePreset("brand-a")
    expect(store.getState().presetBaseline?.presetId).toBe("brand-a")

    // Full-apply another preset, then undo back to untouched Brand A.
    store.getState().applyThemePreset("clean")
    expect(store.getState().presetBaseline?.presetId).toBe("clean")
    store.getState().undo()
    expect(store.getState().themeState.presetId).toBe("brand-a")
    expect(store.getState().presetBaseline?.presetId).toBe("brand-a")

    // Updating Brand A to v2 refreshes the untouched undone Theme!
    configurePresets({ presets: [brandV2] })
    store.getState().refreshUntouchedPreset()
    expect(store.getState().themeState.color.light.primary).toBe("#222222")

    // Edited Brand A -> apply Clean -> undo -> reload keeps edited Brand A.
    configurePresets({ presets: [brandV1] })
    store.getState().applyThemePreset("brand-a")
    store.getState().updateColor("primary", "#999999", "light")
    store.getState().applyThemePreset("clean")
    store.getState().undo()
    configurePresets({ presets: [brandV2] })
    store.getState().refreshUntouchedPreset()
    expect(store.getState().themeState.color.light.primary).toBe("#999999")
  })

  it("N10: editing shadow geometry in dark mode on a mode-divergent preset updates dark without clobbering light", () => {
    store.getState().applyThemePreset("doom-64")
    expect(store.getState().themeState.finish.shadows?.blur).toBe("4px")
    expect(store.getState().themeState.finish.shadows?.dark.blur).toBe("5px")

    store.getState().setCurrentMode("dark")
    store.getState().updateShadowParam("shadow-blur", "8px")
    expect(store.getState().themeState.finish.shadows?.blur).toBe("4px")
    expect(
      store.getState().themeState.finish.shadows?.light.blur
    ).toBeUndefined()
    expect(store.getState().themeState.finish.shadows?.dark.blur).toBe("8px")

    // Converging dark blur back to light's shared value prunes dark.blur cleanly.
    store.getState().updateShadowParam("shadow-blur", "4px")
    expect(store.getState().themeState.finish.shadows?.blur).toBe("4px")
    expect(
      store.getState().themeState.finish.shadows?.dark.blur
    ).toBeUndefined()
  })

  it("P5: surgical applyHarmonizePatch updates checkpoint in lockstep for unaffected roles, bakes affected roles, and materializes checkpoint when unbinding synced-sidebar", () => {
    store.getState().setColorTransform("neutralTint", "warm")
    expect(store.getState().themeState.color.checkpoint).toBeDefined()
    const baseBg =
      store.getState().themeState.color.checkpoint!.light.background

    // primary-foreground is NOT affected by neutralTint -> checkpoint updates in lockstep and stays reversible.
    store.getState().applyHarmonizePatch({
      color: { light: { "primary-foreground": "#001122" } },
    })
    expect(store.getState().themeState.color.checkpoint).toBeDefined()
    expect(
      store.getState().themeState.color.checkpoint?.light["primary-foreground"]
    ).toBe("#001122")
    expect(store.getState().themeState.color.light["primary-foreground"]).toBe(
      "#001122"
    )

    // Reverting neutralTint back to neutral restores base background while preserving the Auto-Fix primary-foreground!
    store.getState().setColorTransform("neutralTint", "neutral")
    expect(store.getState().themeState.color.checkpoint).toBeUndefined()
    expect(store.getState().themeState.color.light.background).toBe(baseBg)
    expect(store.getState().themeState.color.light["primary-foreground"]).toBe(
      "#001122"
    )

    // Patching an affected role (`background`) under neutralTint: "warm" bakes and deletes checkpoint.
    store.getState().setColorTransform("neutralTint", "warm")
    expect(store.getState().themeState.color.checkpoint).toBeDefined()
    store.getState().applyHarmonizePatch({
      color: { light: { background: "#fcfcfc" } },
    })
    expect(store.getState().themeState.color.checkpoint).toBeUndefined()
    expect(store.getState().themeState.color.light.background).toBe("#fcfcfc")

    // Explicit `regionPolarity: "matched"` from routeContrastFixesToPatch while `synced-sidebar` + checkpoint active
    // must materialize checkpoint sidebar tokens too (and keep checkpoint when only unaffected sidebar-foreground changed).
    store.setState(store.getInitialState(), true)
    store.getState().updateColor("background", "#f0f9ff", "light")
    store.getState().updateColor("sidebar", "#111111", "light")
    store.getState().setRegionPolarity("synced-sidebar")
    store.getState().setColorTransform("accentChroma", "vivid")
    const cpBefore = store.getState().themeState.color.checkpoint!
    expect(cpBefore.light.background).toBe("#f0f9ff")
    expect(cpBefore.light.sidebar).toBe("#111111")

    store.getState().applyHarmonizePatch({
      color: {
        regionPolarity: "matched",
        light: {
          sidebar: store.getState().themeState.color.light.background,
          "sidebar-foreground": "#09090b",
        },
      },
    })
    const afterUnbind = store.getState().themeState.color
    expect(afterUnbind.regionPolarity).toBe("matched")
    expect(afterUnbind.checkpoint).toBeDefined()
    expect(afterUnbind.checkpoint?.light.sidebar).toBe("#f0f9ff")
    expect(afterUnbind.checkpoint?.light["sidebar-foreground"]).toBe("#09090b")
  })
})
