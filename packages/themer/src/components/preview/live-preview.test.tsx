// @vitest-environment happy-dom
// @vitest-environment-options { "settings": { "enableIframePageLoading": true, "disableCSSFileLoading": true, "handleDisabledFileLoadingAsSuccess": true } }

// The Live tab's address bar writes the frame's src itself. React refuses a
// javascript: URL in a src prop, so that guard is gone once the bar sets the
// property directly: a typed script address would run inside the same-origin
// frame. The bar must also reach the page the frame started on after the frame
// has moved away from it, the bar must follow links clicked inside the frame,
// and the size buttons must snap the panel back.
import { act, Profiler, useImperativeHandle, type ReactNode } from "react"
import { createRoot, type Root } from "react-dom/client"
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"

const panel = vi.hoisted(() => ({ resize: vi.fn() }))

// The real panels measure the layout, which a test DOM has none of; the page
// asks the panel for a width through its imperative handle, which is recorded.
vi.mock("@workspace/ui/components/resizable", () => ({
  ResizablePanelGroup: ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  ),
  ResizableHandle: () => null,
  ResizablePanel: ({
    children,
    panelRef,
  }: {
    children?: ReactNode
    panelRef?: React.Ref<{ resize: (size: string) => void }>
  }) => {
    useImperativeHandle(panelRef, () => ({ resize: panel.resize }))
    return <div>{children}</div>
  },
}))

import { useEditorStore } from "../../stores/editor-store"
import { usePreferencesStore } from "../../stores/preferences-store"
import { LivePreview } from "./live-preview"

;(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | null = null
let container: HTMLDivElement

beforeAll(() => {
  // The frame loads an empty page instead of the network.
  ;(
    window as unknown as {
      happyDOM: {
        settings: {
          fetch: {
            interceptor: {
              beforeAsyncRequest: (context: {
                window: { Response: typeof Response }
              }) => Promise<Response>
            }
          }
        }
      }
    }
  ).happyDOM.settings.fetch.interceptor = {
    beforeAsyncRequest: async ({ window: requester }) =>
      new requester.Response("<!doctype html><html><body></body></html>", {
        headers: { "content-type": "text/html" },
      }),
  }
})

beforeEach(async () => {
  panel.resize.mockClear()
  window.history.replaceState(null, "", "/start?tab=1")
  window.matchMedia ??= (() => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
  await act(async () => root?.render(<LivePreview />))
})

afterEach(async () => {
  await act(async () => root?.unmount())
  root = null
  container.remove()
})

function frame() {
  const iframe = container.querySelector("iframe")
  if (!iframe) throw new Error("no preview frame")
  return iframe
}

function urlBar() {
  const input = container.querySelector<HTMLInputElement>(
    'input[aria-label="Preview URL"]'
  )
  if (!input) throw new Error("no URL bar")
  return input
}

/** Types into the bar the way a person does, then presses Enter. */
async function submit(address: string) {
  const input = urlBar()
  await act(async () => {
    const setValue = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value"
    )?.set
    setValue?.call(input, address)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
  await act(async () => {
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true })
    )
  })
}

/** Every value the frame's src is given from now on. */
function recordSrcWrites() {
  const iframe = frame()
  const writes: string[] = []
  Object.defineProperty(iframe, "src", {
    configurable: true,
    get: () => writes.at(-1) ?? "",
    set: (value: string) => writes.push(value),
  })
  return writes
}

