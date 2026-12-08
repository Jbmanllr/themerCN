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
// plain values and are not selectors themselves. Never imports `culori` or
// `color-transforms` (`Store action: selector colour parses = 0`).

import type {
  EditorStore,
  PresetBaseline,
  ThemeComparable,
  ThemeEditorState,
} from "../types"
import { resolvePreset } from "../config/presets"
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

/** Layer 2 Design Axes slice on the active Theme. */
export const selectDesignAxes = (state: EditorStore) => state.themeState.axes

/** Sparse Layer 3 discrete and continuous overrides slice on the active Theme. */
export const selectExpertOverrides = (state: EditorStore) =>
  state.themeState.overrides

/** Sparse Layer 3 Component Family overrides slice on the active Theme. */
export const selectFamilyOverrides = (state: EditorStore) =>
  state.themeState.familyOverrides

// The neutral-HSL check both Preset rules share: a missing adjustment counts
// as the identity.
function hasNeutralHsl(themeState: ThemeEditorState): boolean {
  return isIdentityHslAdjustment(
    themeState.hslAdjustments ?? defaultHSLAdjustments
  )
}

/** Project the 3-layer comparable fields shared by Theme states, baselines, and Presets. */
export function comparableOf(source: ThemeComparable): ThemeComparable {
  return {
    styles: source.styles,
    axes: source.axes,
    overrides: source.overrides,
    familyOverrides: source.familyOverrides,
  }
}

function sameComparableRef(a: ThemeComparable, b: ThemeComparable): boolean {
  return (
    a.styles === b.styles &&
    a.axes === b.axes &&
    a.overrides === b.overrides &&
    a.familyOverrides === b.familyOverrides
  )
}

/**
 * The one "on Preset" rule: the Theme's styles, Design Axes, Layer 3
 * overrides, and Family Overrides equal its resolved Preset in a single
 * `isDeepEqual` call, and its HSL adjustment is neutral.
 */
export function isOnPreset(themeState: ThemeEditorState): boolean {
  return onPreset(themeState, resolvePreset(themeState.preset))
}

function onPreset(
  themeState: ThemeEditorState,
  preset: ThemeComparable
): boolean {
  return (
    hasNeutralHsl(themeState) &&
    (sameComparableRef(themeState, preset) ||
      isDeepEqual(comparableOf(themeState), preset))
  )
}

/**
 * The "untouched" rule: no edit, import or undo has moved the Theme off the
 * Preset last put on it, so a Host Preset change may refresh it. Its HSL
 * adjustment is neutral, and its comparable 3-layer state equals its Preset
 * baseline at its own Preset; with no baseline (the fresh default, then
 * edited), it must equal `preset`, the resolved Preset. A baseline built on
 * the Theme's own references is untouched without a compare.
 */
export function isUntouchedPreset(
  themeState: ThemeEditorState,
  baseline: PresetBaseline | null,
  preset: ThemeComparable
): boolean {
  if (!hasNeutralHsl(themeState)) return false
  if (!baseline) return isDeepEqual(comparableOf(themeState), preset)
  if (baseline.preset !== themeState.preset) return false
  return (
    sameComparableRef(themeState, baseline) ||
    isDeepEqual(comparableOf(themeState), comparableOf(baseline))
  )
}

/**
 * The "should adopt" rule: a fresh Theme takes the Host's default Preset
 * `presetId` unless it is already that Preset. Only a Theme on the built-in
 * default Preset id adopts; on the same id it adopts only when `preset`, the
 * resolved Preset, differs from the Theme (a Host Preset replacing "default").
 * Freshness (no restore, no history) and the Preset registry lookup
 * (`hasPreset`) are the caller's checks.
 */
export function shouldAdoptPreset(
  themeState: ThemeEditorState,
  presetId: string,
  preset: ThemeComparable
): boolean {
  if (themeState.preset !== defaultThemeState.preset) return false
  return (
    presetId !== themeState.preset ||
    !isDeepEqual(comparableOf(themeState), preset)
  )
}

// isOnPreset's answer, built once per Theme state object and shared by every
// caller. The store keeps the Theme state object while the Theme is unchanged
// (a history-only set), so the answer holds until the next Theme change. An
// answer also records the resolved Preset snapshot it was computed against: a
// Host Preset re-registration replaces that object, so the answer is
// recomputed.
interface OnPresetAnswer {
  preset: ThemeComparable
  onPreset: boolean
}
const onPresetAnswers = new WeakMap<ThemeEditorState, OnPresetAnswer>()

function sharedIsOnPreset(themeState: ThemeEditorState): boolean {
  const preset = resolvePreset(themeState.preset)
  const answer = onPresetAnswers.get(themeState)
  if (answer?.preset === preset) return answer.onPreset
  const result = onPreset(themeState, preset)
  onPresetAnswers.set(themeState, { preset, onPreset: result })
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
