"use client"

// Themer UI session state: open/closed, the active sidebar panel, the two
// preview modes (inspector, fullscreen), the open action dialog, and colour
// focus state (highlightTarget, colorSearch, focusRequest). Transient: nothing
// here persists.
//
// Contract:
// - Closing the editor (`close` or `toggle`) atomically cancels any pending
//   `focusColor` animation-frame loop, clears colour focus/search/highlight,
//   turns the inspector off, closes dialogs, and exits fullscreen preview
//   (including native fullscreen when `fullscreenPreview` was active).
// - The inspector is kept with the Themer layout it was turned on in
//   (`useInspectorMode` derives whether it is active): `setThemerLayout`
//   persists the chosen layout in `usePreferencesStore` and turns the
//   inspector off in one action so callers cannot bypass cleanup; a
//   Host-driven switch leaves it inactive, then `ThemerUI` clears it as the
//   old layout unmounts.
// - `dialog` is the only open-dialog state. Menus and the action bar call
//   `openDialog`; `ThemerUI` renders the dialogs once
//   (`actions/themer-dialogs.tsx`), so a dialog outlives the surface that
//   opened it.
// - `fullscreenPreview` means the preview covers the editor (a CSS layout),
//   not that the browser is in native fullscreen: `enterFullscreen`
//   (`utils/fullscreen.ts`) sets it before asking for native fullscreen, and a
//   refused request leaves it on. Every fullscreen exit (`toggleFullscreen`,
//   `close`, and `requestColorFocus`) routes through `exitFullscreen` here, so
//   `hooks/use-fullscreen.ts` owns only browser-event sync (`fullscreenchange`
//   / `Escape`) and post-transition `resize` dispatch.
// - `toggleFullscreen` must run inside the user's click handler, because
//   `requestFullscreen` needs that gesture.
// - Picker DOM elements stay in a module-level `Map` in
//   `hooks/use-color-focus.ts`, never in reactive state.
//
// See: packages/themer/ARCHITECTURE.md (ThemerUIStore)

import { create } from "zustand"
import { FAMILY_DEFAULT_PANEL } from "../config/themer-panels"
import type { A11ySimulatorsState, ThemerUIStore } from "../types"
import { DEFAULT_A11Y_SIMULATORS } from "../types/guardrails"
import { colorMatchesSearch } from "../utils/color-groups"
import { enterFullscreen, exitFullscreen } from "../utils/fullscreen"
import { usePreferencesStore } from "./preferences-store"

let pendingFocusStop: (() => void) | null = null
let familyFocusSeq = 0

/**
 * Register the frame-cancellation callback for an in-flight `focusColor` jump
 * so `close()` cancels its animation frame atomically without `stores/`
 * importing `hooks/` or using module-level `.subscribe()`.
 */
export function registerPendingFocusStop(stop: (() => void) | null): void {
  pendingFocusStop = stop
}

function stopPendingFocus(): void {
  const stop = pendingFocusStop
  pendingFocusStop = null
  stop?.()
}

