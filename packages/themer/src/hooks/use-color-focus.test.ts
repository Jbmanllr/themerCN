// @vitest-environment happy-dom

// focusColor opens the Colors panel and the token's section, and posts the
// token as the focus request the Themer layout answers, first; then waits for
// the picker to mount (a frame more for its section to open) before it
// scrolls and highlights, withdrawing the request; a newer jump cancels the
// older one, and one whose picker never mounts gives up. Unmounting a prior
// picker instance only unregisters itself, and closing the editor resets the
// colour search.
import { act, createElement } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useColorFocusStore } from "../stores/color-focus-store"
import { useThemerUIStore } from "../stores/themer-ui-store"
import { usePreferencesStore } from "../stores/preferences-store"
import {
  createFrameQueue,
  type FrameQueue,
} from "../utils/frame-queue.test-helper"
import { focusColor, useColorFocus } from "./use-color-focus"

;(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

function PickerProbe({ name }: { name: string }) {
  const { ref } = useColorFocus(name)
  return createElement("div", { ref, "data-probe": name })
}

async function mountPicker(name: string) {
  const container = document.createElement("div")
  document.body.append(container)
  const root: Root = createRoot(container)
  await act(async () => {
    root.render(createElement(PickerProbe, { name }))
  })
  const element = container.querySelector<HTMLDivElement>(
    `[data-probe="${name}"]`
  )!
  const calls: unknown[] = []
  element.scrollIntoView = (options?: unknown) => {
    calls.push(options)
  }
  const unmount = async () => {
    await act(async () => root.unmount())
    container.remove()
  }
  return { element, calls, unmount }
}

describe("focusColor", () => {
  let frames: FrameQueue
  const cleanups: Array<() => void | Promise<void>> = []

  beforeEach(() => {
    frames = createFrameQueue()
    useThemerUIStore.setState({ activePanel: "other", isOpen: true })
    usePreferencesStore.setState({ sidebarCollapsed: true, sectionStates: {} })
    useColorFocusStore.setState({
      highlightTarget: null,
      colorSearch: "",
      focusRequest: null,
    })
  })

  afterEach(async () => {
    while (cleanups.length) await cleanups.pop()?.()
    vi.restoreAllMocks()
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

  it("withdraws the request once the control is highlighted, or the jump gives up", async () => {
    const mounted = await mountPicker("primary")
    cleanups.push(mounted.unmount)
    cleanups.push(focusColor("primary"))
    await act(async () => {
      frames.flush()
      frames.flush()
    })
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

  it("waits for the picker to mount, then scrolls and highlights a frame later", async () => {
    cleanups.push(focusColor("primary"))
    frames.flush()
    expect(useColorFocusStore.getState().highlightTarget).toBeNull()

    const mounted = await mountPicker("primary")
    cleanups.push(mounted.unmount)
    frames.flush()
    expect(mounted.calls).toHaveLength(0)
    await act(async () => frames.flush())
    expect(mounted.calls).toEqual([{ behavior: "smooth", block: "center" }])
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

  it("unregisters only the element it registered when remounted", async () => {
    const first = await mountPicker("accent")
    const second = await mountPicker("accent")
    cleanups.push(second.unmount)

    await first.unmount()
    cleanups.push(focusColor("accent"))
    await act(async () => {
      frames.flush()
      frames.flush()
    })
    expect(first.calls).toHaveLength(0)
    expect(second.calls).toHaveLength(1)

    await second.unmount()
    useColorFocusStore.setState({ highlightTarget: null })
    cleanups.push(focusColor("accent"))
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
