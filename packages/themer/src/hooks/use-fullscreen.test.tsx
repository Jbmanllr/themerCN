// @vitest-environment happy-dom

// useFullscreenSync syncs browser fullscreen events (`fullscreenchange` /
// `Escape`) with `useThemerUIStore.fullscreenPreview` and dispatches a window
// `resize` on the next animation frame after each transition without forcing
// its caller to re-render.
import { act, createElement } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useThemerUIStore } from "../stores/themer-ui-store"
import { enterFullscreen } from "../utils/fullscreen"
import {
  createFrameQueue,
  type FrameQueue,
} from "../utils/frame-queue.test-helper"
import { useFullscreenSync } from "./use-fullscreen"

;(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

describe("useFullscreenSync", () => {
  let frames: FrameQueue
  let container: HTMLDivElement | null = null
  let root: Root | null = null

  beforeEach(() => {
    frames = createFrameQueue()
    useThemerUIStore.setState(useThemerUIStore.getInitialState(), true)
  })

  const originalFullscreenElement = Object.getOwnPropertyDescriptor(
    document,
    "fullscreenElement"
  )

  afterEach(async () => {
    if (root) {
      await act(async () => root?.unmount())
      root = null
    }
    container?.remove()
    container = null
    if (originalFullscreenElement) {
      Object.defineProperty(
        document,
        "fullscreenElement",
        originalFullscreenElement
      )
    } else {
      Reflect.deleteProperty(document, "fullscreenElement")
    }
    vi.restoreAllMocks()
  })

  it("dispatches a post-transition resize without re-rendering its host and skips mount", async () => {
    let renders = 0
    const resizes = vi.fn()
    window.addEventListener("resize", resizes)

    function Host({ enabled }: { enabled: boolean }) {
      renders += 1
      useFullscreenSync(enabled)
      return null
    }

    container = document.createElement("div")
    document.body.append(container)
    root = createRoot(container)
    await act(async () => {
      root?.render(createElement(Host, { enabled: true }))
    })

    expect(renders).toBe(1)
    expect(frames.pending).toBe(0)
    expect(resizes).not.toHaveBeenCalled()

    // Entering and exiting fullscreenPreview each schedule one resize frame
    // without re-rendering Host.
    useThemerUIStore.setState({ fullscreenPreview: true })
    expect(renders).toBe(1)
    expect(frames.pending).toBe(1)
    frames.flush()
    expect(resizes).toHaveBeenCalledTimes(1)

    useThemerUIStore.setState({ fullscreenPreview: false })
    expect(renders).toBe(1)
    expect(frames.pending).toBe(1)
    frames.flush()
    expect(resizes).toHaveBeenCalledTimes(2)

    // Cancels a pending resize frame when disabled.
    useThemerUIStore.setState({ fullscreenPreview: true })
    expect(frames.pending).toBe(1)
    await act(async () => {
      root?.render(createElement(Host, { enabled: false }))
    })
    expect(frames.pending).toBe(0)
    frames.flush()
    expect(resizes).toHaveBeenCalledTimes(2)

    window.removeEventListener("resize", resizes)
  })

  it("drops fullscreenPreview on Escape in CSS fallback while enabled", async () => {
    Object.defineProperty(document, "fullscreenElement", {
      configurable: true,
      get: () => null,
    })

    function Host() {
      useFullscreenSync(true)
      return null
    }

    container = document.createElement("div")
    document.body.append(container)
    root = createRoot(container)
    await act(async () => {
      root?.render(createElement(Host))
    })

    useThemerUIStore.setState({ fullscreenPreview: true })
    frames.flush()

    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", cancelable: true })
    )
    expect(useThemerUIStore.getState().fullscreenPreview).toBe(false)
    expect(frames.pending).toBe(1)
  })

  it("exits Themer-owned native fullscreen on unmount without touching Host-owned fullscreen (F23)", async () => {
    let fsElement: Element | null = null
    Object.defineProperty(document, "fullscreenElement", {
      configurable: true,
      get: () => fsElement,
    })
    Object.defineProperty(document, "fullscreenEnabled", {
      configurable: true,
      value: true,
    })
    Object.defineProperty(document.documentElement, "requestFullscreen", {
      configurable: true,
      value: async () => {
        fsElement = document.documentElement
        document.dispatchEvent(new Event("fullscreenchange"))
      },
    })
    const exitSpy = vi.fn(async () => {
      fsElement = null
      document.dispatchEvent(new Event("fullscreenchange"))
    })
    Object.defineProperty(document, "exitFullscreen", {
      configurable: true,
      value: exitSpy,
    })

    function Host() {
      useFullscreenSync(true)
      return null
    }

    container = document.createElement("div")
    document.body.append(container)
    root = createRoot(container)
    await act(async () => {
      root?.render(createElement(Host))
    })

    await enterFullscreen((active) =>
      useThemerUIStore.setState({ fullscreenPreview: active })
    )
    expect(fsElement).toBe(document.documentElement)

    // Unmounting while Themer owns native fullscreen must release it.
    await act(async () => root?.unmount())
    root = null
    expect(exitSpy).toHaveBeenCalledTimes(1)
    expect(fsElement).toBeNull()
  })
})
