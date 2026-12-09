"use client"

// Adapted from tweakcn (Apache-2.0, github.com/jnsahaj/tweakcn @ a3b47b37); modified for themercn.
// Sources: hooks/inspector/use-theme-inspector.ts, use-inspector-state.ts,
// use-inspector-mouse-events.ts, use-inspector-scroll.ts.
//
// Binds the inspector to the active preview tab. tweakcn listens on one root
// div; here a tab is either a plain element tree (Cards, host tabs…) or a
// same-origin iframe (Live), so the hook binds to `hostRef.current` or to the
// frame's `contentDocument`, and rebinds after every frame load (a navigation
// is a new document). Element rects from the frame are in its own viewport,
// so they are shifted by the frame's position; all rects end up relative to
// `containerRef`, the positioned box the overlay renders in.
//
// Behaviour while enabled:
// - hover follows the nearest ancestor with token classes (one measure per
//   animation frame instead of tweakcn's 20 ms debounce);
// - pointer presses and clicks inside the preview are swallowed (capture
//   phase, so links, menus and buttons do not act); a click pins the card to
//   that element and reports its first token class (`onPick`), so the card
//   stays put while the pointer travels to it; Esc hides the card, and a
//   pinned card takes that Esc (preventDefault) so the fallback fullscreen
//   does not exit on the same key;
// - scrolling anywhere (capture phase: scroll does not bubble) and resizing
//   re-measure the pinned or hovered element instead of hiding it;
// - moving into the rest of the editor clears the card unless it is pinned;
// - elements matching `ignore` (the page inspector passes the Themer's own
//   tree) count as the rest of the editor: never inspected, presses not
//   swallowed.
// Everything is removed when the inspector turns off, the tab changes or the
// component unmounts. A cross-origin frame cannot be read: `frameBlocked`
// tells the toggle to disable itself.

import { useCallback, useEffect, useEffectEvent, useState } from "react"
import { getExtraColorKeys } from "../../../config/extra-colors"
import type {
  ComponentFamilyId,
  ComponentOverrideId,
  InspectorSampledTelemetry,
} from "../../../types"
import {
  findThemeClasses,
  prepareThemeClassRegex,
  type ElementLike,
} from "./theme-class-regex"

/** Attribute on the overlay card: pointer events there are the editor's. */
export const INSPECTOR_CARD_ATTRIBUTE = "data-themer-inspector-card"

interface InspectorRect {
  top: number
  left: number
  width: number
  height: number
}

export interface InspectorState {
  /** Element box relative to the container, or null when nothing is shown. */
  rect: InspectorRect | null
  /** Token classes of the element. */
  classes: readonly string[]
  /** Resolved Component Family from the element's nearest `data-slot` / `data-frame`, or null. */
  family: ComponentFamilyId | null
  /** Resolved curated Tier 3 Component Override target, or null. */
  component: ComponentOverrideId | null
  /** Matched `data-slot` or `data-frame` name, or null. */
  slot: string | null
  /** Rendered telemetry sampled once at element pick (strictly null during pointer move). */
  sampled: InspectorSampledTelemetry | null
  /** Container size, for placing the card inside it. */
  bounds: { width: number; height: number }
  /** The card is pinned by a click. */
  pinned: boolean
}

const EMPTY_INSPECTOR_STATE: InspectorState = {
  rect: null,
  classes: [],
  family: null,
  component: null,
  slot: null,
  sampled: null,
  bounds: { width: 0, height: 0 },
  pinned: false,
}

function sameSampled(
  a: InspectorSampledTelemetry | null,
  b: InspectorSampledTelemetry | null
): boolean {
  if (a === b) return true
  if (!a || !b) return false
  return (
    a.slot === b.slot &&
    a.property === b.property &&
    a.renderedValue === b.renderedValue
  )
}

