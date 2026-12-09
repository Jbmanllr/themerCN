// Persistence engine and codecs shared by the persisted Themer stores
// (editor-store.ts, preferences-store.ts) and the namespace coordinator
// (hydrate.ts).
//
// Owns:
// - Guarded localStorage adapter with shallow write deduplication, post-hydration
//   cache seeding (ADR 0002 cold no-op 0/0), strict numeric version envelope
//   validation (matching `utils/theme-script.ts`), explicit cache invalidation,
//   full-reset write suspension (`withoutPersisting`), and transient non-persisted
//   write suppression (`withoutPersistingTransient`).
// - Pre-release version-drop policy (`dropOtherVersion`, `EDITOR_STATE_VERSION = 2`)
//   and common zustand persist options.
// - Active hydration colour-mode scope.
// - Complete v2 5-domain editor persisted-state codec: `toPersistedEditorState`,
//   `mergeEditorState`, and `baselineOf` (structural validation lives in
//   `./persisted-validators`).
// - Schema-driven preference restoration (`restorePreferences`).

import type {
  PersistOptions,
  PersistStorage,
  StorageValue,
} from "zustand/middleware"
import { shallow } from "zustand/shallow"
import {
  isRecord,
  PREFERENCE_KEYS,
  PREFERENCE_SCHEMA,
  type ExternalPreferenceKey,
} from "../config/settings"
import type {
  EditorStore,
  EditorStoreState,
  PreferencesState,
  PresetBaseline,
  ResolvedRestoreCache,
  ThemeColorDomain,
  ThemeMode,
  ThemeState,
} from "../types"
import { buildResolvedRestore } from "../utils/derive-surface"
import { isProduction } from "../utils/is-production"
import { isValidToggleShortcut } from "../utils/shortcuts"
import { warnLocalStorageOnce } from "../utils/storage"
import { isPersistedEditorState } from "./persisted-validators"

interface LastReadEnvelope {
  readonly name: string
  readonly version: number
  readonly state: unknown
}

interface GuardedPersistStorage<PersistedState> extends PersistStorage<
  PersistedState,
  void
> {
  /** Forget cached last writes (all keys, or a single key). */
  clearCache: (name?: string) => void
  /** Seed the write-dedupe cache after valid current-version hydration. */
  seedCache: (name: string, value: StorageValue<PersistedState>) => void
  /** Consume metadata of the most recent valid `getItem` read (one-shot). */
  consumeLastRead: () => LastReadEnvelope | null
}

const registeredStorages = new Set<
  Pick<GuardedPersistStorage<unknown>, "clearCache">
>()
let suspendedWriteDepth = 0
let transientWriteDepth = 0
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
 * Run `work` while persistence writes are skipped without invalidating cached
 * last-write entries. Used by transient non-persisted store updates such as
 * `setPreviewThemeState` so they incur zero `stringifies` and zero storage writes.
 */
