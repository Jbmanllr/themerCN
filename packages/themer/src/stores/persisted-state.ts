// Persistence engine and codecs shared by the persisted Themer stores
// (editor-store.ts, preferences-store.ts) and the namespace coordinator
// (hydrate.ts).
//
// Owns:
// - Guarded localStorage adapter with shallow write deduplication, explicit
//   cache invalidation, and write suspension during full-data reset.
// - Pre-release version-drop policy (dropOtherVersion) and common zustand
//   persist options (skipHydration: true, guarded storage).
// - Active hydration colour-mode scope so the editor store wires its `merge`
//   declaratively once without runtime `setOptions({ merge })` patching.
// - Complete editor persisted-state codec: encode (toPersistedEditorState),
//   validate (isPersistedEditorState), decode (fromPersisted), and hydrate
//   merge (mergeEditorState), plus baseline identity (baselineOf).
// - Schema-driven preference restoration (restorePreferences).
//
// Contract:
// - The editor entry is all or nothing: a Theme with one bad style is not
//   half-applied, the store starts fresh as with nothing stored. Nothing is
//   written, so the entry stays until the next store set replaces it, and
//   the head script, which reads storage on its own, may still paint it for
//   that load (utils/theme-script.ts).
// - Each preference is checked on its own: a valid one is kept, any other
//   takes its default, and a key that is not a preference is dropped.
// - A walk over the entry's values per hydration, with no parse, compare or
//   storage access: nothing the page-load cost contract counts (ADR 0002).
// - Hand-written checks, not a zod schema: zod loads today only with the
//   lazy Dashboard example, and the stores load with the Themer chunk.

import type {
  PersistOptions,
  PersistStorage,
  StorageValue,
} from "zustand/middleware"
import { shallow } from "zustand/shallow"
import {
  isOneOf,
  isRecord,
  isString,
  PREFERENCE_KEYS,
  PREFERENCE_SCHEMA,
  type ExternalPreferenceKey,
} from "../config/settings"
import type {
  ComponentFamilyId,
  ContinuousOverrideKey,
  EditorStore,
  EditorStoreState,
  HSLAdjustments,
  PreferencesState,
  PresetBaseline,
  ResolvedRestoreCache,
  ResolvedSurfacePhysics,
  ThemeDesignAxes,
  ThemeEditorState,
  ThemeExpertOverrides,
  ThemeFamilyOverrides,
  ThemeMode,
  ThemeModeStyles,
  ThemeStyles,
} from "../types"
import {
  ACCENT_CHROMAS,
  BORDER_STYLES,
  CONTAINER_FRAMINGS,
  CONTINUOUS_OVERRIDE_BOUNDS,
  CONTRAST_LEVELS,
  CONTROL_BEVELS,
  CONTROL_SHAPES,
  CORNER_SHAPES,
  DARK_ELEVATIONS,
  DENSITIES,
  ELEVATIONS,
  FIELD_FILLS,
  FINISHES,
  FOCUS_RINGS,
  HEADING_WEIGHTS,
  ICON_STROKES,
  LIGHT_ANGLES,
  MATERIALS,
  MOTIONS,
  NEUTRAL_TINTS,
  OPTICAL_TRACKINGS,
  RADIUS_MODES,
  REGION_POLARITIES,
  SHADOW_TINTS,
  SPECULAR_RIMS,
  STATE_RESPONSES,
  SURFACE_CONTOURS,
  TYPE_SCALES,
  TYPOGRAPHY_PAIRINGS,
} from "../types/design-axes"
import {
  COMPONENT_FAMILY_IDS,
  FAMILY_OVERRIDE_SCHEMA,
  type FamilyOverrideDescriptor,
} from "../types/families"
import { buildResolvedRestore } from "../utils/derive-surface"
import { isProduction } from "../utils/is-production"
import { convertLength } from "../utils/length"
import { isValidToggleShortcut } from "../utils/shortcuts"
import { warnLocalStorageOnce } from "../utils/storage"

