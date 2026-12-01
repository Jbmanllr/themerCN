// @vitest-environment happy-dom

// Verifies that useKeyboardShortcut keeps a single window keydown listener
// across re-renders with fresh arrays/callbacks, runs the latest callback,
// cleans up when disabled or changed, and enforces shortcut matching rules.
import { act, createElement } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { SHORTCUTS } from "../config/constants"
import {
  eventToShortcutString,
  formatShortcut,
  isValidToggleShortcut,
  matchesShortcut,
  parseShortcut,
  resolveToggleShortcut,
  shortcutSignature,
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

async function render(options: HookProps) {
  if (!root) {
    container = document.createElement("div")
    document.body.append(container)
    root = createRoot(container)
  }
  await act(async () => {
    root?.render(createElement(ShortcutHarness, { options }))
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

function press(init: KeyboardEventInit) {
  const event = new KeyboardEvent("keydown", { cancelable: true, ...init })
  window.dispatchEvent(event)
  return event
}

beforeEach(() => {
  vi.spyOn(navigator, "platform", "get").mockReturnValue("Linux x86_64")
})

afterEach(async () => {
  await unmount()
  vi.restoreAllMocks()
})

describe("useKeyboardShortcut listener", () => {
  it("adds one listener across re-renders with fresh arrays and callbacks", async () => {
    const addSpy = vi.spyOn(window, "addEventListener")
    const calls: string[] = []
    for (let i = 0; i < 5; i++) {
      await render({
        key: "t",
        modifiers: ["ctrl", "shift"],
        callback: () => calls.push(`render ${i}`),
      })
    }
    const keydownAdds = addSpy.mock.calls.filter(([type]) => type === "keydown")
    expect(keydownAdds).toHaveLength(1)

    press({ key: "T", ctrlKey: true, shiftKey: true })
    expect(calls).toEqual(["render 4"])
  })

  it("removes the listener while disabled and re-adds it when enabled", async () => {
    const callback = vi.fn()
    await render({ key: "z", modifiers: ["ctrl"], callback, enabled: true })
    await render({ key: "z", modifiers: ["ctrl"], callback, enabled: false })
    press({ key: "z", ctrlKey: true })
    expect(callback).not.toHaveBeenCalled()

    await render({ key: "z", modifiers: ["ctrl"], callback, enabled: true })
    const event = press({ key: "z", ctrlKey: true })
    expect(callback).toHaveBeenCalledOnce()
    expect(event.defaultPrevented).toBe(true)
  })

  it("swaps the listener when the shortcut itself changes", async () => {
    const callback = vi.fn()
    await render({ key: "t", modifiers: ["ctrl", "shift"], callback })
    await render({ key: "k", modifiers: ["ctrl"], callback })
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
