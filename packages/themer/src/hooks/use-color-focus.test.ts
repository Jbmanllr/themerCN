// focusColor opens the Colors panel and the token's section, and posts the
// token as the focus request the Themer layout answers, first; then waits for
// the picker to mount (a frame more for its section to open) before it
// scrolls and highlights, withdrawing the request; a newer jump cancels the
// older one, and one whose picker never mounts gives up. The registry removes
// only the element it registered, and closing the editor resets the colour
// search.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useColorFocusStore } from "../stores/color-focus-store"
import { useThemerUIStore } from "../stores/themer-ui-store"
import { usePreferencesStore } from "../stores/preferences-store"
import { focusColor, registerColorElement } from "./use-color-focus"

class FrameQueue {
  private callbacks = new Map<number, FrameRequestCallback>()
  private nextId = 1
  requestFrame = (callback: FrameRequestCallback) => {
    const id = this.nextId++
    this.callbacks.set(id, callback)
    return id
  }
  cancelFrame = (id: number) => {
    this.callbacks.delete(id)
  }
  get pending() {
    return this.callbacks.size
  }
  flush() {
    const callbacks = [...this.callbacks.values()]
    this.callbacks.clear()
    for (const callback of callbacks) callback(0)
  }
}

function fakeElement() {
  const calls: unknown[] = []
  const element = {
    scrollIntoView: (options: unknown) => calls.push(options),
    querySelector: () => null,
  } as unknown as HTMLElement
  return { element, calls }
}

describe("focusColor", () => {
  let frames: FrameQueue
  const cleanups: Array<() => void> = []

  beforeEach(() => {
    frames = new FrameQueue()
    vi.stubGlobal("requestAnimationFrame", frames.requestFrame)
    vi.stubGlobal("cancelAnimationFrame", frames.cancelFrame)
    useThemerUIStore.setState({ activePanel: "other", isOpen: true })
    usePreferencesStore.setState({ sidebarCollapsed: true, sectionStates: {} })
    useColorFocusStore.setState({
      highlightTarget: null,
      colorSearch: "",
      focusRequest: null,
    })
  })

  afterEach(() => {
    while (cleanups.length) cleanups.pop()?.()
    vi.unstubAllGlobals()
  })

  it("opens the Colors panel and the token's section, and requests the token's control, first", () => {
    cleanups.push(focusColor("sidebar-ring"))
    expect(useThemerUIStore.getState().activePanel).toBe("colors")
    expect(useColorFocusStore.getState().focusRequest).toBe("sidebar-ring")
    expect(usePreferencesStore.getState().sectionStates).toEqual({
      "colors-sidebar": true,
    })
    expect(useColorFocusStore.getState().highlightTarget).toBeNull()
  })

  it("withdraws the request once the control is highlighted, or the jump gives up", () => {
    const { element } = fakeElement()
    cleanups.push(registerColorElement("primary", element))
    cleanups.push(focusColor("primary"))
    frames.flush()
    frames.flush()
    expect(useColorFocusStore.getState().highlightTarget).toBe("primary")
    expect(useColorFocusStore.getState().focusRequest).toBeNull()

    cleanups.push(focusColor("ring"))
    for (let i = 0; i < 30; i += 1) frames.flush()
    expect(useColorFocusStore.getState().focusRequest).toBeNull()
  })

  it("leaves fullscreen preview so the picker can mount", () => {
    useThemerUIStore.setState({ fullscreenPreview: true })
    cleanups.push(focusColor("primary"))
    expect(useThemerUIStore.getState().fullscreenPreview).toBe(false)
    expect(useThemerUIStore.getState().activePanel).toBe("colors")
  })

  it("waits for the picker to mount, then scrolls and highlights a frame later", () => {
    cleanups.push(focusColor("primary"))
    frames.flush()
    expect(useColorFocusStore.getState().highlightTarget).toBeNull()

    const { element, calls } = fakeElement()
    cleanups.push(registerColorElement("primary", element))
    frames.flush()
    expect(calls).toHaveLength(0)
    frames.flush()
    expect(calls).toEqual([{ behavior: "smooth", block: "center" }])
    expect(useColorFocusStore.getState().highlightTarget).toBe("primary")
    expect(frames.pending).toBe(0)
  })

  it("clears a search that hides the token, keeps one that shows it", () => {
    useColorFocusStore.setState({ colorSearch: "chart" })
    cleanups.push(focusColor("border"))
    expect(useColorFocusStore.getState().colorSearch).toBe("")

    useColorFocusStore.setState({ colorSearch: "bord" })
    cleanups.push(focusColor("border"))
    expect(useColorFocusStore.getState().colorSearch).toBe("bord")
  })

  it("cancels the previous jump and gives up when no picker mounts", () => {
    cleanups.push(focusColor("primary"))
    cleanups.push(focusColor("ring"))
    expect(frames.pending).toBe(1)
    for (let i = 0; i < 30; i += 1) frames.flush()
    expect(frames.pending).toBe(0)
    expect(useColorFocusStore.getState().highlightTarget).toBeNull()
  })
})

describe("color registry", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("unregisters only the element it registered", () => {
    const frames = new FrameQueue()
    vi.stubGlobal("requestAnimationFrame", frames.requestFrame)
    vi.stubGlobal("cancelAnimationFrame", frames.cancelFrame)
    useColorFocusStore.setState({ highlightTarget: null })
    const first = fakeElement()
    const second = fakeElement()
    const unregisterFirst = registerColorElement("accent", first.element)
    const unregisterSecond = registerColorElement("accent", second.element)

    unregisterFirst()
    focusColor("accent")
    frames.flush()
    frames.flush()
    expect(first.calls).toHaveLength(0)
    expect(second.calls).toHaveLength(1)

    unregisterSecond()
    useColorFocusStore.setState({ highlightTarget: null })
    focusColor("accent")
    for (let i = 0; i < 30; i += 1) frames.flush()
    expect(second.calls).toHaveLength(1)
    expect(useColorFocusStore.getState().highlightTarget).toBeNull()
  })
})

describe("colour search lifetime", () => {
  it("resets the search when the editor closes", () => {
    useThemerUIStore.setState({ isOpen: true })
    useColorFocusStore.setState({ colorSearch: "chart" })
    useThemerUIStore.getState().close()
    expect(useColorFocusStore.getState().colorSearch).toBe("")
  })
})