interface GuardedPersistStorage<PersistedState> extends PersistStorage<
  PersistedState,
  void
> {
  /** Forget cached last writes (all keys, or a single key). */
  clearCache: (name?: string) => void
}

const registeredStorages = new Set<
  Pick<GuardedPersistStorage<unknown>, "clearCache">
>()
let suspendedWriteDepth = 0
let activeHydrationMode: ThemeMode | null = null

/**
 * Run `work` while persistence writes are suppressed and any cached
 * last-write entries for touched keys are invalidated. Used by full-data
 * reset so resetting stores in memory writes nothing to localStorage.
 */
export function withoutPersisting(work: () => void): void {
  suspendedWriteDepth++
  try {
    work()
  } finally {
    suspendedWriteDepth--
  }
}

/**
 * Forget cached last-write entries across all persisted stores (all keys, or
 * a single `name`) so the next write always reaches localStorage.
 */
export function clearPersistCaches(name?: string): void {
  for (const storage of registeredStorages) {
    storage.clearCache(name)
  }
}

/**
 * Run synchronous store rehydration with `mode` recorded as the active
 * hydration colour mode so the editor store's declarative `merge` applies it.
 */
export function withHydrationMode(mode: ThemeMode, hydrate: () => void): void {
  const previous = activeHydrationMode
  activeHydrationMode = mode
  try {
    hydrate()
  } finally {
    activeHydrationMode = previous
  }
}

/**
 * The colour mode of the active hydration, or `fallback` when rehydrated
 * outside `hydrateThemerStores`.
 */
export function getActiveHydrationMode(fallback: ThemeMode): ThemeMode {
  return activeHydrationMode ?? fallback
}

/**
 * The `migrate` of a persisted store. zustand calls it only for an entry
 * saved at another version; it returns nothing, so the entry isn't applied
 * (the store's `merge` gets `undefined` and falls back to its initial
 * state), nothing is logged (without a `migrate`, zustand logs an error on
 * every load), and zustand rewrites the key at the current version. There are
 * no real migrations (pre-release). The head script ignores such an entry too
 * (utils/theme-script.ts).
 */
function dropOtherVersion<PersistedState>(): PersistedState {
  // zustand's type has no room for "nothing", but its merge receives it.
  return undefined as PersistedState
}

/**
 * The `storage` of a persisted store: localStorage as JSON, with every
 * access guarded (see warnLocalStorageOnce) and a write skipped when the
 * persisted slice is shallow-equal to the last one written to that key, so a
 * change to state that doesn't persist (undo history) serialises nothing.
 *
 * The last write is remembered per key and forgotten when the key is read,
 * removed, or cleared, so the first write after a hydration (a namespace
 * switch, a stale entry being rewritten) or a full reset always reaches
 * storage. A failed write is not remembered, so the next one retries.
 */
function guardedLocalStorage<
  PersistedState,
>(): GuardedPersistStorage<PersistedState> {
  const lastWrites = new Map<string, StorageValue<PersistedState>>()

  return {
    getItem: (name) => {
      lastWrites.delete(name)
      let raw: string | null
      try {
        raw = localStorage.getItem(name)
      } catch (error) {
        warnLocalStorageOnce(error)
        return null
      }
      if (raw === null) return null
      try {
        return JSON.parse(raw) as StorageValue<PersistedState>
      } catch {
        // Not JSON (written by something else): nothing saved.
        return null
      }
    },
    setItem: (name, value) => {
      if (suspendedWriteDepth > 0) {
        lastWrites.delete(name)
        return
      }
      const last = lastWrites.get(name)
      if (
        last &&
        last.version === value.version &&
        shallow(last.state, value.state)
      ) {
        return
      }
      try {
        localStorage.setItem(name, JSON.stringify(value))
        lastWrites.set(name, value)
      } catch (error) {
        lastWrites.delete(name)
        warnLocalStorageOnce(error)
      }
    },
    removeItem: (name) => {
      lastWrites.delete(name)
      try {
        localStorage.removeItem(name)
      } catch (error) {
        warnLocalStorageOnce(error)
      }
    },
    clearCache: (name) => {
      if (name === undefined) lastWrites.clear()
      else lastWrites.delete(name)
    },
  }
}

