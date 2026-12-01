"use client"

// Global keyboard shortcuts for the editor (the toggle, undo, redo; the
// preview area registers its inspector shortcut through the same hook).
// Pure parsing, matching, formatting, and resolution live in utils/shortcuts.ts.

import { useEffect, useEffectEvent } from "react"
import { SHORTCUTS } from "../config/constants"
import {
  detectMac,
  matchesShortcut,
  parseShortcut,
  type KeyModifier,
  type ParsedShortcut,
} from "../utils/shortcuts"

const EMPTY_MODIFIERS: KeyModifier[] = []

interface ShortcutOptions {
  key: string
  modifiers?: readonly KeyModifier[]
  callback: () => void
  enabled?: boolean
}

export function useKeyboardShortcut({
  key,
  modifiers = EMPTY_MODIFIERS,
  callback,
  enabled = true,
}: ShortcutOptions): void {
  const normalizedKey = key.trim().toLowerCase()
  const ctrl = modifiers.includes("ctrl")
  const alt = modifiers.includes("alt")
  const shift = modifiers.includes("shift")
  const meta = modifiers.includes("meta")

  const onShortcut = useEffectEvent((event: KeyboardEvent) => {
    event.preventDefault()
    callback()
  })

  useEffect(() => {
    if (!enabled || !normalizedKey) return undefined
    const orderedModifiers: KeyModifier[] = []
    if (ctrl) orderedModifiers.push("ctrl")
    if (alt) orderedModifiers.push("alt")
    if (shift) orderedModifiers.push("shift")
    if (meta) orderedModifiers.push("meta")
    const shortcut: ParsedShortcut = {
      key: normalizedKey,
      modifiers: orderedModifiers,
    }

    const isMac = detectMac()
    const handleKeyDown = (event: KeyboardEvent) => {
      if (matchesShortcut(event, shortcut, isMac)) onShortcut(event)
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [normalizedKey, ctrl, alt, shift, meta, enabled])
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
