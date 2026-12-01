"use client"

// The light/dark mode, read from ColorModeProvider (components/color-mode.tsx,
// which holds the ownership contract). Kept here, below the components, so
// hooks read the mode without importing a component.
// - Outside a provider, useColorMode behaves as uncontrolled: the `.dark`
//   class on <html> is the mode, and a switch toggles it.

import * as React from "react"

import type { ThemeMode } from "../types"
import { subscribeToHtmlAttribute } from "./html-attribute-observer"

interface ColorModeValue {
  mode: ThemeMode
  setMode: (mode: ThemeMode) => void
  /** True when the Host app owns light/dark via `colorMode`/`onColorModeChange`. */
  controlled?: boolean
}

export const ColorModeContext = React.createContext<ColorModeValue | null>(null)

const noopSubscribe = () => () => {}

const subscribeToRootClass = (onChange: () => void) =>
  subscribeToHtmlAttribute("class", onChange)

export function getRootClassMode(): ThemeMode {
  return document.documentElement.classList.contains("dark") ? "dark" : "light"
}

function getServerMode(): ThemeMode {
  return "light"
}

export function setRootClassMode(mode: ThemeMode) {
  document.documentElement.classList.toggle("dark", mode === "dark")
}

export function useRootClassMode(): ThemeMode {
  return React.useSyncExternalStore(
    subscribeToRootClass,
    getRootClassMode,
    getServerMode
  )
}

export function useColorMode(): ColorModeValue {
  const context = React.use(ColorModeContext)
  const rootClassMode = React.useSyncExternalStore(
    context ? noopSubscribe : subscribeToRootClass,
    context ? getServerMode : getRootClassMode,
    getServerMode
  )
  return (
    context ?? {
      mode: rootClassMode,
      setMode: setRootClassMode,
      controlled: false,
    }
  )
}
