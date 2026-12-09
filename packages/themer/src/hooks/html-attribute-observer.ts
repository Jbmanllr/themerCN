"use client"

// Root-document observation and computed-style module (the paths ADR's Page
// load and Theme apply contracts):
// - One MutationObserver on <html> per document, shared by every reader of its
//   `class`, `style` and `dir` attributes. Built on the first subscriber,
//   disconnected after the last; a mutation batch wakes each listener of the
//   changed attributes once.
// - One cached getComputedStyle(document.documentElement) per document and
//   `(class, style, tokenRevision)` tuple, shared across all computed-style
//   subscribers so a mutation batch or managed `<style data-themer-tokens>`
//   update triggers at most one layout read. Subscribes to
//   `subscribeRootTokenUpdates` only while computed-style listeners exist.

import { useCallback, useMemo, useSyncExternalStore } from "react"
import {
  getRootTokenRevision,
  subscribeRootTokenUpdates,
} from "../utils/apply-theme"

type HtmlAttribute = "class" | "style" | "dir"

const OBSERVED_ATTRIBUTES: HtmlAttribute[] = ["class", "style", "dir"]
const NOOP_SUBSCRIBE = () => () => {}

interface SharedObserver {
  observer: MutationObserver
  listeners: Map<HtmlAttribute, Set<() => void>>
  computedListeners: Set<() => void>
  unsubscribeTokens: (() => void) | null
}

interface ComputedStyleEntry {
  classAttr: string | null
  styleAttr: string | null
  tokenRevision: number
  revision: number
  computed: CSSStyleDeclaration
}

const observers = new WeakMap<Document, SharedObserver>()
const computedStyleCaches = new WeakMap<Document, ComputedStyleEntry>()
let nextRevision = 0

function isHtmlAttribute(name: string | null): name is HtmlAttribute {
  return name === "class" || name === "style" || name === "dir"
}

function connect(doc: Document): SharedObserver {
  const listeners = new Map<HtmlAttribute, Set<() => void>>()
  const observer = new MutationObserver((records) => {
    const woken = new Set<() => void>()
    for (const record of records) {
      if (isHtmlAttribute(record.attributeName)) {
        listeners
          .get(record.attributeName)
          ?.forEach((listener) => woken.add(listener))
      }
    }
    woken.forEach((listener) => listener())
  })
  observer.observe(doc.documentElement, {
    attributes: true,
    attributeFilter: OBSERVED_ATTRIBUTES,
  })
  const shared: SharedObserver = {
    observer,
    listeners,
    computedListeners: new Set(),
    unsubscribeTokens: null,
  }
  observers.set(doc, shared)
  return shared
}

function subscribeToHtmlAttribute(
  attribute: HtmlAttribute,
  listener: () => void
): () => void {
  const doc = document
  const shared = observers.get(doc) ?? connect(doc)
  let attributeListeners = shared.listeners.get(attribute)
  if (!attributeListeners) {
    attributeListeners = new Set()
    shared.listeners.set(attribute, attributeListeners)
  }
  attributeListeners.add(listener)

  let active = true
  return () => {
    if (!active) return
    active = false
    attributeListeners.delete(listener)
    if (attributeListeners.size === 0) shared.listeners.delete(attribute)
    if (shared.listeners.size === 0 && observers.get(doc) === shared) {
      shared.unsubscribeTokens?.()
      shared.unsubscribeTokens = null
      shared.observer.disconnect()
      observers.delete(doc)
      computedStyleCaches.delete(doc)
    }
  }
}

function subscribeToRootStyle(onChange: () => void): () => void {
  const doc = document
  const unsubscribeClass = subscribeToHtmlAttribute("class", onChange)
  const unsubscribeStyle = subscribeToHtmlAttribute("style", onChange)
  const shared = observers.get(doc)
  if (shared) {
    shared.computedListeners.add(onChange)
    if (shared.unsubscribeTokens === null) {
      shared.unsubscribeTokens = subscribeRootTokenUpdates(doc, () => {
        for (const listener of [...shared.computedListeners]) {
          listener()
        }
      })
    }
  }

  let active = true
  return () => {
    if (!active) return
    active = false
    if (shared) {
      shared.computedListeners.delete(onChange)
      if (shared.computedListeners.size === 0) {
        shared.unsubscribeTokens?.()
        shared.unsubscribeTokens = null
        computedStyleCaches.delete(doc)
      }
    }
    unsubscribeClass()
    unsubscribeStyle()
  }
}

