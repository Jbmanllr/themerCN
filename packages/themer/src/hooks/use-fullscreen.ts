"use client"

// Fullscreen preview, the React side: `useFullscreenSync` mounts the
// document subscription (utils/fullscreen.ts) while the editor is open,
// leaves native fullscreen when the flag drops (closing the editor clears
// it), and dispatches a window `resize` after each change so measured
// layouts (the Live tab's ResizablePanel) recalculate.

import { useEffect, useRef } from "react"
import { useThemerUIStore } from "../stores/themer-ui-store"
import {
  exitFullscreen,
  isNativeFullscreen,
  subscribeFullscreen,
} from "../utils/fullscreen"

const getFullscreen = () => useThemerUIStore.getState().fullscreenPreview
const setFullscreen = (fullscreenPreview: boolean) =>
  useThemerUIStore.setState({ fullscreenPreview })

/**
 * Mount the fullscreen subscription while the desktop Themer UI is open.
 * Call once, from ThemerUI.
 */
export function useFullscreenSync(enabled: boolean): void {
  const active = useThemerUIStore((state) => state.fullscreenPreview)

  useEffect(() => {
    if (!enabled) return undefined
    return subscribeFullscreen(document, getFullscreen, setFullscreen)
  }, [enabled])

  // The flag dropped (toggle, close, Esc in the fallback): leave native
  // fullscreen too, then let measured layouts pick up the new size.
  // Only transitions count: on mount nothing changed, and a page that was
  // fullscreen before the editor opened is not ours to leave.
  const previous = useRef(active)
  useEffect(() => {
    if (previous.current === active) return undefined
    previous.current = active
    if (!active && isNativeFullscreen(document)) {
      void exitFullscreen(document, setFullscreen)
    }
    const frame = window.requestAnimationFrame(() => {
      window.dispatchEvent(new Event("resize"))
    })
    return () => window.cancelAnimationFrame(frame)
  }, [active])
}
