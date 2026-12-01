"use client"

// Adapted from tweakcn (Apache-2.0, github.com/jnsahaj/tweakcn @ a3b47b37); modified for themercn.
// Source: components/editor/inspector-class-item.tsx.
//
// One token class in the inspector card: swatch, segmented class name, and a
// click that focuses that colour's control. Changes from tweakcn: a real
// button (keyboard reachable), and the swatch reads the edited Theme (or the
// Host's `<html>` variable through the shared `<html>` observer when Theme
// override is off or the token is an unset Host extra) so `[data-themer-surface]`
// neutral defaults never shadow the inspected token's colour.

import { memo, useMemo, useSyncExternalStore, type CSSProperties } from "react"
import { SquarePen } from "lucide-react"
import { subscribeToHtmlAttribute } from "../../../hooks/html-attribute-observer"
import { useEditorStore } from "../../../stores/editor-store"
import { usePreferencesStore } from "../../../stores/preferences-store"
import { segmentClassName } from "./segment-classname"

const NOOP_SUBSCRIBE = () => () => {}
const EMPTY_SNAPSHOT = () => ""

function subscribeToRootStyle(onChange: () => void) {
  const unsubscribeClass = subscribeToHtmlAttribute("class", onChange)
  const unsubscribeStyle = subscribeToHtmlAttribute("style", onChange)
  return () => {
    unsubscribeClass()
    unsubscribeStyle()
  }
}

function createHostColorSnapshot(token: string) {
  let classValue: string | null | undefined
  let styleValue: string | null | undefined
  let cached = ""
  return () => {
    const html = document.documentElement
    const nextClass = html.getAttribute("class")
    const nextStyle = html.getAttribute("style")
    if (nextClass === classValue && nextStyle === styleValue) return cached
    classValue = nextClass
    styleValue = nextStyle
    cached = getComputedStyle(html).getPropertyValue(`--${token}`).trim()
    return cached
  }
}

/**
 * Reads `--<token>` from `<html>` only when needed (`enabled`), updating
 * automatically through the shared `<html>` observer after `ThemerProvider`
 * removes inline overrides or toggles `.dark`.
 */
function useHostRootColor(token: string | null, enabled: boolean): string {
  const getSnapshot = useMemo(
    () => (token && enabled ? createHostColorSnapshot(token) : EMPTY_SNAPSHOT),
    [token, enabled]
  )
  return useSyncExternalStore(
    token && enabled ? subscribeToRootStyle : NOOP_SUBSCRIBE,
    getSnapshot,
    EMPTY_SNAPSHOT
  )
}

export const InspectorClassItem = memo(function InspectorClassItem({
  className,
  onFocusColor,
}: {
  className: string
  onFocusColor: (colorKey: string) => void
}) {
  const segments = useMemo(() => segmentClassName(className), [className])
  const { value } = segments
  const themeOverrideEnabled = usePreferencesStore(
    (state) => state.themeOverrideEnabled
  )
  const activeThemeColor = useEditorStore((state) =>
    value
      ? state.themeState.styles[state.themeState.currentMode][value]
      : undefined
  )
  const needsHostRead =
    Boolean(value) && (!themeOverrideEnabled || !activeThemeColor)
  const hostColor = useHostRootColor(value, needsHostRead)
  const swatchColor = !value
    ? undefined
    : themeOverrideEnabled && activeThemeColor
      ? activeThemeColor
      : hostColor || `var(--${value})`

  return (
    <button
      type="button"
      className="group flex w-full cursor-pointer items-center justify-between gap-2 rounded-md p-1.5 text-start transition-colors outline-none hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-ring"
      onClick={() => {
        if (value) onFocusColor(value)
      }}
      aria-label={value ? `Edit ${value} (${className})` : className}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        <span
          aria-hidden
          style={
            swatchColor
              ? ({ "--swatch": swatchColor } as CSSProperties)
              : undefined
          }
          className="block size-4 shrink-0 rounded-md border border-foreground bg-(--swatch) ring-1 ring-border"
        />
        <span className="truncate font-mono text-xs">
          {segments.selector && (
            <span className="text-foreground/60">{segments.selector}:</span>
          )}
          {segments.prefix && (
            <span className="text-foreground">{segments.prefix}</span>
          )}
          {value && (
            <>
              <span className="text-foreground/80">-</span>
              <span className="font-bold text-foreground">{value}</span>
            </>
          )}
          {segments.opacity && (
            <span className="text-foreground/60">/{segments.opacity}</span>
          )}
        </span>
      </span>
      <SquarePen
        aria-hidden
        className="size-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
      />
    </button>
  )
})
