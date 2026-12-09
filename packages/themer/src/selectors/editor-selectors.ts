// Selectors over the v2 5-domain editor store (`stores/editor-store.ts`):
// each extracts the one slice a component needs so it re-renders only when
// that slice changes. Never imports `culori` or `color-transforms`
// (`Store action: selector colour parses = 0`).

import type {
  EditorStore,
  PresetBaseline,
  ThemeColorDomain,
  ThemeComparable,
  ThemeState,
} from "../types"
import { resolvePreset } from "../config/presets"
import { defaultThemeState } from "../config/defaults"
import { isDeepEqual } from "../utils/deep-equal"
import { isIdentityHslAdjustment } from "../utils/hsl-adjust"

export const selectCanUndo = (state: EditorStore): boolean =>
  state.history.length > 0

export const selectCanRedo = (state: EditorStore): boolean =>
  state.future.length > 0

/** The mode the editor is showing (`"light"` or `"dark"`). */
export const selectCurrentMode = (state: EditorStore) =>
  state.themeState.currentMode

/** Anchored Preset ID on the active Theme (`null` for unmatched raw imports). */
export const selectPresetId = (state: EditorStore) => state.themeState.presetId

/** Domain 1 (Color) slice on the active Theme. */
export const selectColorDomain = (state: EditorStore) => state.themeState.color

/** Domain 2 (Typography) slice on the active Theme. */
export const selectTypographyDomain = (state: EditorStore) =>
  state.themeState.typography

/** Domain 3 (Framing & Geometry) slice on the active Theme. */
export const selectFramingDomain = (state: EditorStore) =>
  state.themeState.framing

/** Domain 4 (Finish & Depth) slice on the active Theme. */
export const selectFinishDomain = (state: EditorStore) =>
  state.themeState.finish

/** Domain 5 (Motion & Interaction) slice on the active Theme. */
export const selectInteractionDomain = (state: EditorStore) =>
  state.themeState.interaction

/** Sparse Tier 2 Component Family overrides slice on the active Theme. */
export const selectFamilyOverrides = (state: EditorStore) =>
  state.themeState.familyOverrides

/** Sparse Tier 3 Component overrides slice on the active Theme. */
export const selectComponentOverrides = (state: EditorStore) =>
  state.themeState.componentOverrides

/** Optional per-domain Custom Mix provenance slice on the active Theme. */
export const selectAppliedMix = (state: EditorStore) =>
  state.themeState.appliedMix

/** Transient non-persisted live preview Theme (or `null` when idle). */
export const selectPreviewThemeState = (state: EditorStore) =>
  state.previewThemeState

function hasNeutralHsl(themeState: ThemeState): boolean {
  return isIdentityHslAdjustment(themeState.color.hslAdjustments)
}

function colorWithoutCheckpoint(
  color: ThemeColorDomain
): Omit<ThemeColorDomain, "checkpoint"> {
  if (!("checkpoint" in color)) return color
  const copy = { ...color }
  delete copy.checkpoint
  return copy
}

/**
 * Project the 7 visual identity slices (`5` domains excluding
 * `color.checkpoint`, plus `familyOverrides` and `componentOverrides`)
 * shared by `ThemeState`, `PresetBaseline`, and resolved Presets.
 */
export function comparableOf(
  source: ThemeComparable | ThemeState
): ThemeComparable {
  return {
    color: colorWithoutCheckpoint(source.color as ThemeColorDomain),
    typography: source.typography,
    framing: source.framing,
    finish: source.finish,
    interaction: source.interaction,
    familyOverrides: source.familyOverrides,
    componentOverrides: source.componentOverrides,
  }
}

function sameComparableRef(
  a: ThemeComparable | ThemeState,
  b: ThemeComparable
): boolean {
  return (
    !("checkpoint" in a.color) &&
    a.color === b.color &&
    a.typography === b.typography &&
    a.framing === b.framing &&
    a.finish === b.finish &&
    a.interaction === b.interaction &&
    a.familyOverrides === b.familyOverrides &&
    a.componentOverrides === b.componentOverrides
  )
}

/**
 * The one "on Preset" rule: `presetId !== null`, `appliedMix === undefined`,
 * HSL adjustment is neutral, and the Theme's 5 domains + Tier 2/3 overrides
 * equal its resolved Preset in a single `isDeepEqual` call.
 */
export function isOnPreset(themeState: ThemeState): boolean {
  if (themeState.presetId === null) return false
  if (themeState.appliedMix !== undefined) return false
  return onPreset(themeState, resolvePreset(themeState.presetId))
}

function onPreset(themeState: ThemeState, preset: ThemeComparable): boolean {
  return (
    themeState.appliedMix === undefined &&
    hasNeutralHsl(themeState) &&
    (sameComparableRef(themeState, preset) ||
      isDeepEqual(comparableOf(themeState), preset))
  )
}

/**
 * The "untouched" rule: no edit, import or undo has moved the Theme off the
 * Preset last put on it, so a Host Preset change may refresh it.
 */
export function isUntouchedPreset(
  themeState: ThemeState,
  baseline: PresetBaseline | null,
  preset: ThemeComparable
): boolean {
  if (themeState.presetId === null) return false
  if (themeState.appliedMix !== undefined) return false
  if (!hasNeutralHsl(themeState)) return false
  if (!baseline) return isDeepEqual(comparableOf(themeState), preset)
  if (baseline.presetId !== themeState.presetId) return false
  return (
    sameComparableRef(themeState, baseline) ||
    isDeepEqual(comparableOf(themeState), comparableOf(baseline))
  )
}

/**
 * The "should adopt" rule: a fresh Theme takes the Host's default Preset
 * `presetId` unless it is already that Preset.
 */
export function shouldAdoptPreset(
  themeState: ThemeState,
  presetId: string,
  preset: ThemeComparable
): boolean {
  if (themeState.presetId !== defaultThemeState.presetId) return false
  return (
    presetId !== themeState.presetId ||
    !isDeepEqual(comparableOf(themeState), preset)
  )
}

interface OnPresetAnswer {
  preset: ThemeComparable
  onPreset: boolean
}
const onPresetAnswers = new WeakMap<ThemeState, OnPresetAnswer>()

function sharedIsOnPreset(themeState: ThemeState): boolean {
  if (themeState.presetId === null) return false
  if (themeState.appliedMix !== undefined) return false
  const preset = resolvePreset(themeState.presetId)
  const answer = onPresetAnswers.get(themeState)
  if (answer?.preset === preset) return answer.onPreset
  const result = onPreset(themeState, preset)
  onPresetAnswers.set(themeState, { preset, onPreset: result })
  return result
}

/**
 * Selector over `isOnPreset`. False drives the unsaved mark and enables Reset.
 * Memoized per `ThemeState` and resolved Preset reference so a Theme change
 * costs at most one deep compare across all subscribers.
 */
export const selectIsOnPreset = (state: EditorStore): boolean =>
  sharedIsOnPreset(state.themeState)

/** Stable action reference for applying a Preset. */
export const selectApplyThemePreset = (state: EditorStore) =>
  state.applyThemePreset
