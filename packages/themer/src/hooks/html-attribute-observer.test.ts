// @vitest-environment happy-dom

// The shared <html> observer and computed-style cache (paths ADR, Page load
// and Theme apply): one MutationObserver per document and one getComputedStyle
// read per (class, style) mutation batch shared across every subscriber.

import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  useHostDirection,
  useHtmlAttribute,
  useRootComputedStyle,
} from "./html-attribute-observer"

;(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

const rootElement = document.documentElement
/** Lets the MutationObserver deliver its pending batch. */
const flush = async () => {
  await act(async () => {
    await new Promise<void>((resolve) => setTimeout(resolve, 0))
  })
}

const roots: Root[] = []

async function render(node: React.ReactNode) {
  const container = document.createElement("div")
  document.body.append(container)
  const root = createRoot(container)
  roots.push(root)
  await act(async () => {
    root.render(node)
  })
  return {
    rerender: async (next: React.ReactNode) => {
      await act(async () => {
        root.render(next)
      })
    },
    unmount: async () => {
      await act(async () => {
        root.unmount()
      })
      container.remove()
    },
  }
}

afterEach(async () => {
  for (const root of roots.splice(0)) {
    await act(async () => {
      root.unmount()
    })
  }
  document.body.innerHTML = ""
  vi.restoreAllMocks()
  rootElement.removeAttribute("dir")
  rootElement.removeAttribute("style")
  rootElement.className = ""
  for (const name of rootElement.getAttributeNames()) {
    if (name.startsWith("data-ui-")) rootElement.removeAttribute(name)
  }
})

describe("html-attribute-observer", () => {
  it("wakes only the subscribers of the attribute that changed", async () => {
    const classRenders = vi.fn()
    const styleRenders = vi.fn()
    const dirRenders = vi.fn()

    function ClassReader() {
      const value = useHtmlAttribute({
        attribute: "class",
        read: (el) => el.classList.contains("dark"),
        fallback: false,
      })
      classRenders(value)
      return null
    }
    function StyleReader() {
      const value = useHtmlAttribute({
        attribute: "style",
        read: (el) => el.style.getPropertyValue("--font-sans"),
        fallback: "",
      })
      styleRenders(value)
      return null
    }
    function DirReader() {
      const value = useHostDirection()
      dirRenders(value)
      return null
    }

    await render(
      React.createElement(
        React.Fragment,
        null,
        React.createElement(ClassReader),
        React.createElement(StyleReader),
        React.createElement(DirReader)
      )
    )
    expect(classRenders).toHaveBeenLastCalledWith(false)
    expect(styleRenders).toHaveBeenLastCalledWith("")
    expect(dirRenders).toHaveBeenLastCalledWith(undefined)
    classRenders.mockClear()
    styleRenders.mockClear()
    dirRenders.mockClear()

    rootElement.dir = "rtl"
    await flush()
    expect(classRenders).not.toHaveBeenCalled()
    expect(styleRenders).not.toHaveBeenCalled()
    expect(dirRenders).toHaveBeenCalledExactlyOnceWith("rtl")

    rootElement.classList.add("dark")
    await flush()
    expect(classRenders).toHaveBeenCalledExactlyOnceWith(true)
    expect(styleRenders).not.toHaveBeenCalled()
    expect(dirRenders).toHaveBeenCalledTimes(1)

    rootElement.style.setProperty("--font-sans", "Inter")
    await flush()
    expect(classRenders).toHaveBeenCalledTimes(1)
    expect(styleRenders).toHaveBeenCalledExactlyOnceWith("Inter")
    expect(dirRenders).toHaveBeenCalledTimes(1)
  })

  it("shares one MutationObserver across all subscribers and disconnects after the last unmounts", async () => {
    const observe = vi.spyOn(MutationObserver.prototype, "observe")
    const disconnect = vi.spyOn(MutationObserver.prototype, "disconnect")

    function ClassReader() {
      useHtmlAttribute({
        attribute: "class",
        read: (el) => el.classList.contains("dark"),
        fallback: false,
      })
      return null
    }
    function DirReader() {
      useHostDirection()
      return null
    }
    function ComputedReader() {
      useRootComputedStyle({
        select: (computed) => computed.getPropertyValue("--token").trim(),
        fallback: "",
      })
      return null
    }

    const first = await render(React.createElement(ClassReader))
    const second = await render(React.createElement(DirReader))
    const third = await render(React.createElement(ComputedReader))
    expect(observe).toHaveBeenCalledTimes(1)

    await second.unmount()
    await third.unmount()
    expect(disconnect).not.toHaveBeenCalled()

    await first.unmount()
    expect(disconnect).toHaveBeenCalledTimes(1)
  })

  it("shares one getComputedStyle read across multiple subscribers on mount and per mutation batch", async () => {
    const getComputedStyleSpy = vi.spyOn(globalThis, "getComputedStyle")
    const latest: Record<string, string> = {}

    function SlotReader({ name }: { name: string }) {
      const select = React.useCallback(
        (computed: CSSStyleDeclaration) =>
          computed.getPropertyValue(`--${name}`).trim(),
        [name]
      )
      latest[name] = useRootComputedStyle({ select, fallback: "" })
      return null
    }

    const slots = ["font-sans", "font-heading", "font-serif", "font-mono"]
    await render(
      React.createElement(
        React.Fragment,
        null,
        ...slots.map((name) =>
          React.createElement(SlotReader, { key: name, name })
        )
      )
    )
    expect(getComputedStyleSpy).toHaveBeenCalledTimes(1)

    getComputedStyleSpy.mockClear()
    rootElement.classList.add("dark")
    rootElement.style.setProperty("--font-sans", "Inter")
    rootElement.style.setProperty("--font-mono", "Fira Code")
    await flush()

    expect(getComputedStyleSpy).toHaveBeenCalledTimes(1)
    expect(latest["font-sans"]).toBe("Inter")
    expect(latest["font-mono"]).toBe("Fira Code")
  })

  it("invalidates on class changes and avoids re-rendering when custom equals returns true", async () => {
    const styleSheet = document.createElement("style")
    styleSheet.textContent = `
      :root { --accent: red; --unchanged: blue; }
      :root.alt { --accent: green; --unchanged: blue; }
    `
    document.head.append(styleSheet)

    try {
      const renders = vi.fn()
      const samePair = (
        a: Readonly<{ value: string }>,
        b: Readonly<{ value: string }>
      ) => a.value === b.value

      function StableReader({ prop }: { prop: string }) {
        const select = React.useCallback(
          (computed: CSSStyleDeclaration) => ({
            value: computed.getPropertyValue(prop).trim(),
          }),
          [prop]
        )
        const result = useRootComputedStyle({
          select,
          fallback: { value: "" },
          equals: samePair,
        })
        renders(prop, result.value)
        return null
      }

      await render(
        React.createElement(
          React.Fragment,
          null,
          React.createElement(StableReader, { prop: "--accent" }),
          React.createElement(StableReader, { prop: "--unchanged" })
        )
      )
      expect(renders).toHaveBeenCalledWith("--accent", "red")
      expect(renders).toHaveBeenCalledWith("--unchanged", "blue")
      renders.mockClear()

      rootElement.classList.add("alt")
      await flush()

      expect(renders).toHaveBeenCalledExactlyOnceWith("--accent", "green")
    } finally {
      styleSheet.remove()
    }
  })

  it("attaches zero listeners and performs zero layout reads when disabled", async () => {
    const observe = vi.spyOn(MutationObserver.prototype, "observe")
    const disconnect = vi.spyOn(MutationObserver.prototype, "disconnect")
    const getComputedStyleSpy = vi.spyOn(globalThis, "getComputedStyle")
    const seen = vi.fn()

    function ToggleableReader({ enabled }: { enabled: boolean }) {
      const attr = useHtmlAttribute({
        attribute: "class",
        read: (el) => el.classList.contains("dark"),
        fallback: false,
        enabled,
      })
      const token = useRootComputedStyle({
        select: (computed) => computed.getPropertyValue("--brand").trim(),
        fallback: "fallback-brand",
        enabled,
      })
      seen(attr, token)
      return null
    }

    const mounted = await render(
      React.createElement(ToggleableReader, { enabled: false })
    )
    expect(observe).not.toHaveBeenCalled()
    expect(getComputedStyleSpy).not.toHaveBeenCalled()
    expect(seen).toHaveBeenLastCalledWith(false, "fallback-brand")

    rootElement.classList.add("dark")
    rootElement.style.setProperty("--brand", "teal")
    await flush()
    expect(getComputedStyleSpy).not.toHaveBeenCalled()
    expect(seen).toHaveBeenCalledTimes(1)

    await mounted.rerender(
      React.createElement(ToggleableReader, { enabled: true })
    )
    expect(observe).toHaveBeenCalledTimes(1)
    expect(getComputedStyleSpy).toHaveBeenCalledTimes(1)
    expect(seen).toHaveBeenLastCalledWith(true, "teal")

    await mounted.rerender(
      React.createElement(ToggleableReader, { enabled: false })
    )
    expect(disconnect).toHaveBeenCalledTimes(1)
    expect(seen).toHaveBeenLastCalledWith(false, "fallback-brand")
  })

  it("clears the cached computed style after the last computed-style subscriber unmounts", async () => {
    const styleSheet = document.createElement("style")
    styleSheet.textContent = ":root { --surface: white; }"
    document.head.append(styleSheet)

    try {
      const values: string[] = []
      function SurfaceReader() {
        values.push(
          useRootComputedStyle({
            select: (computed) => computed.getPropertyValue("--surface").trim(),
            fallback: "",
          })
        )
        return null
      }

      const first = await render(React.createElement(SurfaceReader))
      expect(values.at(-1)).toBe("white")
      await first.unmount()

      styleSheet.textContent = ":root { --surface: black; }"
      const second = await render(React.createElement(SurfaceReader))
      expect(values.at(-1)).toBe("black")
      await second.unmount()
    } finally {
      styleSheet.remove()
    }
  })

  it("ignores data-ui-* attribute writes on <html> with zero subscriber wakes or computed-style reads", async () => {
    const getComputedStyleSpy = vi.spyOn(globalThis, "getComputedStyle")
    const renders = vi.fn()

    function CombinedReader() {
      const dark = useHtmlAttribute({
        attribute: "class",
        read: (el) => el.classList.contains("dark"),
        fallback: false,
      })
      const token = useRootComputedStyle({
        select: (computed) => computed.getPropertyValue("--primary").trim(),
        fallback: "",
      })
      renders(dark, token)
      return null
    }

    await render(React.createElement(CombinedReader))
    renders.mockClear()
    getComputedStyleSpy.mockClear()

    rootElement.setAttribute("data-ui-finish", "glazed")
    rootElement.setAttribute("data-ui-framing", "nested")
    rootElement.removeAttribute("data-ui-framing")
    await flush()

    expect(renders).not.toHaveBeenCalled()
    expect(getComputedStyleSpy).not.toHaveBeenCalled()
  })
})