function sameState(a: InspectorState, b: InspectorState): boolean {
  if (a.pinned !== b.pinned) return false
  if (a.family !== b.family) return false
  if (a.component !== b.component) return false
  if (a.slot !== b.slot) return false
  if (!sameSampled(a.sampled, b.sampled)) return false
  if (a.bounds.width !== b.bounds.width) return false
  if (a.bounds.height !== b.bounds.height) return false
  if (a.classes.join(" ") !== b.classes.join(" ")) return false
  if (!a.rect || !b.rect) return a.rect === b.rect
  return (
    a.rect.top === b.rect.top &&
    a.rect.left === b.rect.left &&
    a.rect.width === b.rect.width &&
    a.rect.height === b.rect.height
  )
}

function sameStringList(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false
  }
  return true
}

function hasClosest(
  value: unknown
): value is { closest: (selector: string) => Element | null } {
  return (
    typeof value === "object" &&
    value !== null &&
    "closest" in value &&
    typeof value.closest === "function"
  )
}

function getEventKey(event: Event): string | undefined {
  return "key" in event && typeof event.key === "string" ? event.key : undefined
}

function isDomElement(value: ElementLike): value is Element {
  return (
    "ownerDocument" in value &&
    typeof value.ownerDocument === "object" &&
    value.ownerDocument !== null
  )
}

/** Sample rendered `border-radius` once at element pick (never called on `mousemove`). */
function sampleElementTelemetry(
  element: ElementLike | null,
  slot: string | null
): InspectorSampledTelemetry | null {
  if (!element || !slot || !isDomElement(element)) return null
  try {
    const view = element.ownerDocument.defaultView ?? window
    const computed = view.getComputedStyle?.(element)
    const renderedValue = computed?.borderRadius?.trim() || "0px"
    return {
      slot,
      property: "border-radius",
      renderedValue,
    }
  } catch {
    return null
  }
}

/** The frame's document when it is readable (same origin), else null. */
export function readFrameDocument(
  frame: HTMLIFrameElement | null
): Document | null {
  if (!frame) return null
  try {
    const doc = frame.contentDocument
    return doc?.documentElement ? doc : null
  } catch {
    return null
  }
}

const INTERCEPTED_EVENTS = [
  "pointerdown",
  "mousedown",
  "pointerup",
  "mouseup",
  "click",
  "auxclick",
  "dblclick",
] as const

