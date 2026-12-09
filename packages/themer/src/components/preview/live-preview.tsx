"use client"

// The Live tab: the host's own pages in a same-origin iframe, themed by the
// editor, with a URL bar, refresh, open-in-new-tab, Desktop/Tablet/Mobile
// widths and a resizable panel. It is the one built-in tab whose body is a
// frame (`frame: true` in ./builtin-tabs.tsx), so the inspector binds to the
// frame's document instead of an element tree. The frame carries
// `data-testid="themer-live-preview-frame"`.
//
// - Starts on the page the editor was opened from: that is the page being
//   themed, and a CMS root can be an unpublished 404.
// - The theme is written into the frame's document by startThemedDocument
//   (variables, shadow overrides, Google font links: fonts are per document),
//   one instance per frame document: a load with a new document stops the
//   old instance and starts one on the new document. Stopping it, when the
//   override switch goes off or the tab unmounts, removes everything it
//   wrote, even after the frame navigated or was detached.
// - The page inside the frame sets its own light/dark class (its Host's
//   mode library, or the head script): nothing here toggles it.
// - A cross-origin URL cannot be themed (or inspected); reading it throws or
//   yields null, which is ignored.
// - The Host must allow same-origin framing (`frame-ancestors 'self'`,
//   `X-Frame-Options: SAMEORIGIN`); a page that refuses it stays empty here.
//
// See: packages/themer/ARCHITECTURE.md (Preview System, Applying a theme) and
// packages/themer/README.md ("Content Security Policy")

import * as React from "react"
import {
  ExternalLink,
  Monitor,
  RotateCcw,
  Smartphone,
  Tablet,
} from "lucide-react"
import type { PanelImperativeHandle } from "react-resizable-panels"
import { Input } from "@workspace/ui/components/input"
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@workspace/ui/components/resizable"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"
import { isOneOf } from "../../config/settings"
import { useEditorStore } from "../../stores/editor-store"
import { usePreferencesStore } from "../../stores/preferences-store"
import { useThemerUIStore } from "../../stores/themer-ui-store"
import { DEFAULT_A11Y_SIMULATORS } from "../../types/guardrails"
import {
  hasActiveA11ySimulators,
  syncA11ySimulatorsToDocument,
} from "../../utils/a11y-simulators"
import { startThemedDocument } from "../../utils/apply-theme"
import { ActionButton } from "../ui/action-button"
import { readFrameDocument } from "./inspector"

const PREVIEW_VIEWPORT_SIZES = ["100", "60", "30"] as const
type PreviewViewportSize = (typeof PREVIEW_VIEWPORT_SIZES)[number]
const isPreviewViewportSize = isOneOf(PREVIEW_VIEWPORT_SIZES)

const LIVE_PREVIEW_VIEWPORTS = [
  { value: "100", label: "Desktop", icon: Monitor },
  { value: "60", label: "Tablet", icon: Tablet },
  { value: "30", label: "Mobile", icon: Smartphone },
] satisfies Array<{
  value: PreviewViewportSize
  label: string
  icon: React.ComponentType<{ className?: string }>
}>

function currentPagePath(): string {
  return typeof window === "undefined"
    ? "/"
    : `${window.location.pathname}${window.location.search}${window.location.hash}`
}

/** Path + query + hash of a same-origin frame's location, else null. */
function readFramePath(iframe: HTMLIFrameElement): string | null {
  const doc = readFrameDocument(iframe)
  if (!doc) return null
  const { pathname, search, hash } = doc.location
  return `${pathname}${search}${hash}`
}

/**
 * Fail-closed protocol allowlist for preview navigation and new-tab opening:
 * only relative paths or explicit `http:` / `https:` URLs are permitted,
 * blocking `javascript:`, `data:`, `blob:`, `vbscript:`, `file:`, and
 * malformed URLs.
 */
function isAllowedPreviewUrl(address: string): boolean {
  try {
    const parsed = new URL(address, window.location.href)
    return parsed.protocol === "http:" || parsed.protocol === "https:"
  } catch {
    return false
  }
}

/** The window's Navigation API, where the browser has one. */
type NavigationEvents = Pick<
  EventTarget,
  "addEventListener" | "removeEventListener"
