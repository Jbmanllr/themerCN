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

import { useThemerUIStore } from "../stores/themer-ui-store"
import { usePreferencesStore } from "../stores/preferences-store"
import {
  createFrameQueue,
  type FrameQueue,
} from "../utils/frame-queue.test-helper"
import {
  focusColor,
  useColorFocus,
  useColorFocusRequest,
  useFamilyFocusRequest,
} from "./use-color-focus"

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
    useThemerUIStore.setState({
      ...useThemerUIStore.getInitialState(),
      activePanel: "framing",
      isOpen: true,
    })
    usePreferencesStore.setState({ sidebarCollapsed: true, sectionStates: {} })
  })

  afterEach(async () => {
    while (cleanups.length) await cleanups.pop()?.()
    vi.restoreAllMocks()
  })

  it("opens the Colors panel and the token's section, and requests the token's control, first", () => {
    cleanups.push(focusColor("sidebar-ring"))
    expect(useThemerUIStore.getState().activePanel).toBe("colors")
    expect(useThemerUIStore.getState().focusRequest).toBe("sidebar-ring")
    expect(usePreferencesStore.getState().sectionStates).toEqual({
      "colors-sidebar": true,
    })
    expect(useThemerUIStore.getState().highlightTarget).toBeNull()
  })

  it("withdraws the request once the control is highlighted, or the jump gives up", async () => {
    const mounted = await mountPicker("primary")
    cleanups.push(mounted.unmount)
    cleanups.push(focusColor("primary"))
    await act(async () => {
      frames.flush()
      frames.flush()
    })
    expect(useThemerUIStore.getState().highlightTarget).toBe("primary")
    expect(useThemerUIStore.getState().focusRequest).toBeNull()

    cleanups.push(focusColor("ring"))
    for (let i = 0; i < 30; i += 1) frames.flush()
    expect(useThemerUIStore.getState().focusRequest).toBeNull()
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
    expect(useThemerUIStore.getState().highlightTarget).toBeNull()

    const mounted = await mountPicker("primary")
    cleanups.push(mounted.unmount)
    frames.flush()
    expect(mounted.calls).toHaveLength(0)
    await act(async () => frames.flush())
    expect(mounted.calls).toEqual([{ behavior: "smooth", block: "center" }])
    expect(useThemerUIStore.getState().highlightTarget).toBe("primary")
    expect(frames.pending).toBe(0)
  })

  it("clears a search that hides the token, keeps one that shows it", () => {
    useThemerUIStore.setState({ colorSearch: "chart" })
    cleanups.push(focusColor("border"))
    expect(useThemerUIStore.getState().colorSearch).toBe("")

    useThemerUIStore.setState({ colorSearch: "bord" })
    cleanups.push(focusColor("border"))
    expect(useThemerUIStore.getState().colorSearch).toBe("bord")
  })

  it("cancels the previous jump and gives up when no picker mounts", () => {
    cleanups.push(focusColor("primary"))
    cleanups.push(focusColor("ring"))
    expect(frames.pending).toBe(1)
    for (let i = 0; i < 30; i += 1) frames.flush()
    expect(frames.pending).toBe(0)
    expect(useThemerUIStore.getState().highlightTarget).toBeNull()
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
    useThemerUIStore.setState({ highlightTarget: null })
    cleanups.push(focusColor("accent"))
    for (let i = 0; i < 30; i += 1) frames.flush()
    expect(second.calls).toHaveLength(1)
    expect(useThemerUIStore.getState().highlightTarget).toBeNull()
  })

  it("clears highlightTarget after the highlight animation timeout", async () => {
    vi.useFakeTimers()
    try {
      const mounted = await mountPicker("primary")
      cleanups.push(mounted.unmount)
      cleanups.push(focusColor("primary"))
      await act(async () => {
        frames.flush()
        frames.flush()
      })
      expect(useThemerUIStore.getState().highlightTarget).toBe("primary")

      await act(async () => {
        vi.advanceTimersByTime(1500)
      })
      expect(useThemerUIStore.getState().highlightTarget).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it("invokes useColorFocusRequest callback only when a focusRequest arrives", async () => {
    const onRequest = vi.fn()
    function RequestProbe() {
      useColorFocusRequest(onRequest)
      return null
    }
    const container = document.createElement("div")
    document.body.append(container)
    const root = createRoot(container)
    cleanups.push(async () => {
      await act(async () => root.unmount())
      container.remove()
    })

    await act(async () => root.render(createElement(RequestProbe)))
    expect(onRequest).not.toHaveBeenCalled()

    await act(async () => {
      cleanups.push(focusColor("primary"))
    })
    expect(onRequest).toHaveBeenCalledTimes(1)
  })
})

describe("colour search lifetime", () => {
  let frames: FrameQueue
  const cleanups: Array<() => void | Promise<void>> = []

  beforeEach(() => {
    frames = createFrameQueue()
    useThemerUIStore.setState(useThemerUIStore.getInitialState(), true)
    usePreferencesStore.setState(usePreferencesStore.getInitialState(), true)
  })

  const originalFullscreenElement = Object.getOwnPropertyDescriptor(
    document,
    "fullscreenElement"
  )
  const originalExitFullscreen = Object.getOwnPropertyDescriptor(
    document,
    "exitFullscreen"
  )

  afterEach(async () => {
    while (cleanups.length) await cleanups.pop()?.()
    if (originalFullscreenElement) {
      Object.defineProperty(
        document,
        "fullscreenElement",
        originalFullscreenElement
      )
    } else {
      Reflect.deleteProperty(document, "fullscreenElement")
    }
    if (originalExitFullscreen) {
      Object.defineProperty(document, "exitFullscreen", originalExitFullscreen)
    } else {
      Reflect.deleteProperty(document, "exitFullscreen")
    }
    vi.restoreAllMocks()
  })

  it("resets the search when the editor closes", () => {
    useThemerUIStore.setState({ isOpen: true })
    useThemerUIStore.setState({ colorSearch: "chart" })
    useThemerUIStore.getState().close()
    expect(useThemerUIStore.getState().colorSearch).toBe("")
  })

  it("cancels a pending focusColor rAF loop on close even if a picker mounts next frame", async () => {
    useThemerUIStore.setState({ isOpen: true })
    cleanups.push(focusColor("primary"))
    expect(frames.pending).toBe(1)

    useThemerUIStore.getState().close()
    expect(frames.pending).toBe(0)
    expect(useThemerUIStore.getState().focusRequest).toBeNull()
    expect(useThemerUIStore.getState().highlightTarget).toBeNull()

    const mounted = await mountPicker("primary")
    cleanups.push(mounted.unmount)
    await act(async () => {
      frames.flush()
      frames.flush()
    })
    expect(mounted.calls).toHaveLength(0)
    expect(useThemerUIStore.getState().highlightTarget).toBeNull()
    expect(useThemerUIStore.getState().focusRequest).toBeNull()
  })

  it("exits native fullscreen directly on close and focusColor without useFullscreenSync mounted", async () => {
    let fullscreenEl: Element | null = null
    const requestSpy = vi.fn(async () => {
      fullscreenEl = document.documentElement
    })
    const exitSpy = vi.fn(async () => {
      fullscreenEl = null
    })
    Object.defineProperty(document, "fullscreenEnabled", {
      configurable: true,
      value: true,
    })
    Object.defineProperty(document, "fullscreenElement", {
      configurable: true,
      get: () => fullscreenEl,
    })
    Object.defineProperty(document.documentElement, "requestFullscreen", {
      configurable: true,
      value: requestSpy,
    })
    Object.defineProperty(document, "exitFullscreen", {
      configurable: true,
      value: exitSpy,
    })
    cleanups.push(() => {
      fullscreenEl = null
    })

    // focusColor leaves Themer-owned native fullscreen directly
    useThemerUIStore.setState({ isOpen: true, fullscreenPreview: false })
    useThemerUIStore.getState().toggleFullscreen()
    await Promise.resolve()
    expect(useThemerUIStore.getState().fullscreenPreview).toBe(true)
    expect(document.fullscreenElement).toBe(document.documentElement)
    cleanups.push(focusColor("primary"))
    expect(useThemerUIStore.getState().fullscreenPreview).toBe(false)
    expect(exitSpy).toHaveBeenCalledTimes(1)
    expect(document.fullscreenElement).toBeNull()

    // close() leaves Themer-owned native fullscreen directly when fullscreenPreview is active
    useThemerUIStore.setState({ isOpen: true, fullscreenPreview: false })
    useThemerUIStore.getState().toggleFullscreen()
    await Promise.resolve()
    expect(document.fullscreenElement).toBe(document.documentElement)
    useThemerUIStore.getState().close()
    expect(useThemerUIStore.getState().fullscreenPreview).toBe(false)
    expect(exitSpy).toHaveBeenCalledTimes(2)
    expect(document.fullscreenElement).toBeNull()

    // close() does not exit native fullscreen owned by the Host page
    fullscreenEl = document.documentElement
    useThemerUIStore.setState({ isOpen: true, fullscreenPreview: false })
    useThemerUIStore.getState().close()
    expect(exitSpy).toHaveBeenCalledTimes(2)
    expect(document.fullscreenElement).toBe(document.documentElement)

    // close() also preserves Host-owned native fullscreen even when CSS fallback preview is active
    useThemerUIStore.setState({ isOpen: true, fullscreenPreview: false })
    useThemerUIStore.getState().toggleFullscreen()
    await Promise.resolve()
    expect(useThemerUIStore.getState().fullscreenPreview).toBe(true)
    useThemerUIStore.getState().close()
    expect(useThemerUIStore.getState().fullscreenPreview).toBe(false)
    expect(exitSpy).toHaveBeenCalledTimes(2)
    expect(document.fullscreenElement).toBe(document.documentElement)
  })

  it("atomically persists the layout and clears inspectorLayout via setThemerLayout", () => {
    useThemerUIStore.setState({ isOpen: true, inspectorLayout: "workspace" })
    useThemerUIStore.getState().setThemerLayout("overlay")
    expect(usePreferencesStore.getState().layout).toBe("overlay")
    expect(useThemerUIStore.getState().inspectorLayout).toBeNull()
  })

  it("manages Contextual Drawer, guardrailsTab, requestFamilyFocus, and resets transient fields on close()", async () => {
    const onFamilyRequest = vi.fn()
    function FamilyRequestProbe() {
      useFamilyFocusRequest(onFamilyRequest)
      return null
    }
    const container = document.createElement("div")
    document.body.append(container)
    const root = createRoot(container)
    cleanups.push(async () => {
      await act(async () => root.unmount())
      container.remove()
    })
    await act(async () => root.render(createElement(FamilyRequestProbe)))

    useThemerUIStore.setState({ isOpen: true, fullscreenPreview: true })
    await act(async () => {
      useThemerUIStore.getState().requestFamilyFocus("cards")
    })

    expect(useThemerUIStore.getState().activeFamilyDrawer).toBe("cards")
    expect(useThemerUIStore.getState().activePanel).toBe("framing")
    expect(useThemerUIStore.getState().fullscreenPreview).toBe(false)
    expect(onFamilyRequest).toHaveBeenCalledTimes(1)
    expect(onFamilyRequest).toHaveBeenCalledWith("cards")

    // requestColorFocus clears any open Family Override drawer and jumps back to Colors.
    cleanups.push(focusColor("primary"))
    expect(useThemerUIStore.getState().activeFamilyDrawer).toBeNull()
    expect(useThemerUIStore.getState().activePanel).toBe("colors")

    // openFamilyDrawer, setGuardrailsTab, toggleA11ySimulator all reset cleanly on close().
    useThemerUIStore.getState().setActivePanel("finish")
    useThemerUIStore.getState().openFamilyDrawer("overlays")
    useThemerUIStore.getState().setGuardrailsTab("physics")
    useThemerUIStore.getState().toggleA11ySimulator("forcedColors")
    useThemerUIStore.getState().openDialog("guardrails")
    useThemerUIStore.getState().close()

    const afterClose = useThemerUIStore.getState()
    expect(afterClose.isOpen).toBe(false)
    expect(afterClose.activePanel).toBe("colors")
    expect(afterClose.activeFamilyDrawer).toBeNull()
    expect(afterClose.familyBrowserOpen).toBe(false)
    expect(afterClose.guardrailsTab).toBe("contrast")
    expect(afterClose.dialog).toBeNull()
    expect(afterClose.a11ySimulators.forcedColors).toBe(false)
  })
})