interface ThemerPersistConfig<StoreState, PersistedState = StoreState> {
  name: string
  version: number
  merge: (persistedState: unknown) => StoreState
  partialize?: (state: StoreState) => PersistedState
}

/**
 * Shared zustand `persist` options for a persisted Themer store: defers
 * hydration until `hydrateThemerStores` names the namespace, drops entries of
 * another version silently, and wires a guarded, write-deduped localStorage
 * adapter registered for full-reset cache clearing.
 */
export function createPersistOptions<StoreState, PersistedState = StoreState>(
  config: ThemerPersistConfig<StoreState, PersistedState>
): PersistOptions<StoreState, PersistedState> {
  const storage = guardedLocalStorage<PersistedState>()
  registeredStorages.add(storage)
  return {
    name: config.name,
    skipHydration: true,
    version: config.version,
    migrate: dropOtherVersion,
    merge: (persistedState) => config.merge(persistedState),
    ...(config.partialize ? { partialize: config.partialize } : {}),
    storage,
  }
}

/**
 * The stored editor entry. The checkpoint and the baseline are left out
 * while they are the Theme's own objects (the usual case: on a Preset,
 * before any HSL/colour-axis adjustment), so the entry holds one copy of the
 * Theme instead of three; left out means "the Theme", while `null` means none.
 * `resolvedRestore` is a WeakMap-memoized write-only pre-paint cache read by
 * `utils/theme-script.ts` and ignored on hydration.
 */
export type PersistedEditorState = Pick<EditorStoreState, "themeState"> &
  Partial<Pick<EditorStoreState, "themeCheckpoint" | "presetBaseline">> & {
    resolvedRestore?: ResolvedRestoreCache
  }

/**
 * The baseline of a Theme that is its Preset: built on that Theme state's
 * own references, not copies, so the stored entry leaves it out
 * (isBaselineOf).
 */
export function baselineOf(themeState: ThemeEditorState): PresetBaseline {
  return {
    preset: themeState.preset,
    styles: themeState.styles,
    axes: themeState.axes,
    overrides: themeState.overrides,
    familyOverrides: themeState.familyOverrides,
  }
}

/**
 * Whether `baseline` is the Theme's own: its Preset, on the Theme's own
 * references. Decided strictly by identity, never by a deep compare: every
 * action that puts a Preset on the Theme builds the baseline on the new
 * Theme's objects (putOnPreset), and none are mutated in place.
 */
function isBaselineOf(
  baseline: PresetBaseline | null,
  themeState: ThemeEditorState
): boolean {
  return (
    baseline !== null &&
    baseline.preset === themeState.preset &&
    baseline.styles === themeState.styles &&
    baseline.axes === themeState.axes &&
    baseline.overrides === themeState.overrides &&
    baseline.familyOverrides === themeState.familyOverrides
  )
}

/**
 * Encode the editor store's persisted slice, omitting `themeCheckpoint` and
 * `presetBaseline` by identity when they are the Theme's own objects and
 * attaching a WeakMap-memoized `resolvedRestore` cache so history-only sets
 * keep shallow equality and trigger zero writes / zero stringifies.
 */
export function toPersistedEditorState({
  themeState,
  themeCheckpoint,
  presetBaseline,
}: EditorStoreState): PersistedEditorState {
  const persisted: PersistedEditorState = {
    themeState,
    resolvedRestore: buildResolvedRestore(themeState),
  }
  // By identity too: the checkpoint is left out when it is the Theme itself.
  if (themeCheckpoint !== themeState) {
    persisted.themeCheckpoint = themeCheckpoint
  }
  if (!isBaselineOf(presetBaseline, themeState)) {
    persisted.presetBaseline = presetBaseline
  }
  return persisted
}

