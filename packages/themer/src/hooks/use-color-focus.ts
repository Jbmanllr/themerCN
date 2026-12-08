"use client"

// Jump to a colour control from anywhere (contrast dialog, palette preview,
// inspector): open the Colors panel (leaving fullscreen preview, which covers
// the sidebar; on mobile the same activePanel selects the drawer tab), post
// the token as `focusRequest` so the Themer layout shows that panel (the
// sidebar layouts expand their sidebar, the Toolbar opens its Colors popup),
// open the token's section, clear a search that hides it, then, once the
// picker has rendered, scroll it into view, move keyboard focus to its input
// and highlight it.
//
// The element registry is a module-level Map, not store state: registering a
// picker per colour token must not re-render anyone, and DOM nodes do not
// belong in reactive (or persisted) state. Pickers subscribe only to
// `highlightTarget === name`, so a highlight re-renders two pickers at most.

import { useEffect, useEffectEvent, useRef } from "react"
import {
  registerPendingFocusStop,
  useThemerUIStore,
} from "../stores/themer-ui-store"
import { usePreferencesStore } from "../stores/preferences-store"
import { HIGHLIGHT_ANIMATION_MS } from "../config/constants"
import type { ComponentFamilyId } from "../types"
import { findColorGroup, getColorSectionId } from "../utils/color-groups"

const colorRegistry = new Map<string, HTMLElement>()

/** Frames focusColor waits for a picker to mount before giving up. */
const MAX_FOCUS_FRAMES = 20

/**
 * Register a picker element under a token name. Returns the unregister
 * function; it only removes the entry if it still points at this element
 * (a remount may already have replaced it).
 */
function registerColorElement(name: string, element: HTMLElement): () => void {
  colorRegistry.set(name, element)
  return () => {
    if (colorRegistry.get(name) === element) colorRegistry.delete(name)
  }
}

let cancelPendingFocus: (() => void) | null = null

/** The control a picker's label names (its text input), for keyboard focus. */
function labelledControl(element: HTMLElement): HTMLElement | null {
  const id = element.querySelector("label")?.htmlFor
  return id ? element.ownerDocument.getElementById(id) : null
}

/**
 * Open the Colors panel on a token's control, then scroll to and highlight
 * it. Calling again cancels a jump still waiting for its picker, and
 * `useThemerUIStore.getState().close()` cancels any pending frame loop.
 * Returns a cancel function.
 */
export function focusColor(name: string): () => void {
  cancelPendingFocus?.()

  // Opens Colors, exits fullscreen preview (including native fullscreen),
  // posts focusRequest, and clears a search that hides this token.
  useThemerUIStore.getState().requestColorFocus(name)

  const group = findColorGroup(name)
  if (group) {
    usePreferencesStore
      .getState()
      .setSectionOpen(getColorSectionId(group), true)
  }

  let frameId: number | null = null
  let cancelled = false
  let framesLeft = MAX_FOCUS_FRAMES
  // Wait one frame after the picker exists too, so the section has opened
  // (no `hidden` panel) before scrolling.
  let seenElement = false

  const stopFrame = () => {
    cancelled = true
    if (frameId !== null) cancelAnimationFrame(frameId)
    frameId = null
    if (cancelPendingFocus === cancel) {
      cancelPendingFocus = null
      registerPendingFocusStop(null)
    }
  }

  const cancel = () => {
    const wasActive = cancelPendingFocus === cancel
    stopFrame()
    if (wasActive) {
      useThemerUIStore.getState().setFocusRequest(null)
    }
  }

  const tick = () => {
    frameId = null
    if (cancelled) return
    const element = colorRegistry.get(name)
    if (element && seenElement) {
      element.scrollIntoView({ behavior: "smooth", block: "center" })
      labelledControl(element)?.focus({ preventScroll: true })
      stopFrame()
      useThemerUIStore.getState().completeColorFocus(name)
      return
    }
    if (element) seenElement = true
    framesLeft -= 1
    if (framesLeft <= 0) {
      cancel()
      return
    }
    frameId = requestAnimationFrame(tick)
  }

  frameId = requestAnimationFrame(tick)
  cancelPendingFocus = cancel
  registerPendingFocusStop(stopFrame)
  return cancel
}

/**
 * Subscribe imperatively to `focusRequest` without re-rendering the layout
 * component on every colour jump. Fires immediately if a request is already
 * active on mount, and on every subsequent non-null transition.
 */
export function useColorFocusRequest(onFocus: () => void): void {
  const handleFocus = useEffectEvent(onFocus)
  useEffect(() => {
    if (useThemerUIStore.getState().focusRequest) handleFocus()
    return useThemerUIStore.subscribe((state, prev) => {
      if (state.focusRequest && state.focusRequest !== prev.focusRequest) {
        handleFocus()
      }
    })
  }, [])
}

/**
 * Subscribe imperatively to `familyFocusRequest` without re-rendering layout
 * containers on every Component Family jump. Fires immediately if a request
 * is already active on mount, and on every subsequent request transition.
 */
export function useFamilyFocusRequest(
  onFocus: (family: ComponentFamilyId) => void
): void {
  const handleFocus = useEffectEvent(onFocus)
  useEffect(() => {
    const initial = useThemerUIStore.getState().familyFocusRequest
    if (initial) {
      handleFocus(initial.family)
      useThemerUIStore.getState().clearFamilyFocusRequest()
    }
    return useThemerUIStore.subscribe((state, prev) => {
      if (
        state.familyFocusRequest &&
        state.familyFocusRequest !== prev.familyFocusRequest
      ) {
        handleFocus(state.familyFocusRequest.family)
        useThemerUIStore.getState().clearFamilyFocusRequest()
      }
    })
  }, [])
}

/**
 * Register a colour control for focus jumps and report whether it is the
 * current highlight (cleared after HIGHLIGHT_ANIMATION_MS).
 */
export function useColorFocus(name: string | undefined) {
  const ref = useRef<HTMLDivElement>(null)
  const isHighlighted = useThemerUIStore(
    (state) => name !== undefined && state.highlightTarget === name
  )

  useEffect(() => {
    const element = ref.current
    if (!name || !element) return undefined
    return registerColorElement(name, element)
  }, [name])

  useEffect(() => {
    if (!isHighlighted) return undefined
    const timer = setTimeout(() => {
      const store = useThemerUIStore.getState()
      if (store.highlightTarget === name) store.setHighlightTarget(null)
    }, HIGHLIGHT_ANIMATION_MS)
    return () => clearTimeout(timer)
  }, [isHighlighted, name])

  return { ref, isHighlighted }
}
