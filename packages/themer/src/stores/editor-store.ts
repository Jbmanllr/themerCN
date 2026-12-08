"use client"

// Adapted from tweakcn (Apache-2.0, github.com/jnsahaj/tweakcn @ a3b47b37); modified for themercn.
//
// The editor's 3-layer Theme state and undo history. Rules the rest of the
// package relies on:
// - setThemeState batches changes within `historyDebounceMs` (preferences
//   store, default 500 ms; 0 records every edit) into one undo entry, keeps at
//   most `historyLimit` (default 30) entries, and records nothing when only
//   the light/dark mode changed. Any other change clears redo, batched or not.
// - Applying a preset, importing CSS, and `applyHarmonizePatch` always start a
//   new non-debounced undo entry and move the checkpoint; resetting to the
//   preset clears history.
// - Preset snapshots always come from resolvePreset (config/presets.ts).
// - Only themeState, themeCheckpoint, presetBaseline, and a WeakMap-memoized
//   resolvedRestore pre-paint cache persist; history and future do not. The
//   checkpoint and baseline are stored only when they are not the Theme's own
//   objects (PersistedEditorState): persistence decides by identity, never by
//   a deep compare. A set whose updater returns the stored Theme keeps that
//   object (and the memoized resolvedRestore), so it writes nothing.
// - Region Polarity `"synced-sidebar"` runs applySidebarSync in the same store
//   commit; any other polarity performs zero sidebar-sync lookups.
// - themeCheckpoint is the base Theme before non-destructive colour transforms
//   (neutralTint, contrastLevel, accentChroma, hslAdjustments) so returning
//   them to baseline restores the exact original Preset styles.
//
// See: packages/themer/ARCHITECTURE.md (EditorStore)

import { create } from "zustand"
import { persist } from "zustand/middleware"
import type {
  ComponentFamilyId,
  DesignAxisKey,
  EditorStore,
  EditorStoreState,
  FamilyOverrideKey,
  FamilyOverrideValue,
  HarmonizePatch,
  HistoryEntry,
  HistoryLimit,
  SetDesignAxisOptions,
  SetThemeStateArg,
  ThemeDesignAxes,
  ThemeEditorState,
  ThemeExpertOverrides,
  ThemeFamilyOverrides,
  ThemeMode,
  ThemeOverrideKey,
  ThemeStyleProps,
  ThemeStyles,
} from "../types"
import { EXPERT_OVERRIDE_DEPS } from "../types/design-axes"
import { COMMON_STYLE_KEYS, THEME_FONT_KEYS } from "../types/theme"
import { defaultThemeState, defaultHSLAdjustments } from "../config/defaults"
import { getDefaultPresetId, hasPreset, resolvePreset } from "../config/presets"
import {
  applySidebarSync,
  pruneExpertOverrides,
  pruneFamilyOverrides,
} from "../config/theme-normalization"
import { EDITOR_STATE_VERSION, getStorageKeys } from "../config/constants"
import { getExtraColorKeys } from "../config/extra-colors"
import {
  TYPOGRAPHY_PAIRING_FONTS,
  applyColorTransforms,
} from "../utils/color-transforms"
import { isDeepEqual } from "../utils/deep-equal"
import { resolveEffectivePhysics } from "../utils/derive-surface"
import { isIdentityHslAdjustment } from "../utils/hsl-adjust"
import {
  comparableOf,
  isUntouchedPreset,
  shouldAdoptPreset,
} from "../selectors/editor-selectors"
import { usePreferencesStore } from "./preferences-store"
import {
  baselineOf,
  createPersistOptions,
  getActiveHydrationMode,
  mergeEditorState,
  toPersistedEditorState,
  type PersistedEditorState,
} from "./persisted-state"

const FONT_KEY_SET: ReadonlySet<string> = new Set(THEME_FONT_KEYS)