>
function readNavigation(
  win: Window & { navigation?: NavigationEvents }
): NavigationEvents | undefined {
  // A frame has its own EventTarget constructor; an instanceof check against
  // the parent window rejects its native Navigation API.
  return win.navigation
}

/**
 * Theme the frame's document while the Theme override is on: one
 * themed-document instance per frame document, restarted when the frame
 * loads a new one. Edits reach the frame through that instance's store
 * subscription, so an edit never re-renders the preview.
 */
function useThemeInjectedIframe(
  iframeRef: React.RefObject<HTMLIFrameElement | null>
) {
  const themeOverrideEnabled = usePreferencesStore(
    (state) => state.themeOverrideEnabled
  )

  React.useEffect(() => {
    const iframe = iframeRef.current
    if (!iframe || !themeOverrideEnabled) return undefined

    // The document themed, and its <html> when started: a load that replaced
    // either is a new document to theme.
    let themed: { doc: Document; root: Element; stop: () => void } | null = null

    const stopThemed = () => {
      const current = themed
      themed = null
      current?.stop()
    }

    const themeFrameDocument = () => {
      const doc = readFrameDocument(iframe)
      if (doc && doc === themed?.doc && doc.documentElement === themed.root)
        return
      // The frame navigated: the old document is gone, drop its records.
      stopThemed()
      if (!doc) return
      // A document gone mid-navigation is skipped by startThemedDocument;
      // the next load starts again.
      const root = doc.documentElement
      themed = {
        doc,
        root,
        stop: startThemedDocument(doc, useEditorStore, {
          includePreviewMirror: false,
        }),
      }
    }

    themeFrameDocument()
    iframe.addEventListener("load", themeFrameDocument)
    // Override off or tab unmounted: remove everything from the themed doc.
    return () => {
      iframe.removeEventListener("load", themeFrameDocument)
      stopThemed()
    }
  }, [iframeRef, themeOverrideEnabled])
}

/**
 * Sync transient OS A11y simulators onto the Live iframe's `<html>` and lazy
 * `<style data-themer-sim>` without mutating `EditorStore` or adding work when
 * all 4 simulators are off.
 */
function useLiveFrameA11ySimulators(
  iframeRef: React.RefObject<HTMLIFrameElement | null>
) {
  const a11ySimulators = useThemerUIStore((state) => state.a11ySimulators)
  const syncedDocRef = React.useRef<Document | null>(null)

  React.useEffect(() => {
    const iframe = iframeRef.current
    if (!iframe) return undefined

    const active = hasActiveA11ySimulators(a11ySimulators)
    if (!active && !syncedDocRef.current) return undefined

    const syncFrame = () => {
      const doc = readFrameDocument(iframe)
      if (syncedDocRef.current && syncedDocRef.current !== doc) {
        syncA11ySimulatorsToDocument(
          syncedDocRef.current,
          DEFAULT_A11Y_SIMULATORS,
          "frame",
          true
        )
        syncedDocRef.current = null
      }
      if (!doc) return
      syncA11ySimulatorsToDocument(doc, a11ySimulators, "frame", true)
      syncedDocRef.current = active ? doc : null
    }

    syncFrame()
    if (!active) return undefined

    iframe.addEventListener("load", syncFrame)
    return () => {
      iframe.removeEventListener("load", syncFrame)
      if (syncedDocRef.current) {
        syncA11ySimulatorsToDocument(
          syncedDocRef.current,
          DEFAULT_A11Y_SIMULATORS,
          "frame",
          true
        )
        syncedDocRef.current = null
      }
    }
  }, [iframeRef, a11ySimulators])
}

