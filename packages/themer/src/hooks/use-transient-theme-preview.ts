"use client"

// Shared ephemeral live preview controller routing pointer hover (~60ms
// debounced) and keyboard focus (immediate, 0ms) through EditorStore's unified
// non-persisted `previewThemeState` seam (zero undo history writes, zero
// storage writes, zero extra document subscriptions per ADR 0002).

import * as React from "react"
import { useEditorStore } from "../stores/editor-store"
import type { ThemeState } from "../types"

const HOVER_PREVIEW_DEBOUNCE_MS = 60
const SAME_POINT_TOLERANCE_PX = 1

export interface HoverPointerPoint {
  readonly clientX: number
  readonly clientY: number
}

interface StoredPoint {
  readonly x: number
  readonly y: number
}

// Shared across overlay and underlying preview surfaces: when an overlay (such
// as the Preset popover) dismisses while the pointer sits stationary over an
// underlying hover-preview tile (such as the Color Palette grid), browsers
// synthesize a hit-test `mouseenter` at the exact same viewport coordinate.
// Suppressing that stationary coordinate until the pointer moves prevents a
// dismissed popover from immediately auditioning whatever tile sits behind it.
let suppressedHoverPoint: StoredPoint | null = null

function isSamePoint(a: StoredPoint, b: HoverPointerPoint): boolean {
  return (
    Math.abs(a.x - b.clientX) <= SAME_POINT_TOLERANCE_PX &&
    Math.abs(a.y - b.clientY) <= SAME_POINT_TOLERANCE_PX
  )
}

export interface TransientThemePreviewOptions {
  /** Record the stationary pointer on unmount to suppress synthetic hit-test hovers behind a closing overlay. */
  readonly suppressOnUnmount?: boolean
}

export interface TransientThemePreviewController {
  /** Schedule a ~60ms debounced transient live preview (for pointer hover). */
  readonly scheduleHoverPreview: (
    buildPreview: () => ThemeState | null,
    point?: HoverPointerPoint
  ) => void
  /** Track the latest pointer coordinate inside an ephemeral overlay. */
  readonly recordHoverPoint: (point: HoverPointerPoint) => void
  /** Apply a transient live preview immediately (for keyboard focus / navigation). */
  readonly showFocusPreview: (buildPreview: () => ThemeState | null) => void
  /** Cancel any pending timer and clear `previewThemeState` to `null`. */
  readonly clearPreview: () => void
  /** Cancel any pending timer, clear `previewThemeState`, and suppress synthetic hover events at the stationary pointer coordinate. */
  readonly dismissPreview: () => void
}

export function useTransientThemePreview(
  options?: TransientThemePreviewOptions
): TransientThemePreviewController {
  const suppressOnUnmount = options?.suppressOnUnmount ?? false
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastPointRef = React.useRef<StoredPoint | null>(null)
  const escapeListenerRef = React.useRef<
    ((event: KeyboardEvent) => void) | null
  >(null)

  const detachEscapeListener = React.useCallback(() => {
    const listener = escapeListenerRef.current
    if (!listener) return
    escapeListenerRef.current = null
    if (typeof window !== "undefined") {
      window.removeEventListener("keydown", listener)
    }
  }, [])

  const clearTimer = React.useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const recordHoverPoint = React.useCallback((point: HoverPointerPoint) => {
    if (point.clientX !== 0 || point.clientY !== 0) {
      lastPointRef.current = { x: point.clientX, y: point.clientY }
    }
  }, [])

  const clearPreview = React.useCallback(() => {
    clearTimer()
    detachEscapeListener()
    useEditorStore.getState().setPreviewThemeState(null)
  }, [clearTimer, detachEscapeListener])

  const dismissPreview = React.useCallback(() => {
    clearTimer()
    detachEscapeListener()
    if (lastPointRef.current) {
      suppressedHoverPoint = lastPointRef.current
    }
    useEditorStore.getState().setPreviewThemeState(null)
  }, [clearTimer, detachEscapeListener])

  const attachEscapeListener = React.useCallback(() => {
    if (escapeListenerRef.current !== null || typeof window === "undefined") {
      return
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        dismissPreview()
      }
    }
    escapeListenerRef.current = handleKeyDown
    window.addEventListener("keydown", handleKeyDown)
  }, [dismissPreview])

  const scheduleHoverPreview = React.useCallback(
    (buildPreview: () => ThemeState | null, point?: HoverPointerPoint) => {
      if (point && (point.clientX !== 0 || point.clientY !== 0)) {
        if (
          suppressedHoverPoint !== null &&
          isSamePoint(suppressedHoverPoint, point)
        ) {
          return
        }
        suppressedHoverPoint = null
        lastPointRef.current = { x: point.clientX, y: point.clientY }
      }
      clearTimer()
      attachEscapeListener()
      timerRef.current = setTimeout(() => {
        timerRef.current = null
        const nextPreview = buildPreview()
        if (nextPreview === null) {
          detachEscapeListener()
        }
        useEditorStore.getState().setPreviewThemeState(nextPreview)
      }, HOVER_PREVIEW_DEBOUNCE_MS)
    },
    [attachEscapeListener, clearTimer, detachEscapeListener]
  )

  const showFocusPreview = React.useCallback(
    (buildPreview: () => ThemeState | null) => {
      suppressedHoverPoint = null
      clearTimer()
      const nextPreview = buildPreview()
      if (nextPreview !== null) {
        attachEscapeListener()
      } else {
        detachEscapeListener()
      }
      useEditorStore.getState().setPreviewThemeState(nextPreview)
    },
    [attachEscapeListener, clearTimer, detachEscapeListener]
  )

  React.useEffect(
    () => (suppressOnUnmount ? dismissPreview : clearPreview),
    [suppressOnUnmount, dismissPreview, clearPreview]
  )

  return React.useMemo(
    () => ({
      scheduleHoverPreview,
      recordHoverPoint,
      showFocusPreview,
      clearPreview,
      dismissPreview,
    }),
    [
      scheduleHoverPreview,
      recordHoverPoint,
      showFocusPreview,
      clearPreview,
      dismissPreview,
    ]
  )
}
