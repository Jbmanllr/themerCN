// @vitest-environment happy-dom

// ColorPaletteTab (builtin-tabs.tsx): renders effective polarity-resolved
// colours (`synced-sidebar`, `inverted-sidebar`, `inverted-overlays`) and
// follows transient `previewThemeState` during preset/palette auditions (N-08).
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { defaultThemeState } from "../../config/defaults"
import { useEditorStore } from "../../stores/editor-store"
import { BUILTIN_TABS } from "./builtin-tabs"

;(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

const colorTab = BUILTIN_TABS.find((tab) => tab.id === "colors")
if (!colorTab) throw new Error("colors builtin tab missing")
const ColorPaletteTab = colorTab.component

let root: Root | null = null
let container: HTMLDivElement

async function mount() {
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
  await act(async () => root?.render(<ColorPaletteTab />))
}

beforeEach(() => {
  useEditorStore.setState({
    ...useEditorStore.getInitialState(),
    themeState: defaultThemeState,
  })
})

afterEach(async () => {
  await act(async () => root?.unmount())
  root = null
  container.remove()
})

describe("ColorPaletteTab", () => {
  it("renders effective polarity colours for synced-sidebar, inverted-sidebar, and inverted-overlays (N-08)", async () => {
    useEditorStore.setState({
      ...useEditorStore.getState(),
      themeState: {
        ...defaultThemeState,
        currentMode: "light",
        color: {
          ...defaultThemeState.color,
          regionPolarity: "inverted-overlays",
          light: {
            ...defaultThemeState.color.light,
            popover: "#fefefe",
            sidebar: "#fafafa",
            background: "#f1f5f9",
          },
          dark: {
            ...defaultThemeState.color.dark,
            popover: "#123456",
            sidebar: "#654321",
          },
        },
      },
    })
    await mount()

    expect(container.textContent).toContain("#123456")

    await act(async () => {
      useEditorStore.getState().setRegionPolarity("inverted-sidebar")
    })
    expect(container.textContent).toContain("#654321")

    await act(async () => {
      useEditorStore.getState().setRegionPolarity("synced-sidebar")
    })
    expect(container.textContent).toContain("#f1f5f9")
  })

  it("reflects transient previewThemeState during hover auditions (N-08)", async () => {
    await mount()
    expect(container.textContent).not.toContain("#abcdef")

    await act(async () => {
      useEditorStore.getState().setPreviewThemeState({
        ...defaultThemeState,
        color: {
          ...defaultThemeState.color,
          light: {
            ...defaultThemeState.color.light,
            primary: "#abcdef",
          },
        },
      })
    })
    expect(container.textContent).toContain("#abcdef")
  })
})
