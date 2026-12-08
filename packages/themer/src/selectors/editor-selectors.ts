// Selectors over the editor store (stores/editor-store.ts): each extracts the
// one slice a component needs, so it re-renders only when that slice changes.
// Usage: `useEditorStore(selectCanUndo)`; hooks/use-editor-selectors.ts wraps
// them as hooks.
//
// Contract: a selector returns a primitive or a reference the store already
// holds (a style object, an action). One that builds a new object or array on
// each call changes identity on every store update and re-renders its
// component each time; wrap such a selector in useShallow or derive the value
// in the component.
//
// The module also holds the pure Preset rules (isOnPreset, isUntouchedPreset,
// shouldAdoptPreset) that the store's actions and selectors call; they take
// plain values and are not selectors themselves.

import type {
  EditorStore,
  PresetBaseline,
  ThemeEditorState,
  ThemeStyles,
} from "../types"
import { resolvePresetStyles } from "../config/presets"
import { defaultHSLAdjustments, defaultThemeState } from "../config/defaults"
import { isDeepEqual } from "../utils/deep-equal"
import { isIdentityHslAdjustment } from "../utils/hsl-adjust"

export const selectCanUndo = (state: EditorStore): boolean =>
  state.history.length > 0

export const selectCanRedo = (state: EditorStore): boolean =>
  state.future.length > 0

/** The mode the editor is showing ("light" or "dark"). */
export const selectCurrentMode = (state: EditorStore) =>
  state.themeState.currentMode

export const selectPreset = (state: EditorStore) => state.themeState.preset

/**
 * The one "on Preset" rule: the Theme's styles equal its resolved Preset and
 * its HSL adjustment is neutral (missing or the identity). Both the unsaved
 * mark and Reset read it.
 */
export function isOnPreset(themeState: ThemeEditorState): boolean {
  return onPreset(themeState, resolvePresetStyles(themeState.preset))
}

// The neutral-HSL check both Preset rules share: a missing adjustment counts
// as the identity.
function hasNeutralHsl(themeState: ThemeEditorState): boolean {
  return isIdentityHslAdjustment(
    themeState.hslAdjustments ?? defaultHSLAdjustments
  )
}

function onPreset(
  themeState: ThemeEditorState,
  presetStyles: ThemeStyles
): boolean {
  return (
    isDeepEqual(themeState.styles, presetStyles) && hasNeutralHsl(themeState)
  )
}

/**
 * The "untouched" rule: no edit, import or undo has moved the Theme off the
 * Preset last put on it, so a Host Preset change may refresh it. Its HSL
 * adjustment is neutral, and its styles equal its Preset baseline at its own
 * Preset; with no baseline (the fresh default, then edited), they must equal
 * `presetStyles`, the resolved Preset. A baseline built on the Theme's own
 * styles object is untouched without a compare.
 */
export function isUntouchedPreset(
  themeState: ThemeEditorState,
  baseline: PresetBaseline | null,
  presetStyles: ThemeStyles
): boolean {
  if (!hasNeutralHsl(themeState)) return false
  if (!baseline) return isDeepEqual(themeState.styles, presetStyles)
  if (baseline.preset !== themeState.preset) return false
  return (
    themeState.styles === baseline.styles ||
    isDeepEqual(themeState.styles, baseline.styles)
  )
}

/**
 * The "should adopt" rule: a fresh Theme takes the Host's default Preset
 * `presetId` unless it is already that Preset. Only a Theme on the built-in
 * default Preset id adopts; on the same id it adopts only when `presetStyles`,
 * the resolved Preset, differ from its styles (a Host Preset replacing
 * "default"). Freshness (no restore, no history) and the Preset registry
 * lookup (`hasPreset`) are the caller's checks.
 */
export function shouldAdoptPreset(
  themeState: ThemeEditorState,
  presetId: string,
  presetStyles: ThemeStyles
): boolean {
  if (themeState.preset !== defaultThemeState.preset) return false
  return (
    presetId !== themeState.preset ||
    !isDeepEqual(themeState.styles, presetStyles)
  )
}

// isOnPreset's answer, built once per Theme state object and shared by every
// caller. The store keeps the Theme state object while the Theme is unchanged
// (a history-only set), so the answer holds until the next Theme change. An
// answer also records the resolved Preset styles it was computed against: a
// Host Preset re-registration replaces that object, so the answer is
// recomputed.
interface OnPresetAnswer {
  presetStyles: ThemeStyles
  onPreset: boolean
}
const onPresetAnswers = new WeakMap<ThemeEditorState, OnPresetAnswer>()

function sharedIsOnPreset(themeState: ThemeEditorState): boolean {
  const presetStyles = resolvePresetStyles(themeState.preset)
  const answer = onPresetAnswers.get(themeState)
  if (answer?.presetStyles === presetStyles) return answer.onPreset
  const result = onPreset(themeState, presetStyles)
  onPresetAnswers.set(themeState, { presetStyles, onPreset: result })
  return result
}

/**
 * Selector over isOnPreset. False drives the unsaved mark and enables Reset.
 * Every caller shares one answer per Theme state and resolved Preset, so a
 * Theme change costs one deep compare whatever the number of callers.
 */
export const selectIsOnPreset = (state: EditorStore): boolean =>
  sharedIsOnPreset(state.themeState)

// A store action: a stable reference for the store's lifetime, so a component
// that selects it never re-renders because of it.
export const selectApplyThemePreset = (state: EditorStore) =>
  state.applyThemePreset
