"use client"

// Themer UI state: open/closed, the active sidebar panel, the two preview
// modes (inspector, fullscreen) and the open action dialog. Transient:
// nothing here persists.
//
// Contract:
// - Closing the editor (close or toggle) turns both modes off, closes the
//   dialog and clears the colour focus (clearColorFocus). The inspector is
//   kept with the Themer layout it was turned on in (useInspectorMode derives
//   whether it is active): a switch made in the UI turns it off
//   (useSetThemerLayout), and a Host-driven switch leaves it inactive, then
//   ThemerUI clears it as the old layout unmounts.
// - `dialog` is the only open-dialog state. Menus and the action bar call
//   openDialog; ThemerUI renders the dialogs once (actions/
//   themer-dialogs.tsx), so a dialog outlives the surface that opened it.
// - `fullscreenPreview` means the preview covers the editor (a CSS layout),
//   not that the browser is in native fullscreen: enterFullscreen
//   (utils/fullscreen.ts) sets it before asking for native fullscreen,
//   and a refused request leaves it on. That module also keeps it in step
//   with the Fullscreen API (ThemerUI mounts that sync).
// - toggleFullscreen must run inside the user's click handler, because
//   requestFullscreen needs that gesture.
//
// See: packages/themer/ARCHITECTURE.md (ThemerUIStore)

import { create } from "zustand"
import type { ThemerUIStore } from "../types"
import { enterFullscreen, exitFullscreen } from "../utils/fullscreen"
import { clearColorFocus } from "./color-focus-store"
import { usePreferencesStore } from "./preferences-store"

export const useThemerUIStore = create<ThemerUIStore>()((set, get) => {
  const setFullscreen = (fullscreenPreview: boolean) =>
    set({ fullscreenPreview })

  return {
    isOpen: false,
    activePanel: "colors",
    inspectorLayout: null,
    fullscreenPreview: false,
    dialog: null,

    open: () => {
      set({ isOpen: true })
      const prefs = usePreferencesStore.getState()
      if (prefs.reopenOnLoad && !prefs.lastOpen) {
        usePreferencesStore.setState({ lastOpen: true })
      }
    },
    close: () => {
      const wasOpen = get().isOpen
      set({
        isOpen: false,
        inspectorLayout: null,
        fullscreenPreview: false,
        dialog: null,
      })
      if (wasOpen) clearColorFocus()
      const prefs = usePreferencesStore.getState()
      if (prefs.reopenOnLoad && prefs.lastOpen) {
        usePreferencesStore.setState({ lastOpen: false })
      }
    },
    // Closing resets the modes and the dialog: `close` holds that rule.
    toggle: () => {
      const { isOpen, open, close } = get()
      if (isOpen) close()
      else open()
    },
    setActivePanel: (panel) => set({ activePanel: panel }),
    toggleInspector: (layout) =>
      set((state) => ({
        inspectorLayout: state.inspectorLayout === layout ? null : layout,
      })),
    turnOffInspector: () => set({ inspectorLayout: null }),
    // Runs inside the click handler, so the browser sees the user gesture
    // that requestFullscreen needs.
    toggleFullscreen: () => {
      if (typeof document === "undefined") return
      if (get().fullscreenPreview) void exitFullscreen(document, setFullscreen)
      else void enterFullscreen(document, setFullscreen)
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
  }
})
