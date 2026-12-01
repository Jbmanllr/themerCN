"use client"

// Adapted from tweakcn (Apache-2.0, github.com/jnsahaj/tweakcn @ a3b47b37); modified for themercn.
// Source: components/editor/inspector-class-item.tsx.
//
// One token class in the inspector card: swatch, segmented class name, and a
// click that focuses that colour's control. Changes from tweakcn: a real
// button (keyboard reachable), and the swatch reads the edited Theme (or the
// Host's `<html>` variable when Theme override is off) so `[data-themer-chrome]`
// neutral defaults never shadow the inspected token's colour.

import { memo, useMemo, type CSSProperties } from "react"
import { SquarePen } from "lucide-react"
import { useEditorStore } from "../../../stores/editor-store"
import { usePreferencesStore } from "../../../stores/preferences-store"
import { segmentClassName } from "./segment-classname"

function resolveSwatchColor(
  value: string | null,
  themeOverrideEnabled: boolean,
  activeThemeColor: string | undefined
): string | undefined {
  if (!value) return undefined
  if (themeOverrideEnabled && activeThemeColor) return activeThemeColor
  if (typeof document !== "undefined") {
    const hostColor = getComputedStyle(document.documentElement)
      .getPropertyValue(`--${value}`)
      .trim()
    if (hostColor) return hostColor
  }
  return `var(--${value})`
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
  // Subscribe to currentMode too so a light/dark flip while override is off
  // re-reads the Host's computed variable from <html>.
  const currentMode = useEditorStore((state) => state.themeState.currentMode)
  const activeThemeColor = useEditorStore((state) =>
    value ? state.themeState.styles[currentMode][value] : undefined
  )
  const swatchColor = resolveSwatchColor(
    value,
    themeOverrideEnabled,
    activeThemeColor
  )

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
