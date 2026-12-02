"use client"

// The light/dark mode, read from ColorModeProvider (components/color-mode.tsx,
// which holds the ownership contract). Kept here, below the components, so
// hooks read the mode without importing a component.
// - Outside a provider, useColorMode behaves as uncontrolled: the `.dark`
//   class on <html> is the mode, and a switch toggles it.

import * as React from "react"

import type { ThemeMode } from "../types"
import { useHtmlAttribute } from "./html-attribute-observer"

interface ColorModeValue {
  mode: ThemeMode
  setMode: (mode: ThemeMode) => void
  /** True when the Host app owns light/dark via `colorMode`/`onColorModeChange`. */
  controlled?: boolean
}

export const ColorModeContext = React.createContext<ColorModeValue | null>(null)

const readRootClassMode = (root: HTMLElement): ThemeMode =>
  root.classList.contains("dark") ? "dark" : "light"

export function getRootClassMode(): ThemeMode {
  return readRootClassMode(document.documentElement)
}

export function setRootClassMode(mode: ThemeMode) {
  document.documentElement.classList.toggle("dark", mode === "dark")
}

export function useRootClassMode(): ThemeMode {
  return useHtmlAttribute({
    attribute: "class",
    read: readRootClassMode,
    fallback: "light",
  })
}

export function useColorMode(): ColorModeValue {
  const context = React.use(ColorModeContext)
  const rootClassMode = useHtmlAttribute<ThemeMode>({
    attribute: "class",
    read: readRootClassMode,
    fallback: "light",
    enabled: !context,
  })
  return (
    context ?? {
      mode: rootClassMode,
      setMode: setRootClassMode,
      controlled: false,
    }
  )
}
