"use client"

// Shared ephemeral live preview controller routing pointer hover (~60ms
// debounced) and keyboard focus (immediate, 0ms) through EditorStore's unified
// non-persisted `previewThemeState` seam (zero undo history writes, zero
// storage writes, zero extra document subscriptions per ADR 0002).

import * as React from "react"
import { useEditorStore } from "../stores/editor-store"
import type { ThemeState } from "../types"

const HOVER_PREVIEW_DEBOUNCE_MS = 60

export interface TransientThemePreviewController {
  /** Schedule a ~60ms debounced transient live preview (for pointer hover). */
  readonly scheduleHoverPreview: (buildPreview: () => ThemeState | null) => void
  /** Apply a transient live preview immediately (for keyboard focus / navigation). */
  readonly showFocusPreview: (buildPreview: () => ThemeState | null) => void
  /** Cancel any pending timer and clear `previewThemeState` to `null`. */
  readonly clearPreview: () => void
}

export function useTransientThemePreview(): TransientThemePreviewController {
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearTimer = React.useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const clearPreview = React.useCallback(() => {
    clearTimer()
    useEditorStore.getState().setPreviewThemeState(null)
  }, [clearTimer])

  const scheduleHoverPreview = React.useCallback(
    (buildPreview: () => ThemeState | null) => {
      clearTimer()
      timerRef.current = setTimeout(() => {
        timerRef.current = null
        useEditorStore.getState().setPreviewThemeState(buildPreview())
      }, HOVER_PREVIEW_DEBOUNCE_MS)
    },
    [clearTimer]
  )

  const showFocusPreview = React.useCallback(
    (buildPreview: () => ThemeState | null) => {
      clearTimer()
      useEditorStore.getState().setPreviewThemeState(buildPreview())
    },
    [clearTimer]
  )

  React.useEffect(() => clearPreview, [clearPreview])

  return React.useMemo(
    () => ({ scheduleHoverPreview, showFocusPreview, clearPreview }),
    [scheduleHoverPreview, showFocusPreview, clearPreview]
  )
}
