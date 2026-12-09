"use client"

import { useSyncExternalStore } from "react"

import { cleanHtmlAttributes } from "@/lib/brand/clean"

/**
 * All 21 `<html>` attributes observed live by the Playground's architecture
 * readouts (`class` for Color mode plus the 20 managed `data-ui-*` axes).
 */
export const OBSERVED_THEME_ATTRIBUTES = [
  "class",
  "data-ui-finish",
  "data-ui-framing",
  "data-ui-shell",
  "data-ui-page",
  "data-ui-control-shape",
  "data-ui-corner-shape",
  "data-ui-material",
  "data-ui-contour",
  "data-ui-bevel",
  "data-ui-field-fill",
  "data-ui-density",
  "data-ui-contrast",
  "data-ui-motion",
  "data-ui-state-response",
  "data-ui-focus",
  "data-ui-border-style",
  "data-ui-region-polarity",
  "data-ui-tracking",
  "data-ui-type-scale",
  "data-ui-families",
] as const

export interface FramingTuple {
  readonly envelope: string
  readonly header: string
  readonly footer: string
}

export interface LiveDocumentTheme {
  readonly colorMode: "light" | "dark"
  readonly finish: string
  readonly framing: string
  readonly framingTuple: FramingTuple
  readonly shell: string
  readonly pageStyle: string
  readonly controlShape: string
  readonly cornerShape: string
  readonly material: string
  readonly contour: string
  readonly bevel: string
  readonly fieldFill: string
  readonly density: string
  readonly contrast: string
  readonly motion: string
  readonly stateResponse: string
  readonly focus: string
  readonly borderStyle: string
  readonly regionPolarity: string
  readonly tracking: string
  readonly typeScale: string
  readonly families: readonly string[]
  readonly familiesRaw: string
}

const DEFAULT_FRAMING_TUPLE: FramingTuple = {
  envelope: "unified",
  header: "integrated",
  footer: "integrated",
}

/**
 * Parses a space-delimited `data-ui-framing` wire tuple (`e-* h-* f-*`) into
 * its envelope, header cap, and footer cap names in any token order, falling
 * back cleanly to Clean defaults for missing or malformed segments.
 */
export function parseFramingTuple(raw: string): FramingTuple {
  let envelope = DEFAULT_FRAMING_TUPLE.envelope
  let header = DEFAULT_FRAMING_TUPLE.header
  let footer = DEFAULT_FRAMING_TUPLE.footer

  for (const token of raw.trim().split(/\s+/)) {
    if (token.startsWith("e-") && token.length > 2) {
      envelope = token.slice(2)
    } else if (token.startsWith("h-") && token.length > 2) {
      header = token.slice(2)
    } else if (token.startsWith("f-") && token.length > 2) {
      footer = token.slice(2)
    }
  }

  return { envelope, header, footer }
}

const SERVER_LIVE_THEME_SNAPSHOT: LiveDocumentTheme = {
  colorMode: "light",
  finish: cleanHtmlAttributes["data-ui-finish"],
  framing: cleanHtmlAttributes["data-ui-framing"],
  framingTuple: parseFramingTuple(cleanHtmlAttributes["data-ui-framing"]),
  shell: "auto",
  pageStyle: "open",
  controlShape: cleanHtmlAttributes["data-ui-control-shape"],
  cornerShape: cleanHtmlAttributes["data-ui-corner-shape"],
  material: cleanHtmlAttributes["data-ui-material"],
  contour: cleanHtmlAttributes["data-ui-contour"],
  bevel: cleanHtmlAttributes["data-ui-bevel"],
  fieldFill: cleanHtmlAttributes["data-ui-field-fill"],
  density: cleanHtmlAttributes["data-ui-density"],
  contrast: cleanHtmlAttributes["data-ui-contrast"],
  motion: cleanHtmlAttributes["data-ui-motion"],
  stateResponse: cleanHtmlAttributes["data-ui-state-response"],
  focus: cleanHtmlAttributes["data-ui-focus"],
  borderStyle: cleanHtmlAttributes["data-ui-border-style"],
  regionPolarity: "matched",
  tracking: cleanHtmlAttributes["data-ui-tracking"],
  typeScale: cleanHtmlAttributes["data-ui-type-scale"],
  families: [],
  familiesRaw: "",
}

interface SerializedReading {
  readonly signature: string
  readonly snapshot: LiveDocumentTheme
}

function hasDarkClass(root: Element): boolean {
  if (root.classList && typeof root.classList.contains === "function") {
    return root.classList.contains("dark")
  }
  const rawClass = root.getAttribute("class") ?? ""
  return rawClass.split(/\s+/).includes("dark")
}

function readAttrOrDefault(
  root: Element,
  name: keyof typeof cleanHtmlAttributes
): string {
  const value = root.getAttribute(name)
  return value && value.trim().length > 0
    ? value.trim()
    : cleanHtmlAttributes[name]
}

