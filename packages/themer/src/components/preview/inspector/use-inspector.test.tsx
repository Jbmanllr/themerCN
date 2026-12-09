// @vitest-environment happy-dom
// @vitest-environment-options { "settings": { "enableIframePageLoading": true, "handleDisabledFileLoadingAsSuccess": true } }

// The inspector binds to the preview and must give everything back when it
// turns off or unmounts. Its Esc handling shares the key with the editor's
// fallback fullscreen: an Esc that closes a pinned card must not also leave
// fullscreen, while a card that is only hovered does not claim the key.
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useEditorStore } from "../../../stores/editor-store"
import { subscribeFullscreen } from "../../../utils/fullscreen"
import { InspectorOverlay } from "./inspector-overlay"
import {
  INSPECTOR_CARD_ATTRIBUTE,
  useInspector,
  type InspectorState,
} from "./use-inspector"

;(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | null = null
let host: HTMLDivElement
let target: HTMLButtonElement

type Exposed = { state: InspectorState | null }

async function mount(
  onPick: (className: string) => void = () => {},
  { surface = host, ignore }: { surface?: HTMLElement; ignore?: string } = {}
) {
  const exposed: Exposed = { state: null }
  const hostRef = { current: surface }
  const containerRef = { current: surface }
  function Harness({ enabled }: { enabled: boolean }) {
    exposed.state = useInspector({
      enabled,
      frame: false,
      bindingKey: "cards",
      hostRef,
      containerRef,
      ignore,
      onPick,
    }).state
    return null
  }
  root = createRoot(document.createElement("div"))
  const render = (enabled: boolean) =>
    act(async () => root?.render(<Harness enabled={enabled} />))
  await render(true)
  return { exposed, render }
}

function key(name: string) {
  const event = new KeyboardEvent("keydown", {
    key: name,
    bubbles: true,
    cancelable: true,
  })
  act(() => {
    target.dispatchEvent(event)
  })
  return event
}

const moveOnto = (element: Element) =>
  act(() => {
    element.dispatchEvent(new MouseEvent("mousemove", { bubbles: true }))
  })

const hover = () => moveOnto(target)

/** Hovers `element` and waits one frame, so a measure it scheduled has run. */
async function showCardFor(element: Element) {
  moveOnto(element)
  await act(
    () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
  )
}

const outside: Element[] = []

/** An element of the editor outside the inspected surface. */
function editorElement(attributes: Record<string, string> = {}) {
  const element = document.createElement("div")
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, value)
  }
  document.body.append(element)
  outside.push(element)
  return element
}

const click = () => {
  const event = new MouseEvent("click", { bubbles: true, cancelable: true })
  act(() => {
    target.dispatchEvent(event)
  })
  return event
}

beforeEach(() => {
  host = document.createElement("div")
  target = document.createElement("button")
  target.className = "bg-primary text-primary-foreground"
  host.append(target)
  document.body.append(host)
})

afterEach(async () => {
  await act(async () => root?.unmount())
  root = null
  host.remove()
  for (const element of outside.splice(0)) element.remove()
})

