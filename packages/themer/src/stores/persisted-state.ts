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
//   takes its default, and a key that is not a preference is dropped. The
//   one rule that ties two preferences (Tailwind 3 has no oklch) stays with
//   the preferences store, which applies it to what this returns.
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
  PREFERENCE_KEYS,
  PREFERENCE_SCHEMA,
  type ExternalPreferenceKey,
} from "../config/settings"
import type {
  EditorStore,
  EditorStoreState,
  HSLAdjustments,
  PreferencesState,
  PresetBaseline,
  ThemeEditorState,
  ThemeMode,
  ThemeModeStyles,
  ThemeStyles,
} from "../types"
import { isProduction } from "../utils/is-production"
import { isValidToggleShortcut } from "../utils/shortcuts"
import { applySidebarSync } from "../utils/sidebar-sync"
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

export interface ThemerPersistConfig<StoreState, PersistedState = StoreState> {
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
 * before any HSL adjustment), so the entry holds one copy of the styles
 * instead of three; left out means "the Theme", while `null` means none.
 */
export type PersistedEditorState = Pick<EditorStoreState, "themeState"> &
  Partial<Pick<EditorStoreState, "themeCheckpoint" | "presetBaseline">>

/**
 * The baseline of a Theme that is its Preset: built on that Theme state's
 * own styles object, not a copy, so the stored entry leaves it out
 * (isBaselineOf).
 */
export function baselineOf(themeState: ThemeEditorState): PresetBaseline {
  return { preset: themeState.preset, styles: themeState.styles }
}

/**
 * Whether `baseline` is the Theme's own: its Preset, on the Theme's styles
 * object. Decided by identity, never by a deep compare: every action that
 * puts a Preset on the Theme builds the baseline on the new Theme's styles
 * (putOnPreset), and styles are never mutated in place. A baseline equal to
 * the Theme but a separate object is stored; restoring it gives the same
 * state.
 */
function isBaselineOf(
  baseline: PresetBaseline | null,
  themeState: ThemeEditorState
): boolean {
  return (
    baseline !== null &&
    baseline.preset === themeState.preset &&
    baseline.styles === themeState.styles
  )
}

/**
 * Encode the editor store's persisted slice, omitting `themeCheckpoint` and
 * `presetBaseline` by identity when they are the Theme's own objects.
 */
export function toPersistedEditorState({
  themeState,
  themeCheckpoint,
  presetBaseline,
}: EditorStoreState): PersistedEditorState {
  const persisted: PersistedEditorState = { themeState }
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

const isString = (value: unknown): value is string => typeof value === "string"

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

function isThemeEditorState(value: unknown): value is ThemeEditorState {
  return (
    isRecord(value) &&
    isThemeStyles(value.styles) &&
    (value.currentMode === "light" || value.currentMode === "dark") &&
    isString(value.preset) &&
    (value.hslAdjustments === undefined ||
      isHslAdjustments(value.hslAdjustments))
  )
}

function isPresetBaseline(value: unknown): value is PresetBaseline {
  return (
    isRecord(value) && isString(value.preset) && isThemeStyles(value.styles)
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

function syncSidebarStyles(
  themeState: ThemeEditorState,
  sidebarColorSync: boolean
): ThemeEditorState {
  if (!sidebarColorSync) return themeState
  const styles = applySidebarSync(themeState.styles)
  return styles === themeState.styles ? themeState : { ...themeState, styles }
}

/**
 * The editor state hydrated from `persistedState`, on the page's colour
 * `mode`. Nothing stored, an entry at another version (both undefined here)
 * and an entry of the wrong shape (isPersistedEditorState) start fresh:
 * the hydrated Theme already holds the mode the mount renders with, so the
 * mode sync has nothing to set. A fresh store keeps its default Theme's
 * baseline (in sync, as the Theme), so the refresh sets nothing. Writes
 * nothing.
 *
 * Built on `initialState`, never the current one, so a namespace switch
 * carries no Theme or undo history over; `restoredFromStorage` lets
 * adoptDefaultPreset tell a fresh store from a restored one. The Theme is
 * put in sync with `sidebarColorSync`, already restored (stores/hydrate.ts),
 * so a Theme saved with Sync off (another tab) holds the rule too.
 */
export function mergeEditorState(
  persistedState: unknown,
  initialState: EditorStore,
  { mode, sidebarColorSync }: { mode: ThemeMode; sidebarColorSync: boolean }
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
    const themeState = syncSidebarStyles(
      { ...initialState.themeState, currentMode: mode },
      sidebarColorSync
    )
    const presetBaseline =
      themeState.styles === initialState.themeState.styles
        ? initialState.presetBaseline
        : baselineOf(themeState)
    return { ...initialState, themeState, presetBaseline }
  }
  return {
    ...initialState,
    ...fromPersisted({
      ...persisted,
      themeState: syncSidebarStyles(
        { ...persisted.themeState, currentMode: mode },
        sidebarColorSync
      ),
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
