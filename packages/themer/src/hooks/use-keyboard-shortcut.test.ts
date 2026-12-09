// @vitest-environment happy-dom

// Verifies that useKeyboardShortcut binds Themer shortcut roles with a single
// window keydown listener, gates on shortcutsEnabled and enabled, resolves
// toggle precedence (user > Host > default) with a once-only invalid-Host
// dev warning, ignores editable targets, and enforces shortcut matching rules.
import { StrictMode, act, createElement } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { SHORTCUTS } from "../config/constants"
import { usePreferencesStore } from "../stores/preferences-store"
import {
  eventToShortcutString,
  formatShortcut,
  getShortcutConflictRole,
  isValidToggleShortcut,
  matchesShortcut,
  parseShortcut,
  resolveToggleShortcut,
} from "../utils/shortcuts"
import { useKeyboardShortcut } from "./use-keyboard-shortcut"

;(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

type HookProps = Parameters<typeof useKeyboardShortcut>[0]

function ShortcutHarness({ options }: { options: HookProps }) {
  useKeyboardShortcut(options)
  return null
}

let root: Root | null = null
let container: HTMLDivElement | null = null

async function render(options: HookProps, strict = false) {
  if (!root) {
    container = document.createElement("div")
    document.body.append(container)
    root = createRoot(container)
  }
  const element = createElement(ShortcutHarness, { options })
  await act(async () => {
    root?.render(strict ? createElement(StrictMode, null, element) : element)
  })
}

async function unmount() {
  await act(async () => {
    root?.unmount()
  })
  root = null
  container?.remove()
  container = null
}

function press(init: KeyboardEventInit, target: EventTarget = window) {
  const event = new KeyboardEvent("keydown", {
    bubbles: true,
    cancelable: true,
    ...init,
  })
  target.dispatchEvent(event)
  return event
}

beforeEach(() => {
  vi.spyOn(navigator, "platform", "get").mockReturnValue("Linux x86_64")
  usePreferencesStore.setState({
    shortcutsEnabled: true,
    toggleShortcut: null,
  })
})

afterEach(async () => {
  await unmount()
  usePreferencesStore.setState({
    shortcutsEnabled: true,
    toggleShortcut: null,
  })
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe("useKeyboardShortcut listener", () => {
  it("adds one listener across re-renders with fresh callbacks", async () => {
    const addSpy = vi.spyOn(window, "addEventListener")
    const calls: string[] = []
    for (let i = 0; i < 5; i++) {
      await render({
        role: "toggle",
        hostShortcut: "ctrl+shift+t",
        callback: () => calls.push(`render ${i}`),
      })
    }
    const keydownAdds = addSpy.mock.calls.filter(([type]) => type === "keydown")
    expect(keydownAdds).toHaveLength(1)

    press({ key: "T", ctrlKey: true, shiftKey: true })
    expect(calls).toEqual(["render 4"])
  })

  it("binds all four Themer roles to their built-in shortcuts", async () => {
    const cases: Array<{
      role: HookProps["role"]
      init: KeyboardEventInit
    }> = [
      { role: "toggle", init: { key: "e", ctrlKey: true, shiftKey: true } },
      { role: "undo", init: { key: "z", ctrlKey: true } },
      { role: "redo", init: { key: "z", ctrlKey: true, shiftKey: true } },
      { role: "inspector", init: { key: "i", ctrlKey: true } },
    ]

    for (const { role, init } of cases) {
      const callback = vi.fn()
      await render({ role, callback })
      const event = press(init)
      expect(callback).toHaveBeenCalledOnce()
      expect(event.defaultPrevented).toBe(true)
    }
  })

  it("removes the listener while disabled and re-adds it when enabled", async () => {
    const callback = vi.fn()
    await render({ role: "undo", callback, enabled: true })
    await render({ role: "undo", callback, enabled: false })
    press({ key: "z", ctrlKey: true })
    expect(callback).not.toHaveBeenCalled()

    await render({ role: "undo", callback, enabled: true })
    const event = press({ key: "z", ctrlKey: true })
    expect(callback).toHaveBeenCalledOnce()
    expect(event.defaultPrevented).toBe(true)
  })

  it("gates every role automatically on the shortcutsEnabled preference", async () => {
    const callback = vi.fn()
    await render({ role: "inspector", callback })

    await act(async () => {
      usePreferencesStore.getState().setShortcutsEnabled(false)
    })
    const blocked = press({ key: "i", ctrlKey: true })
    expect(callback).not.toHaveBeenCalled()
    expect(blocked.defaultPrevented).toBe(false)

    await act(async () => {
      usePreferencesStore.getState().setShortcutsEnabled(true)
    })
    const fired = press({ key: "i", ctrlKey: true })
    expect(callback).toHaveBeenCalledOnce()
    expect(fired.defaultPrevented).toBe(true)
  })

  it("swaps the listener when the role or active toggle shortcut changes", async () => {
    const callback = vi.fn()
    await render({ role: "undo", callback })
    await render({ role: "redo", callback })
    press({ key: "z", ctrlKey: true })
    expect(callback).not.toHaveBeenCalled()
    press({ key: "z", ctrlKey: true, shiftKey: true })
    expect(callback).toHaveBeenCalledOnce()

    callback.mockClear()
    await render({ role: "toggle", hostShortcut: "alt+t", callback })
    await render({ role: "toggle", hostShortcut: "ctrl+k", callback })
    press({ key: "t", altKey: true })
    expect(callback).not.toHaveBeenCalled()
    press({ key: "k", ctrlKey: true })
    expect(callback).toHaveBeenCalledOnce()
  })

  it("resolves toggle precedence: valid user toggleShortcut > valid Host shortcut > default", async () => {
    const callback = vi.fn()
    await render({ role: "toggle", hostShortcut: "alt+t", callback })

    // Host shortcut wins over library default.
    press({ key: "e", ctrlKey: true, shiftKey: true })
    expect(callback).not.toHaveBeenCalled()
    press({ key: "t", altKey: true })
    expect(callback).toHaveBeenCalledTimes(1)

    // Valid user override wins over Host shortcut.
    await act(async () => {
      usePreferencesStore.getState().setToggleShortcut("alt+shift+k")
    })
    press({ key: "t", altKey: true })
    expect(callback).toHaveBeenCalledTimes(1)
    press({ key: "k", altKey: true, shiftKey: true })
    expect(callback).toHaveBeenCalledTimes(2)

    // Invalid bare-key user override falls back to Host shortcut.
    await act(async () => {
      usePreferencesStore.setState({ toggleShortcut: "k" })
    })
    press({ key: "k" })
    expect(callback).toHaveBeenCalledTimes(2)
    press({ key: "t", altKey: true })
    expect(callback).toHaveBeenCalledTimes(3)

    // Clearing user override and passing no Host shortcut falls back to default.
    await act(async () => {
      usePreferencesStore.getState().setToggleShortcut(null)
    })
    await render({ role: "toggle", callback })
    press({ key: "e", ctrlKey: true, shiftKey: true })
    expect(callback).toHaveBeenCalledTimes(4)
  })

  it("warns once in development for an invalid Host shortcut, stays silent in production, and falls back to default", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    const callback = vi.fn()

    await render({ role: "toggle", hostShortcut: "hyper+unit-1", callback })
    await unmount()
    await render(
      { role: "toggle", hostShortcut: "hyper+unit-1", callback },
      true
    )

    const warnings = warn.mock.calls.filter((args) =>
      String(args[0]).includes("hyper+unit-1")
    )
    expect(warnings).toHaveLength(1)

    press({ key: "e", ctrlKey: true, shiftKey: true })
    expect(callback).toHaveBeenCalledOnce()

    // Silent in production.
    await unmount()
    warn.mockClear()
    vi.stubEnv("NODE_ENV", "production")
    await render({ role: "toggle", hostShortcut: "hyper+prod-only", callback })
    expect(warn).not.toHaveBeenCalled()
  })

  it("ignores keydown events originating from editable targets", async () => {
    const callback = vi.fn()
    await render({ role: "undo", callback })

    const input = document.createElement("input")
    const textarea = document.createElement("textarea")
    const editable = document.createElement("div")
    editable.contentEditable = "true"
    document.body.append(input, textarea, editable)

    try {
      for (const target of [input, textarea, editable]) {
        const event = press({ key: "z", ctrlKey: true }, target)
        expect(event.defaultPrevented).toBe(false)
      }
      expect(callback).not.toHaveBeenCalled()
    } finally {
      input.remove()
      textarea.remove()
      editable.remove()
    }
  })

  it("prevents a colliding toggle shortcut from also firing undo/redo on the same keydown event (F22)", async () => {
    const toggleCb = vi.fn()
    const undoCb = vi.fn()

    function DualHarness() {
      useKeyboardShortcut({
        role: "toggle",
        hostShortcut: "ctrl+z",
        callback: toggleCb,
      })
      useKeyboardShortcut({
        role: "undo",
        callback: undoCb,
        enabled: true,
      })
      return null
    }

    container = document.createElement("div")
    document.body.append(container)
    root = createRoot(container)
    await act(async () => {
      root?.render(createElement(DualHarness))
    })

    const event = press({ key: "z", ctrlKey: true })
    expect(event.defaultPrevented).toBe(true)
    expect(toggleCb).toHaveBeenCalledTimes(1)
    expect(undoCb).not.toHaveBeenCalled()
  })

  it("detects built-in shortcut role collisions including macOS Cmd/Ctrl equivalence (F22)", () => {
    expect(getShortcutConflictRole("ctrl+z", false)).toBe("undo")
    expect(getShortcutConflictRole("ctrl+shift+z", false)).toBe("redo")
    expect(getShortcutConflictRole("ctrl+i", false)).toBe("inspector")
    expect(getShortcutConflictRole("cmd+z", true)).toBe("undo")
    expect(getShortcutConflictRole("cmd+z", false)).toBeNull()
    expect(getShortcutConflictRole("ctrl+shift+e", false)).toBeNull()
    expect(getShortcutConflictRole("invalid+", false)).toBeNull()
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
    vi.spyOn(navigator, "platform", "get").mockReturnValue("MacIntel")
    const optionK = { ...base, key: "˚", code: "KeyK", altKey: true }
    const recordedOptionK = eventToShortcutString(optionK)
    expect(recordedOptionK).toBe("alt+k")
    expect(matchesShortcut(optionK, parsed(recordedOptionK!), true)).toBe(true)

    // Ctrl+Shift+1 produces key "!" with code "Digit1"
    vi.spyOn(navigator, "platform", "get").mockReturnValue("Linux x86_64")
    const shiftDigit = {
      ...base,
      key: "!",
      code: "Digit1",
      ctrlKey: true,
      shiftKey: true,
    }
    const recordedShiftDigit = eventToShortcutString(shiftDigit)
    expect(recordedShiftDigit).toBe("ctrl+shift+1")
    expect(
      matchesShortcut(shiftDigit, parsed(recordedShiftDigit!), false)
    ).toBe(true)

    // Ctrl+Space normalizes to "ctrl+space", formats as readable "Space", and rejects raw whitespace
    const ctrlSpace = { ...base, key: " ", code: "Space", ctrlKey: true }
    const recordedSpace = eventToShortcutString(ctrlSpace)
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
    expect(RESERVED).not.toContain(SHORTCUTS.toggle.toLowerCase())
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
