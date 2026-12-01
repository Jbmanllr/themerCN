// Points the persisted stores at a storage namespace and hydrates them from
// it. `<Themer>` calls this in a layout effect, before it renders the
// children that read the stores; the stores themselves skip hydration at
// module load, so nothing is read from a key the Host did not choose.
//
// Hydration takes the colour mode the mount renders with and puts it on the
// hydrated Theme (mergeEditorState), so the mount's mode sync has nothing to
// set and nothing is written.
//
// A namespace switch only repoints the keys and rehydrates: each store's
// `merge` falls back to its initial state when the key holds nothing, so the
// switch writes nothing to either namespace. Never reset the stores first:
// a setState persists at once, overwriting the new namespace's entry (after
// repointing) or wiping the old one (before).

import {
  COLOR_MODE_RECORD,
  colorModeRecordHost,
  getStorageKeys,
} from "../config/constants"
import type { ThemeMode } from "../types"
import { mergeEditorState, useEditorStore } from "./editor-store"
import { usePreferencesStore } from "./preferences-store"
import { useThemerUIStore } from "./themer-ui-store"

let hydratedNamespace: string | null = null
const listeners = new Set<() => void>()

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
  const keys = getStorageKeys(namespace)
  useEditorStore.persist.setOptions({
    name: keys.editor,
    merge: (persistedState) => mergeEditorState(persistedState, mode),
  })
  usePreferencesStore.persist.setOptions({ name: keys.preferences })
  // Preferences first: the editor's merge reads the restored Sidebar Sync
  // preference to put the restored Theme in sync.
  void usePreferencesStore.persist.rehydrate()
  void useEditorStore.persist.rehydrate()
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

/** Calls `listener` after the stores hydrate from another namespace. */
export function subscribeHydratedNamespace(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/**
 * Reset all persisted Themer stores and browser storage for `namespace`:
 * restores preferences to defaults, resets the edited Theme to the Host
 * default Preset (clearing undo/redo history), clears persisted storage keys,
 * and removes `<namespace>:color-mode` (plus clears the head script's
 * colour-mode record) when `clearColorMode` is true.
 */
export function resetAllThemerData(
  namespace: string,
  { clearColorMode }: { clearColorMode: boolean }
): void {
  // Reset both stores first, then clear persisted storage so zustand's
  // synchronous writes on reset are removed and guardedLocalStorage resets
  // its last-write cache cleanly.
  usePreferencesStore.getState().resetPreferences()
  useEditorStore.getState().resetAllData()
  usePreferencesStore.persist.clearStorage()
  useEditorStore.persist.clearStorage()

  if (clearColorMode) {
    const colorModeKey = getStorageKeys(namespace).colorMode
    try {
      localStorage.removeItem(colorModeKey)
    } catch {
      // Storage unavailable.
    }
    const record = colorModeRecordHost()[COLOR_MODE_RECORD]
    if (record) record[colorModeKey] = null
  }
}
