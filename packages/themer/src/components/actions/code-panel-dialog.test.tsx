// @vitest-environment happy-dom

// Theme Code dialog: tweakcn registry install command (shown only for an
// unmodified tweakcn catalog preset, formatted per package manager),
// Tailwind v3/v4 tab visibility & coercion (`tailwind.config.ts` disappears
// when returning to v4), color format switching, and clipboard copy feedback.
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { defaultThemeState } from "../../config/defaults"
import { configurePresets } from "../../config/presets"
import { useEditorStore } from "../../stores/editor-store"
import { usePreferencesStore } from "../../stores/preferences-store"
import { CodePanelDialog } from "./code-panel-dialog"

;(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | null = null
let container: HTMLDivElement
const writeText = vi.fn<(text: string) => Promise<void>>()

async function mount(open = true) {
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
  await act(async () =>
    root?.render(<CodePanelDialog open={open} onOpenChange={() => {}} />)
  )
  if (open) {
    await vi.waitFor(() =>
      expect(
        document.querySelector('[data-testid="themer-theme-code-dialog"]')
      ).not.toBeNull()
    )
  }
}

const dialog = () =>
  document.querySelector('[data-testid="themer-theme-code-dialog"]')

const tabNamed = (name: string) =>
  [...document.querySelectorAll<HTMLElement>('[role="tab"]')].find(
    (tab) => tab.textContent?.trim() === name
  )

beforeEach(() => {
  configurePresets({})
  useEditorStore.setState({
    ...useEditorStore.getInitialState(),
    themeState: defaultThemeState,
    themeCheckpoint: defaultThemeState,
  })
  usePreferencesStore.setState(usePreferencesStore.getInitialState(), true)
  writeText.mockReset().mockResolvedValue(undefined)
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  })
})

afterEach(async () => {
  await act(async () => root?.unmount())
  root = null
  container?.remove()
  document.body.innerHTML = ""
  configurePresets({})
  vi.restoreAllMocks()
})

describe("CodePanelDialog", () => {
  it("shows the tweakcn registry command only for an unmodified tweakcn preset and formats it per package manager", async () => {
    useEditorStore.getState().applyThemePreset("neo-brutalism")
    await mount()

    const expectedUrl = "https://tweakcn.com/r/themes/neo-brutalism.json"
    expect(dialog()?.textContent).toContain(
      `pnpm dlx shadcn@latest add ${expectedUrl}`
    )

    for (const [pm, prefix] of [
      ["npm", "npx shadcn@latest add"],
      ["yarn", "yarn dlx shadcn@latest add"],
      ["bun", "bunx shadcn@latest add"],
    ] as const) {
      await act(async () => {
        document
          .querySelector<HTMLElement>(
            `[data-testid="themer-code-package-${pm}"]`
          )
          ?.click()
      })
      expect(usePreferencesStore.getState().packageManager).toBe(pm)
      expect(dialog()?.textContent).toContain(`${prefix} ${expectedUrl}`)
    }

    // Copy registry command copies the active package manager command.
    const copyCmd = document.querySelector<HTMLButtonElement>(
      'button[aria-label="Copy registry command"]'
    )!
    await act(async () => copyCmd.click())
    expect(writeText).toHaveBeenCalledWith(
      `bunx shadcn@latest add ${expectedUrl}`
    )

    // Editing the theme hides the registry command and its copy button.
    await act(async () => {
      useEditorStore.getState().updateModeStyle("primary", "#ff0000")
    })
    expect(dialog()?.textContent).not.toContain(expectedUrl)
    expect(
      document.querySelector('button[aria-label="Copy registry command"]')
    ).toBeNull()
  })

  it("shows tailwind.config.ts only on Tailwind v3 via local state, coerces active tab back to index.css on v4, and copies active code", async () => {
    await mount()

    const selectTailwind = async (label: "Tailwind v3" | "Tailwind v4") => {
      const trigger = document.querySelector<HTMLElement>(
        '[data-testid="themer-code-tailwind-select"]'
      )!
      await act(async () => trigger.click())
      const option = [
        ...document.querySelectorAll<HTMLElement>('[role="option"]'),
      ].find((el) => el.textContent?.trim() === label)
      if (!option) throw new Error(`missing option ${label}`)
      await act(async () => option.click())
    }

    expect(tabNamed("tailwind.config.ts")).toBeUndefined()
    expect(tabNamed("index.css")).not.toBeUndefined()
    expect(tabNamed("layout.tsx (Next.js)")).not.toBeUndefined()

    // Switch to Tailwind v3 -> tailwind.config.ts tab appears and displayed format falls back from oklch to hsl
    // without mutating persisted colorFormat in preferences.
    await selectTailwind("Tailwind v3")
    expect(
      document.querySelector('[data-testid="themer-code-format-select"]')
        ?.textContent
    ).toContain("hsl")
    expect(usePreferencesStore.getState().colorFormat).toBe("oklch")
    const twTab = tabNamed("tailwind.config.ts")
    expect(twTab).not.toBeUndefined()

    // Open tailwind.config.ts tab and verify generated TS config + Copy code button.
    await act(async () => twTab?.click())
    const twPanel = document.querySelector(
      '[data-testid="themer-code-tab-tailwind.config.ts"]'
    )
    expect(twPanel?.textContent).toContain("darkMode")
    expect(twPanel?.textContent).toContain("colors")

    const copyCode = document.querySelector<HTMLButtonElement>(
      'button[aria-label="Copy code"]'
    )!
    await act(async () => copyCode.click())
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("darkMode"))

    // Switch back to Tailwind v4 while on tailwind.config.ts -> coerces back to index.css and restores oklch display.
    await selectTailwind("Tailwind v4")
    expect(tabNamed("tailwind.config.ts")).toBeUndefined()
    expect(
      document.querySelector('[data-testid="themer-code-format-select"]')
        ?.textContent
    ).toContain("oklch")
    const cssPanel = document.querySelector(
      '[data-testid="themer-code-tab-index.css"]'
    )
    expect(cssPanel?.textContent).toContain("@theme inline")

    // Switch to layout.tsx tab -> renders Next.js font layout snippet.
    await act(async () => tabNamed("layout.tsx (Next.js)")?.click())
    const layoutPanel = document.querySelector(
      '[data-testid="themer-code-tab-layout.tsx"]'
    )
    expect(layoutPanel?.textContent).toContain("RootLayout")
  })
})