export function withoutPersistingTransient(work: () => void): void {
  transientWriteDepth++
  try {
    work()
  } finally {
    transientWriteDepth--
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

function dropOtherVersion<PersistedState>(): PersistedState {
  return undefined as PersistedState
}

function guardedLocalStorage<
  PersistedState,
>(): GuardedPersistStorage<PersistedState> {
  const lastWrites = new Map<string, StorageValue<PersistedState>>()
  let lastRead: LastReadEnvelope | null = null

  return {
    getItem: (name) => {
      lastWrites.delete(name)
      lastRead = null
      let raw: string | null
      try {
        raw = localStorage.getItem(name)
      } catch (error) {
        warnLocalStorageOnce(error)
        return null
      }
      if (raw === null) return null
      try {
        const parsed: unknown = JSON.parse(raw)
        if (!isRecord(parsed) || typeof parsed.version !== "number") {
          return null
        }
        lastRead = {
          name,
          version: parsed.version,
          state: parsed.state,
        }
        return parsed as unknown as StorageValue<PersistedState>
      } catch {
        return null
      }
    },
    setItem: (name, value) => {
      if (transientWriteDepth > 0) return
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
      lastRead = null
      try {
        localStorage.removeItem(name)
      } catch (error) {
        warnLocalStorageOnce(error)
      }
    },
    clearCache: (name) => {
      lastRead = null
      if (name === undefined) lastWrites.clear()
      else lastWrites.delete(name)
    },
    seedCache: (name, value) => {
      lastWrites.set(name, value)
    },
    consumeLastRead: () => {
      const read = lastRead
      lastRead = null
      return read
    },
  }
}

interface ThemerPersistConfigBase<StoreState> {
  name: string
  version: number
  merge: (persistedState: unknown) => StoreState
  /** Return `true` when the rehydrated state was validly restored from storage and safe to seed `lastWrites`. */
  shouldSeedCache?: (
    rehydratedState: StoreState,
    rawPersistedState: Record<string, unknown>
  ) => boolean
}

function buildPersistOptions<StoreState, PersistedState>(
  config: ThemerPersistConfigBase<StoreState>,
  toPersisted: (state: StoreState) => PersistedState,
  includePartialize: boolean
): PersistOptions<StoreState, PersistedState> {
  const storage = guardedLocalStorage<PersistedState>()
  registeredStorages.add(storage)
  return {
    name: config.name,
    skipHydration: true,
    version: config.version,
    migrate: dropOtherVersion,
    merge: (persistedState) => config.merge(persistedState),
    ...(includePartialize ? { partialize: toPersisted } : {}),
    storage,
    onRehydrateStorage: () => (rehydratedState, error) => {
      const read = storage.consumeLastRead()
      if (
        error ||
        !rehydratedState ||
        !read ||
        read.version !== config.version ||
        !isRecord(read.state)
      ) {
        return
      }
      if (
        config.shouldSeedCache &&
        !config.shouldSeedCache(rehydratedState, read.state)
      ) {
        return
      }
      storage.seedCache(read.name, {
        state: toPersisted(rehydratedState),
        version: config.version,
      })
    },
  }
}

export function createPersistOptions<StoreState>(
  config: ThemerPersistConfigBase<StoreState> & { partialize?: undefined }
): PersistOptions<StoreState, StoreState>
export function createPersistOptions<StoreState, PersistedState>(
  config: ThemerPersistConfigBase<StoreState> & {
    partialize: (state: StoreState) => PersistedState
  }
): PersistOptions<StoreState, PersistedState>
export function createPersistOptions<StoreState, PersistedState = StoreState>(
  config: ThemerPersistConfigBase<StoreState> & {
    partialize?: (state: StoreState) => PersistedState
  }
):
  | PersistOptions<StoreState, StoreState>
  | PersistOptions<StoreState, PersistedState> {
  if (config.partialize) {
    return buildPersistOptions(config, config.partialize, true)
  }
  return buildPersistOptions(config, (state) => state, false)
}

/**
 * The stored editor entry (`EDITOR_STATE_VERSION = 2`). `color.checkpoint`
 * lives inside `themeState.color`, never as a detached top-level copy.
 * `presetBaseline` is omitted by identity while it equals `themeState`.
 * `previewThemeState` is strictly excluded.
 */
export type PersistedEditorState = Pick<EditorStoreState, "themeState"> &
  Partial<Pick<EditorStoreState, "presetBaseline">> & {
    resolvedRestore?: ResolvedRestoreCache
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
 * The baseline of a Theme that is on its anchored Preset: built on that
 * Theme state's own references when `presetId !== null` so `toPersistedEditorState`
 * omits it by identity.
 */
export function baselineOf(themeState: ThemeState): PresetBaseline | null {
  if (themeState.presetId === null) return null
  return {
    presetId: themeState.presetId,
    color: colorWithoutCheckpoint(themeState.color),
    typography: themeState.typography,
    framing: themeState.framing,
    finish: themeState.finish,
    interaction: themeState.interaction,
    familyOverrides: themeState.familyOverrides,
    componentOverrides: themeState.componentOverrides,
  }
}

function isBaselineOf(
  baseline: PresetBaseline | null,
  themeState: ThemeState
): boolean {
  return (
    baseline !== null &&
    themeState.presetId !== null &&
    !("checkpoint" in themeState.color) &&
    baseline.presetId === themeState.presetId &&
    baseline.color === themeState.color &&
    baseline.typography === themeState.typography &&
    baseline.framing === themeState.framing &&
    baseline.finish === themeState.finish &&
    baseline.interaction === themeState.interaction &&
    baseline.familyOverrides === themeState.familyOverrides &&
    baseline.componentOverrides === themeState.componentOverrides
  )
}

/**
 * Encode the editor store's persisted slice, excluding `previewThemeState`,
 * omitting `presetBaseline` by identity when it equals `themeState`, and
 * attaching a WeakMap-memoized `resolvedRestore` cache.
 */
export function toPersistedEditorState({
  themeState,
  presetBaseline,
}: EditorStoreState): PersistedEditorState {
  const persisted: PersistedEditorState = {
    themeState,
    resolvedRestore: buildResolvedRestore(themeState),
  }
  if (!isBaselineOf(presetBaseline, themeState)) {
    persisted.presetBaseline = presetBaseline
  }
  return persisted
}

function fromPersisted({
  themeState,
  presetBaseline,
}: PersistedEditorState): Pick<
  EditorStoreState,
  "themeState" | "presetBaseline"
> {
  return {
    themeState,
    presetBaseline:
      presetBaseline === undefined ? baselineOf(themeState) : presetBaseline,
  }
}

/**
 * Hydrate editor state from `persistedState` on the page's colour `mode`.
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
    if (persistedState !== undefined && !isProduction()) {
      console.warn(
        "[themercn] The saved Theme is not a valid entry and was ignored: " +
          "the Themer starts on its default Preset."
      )
    }
    const themeState = { ...initialState.themeState, currentMode: mode }
    return { ...initialState, themeState, previewThemeState: null }
  }
  return {
    ...initialState,
    ...fromPersisted({
      ...persisted,
      themeState: { ...persisted.themeState, currentMode: mode },
    }),
    previewThemeState: null,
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
