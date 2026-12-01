"use client"

// Count of failing ("Fail", < 3:1) WCAG contrast pairs for the active colour
// mode while the Themer UI is open and showContrastWarnings is enabled.
// Computes immediately on mount/activation/mode change (so overflow menus and
// re-enabling showContrastWarnings never show a stale count or a 200 ms blank
// flash) and debounces subsequent editor style edits via an imperative store
// subscription inside useSyncExternalStore — never inside a Zustand selector —
// so ADR 0002's `selector colour parses` stays 0 and consumers do not
// subscribe to `styles[mode]` during render.

import * as React from "react"
import { useEditorStore } from "../stores/editor-store"
import { usePreferencesStore } from "../stores/preferences-store"
import { useThemerUIStore } from "../stores/themer-ui-store"
import type { ThemeModeStyles } from "../types"
import { checkThemeContrast } from "../utils/contrast-checker"
import { useColorMode } from "./use-color-mode"

const CONTRAST_WARNING_DEBOUNCE_MS = 200

function countFailingPairs(styles: ThemeModeStyles): number {
  return checkThemeContrast(styles).filter((result) => result.level === "Fail")
    .length
}

const getServerSnapshot = () => 0

export function useContrastWarningCount(): number {
  const showContrastWarnings = usePreferencesStore(
    (state) => state.showContrastWarnings
  )
  const isOpen = useThemerUIStore((state) => state.isOpen)
  const { mode } = useColorMode()
  const active = showContrastWarnings && isOpen

  const snapshotRef = React.useRef<{ key: string | null; count: number }>({
    key: null,
    count: 0,
  })

  const activeKey = active ? `${mode}:active` : null

  const subscribe = React.useCallback(
    (onStoreChange: () => void) => {
      if (!activeKey) {
        snapshotRef.current = { key: null, count: 0 }
        return () => {}
      }

      let lastStyles = useEditorStore.getState().themeState.styles[mode]
      const initialCount = countFailingPairs(lastStyles)
      if (
        snapshotRef.current.key !== activeKey ||
        snapshotRef.current.count !== initialCount
      ) {
        snapshotRef.current = { key: activeKey, count: initialCount }
        onStoreChange()
      }

      let timer: number | undefined
      const unsubscribe = useEditorStore.subscribe((state) => {
        const nextStyles = state.themeState.styles[mode]
        if (nextStyles === lastStyles) return
        lastStyles = nextStyles

        if (timer !== undefined) window.clearTimeout(timer)
        timer = window.setTimeout(() => {
          timer = undefined
          const nextCount = countFailingPairs(lastStyles)
          if (snapshotRef.current.count !== nextCount) {
            snapshotRef.current = { key: activeKey, count: nextCount }
            onStoreChange()
          }
        }, CONTRAST_WARNING_DEBOUNCE_MS)
      })

      return () => {
        unsubscribe()
        if (timer !== undefined) window.clearTimeout(timer)
      }
    },
    [activeKey, mode]
  )

  const getSnapshot = React.useCallback(
    () =>
      activeKey && snapshotRef.current.key === activeKey
        ? snapshotRef.current.count
        : 0,
    [activeKey]
  )

  return React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
