// Pure keyboard shortcut parsing, canonicalization, matching, formatting, and
// key-event recording. Kept in utils/ (below stores/ per ADR 0003) so
// stores/persisted-state.ts, hooks/use-keyboard-shortcut.ts,
// hooks/use-themer-settings.ts, and ShortcutsResetTab share one canonical
// implementation.

import { SHORTCUTS } from "../config/constants"

type KeyModifier = "ctrl" | "alt" | "shift" | "meta"

const MODIFIER_ORDER: readonly KeyModifier[] = ["ctrl", "alt", "shift", "meta"]

const EMPTY_MODIFIERS: KeyModifier[] = []

export interface ParsedShortcut {
  key: string
  modifiers: KeyModifier[]
}

/** The parts of a KeyboardEvent the matcher reads. */
interface ShortcutKeyEvent {
  key: string
  code?: string
  ctrlKey: boolean
  altKey: boolean
  shiftKey: boolean
  metaKey: boolean
  target: EventTarget | null
}

const MODIFIER_NAMES: Readonly<Record<string, KeyModifier>> = {
  ctrl: "ctrl",
  control: "ctrl",
  alt: "alt",
  option: "alt",
  shift: "shift",
  meta: "meta",
  cmd: "meta",
  command: "meta",
}

const STANDALONE_MODIFIER_KEYS = new Set([
  "Control",
  "Shift",
  "Alt",
  "Meta",
  "AltGraph",
  "CapsLock",
  "Dead",
  "Unidentified",
])

export function detectMac(): boolean {
  return (
    typeof navigator !== "undefined" &&
    /Mac|iPhone|iPad/u.test(navigator.platform)
  )
}

/**
 * Parse a shortcut string like "ctrl+shift+t" (case-insensitive) into key and
 * modifiers. `cmd`/`command` mean meta, `control` ctrl and `option` alt.
 * Returns null when the key is missing or any modifier is unknown, so a typo
 * can never leave a bare key behind.
 */
export function parseShortcut(shortcut: string): ParsedShortcut | null {
  const parts = shortcut.toLowerCase().split("+")
  const key = parts[parts.length - 1] ?? ""
  if (!key || !key.trim()) return null

  const modifiers: KeyModifier[] = []
  for (const name of parts.slice(0, -1)) {
    const modifier = Object.hasOwn(MODIFIER_NAMES, name)
      ? MODIFIER_NAMES[name]
      : undefined
    if (!modifier) return null
    modifiers.push(modifier)
  }

  return { key, modifiers }
}

/**
 * Parse a user-configured toggle shortcut string (requires at least one
 * modifier key). Returns null for non-strings, bare keys, or invalid syntax.
 */
export function parseUserToggleShortcut(value: unknown): ParsedShortcut | null {
  if (typeof value !== "string") return null
  const parsed = parseShortcut(value)
  return parsed !== null && parsed.modifiers.length > 0 ? parsed : null
}

/**
 * Whether `value` is a valid user-configured toggle shortcut string: must
 * parse cleanly and include at least one modifier key.
 */
export function isValidToggleShortcut(value: unknown): value is string {
  return parseUserToggleShortcut(value) !== null
}

/**
 * Resolved toggle shortcut string: valid user override (requires a modifier)
 * over valid Host default over `SHORTCUTS.toggle`.
 */
export function resolveToggleShortcut(
  userChoice: unknown,
  hostDefault?: unknown
): string {
  if (isValidToggleShortcut(userChoice)) return userChoice
  if (typeof hostDefault === "string" && parseShortcut(hostDefault) !== null) {
    return hostDefault
  }
  return SHORTCUTS.toggle
}

/**
 * Canonical string for a shortcut: lower-case, modifiers in a fixed order,
 * duplicates removed. Equal shortcuts give equal strings whatever array
 * identity or modifier order the caller used.
 */
function shortcutSignature(
  key: string,
  modifiers: readonly KeyModifier[] = EMPTY_MODIFIERS
): string {
  const present = new Set(modifiers.map((m) => m.toLowerCase()))
  const ordered = MODIFIER_ORDER.filter((m) => present.has(m))
  return [...ordered, key.toLowerCase()].join("+")
}

/** Built-in non-toggle shortcut roles that a custom toggle shortcut must not collide with. */
export type BuiltInActionShortcutRole = Exclude<
  keyof typeof SHORTCUTS,
  "toggle"
>

const BUILT_IN_ACTION_ROLES: readonly BuiltInActionShortcutRole[] = [
  "undo",
  "redo",
  "inspector",
]

function canonicalMatchSignature(
  parsed: ParsedShortcut,
  isMac: boolean
): string {
  const normalizedMods = parsed.modifiers.map((mod) =>
    isMac && mod === "meta" ? "ctrl" : mod
  )
  return shortcutSignature(parsed.key, normalizedMods)
}

/**
 * Returns the built-in action role (`"undo"`, `"redo"`, or `"inspector"`)
 * that `shortcut` collides with on the current platform (accounting for macOS
 * Cmd/Ctrl equivalence), or `null` when valid and conflict-free.
 */
export function getShortcutConflictRole(
  shortcut: string,
  isMac: boolean = detectMac()
): BuiltInActionShortcutRole | null {
  const parsed = parseShortcut(shortcut)
  if (!parsed) return null
  const candidate = canonicalMatchSignature(parsed, isMac)
  for (const role of BUILT_IN_ACTION_ROLES) {
    const builtIn = parseShortcut(SHORTCUTS[role])
    if (builtIn && canonicalMatchSignature(builtIn, isMac) === candidate) {
      return role
    }
  }
  return null
}