export function useInspector({
  enabled,
  frame,
  bindingKey,
  hostRef,
  containerRef,
  ignore,
  onPick,
}: {
  enabled: boolean
  /** The tab body is an iframe (first `iframe` inside the host). */
  frame: boolean
  /** Changes when the active tab changes, so the hook rebinds. */
  bindingKey: string
  hostRef: React.RefObject<HTMLElement | null>
  containerRef: React.RefObject<HTMLElement | null>
  /** Selector of elements inside the host that are not inspected. */
  ignore?: string
  /** A click picked an element; receives its first token class. */
  onPick: (className: string) => void
}): { state: InspectorState; frameBlocked: boolean } {
  const [state, setState] = useState<InspectorState>(EMPTY_INSPECTOR_STATE)
  const [frameBlocked, setFrameBlocked] = useState(false)
  const handlePick = useEffectEvent((className: string) => onPick(className))
  const extraColorKeys = getExtraColorKeys()

  const update = useCallback((next: InspectorState) => {
    setState((prev) => (sameState(prev, next) ? prev : next))
  }, [])

  // Pre-warm the theme-class regex whenever the inspector turns on or Host
  // extra-colour registration changes so pointer moves compile zero regexes.
  useEffect(() => {
    if (!enabled) return
    prepareThemeClassRegex()
  }, [enabled, extraColorKeys])

  // Frame readability, tracked even while the inspector is off so the toggle
  // can say why it is disabled. Checked on each load (navigation).
  useEffect(() => {
    if (!frame) return undefined
    const iframe = hostRef.current?.querySelector("iframe") ?? null
    if (!iframe) return undefined
    const check = () => setFrameBlocked(readFrameDocument(iframe) === null)
    iframe.addEventListener("load", check)
    return () => {
      iframe.removeEventListener("load", check)
      setFrameBlocked(false)
    }
  }, [frame, bindingKey, hostRef])

  // react-doctor-disable-next-line react-doctor/effect-needs-cleanup -- the cleanup releases every listener, those on the host or frame surface through the unbindHost/unbindFrame closures that bindSurface and bindFrame set up and the rest directly, and cancels the pending animation frame
  useEffect(() => {
    const host = hostRef.current
    const container = containerRef.current
    if (!enabled || !host || !container) return undefined

    const iframe = frame ? host.querySelector("iframe") : null
    if (frame && !iframe) return undefined

    prepareThemeClassRegex()

    let current: ElementLike | null = null
    let familyElement: ElementLike | null = null
    let classes: readonly string[] = []
    let family: ComponentFamilyId | null = null
    let component: ComponentOverrideId | null = null
    let slot: string | null = null
    let sampled: InspectorSampledTelemetry | null = null
    let pinned = false
    let frameDoc: Document | null = null
    let lastMeasuredRect: InspectorRect | null = null
    let lastMeasuredBounds = { width: 0, height: 0 }
    let raf = 0

    const measure = () => {
      // Also called straight from a click, with a frame still scheduled by
      // select(): drop that frame, or it would outlive the cleanup, which
      // cancels only the frame it still knows.
      if (raf) window.cancelAnimationFrame(raf)
      raf = 0
      if (!current) return
      const box = current.getBoundingClientRect()
      const origin = container.getBoundingClientRect()
      let dx = -origin.left
      let dy = -origin.top
      if (iframe) {
        const frameBox = iframe.getBoundingClientRect()
        dx += frameBox.left + iframe.clientLeft
        dy += frameBox.top + iframe.clientTop
      }
      lastMeasuredRect = {
        top: box.top + dy,
        left: box.left + dx,
        width: box.width,
        height: box.height,
      }
      lastMeasuredBounds = { width: origin.width, height: origin.height }
      update({
        rect: lastMeasuredRect,
        classes,
        family,
        component,
        slot,
        sampled,
        bounds: lastMeasuredBounds,
        pinned,
      })
    }

    const schedule = () => {
      if (!current || raf) return
      raf = window.requestAnimationFrame(measure)
    }

    const clear = () => {
      current = null
      familyElement = null
      classes = []
      family = null
      component = null
      slot = null
      sampled = null
      pinned = false
      lastMeasuredRect = null
      lastMeasuredBounds = { width: 0, height: 0 }
      if (raf) window.cancelAnimationFrame(raf)
      raf = 0
      update(EMPTY_INSPECTOR_STATE)
    }

    const select = (target: EventTarget | null) => {
      const found = findThemeClasses(target, iframe ? null : host)
      if (!found) {
        if (current) clear()
        return false
      }
      if (
        found.element === current &&
        found.familyElement === familyElement &&
        found.family === family &&
        found.component === component &&
        found.slot === slot
      ) {
        if (sameStringList(classes, found.matches)) {
          return true
        }
        classes = found.matches
        if (lastMeasuredRect) {
          update({
            rect: lastMeasuredRect,
            classes,
            family,
            component,
            slot,
            sampled,
            bounds: lastMeasuredBounds,
            pinned,
          })
        } else {
          schedule()
        }
        return true
      }
      current = found.element
      familyElement = found.familyElement
      classes = found.matches
      family = found.family
      component = found.component
      slot = found.slot
      sampled = null
      lastMeasuredRect = null
      schedule()
      return true
    }

    const isIgnored = (target: EventTarget | null) =>
      ignore !== undefined &&
      hasClosest(target) &&
      Boolean(target.closest(ignore))

    // The last move the surface's handler inspected. The surface's listener
    // runs before the document's on the same move, and a framed surface's
    // moves never reach the editor's document, so any other move reaching
    // the outside-move check is outside the inspected tree.
    let inspected: Event | null = null

    const handleMove = (event: Event) => {
      if (pinned || isIgnored(event.target)) return
      inspected = event
      select(event.target)
    }

    const intercept = (event: Event) => {
      if (isIgnored(event.target)) return
      event.preventDefault()
      event.stopPropagation()
      if (event.type !== "click") return
      pinned = false
      if (!select(event.target)) return
      pinned = true
      sampled = sampleElementTelemetry(familyElement ?? current, slot)
      const first = classes[0]
      measure()
      if (first) handlePick(first)
    }

    const handleOutsideMove = (event: Event) => {
      if (pinned || !current || event === inspected) return
      if (
        hasClosest(event.target) &&
        event.target.closest(`[${INSPECTOR_CARD_ATTRIBUTE}]`)
      ) {
        return
      }
      clear()
    }

    // Esc hides the card. A pinned card advertises Esc, so that Esc is taken:
    // the editor's own Esc handling (the fallback fullscreen's exit) skips a
    // prevented key. A hover card does not claim it.
    const handleKeyDown = (event: Event) => {
      if (getEventKey(event) !== "Escape" || !current) return
      if (pinned) event.preventDefault()
      clear()
    }

    // The inspected surface: the host element, or the frame's window (its
    // capture phase runs before the framed app's own React listeners).
    const bindSurface = (
      target: Pick<EventTarget, "addEventListener" | "removeEventListener">
    ) => {
      target.addEventListener("mousemove", handleMove, { passive: true })
      for (const type of INTERCEPTED_EVENTS) {
        target.addEventListener(type, intercept, true)
      }
      return () => {
        target.removeEventListener("mousemove", handleMove)
        for (const type of INTERCEPTED_EVENTS) {
          target.removeEventListener(type, intercept, true)
        }
      }
    }

    let unbindFrame: (() => void) | null = null
    const disposeFrame = () => {
      const prev = unbindFrame
      unbindFrame = null
      if (!prev) return
      try {
        prev()
      } catch {
        // The iframe navigated cross-origin; the browser already dropped the
        // previous document's listeners when its browsing context switched.
      }
    }
    const bindFrame = () => {
      disposeFrame()
      clear()
      frameDoc = readFrameDocument(iframe)
      const frameWindow = frameDoc?.defaultView
      if (!frameDoc || !frameWindow) return
      const doc = frameDoc
      const unbindSurface = bindSurface(frameWindow)
      doc.addEventListener("scroll", schedule, {
        capture: true,
        passive: true,
      })
      doc.addEventListener("keydown", handleKeyDown)
      unbindFrame = () => {
        try {
          unbindSurface()
        } catch {
          // Cross-origin WindowProxy teardown throws SecurityError.
        }
        try {
          doc.removeEventListener("scroll", schedule, { capture: true })
          doc.removeEventListener("keydown", handleKeyDown)
        } catch {
          // Cross-origin document teardown throws SecurityError.
        }
      }
    }

    const ownerDoc = host.ownerDocument
    const ownerWindow = ownerDoc.defaultView ?? window
    let unbindHost: (() => void) | null = null
    if (iframe) {
      bindFrame()
      iframe.addEventListener("load", bindFrame)
    } else {
      unbindHost = bindSurface(host)
    }
    ownerDoc.addEventListener("mousemove", handleOutsideMove, {
      passive: true,
    })
    // Capture on the window runs before any document listener sees the key.
    ownerWindow.addEventListener("keydown", handleKeyDown, true)
    ownerDoc.addEventListener("scroll", schedule, {
      capture: true,
      passive: true,
    })
    ownerWindow.addEventListener("resize", schedule)

    return () => {
      if (raf) window.cancelAnimationFrame(raf)
      iframe?.removeEventListener("load", bindFrame)
      disposeFrame()
      unbindHost?.()
      ownerDoc.removeEventListener("mousemove", handleOutsideMove)
      ownerWindow.removeEventListener("keydown", handleKeyDown, true)
      ownerDoc.removeEventListener("scroll", schedule, { capture: true })
      ownerWindow.removeEventListener("resize", schedule)
      setState(EMPTY_INSPECTOR_STATE)
    }
  }, [enabled, frame, bindingKey, hostRef, containerRef, ignore, update])

  return { state, frameBlocked }
}