function copyStyles(styles: ThemeStyles): ThemeStyles {
  const dark = { ...styles.dark }
  // Typography is shared: old imports/presets may carry a different dark font.
  for (const key of THEME_FONT_KEYS) {
    const value = styles.light[key]
    if (value !== undefined) dark[key] = value
  }
  return { light: { ...styles.light }, dark }
}

function copyFamilyOverrides(
  familyOverrides: ThemeFamilyOverrides
): ThemeFamilyOverrides {
  const copy: Record<string, Record<string, unknown>> = {}
  for (const [family, values] of Object.entries(familyOverrides)) {
    if (!values) continue
    copy[family] = { ...values }
  }
  return copy as ThemeFamilyOverrides
}

/**
 * Append `state`, the theme as it was BEFORE the change being recorded, and
 * drop the oldest entries beyond the configured `historyLimit`.
 */
function pushHistory(
  history: HistoryEntry[],
  state: ThemeEditorState
): HistoryEntry[] {
  const limit = usePreferencesStore.getState().historyLimit
  const next = [...history, { state, timestamp: Date.now() }]
  return next.length > limit ? next.slice(-limit) : next
}

/**
 * `base` switched to a preset: the preset's resolved styles, Design Axes,
 * overrides, and Family Overrides, with neutral HSL adjustments.
 */
function presetThemeState(
  base: ThemeEditorState,
  presetId: string
): ThemeEditorState {
  const resolved = resolvePreset(presetId)
  return {
    ...base,
    preset: presetId,
    styles: copyStyles(resolved.styles),
    axes: { ...resolved.axes },
    overrides: { ...resolved.overrides },
    familyOverrides: copyFamilyOverrides(resolved.familyOverrides),
    hslAdjustments: defaultHSLAdjustments,
  }
}

/** The store fields every action that sets the Theme's Preset moves. */
type PresetFields = Pick<
  EditorStoreState,
  "themeState" | "themeCheckpoint" | "presetBaseline"
>

/**
 * `base` put on a Preset: the Theme (presetThemeState), the checkpoint on
 * it and its baseline, the three fields that move together whenever a
 * Preset is put on the Theme (apply, reset, adopt, refresh).
 */
function putOnPreset(base: ThemeEditorState, presetId: string): PresetFields {
  const themeState = presetThemeState(base, presetId)
  return {
    themeState,
    themeCheckpoint: themeState,
    presetBaseline: baselineOf(themeState),
  }
}

/**
 * The store fields an undo or redo restores from `entry`: its Theme in the
 * mode the editor shows now, and the checkpoint on it, so the two stay aligned.
 */
function restored(
  entry: HistoryEntry,
  currentMode: ThemeMode
): Pick<EditorStoreState, "themeState" | "themeCheckpoint"> {
  const themeState = { ...entry.state, currentMode }
  return { themeState, themeCheckpoint: themeState }
}

/**
 * Whether `themeState` currently diverges from `checkpoint` on any
 * non-destructive colour transform (HSL, Neutral Tint, Contrast Level, or
 * Accent Chroma).
 */
function hasActiveColorTransform(
  themeState: ThemeEditorState,
  checkpoint: ThemeEditorState | null
): boolean {
  if (
    !isIdentityHslAdjustment(themeState.hslAdjustments ?? defaultHSLAdjustments)
  ) {
    return true
  }
  if (!checkpoint) return false
  return (
    themeState.axes.neutralTint !== checkpoint.axes.neutralTint ||
    themeState.axes.contrastLevel !== checkpoint.axes.contrastLevel ||
    resolveEffectivePhysics(themeState.axes, themeState.overrides)
      .accentChroma !==
      resolveEffectivePhysics(checkpoint.axes, checkpoint.overrides)
        .accentChroma
  )
}

function withSyncedSidebarIfActive(
  styles: ThemeStyles,
  overrides: ThemeExpertOverrides
): ThemeStyles {
  return overrides.regionPolarity === "synced-sidebar"
    ? applySidebarSync(styles)
    : styles
}

