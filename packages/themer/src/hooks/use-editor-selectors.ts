// Composed store-selector hooks over selectors/editor-selectors.ts.
// A new hook's selector follows the contract in selectors/editor-selectors.ts.

import { selectIsOnPreset } from "../selectors/editor-selectors"
import { useEditorStore } from "../stores/editor-store"
import { usePreferencesStore } from "../stores/preferences-store"

/**
 * Whether the Theme is on its Preset (selectors' isOnPreset), under the
 * current Sidebar Sync preference. False shows the unsaved mark and enables
 * Reset.
 */
export const useIsOnPreset = () => {
  const sidebarSync = usePreferencesStore((state) => state.sidebarColorSync)
  return useEditorStore(selectIsOnPreset(sidebarSync))
}