describe("LivePreview address bar", () => {
  it("starts on the page the editor was opened from", () => {
    expect(urlBar().value).toBe("/start?tab=1")
    expect(frame().getAttribute("src")).toBe("/start?tab=1")
  })

  it("loads the typed address into the frame", async () => {
    const writes = recordSrcWrites()
    await submit("/dashboard")
    expect(writes).toEqual(["/dashboard"])
  })

  it("loads the same address again, so the first page is reachable after the frame moved", async () => {
    const writes = recordSrcWrites()
    await submit("/start?tab=1")
    await submit("/start?tab=1")
    expect(writes).toEqual(["/start?tab=1", "/start?tab=1"])
  })

  it.each([
    "javascript:alert(1)",
    "JavaScript:alert(1)",
    "  javascript:alert(1)  ",
    // The URL parser drops tabs and line breaks inside the scheme.
    "java\tscript:alert(1)",
    "java\nscript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "blob:https://example.com/550e8400-e29b-41d4-a716-446655440000",
    "vbscript:msgbox(1)",
    "file:///etc/passwd",
  ])("refuses the disallowed address %j", async (address) => {
    const writes = recordSrcWrites()
    await submit(address)
    expect(writes).toEqual([])
  })

  it("refuses opening disallowed iframe src protocols in a new tab (N-09)", async () => {
    const openSpy = vi.spyOn(window, "open").mockReturnValue(null)
    const iframe = frame()
    Object.defineProperty(iframe, "contentDocument", {
      configurable: true,
      get: () => null,
    })
    Object.defineProperty(iframe, "src", {
      configurable: true,
      get: () => "data:text/html,<script>1</script>",
      set: () => {},
    })
    const openButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Open in a new tab"]'
    )!
    await act(async () => openButton.click())
    expect(openSpy).not.toHaveBeenCalled()
    openSpy.mockRestore()
  })

  it("still loads addresses that merely mention javascript", async () => {
    const writes = recordSrcWrites()
    await submit("/docs/javascript:intro")
    await submit("https://example.com/?next=javascript:alert(1)")
    expect(writes).toEqual([
      "/docs/javascript:intro",
      "https://example.com/?next=javascript:alert(1)",
    ])
  })

  it("falls back to the site root for an empty bar", async () => {
    const writes = recordSrcWrites()
    await submit("   ")
    expect(writes).toEqual(["/"])
  })

  it("reloads the frame on Refresh and opens the current URL in a new tab with noopener,noreferrer", async () => {
    const openSpy = vi.spyOn(window, "open").mockReturnValue(null)
    const openButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Open in a new tab"]'
    )!
    await act(async () => openButton.click())
    expect(openSpy).toHaveBeenCalledExactlyOnceWith(
      "/start?tab=1",
      "_blank",
      "noopener,noreferrer"
    )
    openSpy.mockRestore()

    const iframe = frame()
    await vi.waitFor(() =>
      expect(iframe.contentDocument?.defaultView?.location).toBeTruthy()
    )
    const reloadSpy = vi
      .spyOn(iframe.contentDocument!.defaultView!.location, "reload")
      .mockImplementation(() => {})
    const refreshButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Refresh"]'
    )!
    await act(async () => refreshButton.click())
    expect(reloadSpy).toHaveBeenCalledOnce()
    reloadSpy.mockRestore()
  })
})

describe("LivePreview width presets", () => {
  const preset = (name: string) => {
    const button = container.querySelector<HTMLButtonElement>(
      `button[aria-label="${name}"]`
    )
    if (!button) throw new Error(`no ${name} button`)
    return button
  }

  it("sizes the panel to the chosen preset", async () => {
    await act(async () => preset("Tablet").click())
    expect(panel.resize).toHaveBeenLastCalledWith("60%")
    await act(async () => preset("Mobile").click())
    expect(panel.resize).toHaveBeenLastCalledWith("30%")
  })

  // After the handle was dragged, the highlighted preset no longer matches the
  // width; clicking it again sends an empty selection and must snap back.
  it("snaps the panel back when the pressed preset is clicked again", async () => {
    await act(async () => preset("Tablet").click())
    panel.resize.mockClear()

    await act(async () => preset("Tablet").click())

    expect(panel.resize).toHaveBeenCalledExactlyOnceWith("60%")
    expect(preset("Tablet").getAttribute("aria-pressed")).toBe("true")
  })
})

describe("LivePreview address bar follows the frame", () => {
  async function loadedFrameWindow() {
    const iframe = frame()
    await vi.waitFor(() =>
      expect(iframe.contentDocument?.defaultView).toBeTruthy()
    )
    const win = iframe.contentDocument?.defaultView
    if (!win) throw new Error("the frame has no window")
    return win
  }

  // A link inside the framed app changes its address with history.pushState,
  // which fires no load on the frame: only the frame's own window hears it.
  it("shows the page the frame moved to without a reload", async () => {
    const win = await loadedFrameWindow()
    // Let the load event settle so the listeners are bound to this document.
    await act(async () => {
      frame().dispatchEvent(new Event("load"))
    })

    await act(async () => {
      win.history.pushState({}, "", "/pricing?plan=pro")
      win.dispatchEvent(new PopStateEvent("popstate"))
    })

    expect(urlBar().value).toBe("/pricing?plan=pro")
  })

  it("tracks ordinary history.pushState and replaceState SPA navigation without synthetic popstate and restores originals on unmount (A-F23)", async () => {
    const win = await loadedFrameWindow()
    const historyProto = Object.getPrototypeOf(win.history) as History
    const origPush = historyProto.pushState
    const origReplace = historyProto.replaceState
    await act(async () => {
      frame().dispatchEvent(new Event("load"))
    })

    expect(win.history.pushState).not.toBe(origPush)
    expect(win.history.replaceState).not.toBe(origReplace)

    await act(async () => {
      win.history.pushState({}, "", "/docs/themes?tab=colors")
    })
    expect(urlBar().value).toBe("/docs/themes?tab=colors")

    await act(async () => {
      win.history.replaceState({}, "", "/docs/themes#finish")
    })
    expect(urlBar().value).toBe("/docs/themes#finish")

    await act(async () => root?.unmount())
    root = null
    expect(win.history.pushState).toBe(origPush)
    expect(win.history.replaceState).toBe(origReplace)
    expect(Object.hasOwn(win.history, "pushState")).toBe(false)
    expect(Object.hasOwn(win.history, "replaceState")).toBe(false)
  })

  it("stops listening to the frame's window once the tab is gone", async () => {
    const win = await loadedFrameWindow()
    await act(async () => {
      frame().dispatchEvent(new Event("load"))
    })
    const removed = vi.spyOn(win, "removeEventListener")

    await act(async () => root?.unmount())
    root = null

    const removedTypes = removed.mock.calls.map(([type]) => type)
    expect(removedTypes).toContain("popstate")
    expect(removedTypes).toContain("hashchange")
  })
})

