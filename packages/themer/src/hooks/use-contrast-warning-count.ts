"use client"

// Debounced count of failing ("Fail", < 3:1) WCAG contrast pairs for the
// active colour mode while the Themer UI is open and showContrastWarnings is
// enabled. Runs strictly inside a debounced effect — never inside a Zustand
// selector — so ADR 0002's `selector colour parses` stays 0.

import * as React from "react"
import { useEditorStore } from "../stores/editor-store"
import { usePreferencesStore } from "../stores/preferences-store"
import { useThemerUIStore } from "../stores/themer-ui-store"
import { checkThemeContrast } from "../utils/contrast-checker"
import { useColorMode } from "./use-color-mode"

const CONTRAST_WARNING_DEBOUNCE_MS = 200

export function useContrastWarningCount(): number {
  const showContrastWarnings = usePreferencesStore(
    (state) => state.showContrastWarnings
  )
  const isOpen = useThemerUIStore((state) => state.isOpen)
  const { mode } = useColorMode()
  const styles = useEditorStore((state) => state.themeState.styles[mode])
  const [count, setCount] = React.useState(0)

  const active = showContrastWarnings && isOpen

  React.useEffect(() => {
    if (!active) return undefined

    const timer = window.setTimeout(() => {
      const failing = checkThemeContrast(styles).filter(
        (result) => result.level === "Fail"
      ).length
      setCount(failing)
    }, CONTRAST_WARNING_DEBOUNCE_MS)

    return () => window.clearTimeout(timer)
  }, [active, styles])

  return active ? count : 0
}