describe("useInspector", () => {
  it("pins a clicked element, picks its first token class and swallows the click", async () => {
    const onPick = vi.fn()
    const { exposed } = await mount(onPick)
    const pageHandler = vi.fn()
    target.addEventListener("click", pageHandler)

    const event = click()

    expect(event.defaultPrevented).toBe(true)
    expect(pageHandler).not.toHaveBeenCalled()
    expect(onPick).toHaveBeenCalledWith("bg-primary")
    expect(exposed.state).toMatchObject({
      pinned: true,
      classes: ["bg-primary", "text-primary-foreground"],
      family: null,
      slot: null,
    })
  })

  it("resolves Component Family from data-slot without calling closest('[data-slot]') and samples telemetry on pick only", async () => {
    target.setAttribute("data-slot", "button")
    target.style.borderRadius = "10px"
    const closestSpy = vi.spyOn(target, "closest")
    const computedSpy = vi.spyOn(window, "getComputedStyle")
    const { exposed } = await mount()

    await showCardFor(target)

    expect(exposed.state).toMatchObject({
      classes: ["bg-primary", "text-primary-foreground"],
      family: "buttons",
      component: "button",
      slot: "button",
      sampled: null,
    })
    expect(closestSpy).not.toHaveBeenCalledWith("[data-slot]")
    expect(computedSpy).not.toHaveBeenCalled()

    // Picking samples rendered border-radius once and attaches telemetry.
    click()
    expect(computedSpy).toHaveBeenCalledTimes(1)
    expect(exposed.state?.sampled).toEqual({
      slot: "button",
      property: "border-radius",
      renderedValue: "10px",
    })
  })

  it("resolves Local Primitive data-frame='section' on hover and pick without colour classes", async () => {
    const section = document.createElement("section")
    section.setAttribute("data-frame", "section")
    section.style.borderRadius = "16px"
    const child = document.createElement("p")
    child.textContent = "Usage"
    section.append(child)
    host.append(section)

    const { exposed } = await mount()
    await showCardFor(child)
    expect(exposed.state).toMatchObject({
      family: "cards",
      component: "section",
      slot: "section",
      sampled: null,
    })

    act(() => {
      child.dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true })
      )
    })
    expect(exposed.state).toMatchObject({
      pinned: true,
      family: "cards",
      component: "section",
      slot: "section",
      sampled: {
        slot: "section",
        property: "border-radius",
        renderedValue: "16px",
      },
    })
  })

  it("takes Esc on a pinned card, so one press does not also leave fullscreen", async () => {
    const { exposed } = await mount()
    click()
    expect(exposed.state?.pinned).toBe(true)

    const escape = key("Escape")

    expect(escape.defaultPrevented).toBe(true)
    expect(exposed.state).toMatchObject({ pinned: false, rect: null })
  })

  it("leaves Esc to the editor when the card is only hovered", async () => {
    const { exposed } = await mount()
    hover()
    expect(exposed.state?.pinned).toBe(false)

    const escape = key("Escape")

    expect(escape.defaultPrevented).toBe(false)
    expect(exposed.state?.rect).toBeNull()
  })

  it("leaves a key that is not Esc, and Esc with no card, alone", async () => {
    const { exposed } = await mount()
    click()
    expect(key("Enter").defaultPrevented).toBe(false)
    expect(exposed.state?.pinned).toBe(true)

    key("Escape")
    expect(key("Escape").defaultPrevented).toBe(false)
  })

  it("lets the fallback fullscreen survive the Esc that closes a pinned card", async () => {
    let fullscreen = true
    const unsubscribe = subscribeFullscreen(
      () => fullscreen,
      (next) => {
        fullscreen = next
      }
    )
    try {
      await mount()
      click()

      key("Escape")
      expect(fullscreen).toBe(true)

      key("Escape")
      expect(fullscreen).toBe(false)
    } finally {
      unsubscribe()
    }
  })

  // A click measures at once while the hover's frame is still scheduled; that
  // frame fired after the cleanup and showed the card again on a switched-off
  // inspector.
  it("gives every listener back when it turns off, and the card stays gone", async () => {
    const onPick = vi.fn()
    const { exposed, render } = await mount(onPick)
    click()
    await render(false)
    await act(async () => {
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      )
    })
    expect(exposed.state).toMatchObject({ pinned: false, rect: null })

    const pageHandler = vi.fn()
    target.addEventListener("click", pageHandler)
    const event = click()
    expect(event.defaultPrevented).toBe(false)
    expect(pageHandler).toHaveBeenCalledOnce()
    expect(onPick).toHaveBeenCalledOnce()
    expect(key("Escape").defaultPrevented).toBe(false)
  })

  it("gives every listener back on unmount, and cancels its pending frame", async () => {
    const cancelFrame = vi.spyOn(window, "cancelAnimationFrame")
    await mount()
    hover()

    await act(async () => root?.unmount())
    root = null
    expect(cancelFrame).toHaveBeenCalled()

    const event = click()
    expect(event.defaultPrevented).toBe(false)
    expect(key("Escape").defaultPrevented).toBe(false)
  })
  it("hides a hovered card on a move into the editor outside the surface", async () => {
    const { exposed } = await mount()
    await showCardFor(target)
    expect(exposed.state?.rect).not.toBeNull()

    moveOnto(editorElement())

    expect(exposed.state).toMatchObject({ rect: null, classes: [] })
  })

  it("keeps a hovered card on a move onto the card", async () => {
    const { exposed } = await mount()
    await showCardFor(target)

    moveOnto(editorElement({ [INSPECTOR_CARD_ATTRIBUTE]: "" }))

    expect(exposed.state?.rect).not.toBeNull()
    expect(exposed.state?.classes).toEqual([
      "bg-primary",
      "text-primary-foreground",
    ])
  })

  it("keeps a pinned card on any move outside the surface", async () => {
    const { exposed } = await mount()
    click()

    moveOnto(editorElement())

    expect(exposed.state).toMatchObject({
      pinned: true,
      classes: ["bg-primary", "text-primary-foreground"],
    })
    expect(exposed.state?.rect).not.toBeNull()
  })

  describe("on the document root, with the Themer's tree ignored", () => {
    let themerControl: HTMLButtonElement

    beforeEach(() => {
      const themer = editorElement({ "data-themer": "" })
      themerControl = document.createElement("button")
      themerControl.className = "bg-secondary text-secondary-foreground"
      themer.append(themerControl)
    })

    const mountOnPage = () =>
      mount(() => {}, {
        surface: document.documentElement,
        ignore: "[data-themer]",
      })

    it("hides a hovered card on a move onto the ignored tree", async () => {
      const { exposed } = await mountOnPage()
      await showCardFor(target)
      expect(exposed.state?.rect).not.toBeNull()

      moveOnto(themerControl)

      expect(exposed.state).toMatchObject({ rect: null, classes: [] })
    })

    it("never shows a card for a hover on the ignored tree", async () => {
      const { exposed } = await mountOnPage()

      await showCardFor(themerControl)

      expect(exposed.state).toMatchObject({ rect: null, classes: [] })
    })
  })

  it("refreshes hovered tokens and picked class when the hovered element mutates className (A-F15)", async () => {
    const onPick = vi.fn()
    const { exposed } = await mount(onPick)

    await showCardFor(target)
    expect(exposed.state?.classes).toEqual([
      "bg-primary",
      "text-primary-foreground",
    ])

    target.className = "bg-destructive text-destructive-foreground"
    moveOnto(target)

    expect(exposed.state?.classes).toEqual([
      "bg-destructive",
      "text-destructive-foreground",
    ])

    click()
    expect(onPick).toHaveBeenCalledExactlyOnceWith("bg-destructive")
  })

  it("recovers cleanly when an iframe navigates cross-origin and throws SecurityError during teardown (A-F14)", async () => {
    const iframe = document.createElement("iframe")
    const fakeFrameDoc = document.implementation.createHTMLDocument("frame")
    const frameTarget = fakeFrameDoc.createElement("button")
    frameTarget.className = "bg-primary"
    fakeFrameDoc.body.append(frameTarget)

    let crossOrigin = false
    const frameWindow = new EventTarget()
    const origRemove = frameWindow.removeEventListener.bind(frameWindow)
    frameWindow.removeEventListener = ((
      ...args: Parameters<EventTarget["removeEventListener"]>
    ) => {
      if (crossOrigin) {
        throw new DOMException(
          "Blocked a frame with origin from accessing a cross-origin frame.",
          "SecurityError"
        )
      }
      return origRemove(...args)
    }) as EventTarget["removeEventListener"]

    Object.defineProperty(fakeFrameDoc, "defaultView", {
      value: frameWindow,
      configurable: true,
    })
    Object.defineProperty(iframe, "contentDocument", {
      get: () => {
        if (crossOrigin) {
          throw new DOMException("Blocked cross-origin", "SecurityError")
        }
        return fakeFrameDoc
      },
      configurable: true,
    })
    host.append(iframe)

    const exposed: Exposed = { state: null }
    const hostRef = { current: host }
    const containerRef = { current: host }
    function FrameHarness({ enabled }: { enabled: boolean }) {
      exposed.state = useInspector({
        enabled,
        frame: true,
        bindingKey: "live",
        hostRef,
        containerRef,
        onPick: () => {},
      }).state
      return null
    }

    root = createRoot(document.createElement("div"))
    await act(async () => root?.render(<FrameHarness enabled />))

    // Hover an element inside the same-origin frame.
    act(() => {
      const ev = new MouseEvent("mousemove", { bubbles: true })
      Object.defineProperty(ev, "target", { value: frameTarget })
      frameWindow.dispatchEvent(ev)
    })
    await act(
      () =>
        new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    )
    expect(exposed.state?.classes).toEqual(["bg-primary"])

    // Frame navigates cross-origin: load fires, removeEventListener throws SecurityError.
    crossOrigin = true
    await act(async () => {
      iframe.dispatchEvent(new Event("load"))
    })
    expect(exposed.state?.rect).toBeNull()
    expect(exposed.state?.classes).toEqual([])

    // Disabling/unmounting also cleans up parent listeners without throwing.
    const removeDocSpy = vi.spyOn(document, "removeEventListener")
    await act(async () => root?.render(<FrameHarness enabled={false} />))
    expect(removeDocSpy).toHaveBeenCalledWith("mousemove", expect.any(Function))
    removeDocSpy.mockRestore()
  })
})

