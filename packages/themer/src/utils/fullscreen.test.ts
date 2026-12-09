// @vitest-environment happy-dom

// The fullscreen preview's document logic, driven against real happy-dom
// `document`: enters native fullscreen and leaves it again, falls back to the
// CSS layout when the API is missing or refused (and Esc exits it unless an
// earlier listener took Esc), leaves Esc to the browser while natively
// fullscreen, drops the flag when the browser leaves fullscreen, ignores
// another element going fullscreen, and removes its listeners.
import { afterEach, describe, expect, it, vi } from "vitest"
import {
  enterFullscreen,
  exitFullscreen,
  subscribeFullscreen,
} from "./fullscreen"

let fullscreenEl: Element | null = null

function stubFullscreenApi({
  api = true,
  refuse = false,
}: { api?: boolean; refuse?: boolean } = {}) {
  fullscreenEl = null
  Object.defineProperty(document, "fullscreenElement", {
    configurable: true,
    get: () => fullscreenEl,
  })
  Object.defineProperty(document, "fullscreenEnabled", {
    configurable: true,
    value: api,
  })

  if (api) {
    Object.defineProperty(document.documentElement, "requestFullscreen", {
      configurable: true,
      value: async () => {
        if (refuse) throw new TypeError("Permissions check failed")
        fullscreenEl = document.documentElement
        document.dispatchEvent(new Event("fullscreenchange"))
      },
    })
    Object.defineProperty(document, "exitFullscreen", {
      configurable: true,
      value: async () => {
        fullscreenEl = null
        document.dispatchEvent(new Event("fullscreenchange"))
      },
    })
  } else {
    Object.defineProperty(document.documentElement, "requestFullscreen", {
      configurable: true,
      value: undefined,
    })
    Object.defineProperty(document, "exitFullscreen", {
      configurable: true,
      value: undefined,
    })
  }

  return {
    browserExit: () => {
      fullscreenEl = null
      document.dispatchEvent(new Event("fullscreenchange"))
    },
    setFullscreenElement: (el: Element | null) => {
      fullscreenEl = el
    },
  }
}

function createFlag() {
  let active = false
  return {
    get: () => active,
    set: (next: boolean) => {
      active = next
    },
  }
}

afterEach(() => {
  fullscreenEl = null
  vi.restoreAllMocks()
})