export const useThemerUIStore = create<ThemerUIStore>()((set, get) => {
  const setFullscreen = (fullscreenPreview: boolean) =>
    set((state) =>
      state.fullscreenPreview === fullscreenPreview
        ? state
        : { fullscreenPreview }
    )

  return {
    isOpen: false,
    activePanel: "colors",
    activeFamilyDrawer: null,
    familyBrowserOpen: false,
    familyFocusRequest: null,
    guardrailsTab: "contrast",
    inspectorLayout: null,
    fullscreenPreview: false,
    dialog: null,
    highlightTarget: null,
    colorSearch: "",
    focusRequest: null,
    a11ySimulators: DEFAULT_A11Y_SIMULATORS,

    open: () => {
      set({ isOpen: true })
      const prefs = usePreferencesStore.getState()
      if (prefs.reopenOnLoad && !prefs.lastOpen) {
        usePreferencesStore.setState({ lastOpen: true })
      }
    },
    close: () => {
      stopPendingFocus()
      const wasFullscreen = get().fullscreenPreview
      set({
        isOpen: false,
        activePanel: "colors",
        activeFamilyDrawer: null,
        familyBrowserOpen: false,
        familyFocusRequest: null,
        guardrailsTab: "contrast",
        inspectorLayout: null,
        fullscreenPreview: false,
        dialog: null,
        colorSearch: "",
        highlightTarget: null,
        focusRequest: null,
        a11ySimulators: DEFAULT_A11Y_SIMULATORS,
      })
      if (wasFullscreen) {
        void exitFullscreen(setFullscreen)
      }
      const prefs = usePreferencesStore.getState()
      if (prefs.reopenOnLoad && prefs.lastOpen) {
        usePreferencesStore.setState({ lastOpen: false })
      }
    },
    // Closing resets the modes, dialog and colour focus: `close` holds that rule.
    toggle: () => {
      const { isOpen, open, close } = get()
      if (isOpen) close()
      else open()
    },
    setActivePanel: (panel) => set({ activePanel: panel }),
    openFamilyDrawer: (family) =>
      set({ activeFamilyDrawer: family, familyBrowserOpen: false }),
    closeFamilyDrawer: () =>
      set({ activeFamilyDrawer: null, familyBrowserOpen: false }),
    openFamilyBrowser: () =>
      set({ activeFamilyDrawer: null, familyBrowserOpen: true }),
    closeFamilyBrowser: () => set({ familyBrowserOpen: false }),
    requestFamilyFocus: (family) => {
      const { fullscreenPreview } = get()
      familyFocusSeq += 1
      set({
        activePanel: FAMILY_DEFAULT_PANEL[family],
        activeFamilyDrawer: family,
        familyBrowserOpen: false,
        fullscreenPreview: false,
        familyFocusRequest: { family, seq: familyFocusSeq },
      })
      if (fullscreenPreview) {
        void exitFullscreen(setFullscreen)
      }
    },
    clearFamilyFocusRequest: () => set({ familyFocusRequest: null }),
    setGuardrailsTab: (guardrailsTab) => set({ guardrailsTab }),
    setThemerLayout: (layout) => {
      if (get().inspectorLayout !== null) {
        set({ inspectorLayout: null })
      }
      usePreferencesStore.setState({ layout })
    },
    toggleInspector: (layout) =>
      set((state) => ({
        inspectorLayout: state.inspectorLayout === layout ? null : layout,
      })),
    turnOffInspector: () =>
      set((state) =>
        state.inspectorLayout === null ? state : { inspectorLayout: null }
      ),
    // Runs inside the click handler, so the browser sees the user gesture
    // that requestFullscreen needs.
    toggleFullscreen: () => {
      if (get().fullscreenPreview) void exitFullscreen(setFullscreen)
      else void enterFullscreen(setFullscreen)
    },
    openDialog: (dialog) => set({ dialog }),
    closeDialog: () => set({ dialog: null }),
    setReopenOnLoad: (reopenOnLoad) => {
      usePreferencesStore.setState(
        reopenOnLoad
          ? { reopenOnLoad, lastOpen: get().isOpen }
          : { reopenOnLoad }
      )
    },
    setHighlightTarget: (highlightTarget) => set({ highlightTarget }),
    setColorSearch: (colorSearch) => set({ colorSearch }),
    setFocusRequest: (focusRequest) => set({ focusRequest }),
    requestColorFocus: (token) => {
      const { fullscreenPreview, colorSearch } = get()
      const nextSearch =
        colorSearch && !colorMatchesSearch(token, colorSearch)
          ? ""
          : colorSearch
      set({
        activePanel: "colors",
        activeFamilyDrawer: null,
        familyBrowserOpen: false,
        fullscreenPreview: false,
        focusRequest: token,
        colorSearch: nextSearch,
      })
      if (fullscreenPreview) {
        void exitFullscreen(setFullscreen)
      }
    },
    completeColorFocus: (token) =>
      set({ highlightTarget: token, focusRequest: null }),
    setA11ySimulator: (key, enabled) =>
      set((state) => {
        if (state.a11ySimulators[key] === enabled) return state
        const next: A11ySimulatorsState = {
          ...state.a11ySimulators,
          [key]: enabled,
        }
        return { a11ySimulators: next }
      }),
    toggleA11ySimulator: (key) =>
      set((state) => {
        const next: A11ySimulatorsState = {
          ...state.a11ySimulators,
          [key]: !state.a11ySimulators[key],
        }
        return { a11ySimulators: next }
      }),
    resetA11ySimulators: () =>
      set((state) => {
        const current = state.a11ySimulators
        if (
          !current.reducedMotion &&
          !current.reducedTransparency &&
          !current.moreContrast &&
          !current.forcedColors
        ) {
          return state
        }
        return { a11ySimulators: DEFAULT_A11Y_SIMULATORS }
      }),
  }
})
