// Points the persisted stores at a storage namespace and hydrates them from
// it. `<Themer>` calls this in a layout effect, before it renders the
// children that read the stores; the stores themselves skip hydration at
// module load, so nothing is read from a key the Host did not choose.
//
// Hydration records the colour mode the mount renders with (withHydrationMode)
// so the editor store's declarative `merge` puts it on the hydrated Theme and
// the mount's mode sync has nothing to set and nothing is written.
//
// A namespace switch only repoints the keys and rehydrates: each store's
// `merge` falls back to its initial state when the key holds nothing, so the
// switch writes nothing to either namespace. Never reset the stores first:
// a setState persists at once, overwriting the new namespace's entry (after
// repointing) or wiping the old one (before).

import { getStorageKeys } from "../config/constants"
import type { ThemeMode } from "../types"
import { syncStoredColorMode } from "../utils/storage"
import { useEditorStore } from "./editor-store"
import {
  clearPersistCaches,
  withHydrationMode,
  withoutPersisting,
} from "./persisted-state"
import { usePreferencesStore } from "./preferences-store"
import { useThemerUIStore } from "./themer-ui-store"

let hydratedNamespace: string | null = null
let hydrationGeneration = 0
const listeners = new Set<() => void>()

function clearStoreKey(
  store: {
    persist: {
      getOptions: () => {
        name?: string
        storage?: { removeItem: (name: string) => unknown }
      }
      clearStorage: () => void
    }
  },
  key: string
): void {
  const options = store.persist.getOptions()
  if (options.name === key) {
    store.persist.clearStorage()
  } else {
    options.storage?.removeItem(key)
  }
}

/**
 * Hydrate the editor and preferences stores from
 * `<namespace>:editor` and `<namespace>:preferences`, synchronously
 * (localStorage), with the Theme on the page's colour `mode`. Idempotent for
 * the same namespace; a new namespace re-reads both stores from its keys,
 * starting from their initial state.
 */
export function hydrateThemerStores(namespace: string, mode: ThemeMode): void {
  if (hydratedNamespace === namespace) return
  hydratedNamespace = namespace
  hydrationGeneration += 1
  const keys = getStorageKeys(namespace)
  usePreferencesStore.persist.setOptions({ name: keys.preferences })
  useEditorStore.persist.setOptions({ name: keys.editor })
  withHydrationMode(mode, () => {
    void useEditorStore.persist.rehydrate()
    void usePreferencesStore.persist.rehydrate()
  })
  const { reopenOnLoad, lastOpen } = usePreferencesStore.getState()
  if (reopenOnLoad && lastOpen && !useThemerUIStore.getState().isOpen) {
    useThemerUIStore.setState({ isOpen: true })
  }
  listeners.forEach((listener) => listener())
}

/**
 * The namespace the stores hold (null before the first hydration), for
 * `useSyncExternalStore` with subscribeHydratedNamespace.
 */
export function getHydratedNamespace(): string | null {
  return hydratedNamespace
}

/**
 * Monotonic counter incremented each time `hydrateThemerStores` switches to a
 * new namespace, so unmounting debounced controls (e.g. `ColorPicker`) cancel
 * pending writes from the outgoing namespace instead of flushing them into the
 * incoming one.
 */
export function getHydrationGeneration(): number {
  return hydrationGeneration
}

/** Calls `listener` after the stores hydrate from another namespace. */
export function subscribeHydratedNamespace(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/**
 * Reset all persisted Themer stores and browser storage for `namespace`:
 * restores preferences to defaults, resets the edited Theme to the Host
 * default Preset (clearing undo/redo history), clears persisted storage keys
 * without writing throwaway blobs first, flushes the write-dedupe cache, and
 * removes `<namespace>:color-mode` (plus clears the head script's colour-mode
 * record) when `clearColorMode` is true.
 */
export function resetAllThemerData(
  namespace: string,
  { clearColorMode }: { clearColorMode: boolean }
): void {
  const keys = getStorageKeys(namespace)
  // Reset both stores in memory with persistence writes suppressed so zustand
  // does not serialize and write throwaway JSON blobs only to delete them.
  withoutPersisting(() => {
    usePreferencesStore.getState().resetPreferences()
    useEditorStore.getState().resetAllData()
  })
  clearStoreKey(usePreferencesStore, keys.preferences)
  clearStoreKey(useEditorStore, keys.editor)
  clearPersistCaches()

  if (clearColorMode) {
    syncStoredColorMode(keys.colorMode, null, {
      force: true,
    })
  }
}