describe("fullscreen state machine", () => {
  it("enters native fullscreen and leaves it again", async () => {
    stubFullscreenApi()
    const flag = createFlag()
    const unsubscribe = subscribeFullscreen(flag.get, flag.set)

    await expect(enterFullscreen(flag.set)).resolves.toBe("native")
    expect(flag.get()).toBe(true)
    expect(document.fullscreenElement).toBe(document.documentElement)

    await exitFullscreen(flag.set)
    expect(flag.get()).toBe(false)
    expect(document.fullscreenElement).toBeNull()
    unsubscribe()
  })

  it("drops the flag when the browser leaves native fullscreen", async () => {
    const { browserExit } = stubFullscreenApi()
    const flag = createFlag()
    const unsubscribe = subscribeFullscreen(flag.get, flag.set)

    await enterFullscreen(flag.set)
    browserExit()
    expect(flag.get()).toBe(false)
    unsubscribe()
  })

  it("falls back to the CSS layout without the API, and Esc exits", async () => {
    stubFullscreenApi({ api: false })
    const flag = createFlag()
    const unsubscribe = subscribeFullscreen(flag.get, flag.set)

    await expect(enterFullscreen(flag.set)).resolves.toBe("fallback")
    expect(flag.get()).toBe(true)

    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", cancelable: true })
    )
    expect(flag.get()).toBe(true)
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", cancelable: true })
    )
    expect(flag.get()).toBe(false)
    unsubscribe()
  })

  // A pinned inspector card takes Esc (preventDefault) before this listener
  // runs: that one key press closes the card, not the fullscreen layout too.
  it("keeps the CSS fallback when an earlier listener already took Esc", async () => {
    stubFullscreenApi({ api: false })
    const flag = createFlag()
    const unsubscribe = subscribeFullscreen(flag.get, flag.set)

    await enterFullscreen(flag.set)
    const prevented = new KeyboardEvent("keydown", {
      key: "Escape",
      cancelable: true,
    })
    prevented.preventDefault()
    document.dispatchEvent(prevented)
    expect(flag.get()).toBe(true)

    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", cancelable: true })
    )
    expect(flag.get()).toBe(false)
    unsubscribe()
  })

  it("falls back when the browser refuses the request", async () => {
    stubFullscreenApi({ refuse: true })
    const flag = createFlag()

    await expect(enterFullscreen(flag.set)).resolves.toBe("fallback")
    expect(flag.get()).toBe(true)
    expect(document.fullscreenElement).toBeNull()
  })

  it("leaves Esc to the browser while natively fullscreen", async () => {
    stubFullscreenApi()
    const flag = createFlag()
    const unsubscribe = subscribeFullscreen(flag.get, flag.set)

    await enterFullscreen(flag.set)
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", cancelable: true })
    )
    expect(flag.get()).toBe(true)
    unsubscribe()
  })

  it("ignores another element going fullscreen", () => {
    const { setFullscreenElement } = stubFullscreenApi()
    const flag = createFlag()
    const unsubscribe = subscribeFullscreen(flag.get, flag.set)

    setFullscreenElement(document.createElement("video"))
    document.dispatchEvent(new Event("fullscreenchange"))
    expect(flag.get()).toBe(false)
    setFullscreenElement(null)
    document.dispatchEvent(new Event("fullscreenchange"))
    expect(flag.get()).toBe(false)
    unsubscribe()
  })

  it("exit without native fullscreen only clears the flag", async () => {
    stubFullscreenApi()
    const exitSpy = vi.fn(async () => {})
    Object.defineProperty(document, "exitFullscreen", {
      configurable: true,
      value: exitSpy,
    })
    const flag = createFlag()
    flag.set(true)

    await exitFullscreen(flag.set)
    expect(flag.get()).toBe(false)
    expect(exitSpy).not.toHaveBeenCalled()
  })

  it("removes its listeners on unsubscribe", () => {
    stubFullscreenApi()
    const addSpy = vi.spyOn(document, "addEventListener")
    const removeSpy = vi.spyOn(document, "removeEventListener")
    const flag = createFlag()
    const unsubscribe = subscribeFullscreen(flag.get, flag.set)
    expect(addSpy).toHaveBeenCalledTimes(2)
    unsubscribe()
    expect(removeSpy).toHaveBeenCalledTimes(2)
  })

  it("does not adopt or exit a Host-initiated fullscreen session on <html> (F23)", async () => {
    const { setFullscreenElement } = stubFullscreenApi()
    const exitSpy = vi.fn(async () => {
      setFullscreenElement(null)
    })
    Object.defineProperty(document, "exitFullscreen", {
      configurable: true,
      value: exitSpy,
    })

    const flag = createFlag()
    const unsubscribe = subscribeFullscreen(flag.get, flag.set)

    // Host puts <html> into fullscreen while Themer is subscribed.
    setFullscreenElement(document.documentElement)
    document.dispatchEvent(new Event("fullscreenchange"))
    expect(flag.get()).toBe(false)

    // Closing Themer (or calling exitFullscreen) must NOT exit Host fullscreen.
    await exitFullscreen(flag.set)
    expect(exitSpy).not.toHaveBeenCalled()
    expect(document.fullscreenElement).toBe(document.documentElement)

    // Entering preview fullscreen while Host already owns native fullscreen uses CSS fallback
    // and later exiting does not touch Host native fullscreen.
    await expect(enterFullscreen(flag.set)).resolves.toBe("fallback")
    expect(flag.get()).toBe(true)
    await exitFullscreen(flag.set)
    expect(flag.get()).toBe(false)
    expect(exitSpy).not.toHaveBeenCalled()
    unsubscribe()
  })

  it("cancels and exits native fullscreen if exitFullscreen runs while requestFullscreen is still pending", async () => {
    const { setFullscreenElement } = stubFullscreenApi()
    let resolveRequest!: () => void
    const exitSpy = vi.fn(async () => {
      setFullscreenElement(null)
    })
    Object.defineProperty(document.documentElement, "requestFullscreen", {
      configurable: true,
      value: () =>
        new Promise<void>((resolve) => {
          resolveRequest = () => {
            setFullscreenElement(document.documentElement)
            document.dispatchEvent(new Event("fullscreenchange"))
            resolve()
          }
        }),
    })
    Object.defineProperty(document, "exitFullscreen", {
      configurable: true,
      value: exitSpy,
    })

    const flag = createFlag()
    const unsubscribe = subscribeFullscreen(flag.get, flag.set)

    const entering = enterFullscreen(flag.set)
    expect(flag.get()).toBe(true)

    // Exit before requestFullscreen resolves.
    await exitFullscreen(flag.set)
    expect(flag.get()).toBe(false)

    // Now the browser fulfills the earlier request: it must not reactivate the
    // flag and must immediately release native fullscreen.
    resolveRequest()
    await expect(entering).resolves.toBe("fallback")
    expect(flag.get()).toBe(false)
    expect(exitSpy).toHaveBeenCalledTimes(1)
    expect(document.fullscreenElement).toBeNull()
    unsubscribe()
  })
})
