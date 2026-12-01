"use client"

// Global keyboard shortcuts for the editor (the toggle, undo, redo; the
// preview area registers its inspector shortcut through the same hook).
// Pure parsing/matching/formatting live in utils/shortcuts.ts (ADR 0003) and
// are re-exported here for hook/component callers.

import { useEffect, useEffectEvent } from "react"
import { SHORTCUTS } from "../config/constants"
import {
  detectMac,
  formatShortcut,
  matchesShortcut,
  parseShortcut,
  shortcutSignature,
  type KeyModifier,
  type ParsedShortcut,
  type ShortcutKeyEvent,
} from "../utils/shortcuts"

export {
  formatShortcut,
  matchesShortcut,
  parseShortcut,
  shortcutSignature,
  type ParsedShortcut,
  type ShortcutKeyEvent,
}

// Hoisted constant to avoid recreation on each render
const EMPTY_MODIFIERS: KeyModifier[] = []

interface ShortcutOptions {
  /** Key to listen for (e.g., 't', 'z', 's') */
  key: string
  /** Modifiers required (e.g., ['ctrl', 'shift']) */
  modifiers?: readonly KeyModifier[]
  callback: () => void
  enabled?: boolean
}

/**
 * Hook for registering keyboard shortcuts
 */
export function useKeyboardShortcut({
  key,
  modifiers = EMPTY_MODIFIERS,
  callback,
  enabled = true,
}: ShortcutOptions): void {
  const signature = shortcutSignature(key, modifiers)

  const onShortcut = useEffectEvent((event: KeyboardEvent) => {
    event.preventDefault()
    callback()
  })

  useEffect(() => {
    // The signature only holds known modifier names, so it parses back.
    const shortcut = parseShortcut(signature)
    if (!enabled || !shortcut) return undefined

    const isMac = detectMac()
    const handleKeyDown = (event: KeyboardEvent) => {
      if (matchesShortcut(event, shortcut, isMac)) onShortcut(event)
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [signature, enabled])
}

/**
 * Key and modifiers of every shortcut in SHORTCUTS (config/constants.ts),
 * the single definition. The provider registers `undo` and `redo` from here
 * and the preview registers `inspector`; the toggle the provider binds is
 * the user's `toggleShortcut` over `ThemerConfig.shortcut`, whose default is
 * `toggle`.
 */
export const themerShortcuts = parseDefinitions(SHORTCUTS)

function parseDefinitions<T extends Record<string, string>>(
  definitions: T
): { readonly [Name in keyof T]: ParsedShortcut } {
  const parsed = {} as { [Name in keyof T]: ParsedShortcut }
  for (const [name, definition] of Object.entries(definitions)) {
    const shortcut = parseShortcut(definition)
    if (!shortcut) throw new Error(`Invalid shortcut definition: ${name}`)
    parsed[name as keyof T] = shortcut
  }
  return parsed
}