describe("InspectorOverlay", () => {
  beforeEach(() => {
    useEditorStore.setState(useEditorStore.getInitialState(), true)
  })

  it("bottom-anchors and caps height inside the overlay for viewport-filling targets without layout reads (N-04)", async () => {
    const wrapper = document.createElement("div")
    document.body.append(wrapper)
    outside.push(wrapper)
    root = createRoot(wrapper)

    const tallState: InspectorState = {
      rect: { top: 0, left: 0, width: 320, height: 900 },
      classes: ["bg-card"],
      family: "cards",
      component: "card",
      slot: "card",
      sampled: null,
      bounds: { width: 1280, height: 900 },
      pinned: true,
    }
    await act(async () =>
      root?.render(
        <InspectorOverlay state={tallState} onFocusColor={() => {}} />
      )
    )

    const card = wrapper.querySelector<HTMLElement>(
      `[${INSPECTOR_CARD_ATTRIBUTE}]`
    )!
    expect(card.className).toContain("-translate-y-full")
    expect(card.className).toContain("overflow-y-auto")
    expect(card.style.getPropertyValue("--inspector-card-top")).toBe("892px")
    expect(card.style.getPropertyValue("--inspector-card-max-h")).toBe("884px")
  })

  it("reports true derived global radius token and value for pinned outer radius and pill controls (N-10)", async () => {
    const wrapper = document.createElement("div")
    document.body.append(wrapper)
    outside.push(wrapper)
    root = createRoot(wrapper)

    useEditorStore.getState().updateFraming({
      radius: "0.5rem",
      radiusOuterPx: 24,
      controlShape: "pill",
    })

    const baseState: Omit<InspectorState, "family" | "component" | "slot"> = {
      rect: { top: 200, left: 40, width: 160, height: 48 },
      classes: ["bg-card"],
      sampled: null,
      bounds: { width: 1280, height: 900 },
      pinned: true,
    }

    await act(async () =>
      root?.render(
        <InspectorOverlay
          state={{
            ...baseState,
            family: "cards",
            component: "card",
            slot: "card",
          }}
          onFocusColor={() => {}}
        />
      )
    )
    expect(
      wrapper.querySelector('[data-testid="themer-inspector-provenance"]')
        ?.textContent
    ).toContain("Global (--radius-outer: 24px)")

    await act(async () =>
      root?.render(
        <InspectorOverlay
          state={{
            ...baseState,
            family: "buttons",
            component: "button",
            slot: "button",
          }}
          onFocusColor={() => {}}
        />
      )
    )
    expect(
      wrapper.querySelector('[data-testid="themer-inspector-provenance"]')
        ?.textContent
    ).toContain("Global (--radius-control: 9999px)")
  })
})
