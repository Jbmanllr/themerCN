"use client"

// Role-driven global keyboard shortcuts for the Themer (`toggle`, `undo`,
// `redo`, `inspector`): owns the `shortcutsEnabled` preference gate, the
// toggle precedence (user `toggleShortcut` > Host `shortcut` > default),
// the once-only development warning for an invalid Host `shortcut`, and the
// single `keydown` listener per binding. Pure parsing, matching, formatting,
// and recording live in utils/shortcuts.ts.

import { useEffect, useEffectEvent, useMemo } from "react"
import { SHORTCUTS } from "../config/constants"
import { usePreferencesStore } from "../stores/preferences-store"
import { isProduction } from "../utils/is-production"
import {
  detectMac,
  matchesShortcut,
  parseShortcut,
  parseUserToggleShortcut,
  type ParsedShortcut,
} from "../utils/shortcuts"

type ThemerShortcutRole = keyof typeof SHORTCUTS

type KeyboardShortcutOptions =
  | {
      role: "toggle"
      callback: () => void
      hostShortcut?: string
      enabled?: boolean
    }
  | {
      role: Exclude<ThemerShortcutRole, "toggle">
      callback: () => void
      enabled?: boolean
    }

/**
 * Pre-parsed definitions of every built-in shortcut in SHORTCUTS
 * (config/constants.ts). Private to this module so callers bind by role
 * without unpacking key/modifiers or re-normalizing on render.
 */
const themerShortcuts = parseDefinitions(SHORTCUTS)

/**
 * Invalid Host shortcuts already warned about, so StrictMode's second mount
 * (or a remount) does not repeat the warning.
 */
const warnedShortcuts = new Set<string>()

export function useKeyboardShortcut(options: KeyboardShortcutOptions): void {
  const { role, callback, enabled = true } = options
  const isToggle = role === "toggle"
  const hostShortcut =
    options.role === "toggle" ? options.hostShortcut : undefined

  const shortcutsEnabled = usePreferencesStore(
    (state) => state.shortcutsEnabled
  )
  const userToggleShortcut = usePreferencesStore((state) =>
    isToggle ? state.toggleShortcut : null
  )

  const parsedHostShortcut = useMemo(
    () => (hostShortcut === undefined ? null : parseShortcut(hostShortcut)),
    [hostShortcut]
  )
  const parsedUserToggle = useMemo(
    () => (isToggle ? parseUserToggleShortcut(userToggleShortcut) : null),
    [isToggle, userToggleShortcut]
  )

  const invalidHostShortcut =
    hostShortcut !== undefined && parsedHostShortcut === null
      ? hostShortcut
      : null

  useEffect(() => {
    if (invalidHostShortcut === null || isProduction()) return
    if (warnedShortcuts.has(invalidHostShortcut)) return
    warnedShortcuts.add(invalidHostShortcut)
    console.warn(
      `[themercn] shortcut "${invalidHostShortcut}" is not a valid shortcut ` +
        `(modifiers: ctrl/control, alt/option, shift, meta/cmd/command). ` +
        `Using the default "${SHORTCUTS.toggle}".`
    )
  }, [invalidHostShortcut])

  const shortcut: ParsedShortcut = isToggle
    ? (parsedUserToggle ?? parsedHostShortcut ?? themerShortcuts.toggle)
    : themerShortcuts[role]
  const active = shortcutsEnabled && enabled

  const onShortcut = useEffectEvent((event: KeyboardEvent) => {
    event.preventDefault()
    event.stopImmediatePropagation()
    callback()
  })

  useEffect(() => {
    if (!active) return undefined

    const isMac = detectMac()
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return
      if (matchesShortcut(event, shortcut, isMac)) onShortcut(event)
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [shortcut, active])
}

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
