"use client"

// Fullscreen preview, the React side: `useFullscreenSync` mounts the
// document subscription (utils/fullscreen.ts) while the desktop editor is open
// (`fullscreenchange` / `Escape`) and dispatches a window `resize` after each
// `fullscreenPreview` transition so measured layouts (the Live tab's
// ResizablePanel) recalculate. Native fullscreen exits themselves are owned by
// `stores/themer-ui-store.ts` (`toggleFullscreen`, `close`,
// `requestColorFocus`).

import { useEffect } from "react"
import { useThemerUIStore } from "../stores/themer-ui-store"
import {
  exitFullscreen,
  isThemerOwnedNativeFullscreen,
  subscribeFullscreen,
} from "../utils/fullscreen"

const getFullscreen = () => useThemerUIStore.getState().fullscreenPreview
const setFullscreen = (fullscreenPreview: boolean) =>
  useThemerUIStore.setState((state) =>
    state.fullscreenPreview === fullscreenPreview
      ? state
      : { fullscreenPreview }
  )

/**
 * Mount the fullscreen browser-event subscription and post-transition `resize`
 * dispatch while the desktop Themer UI is open. Call once, from ThemerUI.
 */
export function useFullscreenSync(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return undefined
    const unsubscribeBrowser = subscribeFullscreen(getFullscreen, setFullscreen)
    let frame: number | null = null
    const unsubscribeStore = useThemerUIStore.subscribe((state, prev) => {
      if (state.fullscreenPreview === prev.fullscreenPreview) return
      if (frame !== null) window.cancelAnimationFrame(frame)
      frame = window.requestAnimationFrame(() => {
        frame = null
        window.dispatchEvent(new Event("resize"))
      })
    })
    return () => {
      unsubscribeBrowser()
      unsubscribeStore()
      if (frame !== null) window.cancelAnimationFrame(frame)
      if (isThemerOwnedNativeFullscreen()) {
        void exitFullscreen(setFullscreen)
      }
    }
  }, [enabled])
}
