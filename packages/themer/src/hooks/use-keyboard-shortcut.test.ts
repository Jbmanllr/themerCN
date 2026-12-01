// The editor's provider re-renders on every theme edit and passes a fresh
// `modifiers` array and inline callbacks each time. These tests pin that the
// window listener is not re-added for that, that the latest callback still
// runs, and the matching rules (typing targets, extra modifiers, Cmd on Mac).
//
// This file runs in vitest's default node environment (no DOM), so a tiny
// hook runner stands in for React: it runs effects when their deps change
// (cleanup first) and gives useEffectEvent the latest function, like React
// does.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

type Cleanup = (() => void) | undefined
const runner = vi.hoisted(() => {
  const state = {
    slot: 0,
    effects: [] as { deps: unknown[]; cleanup: Cleanup }[],
    events: [] as { current: (...args: never[]) => unknown }[],
  }
  return state
})

vi.mock("react", () => ({
  useEffect(effect: () => Cleanup, deps: unknown[]) {
    const index = runner.slot++
    const previous = runner.effects[index]
    if (
      previous &&
      previous.deps.length === deps.length &&
      previous.deps.every((dep, i) => Object.is(dep, deps[i]))
    ) {
      return
    }
    if (typeof previous?.cleanup === "function") previous.cleanup()
    runner.effects[index] = { deps, cleanup: effect() ?? undefined }
  },
  useEffectEvent<T extends (...args: never[]) => unknown>(fn: T) {
    const index = runner.slot++
    const ref = (runner.events[index] ??= { current: fn })
    ref.current = fn
    return ((...args: Parameters<T>) => ref.current(...args)) as T
  },
}))

import { SHORTCUTS } from "../config/constants"
import {
  eventToShortcutString,
  formatShortcut,
  isValidToggleShortcut,
  matchesShortcut,
  parseShortcut,
  resolveToggleShortcut,
  shortcutSignature,
  type ShortcutKeyEvent,
} from "../utils/shortcuts"
import { useKeyboardShortcut } from "./use-keyboard-shortcut"

type Listener = (event: KeyboardEvent) => void
let listeners: Set<Listener>
let added: number

// Called outside React on purpose (the runner above plays React's part).
const callHook = useKeyboardShortcut

function render(props: Parameters<typeof useKeyboardShortcut>[0]) {
  runner.slot = 0
  callHook(props)
}

function unmount() {
  for (const effect of runner.effects) {
    if (typeof effect?.cleanup === "function") effect.cleanup()
  }
  runner.effects = []
  runner.events = []
}

function press(event: Partial<ShortcutKeyEvent>) {
  const full = {
    key: "",
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    metaKey: false,
    target: null,
    preventDefault: vi.fn(),
    ...event,
  }
  for (const listener of listeners) listener(full as unknown as KeyboardEvent)
  return full
}

beforeEach(() => {
  listeners = new Set()
  added = 0
  vi.stubGlobal("navigator", { platform: "Linux x86_64" })
  vi.stubGlobal("window", {
    addEventListener: (_type: string, listener: Listener) => {
      added++
      listeners.add(listener)
    },
    removeEventListener: (_type: string, listener: Listener) => {
      listeners.delete(listener)
    },
  })
})

afterEach(() => {
  unmount()
  vi.unstubAllGlobals()
})

describe("useKeyboardShortcut listener", () => {
  it("adds one listener across re-renders with fresh arrays and callbacks", () => {
    const calls: string[] = []
    for (let i = 0; i < 5; i++) {
      render({
        key: "t",
        modifiers: ["ctrl", "shift"],
        callback: () => calls.push(`render ${i}`),
      })
    }
    expect(added).toBe(1)
    expect(listeners.size).toBe(1)

    press({ key: "T", ctrlKey: true, shiftKey: true })
    expect(calls).toEqual(["render 4"])
  })

  it("removes the listener while disabled and re-adds it when enabled", () => {
    const callback = vi.fn()
    render({ key: "z", modifiers: ["ctrl"], callback, enabled: true })
    render({ key: "z", modifiers: ["ctrl"], callback, enabled: false })
    expect(listeners.size).toBe(0)
    press({ key: "z", ctrlKey: true })
    expect(callback).not.toHaveBeenCalled()

    render({ key: "z", modifiers: ["ctrl"], callback, enabled: true })
    expect(listeners.size).toBe(1)
    const event = press({ key: "z", ctrlKey: true })
    expect(callback).toHaveBeenCalledOnce()
    expect(event.preventDefault).toHaveBeenCalled()
  })

  it("swaps the listener when the shortcut itself changes", () => {
    const callback = vi.fn()
    render({ key: "t", modifiers: ["ctrl", "shift"], callback })
    render({ key: "k", modifiers: ["ctrl"], callback })
    expect(listeners.size).toBe(1)
    press({ key: "t", ctrlKey: true, shiftKey: true })
    expect(callback).not.toHaveBeenCalled()
    press({ key: "k", ctrlKey: true })
    expect(callback).toHaveBeenCalledOnce()
  })
})

function parsed(shortcut: string) {
  const result = parseShortcut(shortcut)
  if (!result) throw new Error(`${shortcut} did not parse`)
  return result
}