export function isModifierOnlyKey(key: string): boolean {
  return STANDALONE_MODIFIER_KEYS.has(key)
}

/**
 * Normalize a KeyboardEvent's key to a canonical shortcut key token, falling
 * back to physical Key/Digit codes for Option+<letter> / Shift+<digit> and
 * normalizing Space to `"space"`. Shared by recording and matching.
 */
function normalizeEventKey(
  event: Pick<ShortcutKeyEvent, "key" | "code">
): string | null {
  if (event.key === " " || event.code === "Space") return "space"

  let normalizedKey = event.key.toLowerCase()
  // On macOS, Alt+letter produces a special character (e.g. Option+K -> "˚"),
  // and Shift+digit produces punctuation (e.g. Shift+1 -> "!"); fall back to
  // the physical Key/Digit code when available.
  if (
    normalizedKey.length === 1 &&
    !/^[a-z0-9]$/.test(normalizedKey) &&
    event.code
  ) {
    const keyMatch = /^Key([A-Z])$/.exec(event.code)
    const digitMatch = /^Digit([0-9])$/.exec(event.code)
    if (keyMatch?.[1]) normalizedKey = keyMatch[1].toLowerCase()
    else if (digitMatch?.[1]) normalizedKey = digitMatch[1]
  }

  if (!normalizedKey.trim() || normalizedKey === "+") return null
  return normalizedKey
}

/**
 * Convert a KeyboardEvent into a canonical toggle shortcut string (requiring
 * at least one modifier). Returns null for bare keys or non-recordable keys.
 */
export function eventToShortcutString(
  event: Pick<
    KeyboardEvent,
    "key" | "code" | "ctrlKey" | "altKey" | "shiftKey" | "metaKey"
  >
): string | null {
  if (isModifierOnlyKey(event.key)) return null

  const isMac = detectMac()
  const modifiers: KeyModifier[] = []
  if (event.ctrlKey || (isMac && event.metaKey)) {
    modifiers.push("ctrl")
  }
  if (event.altKey) modifiers.push("alt")
  if (event.shiftKey) modifiers.push("shift")
  if (event.metaKey && !isMac) modifiers.push("meta")

  if (modifiers.length === 0) return null

  const normalizedKey = normalizeEventKey(event)
  if (!normalizedKey) return null

  const signature = shortcutSignature(normalizedKey, modifiers)
  return isValidToggleShortcut(signature) ? signature : null
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== "object") return false
  const element = target as { tagName?: string; isContentEditable?: boolean }
  return (
    element.tagName === "INPUT" ||
    element.tagName === "TEXTAREA" ||
    element.isContentEditable === true
  )
}

/**
 * Whether a key event triggers the shortcut (key, required modifiers, and no
 * extra modifiers). Typing targets are rejected here too.
 */
export function matchesShortcut(
  event: ShortcutKeyEvent,
  shortcut: ParsedShortcut,
  isMac: boolean = detectMac()
): boolean {
  if (isEditableTarget(event.target)) return false
  const expectedKey = shortcut.key.toLowerCase()
  const directKey = event.key === " " ? "space" : event.key.toLowerCase()
  const normalizedKey = normalizeEventKey(event)
  if (directKey !== expectedKey && normalizedKey !== expectedKey) return false

  const ctrlRequired = shortcut.modifiers.includes("ctrl")
  const altRequired = shortcut.modifiers.includes("alt")
  const shiftRequired = shortcut.modifiers.includes("shift")
  const metaRequired = shortcut.modifiers.includes("meta")

  // On Mac, Cmd stands in for Ctrl.
  const ctrlOrMeta = isMac ? event.metaKey || event.ctrlKey : event.ctrlKey

  if (ctrlRequired && !ctrlOrMeta) return false
  if (altRequired && !event.altKey) return false
  if (shiftRequired && !event.shiftKey) return false
  if (metaRequired && !event.metaKey) return false

  // Extra modifiers that weren't required. Meta is not extra when the
  // shortcut asks for it, or on macOS when it stands in for ctrl.
  if (!ctrlRequired && event.ctrlKey) return false
  if (event.metaKey && !metaRequired && !(isMac && ctrlRequired)) {
    return false
  }
  if (!altRequired && event.altKey) return false
  if (!shiftRequired && event.shiftKey) return false

  return true
}

/**
 * Format a shortcut for display (platform-aware). On macOS "ctrl" shows as
 * ⌘, the key people press (Cmd matches "ctrl", see matchesShortcut).
 */
export function formatShortcut(shortcut: string): string {
  const isMac = detectMac()

  const symbols: Record<string, string> = {
    ctrl: isMac ? "⌘" : "Ctrl",
    alt: isMac ? "⌥" : "Alt",
    shift: isMac ? "⇧" : "Shift",
    meta: isMac ? "⌘" : "Win",
  }

  const parsed = parseShortcut(shortcut)
  if (!parsed) return shortcut
  const { key, modifiers } = parsed
  const modifierStr = modifiers
    .map((m) => symbols[m] || m)
    .join(isMac ? "" : "+")
  const keyStr =
    key === "space" ? "Space" : key.length === 1 ? key.toUpperCase() : key

  if (!modifierStr) return keyStr
  return isMac ? `${modifierStr}${keyStr}` : `${modifierStr}+${keyStr}`
}
