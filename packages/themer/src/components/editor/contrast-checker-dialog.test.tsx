// @vitest-environment happy-dom

// The contrast dialog is always controlled (ThemerDialogs owns it): it draws
// no trigger of its own, opens when told to, and reports the user's close.
// Its colour rows closing it is covered through <Themer> (themer-layout.test).
import { act, useState } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { defaultThemeState } from "../../config/defaults"
import { useEditorStore } from "../../stores/editor-store"
import { ContrastCheckerDialog } from "./contrast-checker-dialog"

;(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | null = null
let container: HTMLDivElement
const onOpenChange = vi.fn<(open: boolean) => void>()

const dialog = () => document.querySelector('[role="dialog"]')

async function mount(node: React.ReactNode) {
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
  await act(async () => root?.render(node))
}

beforeEach(() => {
  onOpenChange.mockReset()
})

afterEach(async () => {
  await act(async () => root?.unmount())
  root = null
  container.remove()
  document.body.innerHTML = ""
})

describe("ContrastCheckerDialog", () => {
  it("opens without a trigger of its own, and reports a close", async () => {
    function Host() {
      const [open, setOpen] = useState(true)
      return (
        <ContrastCheckerDialog
          open={open}
          onOpenChange={(next) => {
            onOpenChange(next)
            setOpen(next)
          }}
        />
      )
    }
    await mount(<Host />)

    expect(container.querySelector("button")).toBeNull()
    await vi.waitFor(() => expect(dialog()).not.toBeNull())
    expect(dialog()?.textContent).toContain("WCAG Contrast Checker")

    await act(async () => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
      )
    })
    await vi.waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
  })

  it("stays closed while controlled as closed", async () => {
    await mount(
      <ContrastCheckerDialog open={false} onOpenChange={onOpenChange} />
    )
    expect(dialog()).toBeNull()
    expect(container.querySelector("button")).toBeNull()
  })

  it("rates the opposite mode without flipping the page, disables jump buttons, and filters pairs", async () => {
    useEditorStore.setState({
      ...useEditorStore.getInitialState(),
      themeState: {
        ...defaultThemeState,
        currentMode: "light",
        styles: {
          light: {
            ...defaultThemeState.styles.light,
            primary: "#ffffff",
            "primary-foreground": "#ffffff",
          },
          dark: {
            ...defaultThemeState.styles.dark,
            primary: "#000000",
            "primary-foreground": "#ffffff",
          },
        },
      },
    })
    await mount(
      <ContrastCheckerDialog open={true} onOpenChange={onOpenChange} />
    )
    await vi.waitFor(() => expect(dialog()).not.toBeNull())

    const items = () => [...document.querySelectorAll('[role="listitem"]')]
    const buttonNamed = (name: string) =>
      [
        ...document.querySelectorAll<HTMLButtonElement>(
          '[role="dialog"] button'
        ),
      ].find((button) => button.textContent?.trim() === name)!

    const allCount = items().length
    expect(allCount).toBeGreaterThan(0)
    const failingMatch = dialog()?.textContent?.match(/(\d+) failing/)
    const failingCount = Number(failingMatch?.[1] ?? 0)
    expect(failingCount).toBeGreaterThanOrEqual(1)

    // Filter to Failing -> includes the broken primary pair and matches failing count; Passing is the complement.
    await act(async () => buttonNamed("Failing").click())
    expect(items()).toHaveLength(failingCount)
    expect(items().some((item) => item.textContent?.includes("primary"))).toBe(
      true
    )

    await act(async () => buttonNamed("Passing").click())
    expect(items()).toHaveLength(allCount - failingCount)

    // Switch to Dark mode inside the dialog -> page stays light, notice appears, jump buttons disabled.
    await act(async () => buttonNamed("All").click())
    await act(async () => buttonNamed("Dark").click())
    expect(document.documentElement.classList.contains("dark")).toBe(false)
    expect(dialog()?.textContent).toContain(
      "Viewing the dark theme. Switch the editor to dark mode to jump to these colors."
    )
    expect(items()).toHaveLength(allCount)
    const primaryDarkRow = items().find((item) =>
      item.textContent?.includes("Primary Button Text")
    )
    expect(primaryDarkRow?.textContent).toContain("AAA")
    const jumpButtons = [
      ...document.querySelectorAll<HTMLButtonElement>(
        '[role="listitem"] button'
      ),
    ]
    expect(jumpButtons.length).toBeGreaterThan(0)
    expect(jumpButtons.every((button) => button.disabled)).toBe(true)
  })
})