describe("shortcut parsing", () => {
  it("reads the modifier aliases", () => {
    expect(parseShortcut("cmd+k")).toEqual({ key: "k", modifiers: ["meta"] })
    expect(parseShortcut("Command+K")).toEqual({
      key: "k",
      modifiers: ["meta"],
    })
    expect(parseShortcut("control+k")).toEqual({
      key: "k",
      modifiers: ["ctrl"],
    })
    expect(parseShortcut("option+shift+k")).toEqual({
      key: "k",
      modifiers: ["alt", "shift"],
    })
  })

  it("rejects the whole shortcut for an unknown modifier or a missing key", () => {
    expect(parseShortcut("hyper+k")).toBeNull()
    expect(parseShortcut("ctrl+shfit+k")).toBeNull()
    expect(parseShortcut("ctrl+")).toBeNull()
    expect(parseShortcut("")).toBeNull()
  })
})

describe("shortcut matching", () => {
  const undo = parsed("ctrl+z")
  const redo = parsed("ctrl+shift+z")
  const base = {
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    metaKey: false,
    target: null,
  }

  it("gives equal signatures for equal shortcuts", () => {
    expect(shortcutSignature("T", ["shift", "ctrl"])).toBe(
      shortcutSignature("t", ["ctrl", "shift"])
    )
  })

  it("ignores typing targets", () => {
    for (const target of [
      { tagName: "INPUT" },
      { tagName: "TEXTAREA" },
      { tagName: "DIV", isContentEditable: true },
    ]) {
      expect(
        matchesShortcut(
          { ...base, key: "z", ctrlKey: true, target: target as never },
          undo,
          false
        )
      ).toBe(false)
    }
  })

  it("rejects extra modifiers, so redo is not undo", () => {
    const event = { ...base, key: "z", ctrlKey: true, shiftKey: true }
    expect(matchesShortcut(event, undo, false)).toBe(false)
    expect(matchesShortcut(event, redo, false)).toBe(true)
  })

  it("accepts Cmd for ctrl on macOS only", () => {
    const event = { ...base, key: "z", metaKey: true }
    expect(matchesShortcut(event, undo, true)).toBe(true)
    expect(matchesShortcut(event, undo, false)).toBe(false)
  })

  it("matches a meta shortcut on every platform", () => {
    const event = { ...base, key: "k", metaKey: true }
    expect(matchesShortcut(event, parsed("meta+k"), true)).toBe(true)
    expect(matchesShortcut(event, parsed("meta+k"), false)).toBe(true)
  })

  it("rejects an extra Meta off macOS", () => {
    const event = { ...base, key: "z", ctrlKey: true, metaKey: true }
    expect(matchesShortcut(event, undo, false)).toBe(false)
  })

  it("round-trips Option+<letter>, Shift+<digit>, and Ctrl+Space between recording and matching", () => {
    // macOS Option+K produces key "˚" with code "KeyK"
    const optionK = { ...base, key: "˚", code: "KeyK", altKey: true }
    const recordedOptionK = eventToShortcutString(optionK, true)
    expect(recordedOptionK).toBe("alt+k")
    expect(matchesShortcut(optionK, parsed(recordedOptionK!), true)).toBe(true)

    // Ctrl+Shift+1 produces key "!" with code "Digit1"
    const shiftDigit = {
      ...base,
      key: "!",
      code: "Digit1",
      ctrlKey: true,
      shiftKey: true,
    }
    const recordedShiftDigit = eventToShortcutString(shiftDigit, false)
    expect(recordedShiftDigit).toBe("ctrl+shift+1")
    expect(
      matchesShortcut(shiftDigit, parsed(recordedShiftDigit!), false)
    ).toBe(true)

    // Ctrl+Space normalizes to "ctrl+space", formats as readable "Space", and rejects raw whitespace
    const ctrlSpace = { ...base, key: " ", code: "Space", ctrlKey: true }
    const recordedSpace = eventToShortcutString(ctrlSpace, false)
    expect(recordedSpace).toBe("ctrl+space")
    expect(isValidToggleShortcut("ctrl+space")).toBe(true)
    expect(isValidToggleShortcut("ctrl+ ")).toBe(false)
    expect(parseShortcut("ctrl+ ")).toBeNull()
    expect(matchesShortcut(ctrlSpace, parsed(recordedSpace!), false)).toBe(true)
    expect(formatShortcut("ctrl+space")).toBe("Ctrl+Space")
  })
})

describe("the default toggle shortcut", () => {
  // Combinations Chrome, Safari and Edge handle before the page sees them (or
  // that open a window or tab), on macOS with Cmd standing in for ctrl and on
  // Windows or Linux with Ctrl.
  const RESERVED = [
    "ctrl+t",
    "ctrl+n",
    "ctrl+w",
    "ctrl+q",
    "ctrl+shift+t",
    "ctrl+shift+n",
    "ctrl+shift+w",
    "ctrl+shift+q",
    "ctrl+shift+tab",
    "ctrl+tab",
  ]

  it("is not browser-reserved and uses no Option or Alt", () => {
    const toggle = parsed(SHORTCUTS.toggle)
    expect(RESERVED).not.toContain(
      shortcutSignature(toggle.key, toggle.modifiers)
    )
    expect(toggle.modifiers).not.toContain("alt")
    expect(toggle.modifiers.length).toBeGreaterThan(0)
  })

  it("resolves user override over Host default over library default", () => {
    expect(resolveToggleShortcut("ctrl+k", "alt+t")).toBe("ctrl+k")
    expect(resolveToggleShortcut("k", "alt+t")).toBe("alt+t")
    expect(resolveToggleShortcut(null, "alt+t")).toBe("alt+t")
    expect(resolveToggleShortcut(null, "hyper+t")).toBe(SHORTCUTS.toggle)
    expect(resolveToggleShortcut(null, undefined)).toBe(SHORTCUTS.toggle)
  })
})