function fromPersisted({
  themeState,
  themeCheckpoint,
  presetBaseline,
}: PersistedEditorState): Pick<
  EditorStoreState,
  "themeState" | "themeCheckpoint" | "presetBaseline"
> {
  return {
    themeState,
    themeCheckpoint:
      themeCheckpoint === undefined ? themeState : themeCheckpoint,
    presetBaseline:
      presetBaseline === undefined ? baselineOf(themeState) : presetBaseline,
  }
}

/**
 * An object whose every value is a string: JSON drops an unset style, so
 * nothing a build stored is anything else. Whether each built-in style is
 * present is not checked: ThemeModeStyles promises them, but a Preset may
 * set one to undefined (PartialThemeStyleProps), the Theme is then saved
 * without it, and its readers treat a missing style as unset.
 */
function isModeStyles(value: unknown): value is ThemeModeStyles {
  return isRecord(value) && Object.values(value).every(isString)
}

function isThemeStyles(value: unknown): value is ThemeStyles {
  return (
    isRecord(value) && isModeStyles(value.light) && isModeStyles(value.dark)
  )
}

function isHslAdjustments(value: unknown): value is HSLAdjustments {
  return (
    isRecord(value) &&
    Number.isFinite(value.hueShift) &&
    Number.isFinite(value.saturationScale) &&
    Number.isFinite(value.lightnessScale)
  )
}

const isNeutralTint = isOneOf(NEUTRAL_TINTS)
const isContrastLevel = isOneOf(CONTRAST_LEVELS)
const isContainerFraming = isOneOf(CONTAINER_FRAMINGS)
const isControlShape = isOneOf(CONTROL_SHAPES)
const isDensity = isOneOf(DENSITIES)
const isFinish = isOneOf(FINISHES)
const isFieldFill = isOneOf(FIELD_FILLS)
const isTypographyPairing = isOneOf(TYPOGRAPHY_PAIRINGS)
const isOpticalTracking = isOneOf(OPTICAL_TRACKINGS)
const isMotion = isOneOf(MOTIONS)

const isComponentFamilyId = isOneOf(COMPONENT_FAMILY_IDS)

function isNonNegativeCssLength(value: unknown): value is string {
  if (!isString(value)) return false
  const px = convertLength(value, "px")
  return px !== null && px >= 0
}

type DiscreteOverrideKey = keyof ResolvedSurfacePhysics
type FamilyAttrName = Extract<
  FamilyOverrideDescriptor,
  { kind: "attr" }
>["attr"]

const DISCRETE_OVERRIDE_VALIDATORS: Readonly<
  Record<DiscreteOverrideKey, (value: unknown) => boolean>
> = {
  accentChroma: isOneOf(ACCENT_CHROMAS),
  regionPolarity: isOneOf(REGION_POLARITIES),
  cornerShape: isOneOf(CORNER_SHAPES),
  borderWidth: isNonNegativeCssLength,
  borderStyle: isOneOf(BORDER_STYLES),
  radiusMode: isOneOf(RADIUS_MODES),
  framePad: isNonNegativeCssLength,
  material: isOneOf(MATERIALS),
  elevation: isOneOf(ELEVATIONS),
  darkElevation: isOneOf(DARK_ELEVATIONS),
  surfaceContour: isOneOf(SURFACE_CONTOURS),
  controlBevel: isOneOf(CONTROL_BEVELS),
  specularRim: isOneOf(SPECULAR_RIMS),
  lightAngle: isOneOf(LIGHT_ANGLES),
  shadowTint: isOneOf(SHADOW_TINTS),
  typeScale: isOneOf(TYPE_SCALES),
  headingWeight: isOneOf(HEADING_WEIGHTS),
  iconStroke: isOneOf(ICON_STROKES),
  stateResponse: isOneOf(STATE_RESPONSES),
  focusRing: isOneOf(FOCUS_RINGS),
}

