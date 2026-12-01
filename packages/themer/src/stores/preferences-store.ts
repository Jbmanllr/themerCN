"use client"

// The editor's user preferences (colour format, Tailwind version, Themer
// layout, preview tab, sidebar and section states, theme override and more),
// persisted in this
// browser's localStorage under `<storageNamespace>:preferences`
// (getStorageKeys; `<Themer>` hydrates it through stores/hydrate.ts).
//
// Contract:
// - The whole state persists (no partialize), versioned by
//   PREFERENCES_VERSION (config/constants.ts) with no migrations
//   (pre-release): stored preferences of another version are dropped without
//   an error and the key rewritten (dropOtherVersion), and the head script
//   ignores them. Writes go through guardedLocalStorage
//   (stores/persist-options.ts).
// - utils/theme-script.ts reads `state.themeOverrideEnabled` from this entry
//   before hydration (absent means on): keep that path and the storage key.
// - colorFormat is always one of COLOR_FORMATS_BY_TAILWIND[tailwindVersion]:
//   Tailwind 3 has no oklch, so setColorFormat ignores unsupported formats,
//   setTailwindVersion("3") turns oklch into hsl, and switching from v3's
//   default hsl back to v4 upgrades it to oklch atomically in one store write.
//
// See: packages/themer/ARCHITECTURE.md (PreferencesStore)

import { create } from "zustand"
import { persist } from "zustand/middleware"
import type { PreferencesState, PreferencesStore } from "../types"
import { PREFERENCES_VERSION, getStorageKeys } from "../config/constants"
import {
  COLOR_FORMATS_BY_TAILWIND,
  DEFAULT_HISTORY_DEBOUNCE_MS,
  DEFAULT_HISTORY_LIMIT,
  normalizeTriggerBreakpoints,
  resolveColorFormatForTailwind,
} from "../config/settings"
import { dropOtherVersion, guardedLocalStorage } from "./persist-options"
import { restorePreferences } from "./persisted-state"

const INITIAL_PREFERENCES_STATE: PreferencesState = {
  colorFormat: "oklch",
  tailwindVersion: "4",
  packageManager: "pnpm",
  showContrastWarnings: true,
  previewTab: "cards",
  sidebarCollapsed: false,
  layout: null,
  mobileBreakpoint: null,
  triggerBreakpoints: null,
  triggerCorner: null,
  sidebarSide: null,
  toolbarPosition: null,
  themerTheme: null,
  mobileDrawerModal: false,
  reopenOnLoad: false,
  lastOpen: false,
  themeTransitions: true,
  historyLimit: DEFAULT_HISTORY_LIMIT,
  historyDebounceMs: DEFAULT_HISTORY_DEBOUNCE_MS,
  shortcutsEnabled: true,
  toggleShortcut: null,
  themeOverrideEnabled: true,
  sidebarColorSync: false,
  colorSelectorTab: "list",
  sectionStates: {},
}

/**
 * User preferences store. `sectionStates` holds each ControlSection's open
 * state by section id; `setSectionOpen` leaves the state untouched when the
 * value is already set, so nothing re-renders.
 */
export const usePreferencesStore = create<PreferencesStore>()(
  persist(
    (set, get) => ({
      ...INITIAL_PREFERENCES_STATE,

      setColorFormat: (format) => {
        if (COLOR_FORMATS_BY_TAILWIND[get().tailwindVersion].includes(format)) {
          set({ colorFormat: format })
        }
      },
      setTailwindVersion: (version) =>
        set((state) => ({
          tailwindVersion: version,
          colorFormat:
            version === "4" &&
            state.tailwindVersion === "3" &&
            state.colorFormat === "hsl"
              ? "oklch"
              : resolveColorFormatForTailwind(version, state.colorFormat),
        })),
      setPackageManager: (packageManager) => set({ packageManager }),
      setShowContrastWarnings: (show) => set({ showContrastWarnings: show }),
      setPreviewTab: (tab) => set({ previewTab: tab }),
      setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
      setLayout: (layout) => set({ layout }),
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
    {
      name: getStorageKeys().preferences,
      // <Themer> names the namespace and hydrates (stores/hydrate.ts).
      skipHydration: true,
      version: PREFERENCES_VERSION,
      migrate: dropOtherVersion,
      // On the initial state, never the current one, so a namespace switch
      // (stores/hydrate.ts) keeps no preference of the previous namespace.
      // Only the stored fields that pass their check are laid over it, and
      // the restored pair of version and format holds the store's rule.
      merge: (persistedState): PreferencesStore => {
        const initial = usePreferencesStore.getInitialState()
        const restored = restorePreferences(persistedState, initial)
        return {
          ...initial,
          ...restored,
          colorFormat: resolveColorFormatForTailwind(
            restored.tailwindVersion,
            restored.colorFormat
          ),
        }
      },
      // Guarded writes, skipped when nothing changed (setSectionOpen with
      // the value already set).
      storage: guardedLocalStorage(),
    }
  )
)