export function LivePreview() {
  // Only the first address goes through React: later ones set the frame's
  // src directly (handleNavigate), so the frame is never remounted.
  const [initialSrc] = React.useState(currentPagePath)
  const [inputValue, setInputValue] = React.useState(initialSrc)
  const [viewportSize, setViewportSize] =
    React.useState<PreviewViewportSize>("100")
  const iframeRef = React.useRef<HTMLIFrameElement>(null)
  const resizablePanelRef = React.useRef<PanelImperativeHandle>(null)

  useThemeInjectedIframe(iframeRef)
  useLiveFrameA11ySimulators(iframeRef)

  // Keep the URL bar on the page the frame is showing after in-frame links.
  // A full page load fires `load` on the iframe; a client-side navigation
  // (history.pushState) only reaches the frame's own window, so its listeners
  // are bound again on every load.
  // react-doctor-disable-next-line react-doctor/effect-needs-cleanup -- the cleanup removes the load listener and calls unbindWindow, which removes the navigation or popstate/hashchange listeners bindWindow added
  React.useEffect(() => {
    const iframe = iframeRef.current
    if (!iframe) return undefined
    let boundWindow: Window | null = null
    let restoreHistory: (() => void) | null = null

    const syncLocation = () => {
      const path = readFramePath(iframe)
      if (path) setInputValue(path)
    }

    const unbindWindow = () => {
      const win = boundWindow
      const restore = restoreHistory
      boundWindow = null
      restoreHistory = null
      if (!win) return
      try {
        restore?.()
        const navigation = readNavigation(win)
        if (navigation) {
          navigation.removeEventListener("currententrychange", syncLocation)
        } else {
          win.removeEventListener("popstate", syncLocation)
          win.removeEventListener("hashchange", syncLocation)
        }
      } catch {
        // The window went away with its document: nothing left to remove.
      }
    }

    const bindWindow = () => {
      unbindWindow()
      // Cross-origin frames yield no document: there is nothing to read.
      const win = readFrameDocument(iframe)?.defaultView
      if (!win) return
      try {
        const navigation = readNavigation(win)
        if (navigation) {
          navigation.addEventListener("currententrychange", syncLocation)
        } else {
          win.addEventListener("popstate", syncLocation)
          win.addEventListener("hashchange", syncLocation)

          const { history } = win
          const hadOwnPush = Object.hasOwn(history, "pushState")
          const hadOwnReplace = Object.hasOwn(history, "replaceState")
          const originalPushState = history.pushState
          const originalReplaceState = history.replaceState
          const wrappedPushState: History["pushState"] = (...args) => {
            originalPushState.apply(history, args)
            syncLocation()
          }
          const wrappedReplaceState: History["replaceState"] = (...args) => {
            originalReplaceState.apply(history, args)
            syncLocation()
          }
          history.pushState = wrappedPushState
          history.replaceState = wrappedReplaceState
          restoreHistory = () => {
            if (history.pushState === wrappedPushState) {
              if (hadOwnPush) history.pushState = originalPushState
              else Reflect.deleteProperty(history, "pushState")
            }
            if (history.replaceState === wrappedReplaceState) {
              if (hadOwnReplace) history.replaceState = originalReplaceState
              else Reflect.deleteProperty(history, "replaceState")
            }
          }
        }
        boundWindow = win
      } catch {
        // The document went away mid-navigation; the next load binds again.
      }
    }

    const handleLoad = () => {
      bindWindow()
      syncLocation()
    }

    bindWindow()
    iframe.addEventListener("load", handleLoad)
    return () => {
      iframe.removeEventListener("load", handleLoad)
      unbindWindow()
    }
  }, [])

  const handleNavigate = React.useCallback(() => {
    const iframe = iframeRef.current
    if (!iframe) return
    const target = inputValue.trim() || "/"
    if (!isAllowedPreviewUrl(target)) return
    // Setting src navigates even when the value is unchanged, so the frame's
    // first page can be reached again after the frame moved away from it.
    iframe.src = target
  }, [inputValue])

  const handleRefresh = React.useCallback(() => {
    const iframe = iframeRef.current
    if (!iframe) return
    const doc = readFrameDocument(iframe)
    if (doc) {
      doc.location.reload()
      return
    }
    // Cross-origin: reload by resetting the source.
    const currentSrc = iframe.src
    if (!isAllowedPreviewUrl(currentSrc)) return
    iframe.src = "about:blank"
    iframe.src = currentSrc
  }, [])

  const handleKeyDown = React.useCallback(
    (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (event.key === "Enter") {
        handleNavigate()
      }
    },
    [handleNavigate]
  )

  const handleViewportChange = React.useCallback(
    (nextValue: PreviewViewportSize) => {
      resizablePanelRef.current?.resize(`${nextValue}%`)
      setViewportSize(nextValue)
    },
    []
  )

  const handleOpenPreview = React.useCallback(() => {
    const iframe = iframeRef.current
    if (!iframe) return
    // Cross-origin: the address last sent to the frame.
    const target = readFramePath(iframe) ?? iframe.src
    if (!isAllowedPreviewUrl(target)) return
    window.open(target, "_blank", "noopener,noreferrer")
  }, [])

  return (
    <div className="@container isolate flex size-full min-w-0 flex-col overflow-clip rounded-lg border bg-background">
      <div
        data-themer-surface=""
        data-ui-isolate=""
        className="h-12 w-full border-b bg-background p-2"
      >
        <div className="flex size-full items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <div aria-hidden className="hidden shrink-0 gap-1.5 sm:flex">
              <div className="size-3 rounded-full bg-destructive/50" />
              <div className="size-3 rounded-full bg-muted-foreground/40" />
              <div className="size-3 rounded-full bg-primary/50" />
            </div>

            <Input
              value={inputValue}
              onChange={(event) => setInputValue(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Enter URL..."
              aria-label="Preview URL"
              className="h-7 min-w-0 flex-1 bg-background text-xs"
            />

            <ActionButton
              label="Refresh"
              size="icon-sm"
              onClick={handleRefresh}
            >
              <RotateCcw className="size-3" />
            </ActionButton>

            <ActionButton
              label="Open in a new tab"
              size="icon-sm"
              onClick={handleOpenPreview}
            >
              <ExternalLink className="size-3" />
            </ActionButton>
          </div>

          <div className="hidden items-center justify-between lg:flex">
            <div className="rounded-lg border bg-background p-0.5">
              <ToggleGroup
                aria-label="Preview width"
                size="sm"
                className="flex gap-0.5"
                value={[viewportSize]}
                onValueChange={(values) => {
                  const [next] = values
                  if (next === undefined) {
                    // Clicking the active preset snaps the panel back in case a drag moved it.
                    resizablePanelRef.current?.resize(`${viewportSize}%`)
                    return
                  }
                  if (isPreviewViewportSize(next)) {
                    handleViewportChange(next)
                  }
                }}
              >
                {LIVE_PREVIEW_VIEWPORTS.map((preview) => {
                  const Icon = preview.icon

                  return (
                    <ToggleGroupItem
                      key={preview.value}
                      value={preview.value}
                      aria-label={preview.label}
                    >
                      <Icon className="size-4" />
                    </ToggleGroupItem>
                  )
                })}
              </ToggleGroup>
            </div>
          </div>
        </div>
      </div>

      <div className="size-full min-h-0 overflow-hidden">
        <ResizablePanelGroup
          orientation="horizontal"
          className="relative isolate z-10 size-full"
        >
          <div className="absolute inset-0 right-3 bg-muted [background-image:radial-gradient(var(--muted-foreground),transparent_1px)] [background-size:1rem_1rem] opacity-60 dark:opacity-35" />

          <ResizablePanel
            panelRef={resizablePanelRef}
            className="relative min-w-[350px] lg:aspect-auto"
            defaultSize="100%"
            minSize="30%"
          >
            {/* react-doctor-disable-next-line react-doctor/iframe-missing-sandbox -- the frame shows the host's own same-origin pages, which the editor must script to theme and inspect; a sandbox would need allow-scripts with allow-same-origin, which lets the page lift it */}
            <iframe
              ref={iframeRef}
              data-testid="themer-live-preview-frame"
              src={initialSrc}
              className="size-full border-0 bg-background"
              title="Live Site Preview"
            />
          </ResizablePanel>

          <ResizableHandle className="relative inset-x-0 mx-auto hidden w-3 border-l bg-transparent after:absolute after:top-1/2 after:h-8 after:w-[4px] after:-translate-y-1/2 after:rounded-full after:bg-border after:transition-[height] hover:after:h-12 active:after:h-12 lg:block" />
          <ResizablePanel defaultSize="0%" minSize="0%" />
        </ResizablePanelGroup>
      </div>
    </div>
  )
}
