"use client"

// Themer UI session state: open/closed, active sidebar panel, composable
// commit-time `applyScope`, preview modes (inspector, fullscreen), open action
// dialog, colour focus state, and transient OS A11y simulators. Nothing here
// persists.
//
// Contract:
// - Closing the editor (`close` or `toggle`) atomically clears any transient
//   `previewThemeState` on `EditorStore`, resets `applyScope` to
//   `APPLY_SCOPE_FULL`, cancels any pending `focusColor` animation-frame loop,
//   clears colour focus/search/highlight, turns the inspector off, closes
//   dialogs, resets A11y simulators, and exits fullscreen preview.
// - `applyScope` is always a non-empty canonical subset of `THEME_DOMAINS`.
//
// See: packages/themer/ARCHITECTURE.md (ThemerUIStore)

import { create } from "zustand"
import { FAMILY_DEFAULT_PANEL } from "../config/themer-panels"
import type {
  A11ySimulatorsState,
  ComponentFamilyId,
  DrawerScopeTarget,
  ThemerUIStore,
} from "../types"
import {
  APPLY_SCOPE_FULL,
  THEME_DOMAINS,
  normalizeApplyScope,
} from "../types/design-axes"
import { DEFAULT_A11Y_SIMULATORS } from "../types/guardrails"
import { COMPONENT_OVERRIDE_REGISTRY } from "../types/slot-registry"
import { colorMatchesSearch } from "../utils/color-groups"
import {
  enterFullscreen,
  exitFullscreen,
  isThemerOwnedNativeFullscreen,
} from "../utils/fullscreen"
import { useEditorStore } from "./editor-store"
import { usePreferencesStore } from "./preferences-store"

function resolveDrawerScope(
  family: ComponentFamilyId,
  scope: DrawerScopeTarget | undefined
): DrawerScopeTarget {
  if (!scope || scope === "all") return "all"
  return COMPONENT_OVERRIDE_REGISTRY[scope]?.family === family ? scope : "all"
}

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
    applyScope: APPLY_SCOPE_FULL,
    activeFamilyDrawer: null,
    activeComponentScope: "all",
    inspectorSampled: null,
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
      useEditorStore.getState().setPreviewThemeState(null)
      const wasFullscreen = get().fullscreenPreview
      set({
        isOpen: false,
        activePanel: "colors",
        applyScope: APPLY_SCOPE_FULL,
        activeFamilyDrawer: null,
        activeComponentScope: "all",
        inspectorSampled: null,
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
      if (wasFullscreen || isThemerOwnedNativeFullscreen()) {
        void exitFullscreen(setFullscreen)
      }
      const prefs = usePreferencesStore.getState()
      if (prefs.reopenOnLoad && prefs.lastOpen) {
        usePreferencesStore.setState({ lastOpen: false })
      }
    },
    toggle: () => {
      const { isOpen, open, close } = get()
      if (isOpen) close()
      else open()
    },
    setActivePanel: (panel) => set({ activePanel: panel }),
    setApplyScope: (scope) => {
      if (scope.length === 0) return
      const normalized = normalizeApplyScope(scope)
      set((state) => {
        if (
          state.applyScope.length === normalized.length &&
          state.applyScope.every((domain, idx) => domain === normalized[idx])
        ) {
          return state
        }
        return { applyScope: normalized }
      })
    },
    toggleApplyDomain: (domain) =>
      set((state) => {
        const has = state.applyScope.includes(domain)
        if (has) {
          if (state.applyScope.length <= 1) return state
          return {
            applyScope: state.applyScope.filter((entry) => entry !== domain),
          }
        }
        const nextSet = new Set([...state.applyScope, domain])
        return {
          applyScope: THEME_DOMAINS.filter((entry) => nextSet.has(entry)),
        }
      }),
    openFamilyDrawer: (family, options) => {
      const scope = resolveDrawerScope(family, options?.scope)
      set({
        activeFamilyDrawer: family,
        activeComponentScope: scope,
        inspectorSampled: options?.sampled ?? null,
        familyBrowserOpen: false,
      })
    },
    setActiveComponentScope: (scope) =>
      set((state) => {
        const family = state.activeFamilyDrawer
        const nextScope = family ? resolveDrawerScope(family, scope) : "all"
        if (
          state.activeComponentScope === nextScope &&
          state.inspectorSampled === null
        ) {
          return state
        }
        return {
          activeComponentScope: nextScope,
          inspectorSampled: null,
        }
      }),
    closeFamilyDrawer: () =>
      set({
        activeFamilyDrawer: null,
        activeComponentScope: "all",
        inspectorSampled: null,
        familyBrowserOpen: false,
      }),
    openFamilyBrowser: () =>
      set({
        activeFamilyDrawer: null,
        activeComponentScope: "all",
        inspectorSampled: null,
        familyBrowserOpen: true,
      }),
    closeFamilyBrowser: () => set({ familyBrowserOpen: false }),
    requestFamilyFocus: (family, options) => {
      const { fullscreenPreview } = get()
      const scope = resolveDrawerScope(family, options?.scope)
      familyFocusSeq += 1
      set({
        activePanel: FAMILY_DEFAULT_PANEL[family],
        activeFamilyDrawer: family,
        activeComponentScope: scope,
        inspectorSampled: options?.sampled ?? null,
        familyBrowserOpen: false,
        fullscreenPreview: false,
        familyFocusRequest: { family, scope, seq: familyFocusSeq },
      })
      if (fullscreenPreview || isThemerOwnedNativeFullscreen()) {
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
        activeComponentScope: "all",
        inspectorSampled: null,
        familyBrowserOpen: false,
        fullscreenPreview: false,
        focusRequest: token,
        colorSearch: nextSearch,
      })
      if (fullscreenPreview || isThemerOwnedNativeFullscreen()) {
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