const FAMILY_ATTR_VALIDATORS: Readonly<
  Record<FamilyAttrName, (value: unknown) => boolean>
> = {
  "data-ui-card-framing": isContainerFraming,
  "data-ui-button-bevel": isOneOf(CONTROL_BEVELS),
  "data-ui-overlay-material": isOneOf(MATERIALS),
}

function isThemeDesignAxes(value: unknown): value is ThemeDesignAxes {
  return (
    isRecord(value) &&
    isNeutralTint(value.neutralTint) &&
    isContrastLevel(value.contrastLevel) &&
    isContainerFraming(value.framing) &&
    isControlShape(value.controlShape) &&
    isDensity(value.density) &&
    isFinish(value.finish) &&
    isFieldFill(value.fieldFill) &&
    isTypographyPairing(value.typographyPairing) &&
    isOpticalTracking(value.opticalTracking) &&
    isMotion(value.motion)
  )
}

function isThemeExpertOverrides(value: unknown): value is ThemeExpertOverrides {
  if (!isRecord(value)) return false
  for (const [key, raw] of Object.entries(value)) {
    if (raw === undefined) continue
    if (Object.hasOwn(DISCRETE_OVERRIDE_VALIDATORS, key)) {
      const discreteCheck =
        DISCRETE_OVERRIDE_VALIDATORS[key as DiscreteOverrideKey]
      if (!discreteCheck(raw)) return false
      continue
    }
    if (Object.hasOwn(CONTINUOUS_OVERRIDE_BOUNDS, key)) {
      const [min, max] =
        CONTINUOUS_OVERRIDE_BOUNDS[key as ContinuousOverrideKey]
      if (
        typeof raw !== "number" ||
        !Number.isFinite(raw) ||
        raw < min ||
        raw > max
      ) {
        return false
      }
      continue
    }
    return false
  }
  return true
}

function isModeScopedValue(value: unknown): boolean {
  if (isString(value)) return true
  if (!isRecord(value)) return false
  for (const [key, entry] of Object.entries(value)) {
    if (key !== "light" && key !== "dark") return false
    if (entry !== undefined && !isString(entry)) return false
  }
  return true
}

function isThemeFamilyOverrides(value: unknown): value is ThemeFamilyOverrides {
  if (!isRecord(value)) return false
  for (const [family, overrides] of Object.entries(value)) {
    if (overrides === undefined) continue
    if (!isComponentFamilyId(family) || !isRecord(overrides)) return false
    const schema = FAMILY_OVERRIDE_SCHEMA[
      family as ComponentFamilyId
    ] as Record<string, FamilyOverrideDescriptor | undefined>
    for (const [key, raw] of Object.entries(overrides)) {
      if (raw === undefined) continue
      if (!Object.hasOwn(schema, key)) return false
      const descriptor = schema[key]
      if (!descriptor) return false
      if (descriptor.kind === "attr") {
        if (
          !Object.hasOwn(FAMILY_ATTR_VALIDATORS, descriptor.attr) ||
          !FAMILY_ATTR_VALIDATORS[descriptor.attr](raw)
        ) {
          return false
        }
      } else if (descriptor.modeScoped) {
        if (!isModeScopedValue(raw)) return false
      } else if (!isString(raw)) {
        return false
      }
    }
  }
  return true
}

function isThemeEditorState(value: unknown): value is ThemeEditorState {
  return (
    isRecord(value) &&
    isThemeStyles(value.styles) &&
    isThemeDesignAxes(value.axes) &&
    isThemeExpertOverrides(value.overrides) &&
    isThemeFamilyOverrides(value.familyOverrides) &&
    (value.currentMode === "light" || value.currentMode === "dark") &&
    isString(value.preset) &&
    (value.hslAdjustments === undefined ||
      isHslAdjustments(value.hslAdjustments))
  )
}