function clearDependentOverrides(
  overrides: ThemeExpertOverrides,
  axis: DesignAxisKey,
  value: ThemeDesignAxes[DesignAxisKey]
): ThemeExpertOverrides {
  const deps = EXPERT_OVERRIDE_DEPS[axis]
  if (deps.length === 0) return overrides
  if (axis === "motion" && value !== "instant") return overrides

  let next: Record<string, unknown> | null = null
  for (const key of deps) {
    if (Object.hasOwn(overrides, key)) {
      next ??= { ...overrides }
      delete next[key]
    }
  }
  return (next ?? overrides) as ThemeExpertOverrides
}

/**
 * Theme editor store: the edited 3-layer Theme with undo/redo, persisted to
 * localStorage under `<storageNamespace>:editor` (getStorageKeys).
 */
export const useEditorStore = create<EditorStore>()(
  persist(
    (set, get) => {
      const commitThemeState = (
        stateOrUpdater: SetThemeStateArg,
        extraPatch?: Partial<EditorStoreState>
      ) => {
        const oldThemeState = get().themeState
        const updatedState =
          typeof stateOrUpdater === "function"
            ? stateOrUpdater(oldThemeState)
            : stateOrUpdater
        // The stored Theme returned unchanged is kept as it is, so the
        // persisted slice (and WeakMap-memoized resolvedRestore) is left as it
        // was. The set still records its undo entry and clears redo.
        const newState =
          updatedState === oldThemeState
            ? oldThemeState
            : {
                ...updatedState,
                styles: withSyncedSidebarIfActive(
                  copyStyles(updatedState.styles),
                  updatedState.overrides
                ),
              }
        let currentHistory = get().history

        // A change of light/dark mode only is not an edit: no undo entry and
        // redo is kept. Check mode change first so normal edits skip the deep compare.
        if (
          newState !== oldThemeState &&
          oldThemeState.currentMode !== newState.currentMode
        ) {
          const oldStateWithoutMode = {
            ...oldThemeState,
            currentMode: undefined,
          }
          const newStateWithoutMode = { ...newState, currentMode: undefined }
          if (isDeepEqual(oldStateWithoutMode, newStateWithoutMode)) {
            set({ ...extraPatch, themeState: newState })
            return
          }
        }

        const currentTime = Date.now()
        const lastHistoryEntry =
          currentHistory.length > 0
            ? currentHistory[currentHistory.length - 1]
            : null
        const debounceMs = usePreferencesStore.getState().historyDebounceMs

        if (
          debounceMs === 0 ||
          !lastHistoryEntry ||
          currentTime - lastHistoryEntry.timestamp >= debounceMs
        ) {
          currentHistory = pushHistory(currentHistory, oldThemeState)
        }

        set({
          ...extraPatch,
          themeState: newState,
          history: currentHistory,
          future: [],
        })
      }

      const recomputeFromColorCheckpoint = (
        transform: (
          prev: ThemeEditorState,
          base: ThemeEditorState
        ) => ThemeEditorState
      ) => {
        const { themeState, themeCheckpoint } = get()
        const base =
          !hasActiveColorTransform(themeState, themeCheckpoint) ||
          !themeCheckpoint
            ? themeState
            : themeCheckpoint

        commitThemeState(
          (prev) => {
            const draft = transform(prev, base)
            const nextPhysics = resolveEffectivePhysics(
              draft.axes,
              draft.overrides
            )
            const basePhysics = resolveEffectivePhysics(
              base.axes,
              base.overrides
            )
            const styles = applyColorTransforms(base.styles, {
              neutralTint: draft.axes.neutralTint,
              baseNeutralTint: base.axes.neutralTint,
              contrastLevel: draft.axes.contrastLevel,
              baseContrastLevel: base.axes.contrastLevel,
              accentChroma: nextPhysics.accentChroma,
              baseAccentChroma: basePhysics.accentChroma,
              hslAdjustments: draft.hslAdjustments ?? defaultHSLAdjustments,
              extraColorKeys: getExtraColorKeys(),
            })
            return { ...draft, styles }
          },
          base !== themeCheckpoint ? { themeCheckpoint: base } : undefined
        )
      }

      return {
        themeState: defaultThemeState,
        themeCheckpoint: null,
        // The default Theme is its own Preset, untouched: with its baseline,
        // the refresh of a fresh store has nothing to set.
        presetBaseline: baselineOf(defaultThemeState),
        history: [],
        future: [],
        restoredFromStorage: false,

        setThemeState: (stateOrUpdater: SetThemeStateArg) =>
          commitThemeState(stateOrUpdater),

        setCurrentMode: (mode) => {
          const currentState = get().themeState
          set({
            themeState: {
              ...currentState,
              currentMode: mode,
            },
          })
        },

        applyThemePreset: (preset: string) => {
          if (!hasPreset(preset)) return
          const currentThemeState = get().themeState

          set({
            ...putOnPreset(currentThemeState, preset),
            history: pushHistory(get().history, currentThemeState),
            future: [],
          })
        },

        setHslAdjustments: (adjustments) => {
          recomputeFromColorCheckpoint((prev) => ({
            ...prev,
            hslAdjustments: adjustments,
          }))
        },

        resetToCurrentPreset: () => {
          const currentThemeState = get().themeState
          // A preset id that is no longer registered (a removed Host Preset)
          // resets to the Host app's default preset instead of shadcn defaults.
          const presetId = hasPreset(currentThemeState.preset)
            ? currentThemeState.preset
            : getDefaultPresetId()

          set({
            ...putOnPreset(currentThemeState, presetId),
            history: [],
            future: [],
          })
        },

        updateCommonStyle: (key, value) => {
          const { themeState, themeCheckpoint } = get()
          const isFontChange =
            FONT_KEY_SET.has(key) && themeState.styles.light[key] !== value
          const nextCheckpoint =
            themeCheckpoint && themeCheckpoint !== themeState
              ? {
                  ...themeCheckpoint,
                  styles: {
                    light: { ...themeCheckpoint.styles.light, [key]: value },
                    dark: { ...themeCheckpoint.styles.dark, [key]: value },
                  },
                }
              : undefined

          commitThemeState(
            (prev) => ({
              ...prev,
              axes:
                isFontChange && prev.axes.typographyPairing !== "custom"
                  ? { ...prev.axes, typographyPairing: "custom" }
                  : prev.axes,
              styles: {
                light: { ...prev.styles.light, [key]: value },
                dark: { ...prev.styles.dark, [key]: value },
              },
            }),
            nextCheckpoint ? { themeCheckpoint: nextCheckpoint } : undefined
          )
        },

        updateModeStyle: (key, value) => {
          const { themeState, themeCheckpoint } = get()
          const mode = themeState.currentMode
          const updatedCheckpoint =
            themeCheckpoint && themeCheckpoint !== themeState
              ? {
                  ...themeCheckpoint,
                  styles: {
                    ...themeCheckpoint.styles,
                    [mode]: { ...themeCheckpoint.styles[mode], [key]: value },
                  },
                }
              : null

          // When `neutralTint === "auto"` and `primary` changes, re-tint neutral
          // tokens toward the new primary hue in the same single store commit.
          if (key === "primary" && themeState.axes.neutralTint === "auto") {
            const base = updatedCheckpoint ?? {
              ...themeState,
              styles: {
                ...themeState.styles,
                [mode]: { ...themeState.styles[mode], [key]: value },
              },
            }
            const nextPhysics = resolveEffectivePhysics(
              themeState.axes,
              themeState.overrides
            )
            const basePhysics = resolveEffectivePhysics(
              base.axes,
              base.overrides
            )
            const retinted = applyColorTransforms(base.styles, {
              neutralTint: "auto",
              baseNeutralTint: "neutral",
              contrastLevel: themeState.axes.contrastLevel,
              baseContrastLevel: base.axes.contrastLevel,
              accentChroma: nextPhysics.accentChroma,
              baseAccentChroma: basePhysics.accentChroma,
              hslAdjustments:
                themeState.hslAdjustments ?? defaultHSLAdjustments,
              extraColorKeys: getExtraColorKeys(),
            })
            commitThemeState(
              (prev) => ({
                ...prev,
                styles: {
                  ...retinted,
                  [mode]: { ...retinted[mode], primary: value },
                },
              }),
              updatedCheckpoint
                ? { themeCheckpoint: updatedCheckpoint }
                : undefined
            )
            return
          }

          commitThemeState(
            (prev) => ({
              ...prev,
              styles: {
                ...prev.styles,
                [prev.currentMode]: {
                  ...prev.styles[prev.currentMode],
                  [key]: value,
                },
              },
            }),
            updatedCheckpoint
              ? { themeCheckpoint: updatedCheckpoint }
              : undefined
          )
        },

        setDesignAxis: <K extends DesignAxisKey>(
          axis: K,
          value: ThemeDesignAxes[K],
          options?: SetDesignAxisOptions
        ) => {
          const applyAxis = (prev: ThemeEditorState): ThemeEditorState => {
            const nextAxes: ThemeDesignAxes = { ...prev.axes, [axis]: value }
            const nextOverrides = options?.preserveOverrides
              ? prev.overrides
              : clearDependentOverrides(prev.overrides, axis, value)
            let nextStyles = prev.styles
            if (axis === "typographyPairing" && value !== "custom") {
              const fonts =
                TYPOGRAPHY_PAIRING_FONTS[
                  value as keyof typeof TYPOGRAPHY_PAIRING_FONTS
                ]
              nextStyles = {
                light: { ...prev.styles.light, ...fonts },
                dark: { ...prev.styles.dark, ...fonts },
              }
            }
            return {
              ...prev,
              axes: nextAxes,
              overrides: nextOverrides,
              styles: nextStyles,
            }
          }

          if (axis === "neutralTint" || axis === "contrastLevel") {
            recomputeFromColorCheckpoint((prev) => applyAxis(prev))
            return
          }

          if (axis === "typographyPairing" && value !== "custom") {
            const { themeState, themeCheckpoint } = get()
            const fonts =
              TYPOGRAPHY_PAIRING_FONTS[
                value as keyof typeof TYPOGRAPHY_PAIRING_FONTS
              ]
            const nextCheckpoint =
              themeCheckpoint && themeCheckpoint !== themeState
                ? {
                    ...themeCheckpoint,
                    styles: {
                      light: { ...themeCheckpoint.styles.light, ...fonts },
                      dark: { ...themeCheckpoint.styles.dark, ...fonts },
                    },
                  }
                : undefined
            commitThemeState(
              applyAxis,
              nextCheckpoint ? { themeCheckpoint: nextCheckpoint } : undefined
            )
            return
          }

          commitThemeState(applyAxis)
        },

        setExpertOverride: <K extends ThemeOverrideKey>(
          key: K,
          value: ThemeExpertOverrides[K]
        ) => {
          if (value === undefined) {
            get().resetExpertOverride(key)
            return
          }
          if (key === "accentChroma") {
            recomputeFromColorCheckpoint((prev) => ({
              ...prev,
              overrides: { ...prev.overrides, [key]: value },
            }))
            return
          }
          commitThemeState((prev) => ({
            ...prev,
            overrides: { ...prev.overrides, [key]: value },
          }))
        },

        resetExpertOverride: (key: ThemeOverrideKey) => {
          if (!Object.hasOwn(get().themeState.overrides, key)) return
          const dropKey = (prev: ThemeEditorState): ThemeEditorState => {
            const nextOverrides = { ...prev.overrides }
            delete nextOverrides[key]
            return { ...prev, overrides: nextOverrides }
          }
          if (key === "accentChroma") {
            recomputeFromColorCheckpoint(dropKey)
            return
          }
          commitThemeState(dropKey)
        },

        resetOverridesForAxis: (axis: DesignAxisKey) => {
          const deps = EXPERT_OVERRIDE_DEPS[axis]
          const current = get().themeState.overrides
          const present = deps.filter((key) => Object.hasOwn(current, key))
          if (present.length === 0) return

          const dropDeps = (prev: ThemeEditorState): ThemeEditorState => {
            const nextOverrides = { ...prev.overrides }
            for (const key of present) delete nextOverrides[key]
            return { ...prev, overrides: nextOverrides }
          }
          if (present.includes("accentChroma")) {
            recomputeFromColorCheckpoint(dropDeps)
            return
          }
          commitThemeState(dropDeps)
        },

        setFamilyOverride: <
          F extends ComponentFamilyId,
          K extends FamilyOverrideKey<F>,
        >(
          family: F,
          key: K,
          value: FamilyOverrideValue<F, K>
        ) => {
          if (value === undefined) {
            get().resetFamilyOverride(family, key)
            return
          }
          commitThemeState((prev) => ({
            ...prev,
            familyOverrides: {
              ...prev.familyOverrides,
              [family]: {
                ...prev.familyOverrides[family],
                [key]: value,
              },
            },
          }))
        },

        resetFamilyOverride: <
          F extends ComponentFamilyId,
          K extends FamilyOverrideKey<F>,
        >(
          family: F,
          key: K
        ) => {
          const currentFamily = get().themeState.familyOverrides[family]
          if (!currentFamily || !Object.hasOwn(currentFamily, key)) return

          commitThemeState((prev) => {
            const existing = prev.familyOverrides[family]
            if (!existing) return prev
            const familyCopy: NonNullable<ThemeFamilyOverrides[F]> = {
              ...existing,
            }
            Reflect.deleteProperty(familyCopy, key)
            const nextFamilies: ThemeFamilyOverrides = {
              ...prev.familyOverrides,
            }
            if (Object.keys(familyCopy).length === 0) {
              delete nextFamilies[family]
            } else {
              nextFamilies[family] = familyCopy
            }
            return { ...prev, familyOverrides: nextFamilies }
          })
        },

        resetFamilyOverrides: (family: ComponentFamilyId) => {
          if (!Object.hasOwn(get().themeState.familyOverrides, family)) return
          commitThemeState((prev) => {
            const nextFamilies = { ...prev.familyOverrides }
            delete nextFamilies[family]
            return { ...prev, familyOverrides: nextFamilies }
          })
        },

        resetAllFamilyOverrides: () => {
          if (Object.keys(get().themeState.familyOverrides).length === 0) return
          commitThemeState((prev) => ({
            ...prev,
            familyOverrides: {},
          }))
        },

        applyHarmonizePatch: (patch: HarmonizePatch) => {
          const hasStyles = Boolean(
            patch.styles &&
            ((patch.styles.light &&
              Object.keys(patch.styles.light).length > 0) ||
              (patch.styles.dark && Object.keys(patch.styles.dark).length > 0))
          )
          const hasAxes = Boolean(
            patch.axes && Object.keys(patch.axes).length > 0
          )
          const hasOverrides = Boolean(
            patch.overrides && Object.keys(patch.overrides).length > 0
          )
          const hasClearOverrides = Boolean(
            patch.clearOverrides && patch.clearOverrides.length > 0
          )
          const hasFamilyOverrides = Boolean(
            patch.familyOverrides &&
            Object.keys(patch.familyOverrides).length > 0
          )
          if (
            !hasStyles &&
            !hasAxes &&
            !hasOverrides &&
            !hasClearOverrides &&
            !hasFamilyOverrides
          ) {
            return
          }

          const currentThemeState = get().themeState
          const nextAxes: ThemeDesignAxes = patch.axes
            ? { ...currentThemeState.axes, ...patch.axes }
            : currentThemeState.axes

          const mergedOverrides: Record<string, unknown> = {
            ...currentThemeState.overrides,
            ...patch.overrides,
          }
          if (patch.clearOverrides) {
            for (const key of patch.clearOverrides) {
              delete mergedOverrides[key]
            }
          }
          const nextOverrides = pruneExpertOverrides(
            mergedOverrides as ThemeExpertOverrides
          )

          let nextFamilyOverrides = currentThemeState.familyOverrides
          if (patch.familyOverrides) {
            const mergedFamilies: Record<string, unknown> = {
              ...currentThemeState.familyOverrides,
            }
            for (const [family, value] of Object.entries(
              patch.familyOverrides
            )) {
              if (value === undefined) {
                delete mergedFamilies[family]
              } else {
                mergedFamilies[family] = {
                  ...(currentThemeState.familyOverrides[
                    family as ComponentFamilyId
                  ] ?? {}),
                  ...value,
                }
              }
            }
            nextFamilyOverrides = pruneFamilyOverrides(
              mergedFamilies as ThemeFamilyOverrides
            )
          }

          const rawStyles: ThemeStyles = patch.styles
            ? {
                light: {
                  ...currentThemeState.styles.light,
                  ...patch.styles.light,
                },
                dark: {
                  ...currentThemeState.styles.dark,
                  ...patch.styles.dark,
                },
              }
            : currentThemeState.styles

          const newThemeState: ThemeEditorState = {
            ...currentThemeState,
            styles: withSyncedSidebarIfActive(
              copyStyles(rawStyles),
              nextOverrides
            ),
            axes: nextAxes,
            overrides: nextOverrides,
            familyOverrides: nextFamilyOverrides,
            ...(hasStyles ? { hslAdjustments: defaultHSLAdjustments } : {}),
          }

          set({
            themeState: newThemeState,
            themeCheckpoint: newThemeState,
            history: pushHistory(get().history, currentThemeState),
            future: [],
          })
        },

        importThemeStyles: (imported, options = {}) => {
          const currentThemeState = get().themeState
          const defaultResolved = options.replace
            ? resolvePreset(getDefaultPresetId())
            : null
          const base = defaultResolved
            ? defaultResolved.styles
            : currentThemeState.styles

          const importedLight = imported.light ?? {}
          const importedDark = imported.dark ?? {}
          // CSS usually declares fonts, radius and shadow geometry only in
          // :root; those keys are shared, so dark takes them from light unless
          // the dark block sets its own.
          const sharedFromLight: Partial<ThemeStyleProps> = {}
          for (const key of COMMON_STYLE_KEYS) {
            const value = importedLight[key]
            if (value !== undefined) sharedFromLight[key] = value
          }

          const baseAxes = defaultResolved
            ? defaultResolved.axes
            : currentThemeState.axes
          const nextAxes = imported.axes
            ? { ...baseAxes, ...imported.axes }
            : { ...baseAxes }

          const baseOverrides = defaultResolved
            ? defaultResolved.overrides
            : currentThemeState.overrides
          const nextOverrides = imported.overrides
            ? { ...baseOverrides, ...imported.overrides }
            : { ...baseOverrides }

          const baseFamilies = defaultResolved
            ? copyFamilyOverrides(defaultResolved.familyOverrides)
            : copyFamilyOverrides(currentThemeState.familyOverrides)
          const nextFamilyOverrides: ThemeFamilyOverrides = { ...baseFamilies }
          if (imported.familyOverrides) {
            for (const [family, values] of Object.entries(
              imported.familyOverrides
            )) {
              if (!values) continue
              const existing = (
                nextFamilyOverrides as Record<string, Record<string, unknown>>
              )[family]
              ;(nextFamilyOverrides as Record<string, Record<string, unknown>>)[
                family
              ] = {
                ...existing,
                ...copyFamilyOverrides({ [family]: values })[
                  family as ComponentFamilyId
                ],
              }
            }
          }

          const nextPreset =
            imported.preset && hasPreset(imported.preset)
              ? imported.preset
              : currentThemeState.preset

          const newThemeState: ThemeEditorState = {
            ...currentThemeState,
            preset: nextPreset,
            styles: withSyncedSidebarIfActive(
              copyStyles({
                light: { ...base.light, ...importedLight },
                dark: { ...base.dark, ...sharedFromLight, ...importedDark },
              }),
              nextOverrides
            ),
            axes: nextAxes,
            overrides: nextOverrides,
            familyOverrides: nextFamilyOverrides,
            hslAdjustments: imported.hslAdjustments
              ? { ...imported.hslAdjustments }
              : defaultHSLAdjustments,
          }

          set({
            themeState: newThemeState,
            themeCheckpoint: newThemeState,
            history: pushHistory(get().history, currentThemeState),
            future: [],
          })
        },

        adoptDefaultPreset: (presetId) => {
          const { restoredFromStorage, history, themeState } = get()
          if (restoredFromStorage || history.length > 0) return
          if (!hasPreset(presetId)) return
          if (
            !shouldAdoptPreset(themeState, presetId, resolvePreset(presetId))
          ) {
            return
          }

          set(putOnPreset(themeState, presetId))
        },

        refreshUntouchedPreset: () => {
          const { themeState, presetBaseline } = get()
          if (!hasPreset(themeState.preset)) return
          const fresh = putOnPreset(themeState, themeState.preset)
          const freshComparable = comparableOf(fresh.themeState)
          if (!isUntouchedPreset(themeState, presetBaseline, freshComparable)) {
            return
          }

          // No preset was ever put on this theme, but it already is its
          // preset: record the baseline only.
          if (!presetBaseline) {
            set({ presetBaseline: baselineOf(themeState) })
            return
          }
          if (isDeepEqual(freshComparable, comparableOf(presetBaseline))) return

          set(fresh)
        },

        undo: () => {
          const history = get().history
          if (history.length === 0) return

          const currentThemeState = get().themeState
          const future = get().future

          const lastHistoryEntry = history[history.length - 1]!
          const newHistory = history.slice(0, -1)

          const newFutureEntry: HistoryEntry = {
            state: currentThemeState,
            timestamp: Date.now(),
          }
          const newFuture = [newFutureEntry, ...future]

          set({
            ...restored(lastHistoryEntry, currentThemeState.currentMode),
            history: newHistory,
            future: newFuture,
          })
        },

        redo: () => {
          const future = get().future
          if (future.length === 0) return

          const history = get().history
          const firstFutureEntry = future[0]!
          const newFuture = future.slice(1)
          const currentThemeState = get().themeState

          set({
            ...restored(firstFutureEntry, currentThemeState.currentMode),
            history: pushHistory(history, currentThemeState),
            future: newFuture,
          })
        },

        setHistoryLimit: (limit: HistoryLimit) => {
          usePreferencesStore.setState({ historyLimit: limit })
          const { history } = get()
          if (history.length > limit) {
            set({ history: history.slice(-limit) })
          }
        },

        resetAllData: () => {
          const currentThemeState = get().themeState
          set({
            ...putOnPreset(currentThemeState, getDefaultPresetId()),
            history: [],
            future: [],
            restoredFromStorage: false,
          })
        },
      }
    },
    createPersistOptions<EditorStore, PersistedEditorState>({
      name: getStorageKeys().editor,
      version: EDITOR_STATE_VERSION,
      merge: (persistedState): EditorStore => {
        const initialState = useEditorStore.getInitialState()
        return mergeEditorState(persistedState, initialState, {
          mode: getActiveHydrationMode(initialState.themeState.currentMode),
        })
      },
      // history and future stay out of localStorage (quota): undo and redo
      // start empty after a reload. A change to them alone writes nothing.
      partialize: toPersistedEditorState,
    })
  )
)
