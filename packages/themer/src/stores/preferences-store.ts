"use client"

// The editor's user preferences (colour format, package manager, Themer
// layout, preview tab, sidebar and section states, theme override and more),
// persisted in this browser's localStorage under `<storageNamespace>:preferences`
// (getStorageKeys; `<Themer>` hydrates it through stores/hydrate.ts).
//
// Contract:
// - The whole state persists (no partialize), versioned by
//   PREFERENCES_VERSION (config/constants.ts) with no migrations
//   (pre-release): stored preferences of another version are dropped without
//   an error and the key rewritten, and the head script ignores them.
//   Persistence options and guarded localStorage live in
//   stores/persisted-state.ts.
// - utils/theme-script.ts reads `state.themeOverrideEnabled` from this entry
//   before hydration (absent means on): keep that path and the storage key.
//
// See: packages/themer/ARCHITECTURE.md (PreferencesStore)

import { create } from "zustand"
import { persist } from "zustand/middleware"
import type { PreferencesState, PreferencesStore } from "../types"
import { PREFERENCES_VERSION, getStorageKeys } from "../config/constants"
import {
  createInitialPreferences,
  normalizeTriggerBreakpoints,
} from "../config/settings"
import { createPersistOptions, restorePreferences } from "./persisted-state"

const INITIAL_PREFERENCES_STATE: PreferencesState = createInitialPreferences()

/**
 * User preferences store. `sectionStates` holds each ControlSection's open
 * state by section id; `setSectionOpen` leaves the state untouched when the
 * value is already set, so nothing re-renders.
 */
export const usePreferencesStore = create<PreferencesStore>()(
  persist(
    (set) => ({
      ...INITIAL_PREFERENCES_STATE,

      setColorFormat: (format) => set({ colorFormat: format }),
      setCssExportMode: (cssExportMode) => set({ cssExportMode }),
      setPackageManager: (packageManager) => set({ packageManager }),
      setShowContrastWarnings: (show) => set({ showContrastWarnings: show }),
      setPreviewTab: (tab) => set({ previewTab: tab }),
      setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
      setMobileBreakpoint: (mobileBreakpoint) => set({ mobileBreakpoint }),
      setTriggerBreakpoints: (triggerBreakpoints) =>
        set({
          triggerBreakpoints: normalizeTriggerBreakpoints(triggerBreakpoints),
        }),
      setTriggerCorner: (triggerCorner) => set({ triggerCorner }),
      setSidebarSide: (sidebarSide) => set({ sidebarSide }),
      setToolbarPosition: (toolbarPosition) => set({ toolbarPosition }),
      setThemerTheme: (themerTheme) => set({ themerTheme }),
      setMobileDrawerModal: (mobileDrawerModal) => set({ mobileDrawerModal }),
      setThemeTransitions: (themeTransitions) => set({ themeTransitions }),
      setHistoryDebounceMs: (historyDebounceMs) => set({ historyDebounceMs }),
      setShortcutsEnabled: (shortcutsEnabled) => set({ shortcutsEnabled }),
      setToggleShortcut: (toggleShortcut) => set({ toggleShortcut }),
      resetPreferences: () => set({ ...INITIAL_PREFERENCES_STATE }),
      setThemeOverrideEnabled: (enabled) =>
        set({ themeOverrideEnabled: enabled }),
      setColorSelectorTab: (tab) => set({ colorSelectorTab: tab }),
      setSectionOpen: (id, open) =>
        set((state) =>
          state.sectionStates[id] === open
            ? state
            : { sectionStates: { ...state.sectionStates, [id]: open } }
        ),
    }),
    createPersistOptions({
      name: getStorageKeys().preferences,
      version: PREFERENCES_VERSION,
      // On the initial state, never the current one, so a namespace switch
      // (stores/hydrate.ts) keeps no preference of the previous namespace.
      // Only the stored fields that pass their check are laid over it.
      merge: (persistedState): PreferencesStore => {
        const initial = usePreferencesStore.getInitialState()
        const restored = restorePreferences(persistedState, initial)
        return {
          ...initial,
          ...restored,
        }
      },
    })
  )
)