function isPresetBaseline(value: unknown): value is PresetBaseline {
  return (
    isRecord(value) &&
    isString(value.preset) &&
    isThemeStyles(value.styles) &&
    isThemeDesignAxes(value.axes) &&
    isThemeExpertOverrides(value.overrides) &&
    isThemeFamilyOverrides(value.familyOverrides)
  )
}

function isPersistedEditorState(value: unknown): value is PersistedEditorState {
  return (
    isRecord(value) &&
    isThemeEditorState(value.themeState) &&
    (value.themeCheckpoint === undefined ||
      value.themeCheckpoint === null ||
      isThemeEditorState(value.themeCheckpoint)) &&
    (value.presetBaseline === undefined ||
      value.presetBaseline === null ||
      isPresetBaseline(value.presetBaseline))
  )
}

/**
 * The editor state hydrated from `persistedState`, on the page's colour
 * `mode`. Nothing stored, an entry at another version (both undefined here)
 * and an entry of the wrong shape (isPersistedEditorState) start fresh:
 * the hydrated Theme already holds the mode the mount renders with, so the
 * mode sync has nothing to set. A fresh store keeps its default Theme's
 * baseline, so the refresh sets nothing. Writes nothing.
 *
 * Built on `initialState`, never the current one, so a namespace switch
 * carries no Theme or undo history over; `restoredFromStorage` lets
 * adoptDefaultPreset tell a fresh store from a restored one.
 */
export function mergeEditorState(
  persistedState: unknown,
  initialState: EditorStore,
  { mode }: { mode: ThemeMode }
): EditorStore {
  const persisted = isPersistedEditorState(persistedState)
    ? persistedState
    : undefined
  if (!persisted) {
    // Something is stored and is not an entry: the Theme the user saved is
    // not coming back, which the developer should not have to guess.
    if (persistedState !== undefined && !isProduction()) {
      console.warn(
        "[themercn] The saved Theme is not a valid entry and was ignored: " +
          "the Themer starts on its default Preset."
      )
    }
    const themeState = { ...initialState.themeState, currentMode: mode }
    return { ...initialState, themeState }
  }
  return {
    ...initialState,
    ...fromPersisted({
      ...persisted,
      themeState: { ...persisted.themeState, currentMode: mode },
    }),
    restoredFromStorage: true,
  }
}

const EXTERNAL_PREFERENCE_VALIDATORS: {
  [K in ExternalPreferenceKey]: (
    value: unknown
  ) => value is NonNullable<PreferencesState[K]>
} = {
  toggleShortcut: isValidToggleShortcut,
}

function isExternalPreferenceKey(
  key: keyof PreferencesState
): key is ExternalPreferenceKey {
  return PREFERENCE_SCHEMA[key].kind === "host-external"
}

/**
 * The preferences a stored entry restores: each field that passes its check in
 * `PREFERENCE_SCHEMA`, and `defaults` for every other, so one bad field costs
 * only itself. A `stored` that is not an object restores nothing. The result
 * holds the preferences alone: a new preference is a compile error in
 * `PREFERENCE_SCHEMA` until it is declared, and a stored key that is no
 * preference is left out.
 */
export function restorePreferences(
  stored: unknown,
  defaults: PreferencesState
): PreferencesState {
  const entry = isRecord(stored) ? stored : {}
  const restored: Record<string, unknown> = {}

  for (const key of PREFERENCE_KEYS) {
    const raw = entry[key]
    if (isExternalPreferenceKey(key)) {
      const validate = EXTERNAL_PREFERENCE_VALIDATORS[key]
      restored[key] = raw === null ? null : validate(raw) ? raw : defaults[key]
    } else {
      const descriptor = PREFERENCE_SCHEMA[key]
      restored[key] = descriptor.restore(raw, defaults[key] as never)
    }
  }

  return restored as unknown as PreferencesState
}