function readDocumentReading(): SerializedReading | null {
  if (typeof document === "undefined" || !document.documentElement) {
    return null
  }
  const root = document.documentElement
  const colorMode: "light" | "dark" = hasDarkClass(root) ? "dark" : "light"
  const finish = readAttrOrDefault(root, "data-ui-finish")
  const framing = readAttrOrDefault(root, "data-ui-framing")
  const shellRaw = root.getAttribute("data-ui-shell")?.trim()
  const shell = shellRaw && shellRaw.length > 0 ? shellRaw : "auto"
  const pageRaw = root.getAttribute("data-ui-page")?.trim()
  const pageStyle = pageRaw && pageRaw.length > 0 ? pageRaw : "open"
  const controlShape = readAttrOrDefault(root, "data-ui-control-shape")
  const cornerShape = readAttrOrDefault(root, "data-ui-corner-shape")
  const material = readAttrOrDefault(root, "data-ui-material")
  const contour = readAttrOrDefault(root, "data-ui-contour")
  const bevel = readAttrOrDefault(root, "data-ui-bevel")
  const fieldFill = readAttrOrDefault(root, "data-ui-field-fill")
  const density = readAttrOrDefault(root, "data-ui-density")
  const contrast = readAttrOrDefault(root, "data-ui-contrast")
  const motion = readAttrOrDefault(root, "data-ui-motion")
  const stateResponse = readAttrOrDefault(root, "data-ui-state-response")
  const focus = readAttrOrDefault(root, "data-ui-focus")
  const borderStyle = readAttrOrDefault(root, "data-ui-border-style")
  const polarityRaw = root.getAttribute("data-ui-region-polarity")?.trim()
  const regionPolarity =
    polarityRaw && polarityRaw.length > 0 ? polarityRaw : "matched"
  const tracking = readAttrOrDefault(root, "data-ui-tracking")
  const typeScale = readAttrOrDefault(root, "data-ui-type-scale")
  const familiesRaw = root.getAttribute("data-ui-families")?.trim() ?? ""

  const signature = [
    colorMode,
    finish,
    framing,
    shell,
    pageStyle,
    controlShape,
    cornerShape,
    material,
    contour,
    bevel,
    fieldFill,
    density,
    contrast,
    motion,
    stateResponse,
    focus,
    borderStyle,
    regionPolarity,
    tracking,
    typeScale,
    familiesRaw,
  ].join("|")

  const families =
    familiesRaw.length > 0 ? familiesRaw.split(/\s+/).filter(Boolean) : []

  return {
    signature,
    snapshot: {
      colorMode,
      finish,
      framing,
      framingTuple: parseFramingTuple(framing),
      shell,
      pageStyle,
      controlShape,
      cornerShape,
      material,
      contour,
      bevel,
      fieldFill,
      density,
      contrast,
      motion,
      stateResponse,
      focus,
      borderStyle,
      regionPolarity,
      tracking,
      typeScale,
      families,
      familiesRaw,
    },
  }
}

const listeners = new Set<() => void>()
let observer: MutationObserver | null = null
let cachedSnapshotSignature: string | null = null
let cachedSnapshot: LiveDocumentTheme = SERVER_LIVE_THEME_SNAPSHOT
let lastNotifiedSignature: string | null = null

function handleRootMutation() {
  const reading = readDocumentReading()
  if (!reading) return
  if (reading.signature === lastNotifiedSignature) return
  lastNotifiedSignature = reading.signature
  if (reading.signature !== cachedSnapshotSignature) {
    cachedSnapshotSignature = reading.signature
    cachedSnapshot = reading.snapshot
  }
  for (const listener of listeners) {
    listener()
  }
}

/**
 * Module-level ref-counted subscription observing `document.documentElement`
 * theme attributes. Shares one `MutationObserver` across all mounted consumers
 * and disconnects when the last listener unsubscribes.
 */
export function subscribeLiveDocumentTheme(listener: () => void): () => void {
  listeners.add(listener)
  if (
    typeof document !== "undefined" &&
    document.documentElement &&
    observer === null &&
    typeof MutationObserver !== "undefined"
  ) {
    const initial = readDocumentReading()
    if (initial) {
      lastNotifiedSignature = initial.signature
      if (initial.signature !== cachedSnapshotSignature) {
        cachedSnapshotSignature = initial.signature
        cachedSnapshot = initial.snapshot
      }
    }
    observer = new MutationObserver(handleRootMutation)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: [...OBSERVED_THEME_ATTRIBUTES],
    })
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0 && observer !== null) {
      observer.disconnect()
      observer = null
      lastNotifiedSignature = null
    }
  }
}

/**
 * Returns a referentially stable snapshot of the active document Theme
 * attributes (cached by serialized signature for `useSyncExternalStore`).
 */
export function getLiveDocumentThemeSnapshot(): LiveDocumentTheme {
  const reading = readDocumentReading()
  if (!reading) return SERVER_LIVE_THEME_SNAPSHOT
  if (reading.signature === cachedSnapshotSignature) {
    return cachedSnapshot
  }
  cachedSnapshotSignature = reading.signature
  cachedSnapshot = reading.snapshot
  return cachedSnapshot
}

function getServerLiveDocumentThemeSnapshot(): LiveDocumentTheme {
  return SERVER_LIVE_THEME_SNAPSHOT
}

/**
 * SSR-safe hook returning live `<html>` Color mode and `data-ui-*` Design Axis
 * attributes via one shared ref-counted `MutationObserver`, with zero runtime
 * imports from `themercn`.
 */
export function useLiveDocumentTheme(): LiveDocumentTheme {
  return useSyncExternalStore(
    subscribeLiveDocumentTheme,
    getLiveDocumentThemeSnapshot,
    getServerLiveDocumentThemeSnapshot
  )
}

/**
 * Toggles the mounted Themer UI through its documented `Ctrl+Shift+E` host
 * shortcut without importing `themercn` or querying Namespace 1 Themer DOM
 * attributes (ADR 0004).
 */
export function toggleMountedThemer(): boolean {
  if (typeof window === "undefined" || typeof KeyboardEvent === "undefined") {
    return false
  }
  window.dispatchEvent(
    new KeyboardEvent("keydown", {
      key: "e",
      code: "KeyE",
      ctrlKey: true,
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    })
  )
  return true
}