function getRootComputedStyle(doc: Document): ComputedStyleEntry {
  const html = doc.documentElement
  const classAttr = html.getAttribute("class")
  const styleAttr = html.getAttribute("style")
  const tokenRevision = getRootTokenRevision(doc)
  const cached = computedStyleCaches.get(doc)
  if (
    cached &&
    cached.classAttr === classAttr &&
    cached.styleAttr === styleAttr &&
    cached.tokenRevision === tokenRevision
  ) {
    return cached
  }
  const next: ComputedStyleEntry = {
    classAttr,
    styleAttr,
    tokenRevision,
    revision: ++nextRevision,
    computed: getComputedStyle(html),
  }
  computedStyleCaches.set(doc, next)
  return next
}

const ATTRIBUTE_SUBSCRIBERS: Record<
  HtmlAttribute,
  (onChange: () => void) => () => void
> = {
  class: (onChange) => subscribeToHtmlAttribute("class", onChange),
  style: (onChange) => subscribeToHtmlAttribute("style", onChange),
  dir: (onChange) => subscribeToHtmlAttribute("dir", onChange),
}

/**
 * Reads a value derived from `<html>`'s `attribute`, updating through the
 * shared document observer. When `enabled` is false, attaches no listener and
 * returns `fallback` without reading the DOM.
 */
export function useHtmlAttribute<T>({
  attribute,
  read,
  fallback,
  enabled = true,
}: {
  attribute: HtmlAttribute
  read: (root: HTMLElement) => T
  fallback: T
  enabled?: boolean
}): T {
  const subscribe = enabled ? ATTRIBUTE_SUBSCRIBERS[attribute] : NOOP_SUBSCRIBE
  return useSyncExternalStore(
    subscribe,
    () => (enabled ? read(document.documentElement) : fallback),
    () => fallback
  )
}

const readRootDirection = (root: HTMLElement): string | undefined =>
  root.dir || undefined

/** `<html dir>`, or undefined when the Host sets none. */
export function useHostDirection(): string | undefined {
  return useHtmlAttribute({
    attribute: "dir",
    read: readRootDirection,
    fallback: undefined,
  })
}

function createComputedStyleSnapshot<T>(
  select: (computed: CSSStyleDeclaration) => T,
  equals: (a: T, b: T) => boolean
): () => T {
  let cache: { revision: number; value: T } | null = null

  return () => {
    const entry = getRootComputedStyle(document)
    if (cache && entry.revision === cache.revision) {
      return cache.value
    }
    const next = select(entry.computed)
    const value = cache && equals(cache.value, next) ? cache.value : next
    cache = { revision: entry.revision, value }
    return value
  }
}

/**
 * Selects a value from `getComputedStyle(document.documentElement)`, sharing
 * both the single per-document observer (on `class` and `style`) and one
 * computed-style read per mutation batch across all subscribers. When `enabled`
 * is false, attaches no listeners, performs no layout reads, and returns
 * `fallback`. Pass a custom `equals` to avoid re-renders for equal derived
 * values.
 */
export function useRootComputedStyle<T>({
  select,
  fallback,
  equals = Object.is,
  enabled = true,
}: {
  select: (computed: CSSStyleDeclaration) => T
  fallback: T
  equals?: (a: T, b: T) => boolean
  enabled?: boolean
}): T {
  const getComputedSnapshot = useMemo(
    () => (enabled ? createComputedStyleSnapshot(select, equals) : null),
    [enabled, select, equals]
  )
  const getServerSnapshot = useCallback(() => fallback, [fallback])

  return useSyncExternalStore(
    enabled ? subscribeToRootStyle : NOOP_SUBSCRIBE,
    getComputedSnapshot ?? getServerSnapshot,
    getServerSnapshot
  )
}