describe("LivePreview Theme", () => {
  /** The frame's document once it has loaded and been themed. */
  async function themedFrameDocument(previous?: Document) {
    const iframe = frame()
    const doc = await vi.waitFor(() => {
      const current = iframe.contentDocument
      if (!current?.documentElement || current === previous)
        throw new Error("the frame has not loaded")
      return current
    })
    await act(async () => iframe.dispatchEvent(new Event("load")))
    return doc
  }

  const primaryOf = (doc: Document) =>
    doc.defaultView
      ?.getComputedStyle(doc.documentElement)
      .getPropertyValue("--primary")
      .trim() ?? ""

  const tokenSheetOf = (doc: Document) =>
    doc.head.querySelector("style[data-themer-tokens]")

  const fontLinksOf = (doc: Document) =>
    doc.head.querySelectorAll("link[data-themer-font]").length

  async function setFonts() {
    await act(async () =>
      useEditorStore.getState().setThemeState((prev) => ({
        ...prev,
        typography: {
          ...prev.typography,
          fonts: { ...prev.typography.fonts, sans: "Inter, sans-serif" },
        },
      }))
    )
  }

  afterEach(() => {
    useEditorStore.setState(useEditorStore.getInitialState(), true)
    usePreferencesStore.setState(usePreferencesStore.getInitialState(), true)
  })

  it("themes each new document after a navigation and drops the old one", async () => {
    await setFonts()
    const first = await themedFrameDocument()
    expect(primaryOf(first)).not.toBe("")
    expect(fontLinksOf(first)).toBe(1)

    // A real navigation: the frame fires its own load for the new document.
    const iframe = frame()
    await act(async () => {
      const loaded = new Promise((resolve) =>
        iframe.addEventListener("load", resolve, { once: true })
      )
      iframe.src = "/pricing"
      await loaded
    })
    const next = iframe.contentDocument
    if (!next || next === first) throw new Error("the frame did not navigate")

    expect(primaryOf(next)).not.toBe("")
    expect(fontLinksOf(next)).toBe(1)
    expect(primaryOf(first)).toBe("")
    expect(fontLinksOf(first)).toBe(0)
  })

  it("removes everything it wrote once the Theme override goes off", async () => {
    await setFonts()
    const doc = await themedFrameDocument()

    await act(async () =>
      usePreferencesStore.getState().setThemeOverrideEnabled(false)
    )

    expect(doc.documentElement.style.length).toBe(0)
    expect(tokenSheetOf(doc)).toBeNull()
    expect(fontLinksOf(doc)).toBe(0)
  })

  it("removes everything it wrote when the Live tab is left", async () => {
    await setFonts()
    const doc = await themedFrameDocument()
    expect(fontLinksOf(doc)).toBe(1)

    await act(async () => root?.unmount())
    root = null

    expect(doc.documentElement.style.length).toBe(0)
    expect(tokenSheetOf(doc)).toBeNull()
    expect(fontLinksOf(doc)).toBe(0)
  })

  // An edit restyles the framed page through a store subscription: the
  // preview (address bar, size buttons, panels) does not re-render for it.
  it("restyles the framed page on an edit without re-rendering the preview", async () => {
    const commits: string[] = []
    await act(async () =>
      root?.render(
        <Profiler id="live" onRender={(_id, phase) => commits.push(phase)}>
          <LivePreview />
        </Profiler>
      )
    )
    const iframe = frame()
    await vi.waitFor(() =>
      expect(iframe.contentDocument?.documentElement).toBeTruthy()
    )
    await act(async () => iframe.dispatchEvent(new Event("load")))
    commits.length = 0

    await act(async () =>
      useEditorStore.getState().setThemeState((prev) => ({
        ...prev,
        color: {
          ...prev.color,
          [prev.currentMode]: {
            ...prev.color[prev.currentMode],
            primary: "rgb(1, 2, 3)",
          },
        },
      }))
    )

    expect(primaryOf(iframe.contentDocument!)).toBe("rgb(1, 2, 3)")
    expect(iframe.contentDocument?.documentElement.style.length).toBe(0)
    expect(commits).toEqual([])
  })
})
