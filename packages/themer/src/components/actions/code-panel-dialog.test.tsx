// @vitest-environment happy-dom

// Theme Code dialog:
// - Universal custom registry install command works for EVERY Theme (including
//   customized Themes and Flagship Presets), formatted per package manager,
//   with Copy and Download actions.
// - Compact / lossless Base62 Share Code bar with honest fidelity badge,
//   Copy share code, secondary Copy compact axis code when extended, and
//   honest axes-only fallback message beyond 2,000 chars.
// - 4 Tailwind v4-only tabs (`globals.css`, `registry-item.json`,
//   `layout.tsx (Next.js)`, `DTCG 2025.10`), zero Tailwind v3 / `tailwind.config.ts`
//   controls, Full/Minimal Diff toggle, Local Primitives checkbox + cssTargetDir
//   selector, DTCG `tokens.json`/`themer.resolver.json` toggle, and Download/Copy.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { defaultThemeState } from "../../config/defaults"
import { configurePresets } from "../../config/presets"
import { useEditorStore } from "../../stores/editor-store"
import { usePreferencesStore } from "../../stores/preferences-store"
import { useThemerUIStore } from "../../stores/themer-ui-store"
import { CodePanelDialog } from "./code-panel-dialog"
import { ThemerDialogs } from "./themer-dialogs"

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
  it("shows the universal registry CLI command for unmodified AND customized themes across all 4 package managers", async () => {
    useEditorStore.getState().applyThemePreset("neo-brutalism")
    await mount()

    expect(dialog()?.textContent).toContain(
      "pnpm dlx shadcn@latest add ./themer-neo-brutalism.json"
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
      expect(dialog()?.textContent).toContain(
        `${prefix} ./themer-neo-brutalism.json`
      )
    }

    // Editing the theme KEEPS the universal registry command active with a -custom slug.
    await act(async () => {
      useEditorStore.getState().updateColor("primary", "#ff0000")
    })
    expect(dialog()?.textContent).toContain(
      "bunx shadcn@latest add ./themer-neo-brutalism-custom.json"
    )

    const copyCmd = document.querySelector<HTMLButtonElement>(
      'button[aria-label="Copy registry command"]'
    )!
    expect(copyCmd).not.toBeNull()
    await act(async () => copyCmd.click())
    expect(writeText).toHaveBeenCalledWith(
      "bunx shadcn@latest add ./themer-neo-brutalism-custom.json"
    )
  })

  it("renders Share Code bar with exact/extended fidelity badges and copy actions", async () => {
    await mount()

    const shareBar = document.querySelector(
      '[data-testid="themer-code-share-bar"]'
    )
    expect(shareBar).not.toBeNull()
    expect(shareBar?.textContent).toContain("b0")
    expect(
      document.querySelector('[data-testid="themer-code-share-fidelity"]')
        ?.textContent
    ).toContain("Exact")

    const copyShare = document.querySelector<HTMLButtonElement>(
      'button[aria-label="Copy share code"]'
    )!
    await act(async () => copyShare.click())
    expect(writeText).toHaveBeenCalledWith("b0")

    // Custom edit produces lossless extended code + secondary compact axis copy button.
    await act(async () => {
      useEditorStore.getState().updateColor("primary", "#3355ff")
    })
    expect(
      document.querySelector('[data-testid="themer-code-share-fidelity"]')
        ?.textContent
    ).toContain("Full · lossless")
    const copyCompact = document.querySelector<HTMLButtonElement>(
      'button[aria-label="Copy compact axis code"]'
    )
    expect(copyCompact).not.toBeNull()
    await act(async () => copyCompact?.click())
    expect(writeText).toHaveBeenLastCalledWith("b0")
  })

  it("exposes all 4 Tailwind v4-only tabs (zero v3 controls), Full/Minimal Diff toggle, Registry options, layout.tsx, and DTCG 2025.10", async () => {
    await mount()

    // Tailwind v3 selector & tailwind.config.ts tab are completely removed.
    expect(
      document.querySelector('[data-testid="themer-code-tailwind-select"]')
    ).toBeNull()
    expect(tabNamed("tailwind.config.ts")).toBeUndefined()

    expect(tabNamed("globals.css")).not.toBeUndefined()
    expect(tabNamed("registry-item.json")).not.toBeUndefined()
    expect(tabNamed("layout.tsx (Next.js)")).not.toBeUndefined()
    expect(tabNamed("DTCG 2025.10")).not.toBeUndefined()

    // Default tab is globals.css in Full mode.
    const cssPanel = () =>
      document.querySelector('[data-testid="themer-code-tab-globals.css"]')
    expect(cssPanel()?.textContent).toContain('@import "tailwindcss";')
    expect(cssPanel()?.textContent).toContain("@theme inline")
    expect(cssPanel()?.textContent).toContain("@layer themer-bridge")

    // Switch globals.css to Minimal Diff mode -> persists cssExportMode and omits @import boilerplate.
    const minimalBtn = document.querySelector<HTMLButtonElement>(
      '[data-testid="themer-code-css-mode-minimal"]'
    )!
    await act(async () => minimalBtn.click())
    expect(usePreferencesStore.getState().cssExportMode).toBe("minimal")
    expect(cssPanel()?.textContent).not.toContain('@import "tailwindcss";')

    // Switch color format to hex -> updates output immediately.
    const formatTrigger = document.querySelector<HTMLElement>(
      '[data-testid="themer-code-format-select"]'
    )!
    await act(async () => formatTrigger.click())
    const hexOption = [
      ...document.querySelectorAll<HTMLElement>('[role="option"]'),
    ].find((el) => el.textContent?.trim() === "hex")
    await act(async () => hexOption?.click())
    expect(usePreferencesStore.getState().colorFormat).toBe("hex")
    expect(cssPanel()?.textContent).toContain("#")

    // Switch to registry-item.json tab -> shows registry:theme JSON, Local Primitives checkbox, and cssTargetDir select.
    await act(async () => tabNamed("registry-item.json")?.click())
    const registryPanel = document.querySelector(
      '[data-testid="themer-code-tab-registry-item.json"]'
    )
    expect(registryPanel?.textContent).toContain('"registry:theme"')
    expect(registryPanel?.textContent).toContain("app/themer-properties.css")
    expect(registryPanel?.textContent).not.toContain("card-surface.tsx")

    const primitivesCheckbox = document.querySelector<HTMLElement>(
      '[data-testid="themer-code-include-primitives"]'
    )!
    await act(async () => primitivesCheckbox.click())
    expect(registryPanel?.textContent).toContain("card-surface.tsx")

    const copyCode = document.querySelector<HTMLButtonElement>(
      'button[aria-label="Copy code"]'
    )!
    await act(async () => copyCode.click())
    expect(writeText).toHaveBeenCalledWith(
      expect.stringContaining('"registry:theme"')
    )

    // Switch to layout.tsx tab -> renders Next.js layout with suppressHydrationWarning & font-sans on body.
    await act(async () => tabNamed("layout.tsx (Next.js)")?.click())
    const layoutPanel = document.querySelector(
      '[data-testid="themer-code-tab-layout.tsx"]'
    )
    expect(layoutPanel?.textContent).toContain("RootLayout")
    expect(layoutPanel?.textContent).toContain("suppressHydrationWarning")

    // Switch to DTCG 2025.10 tab -> renders tokens.json and switches to themer.resolver.json.
    await act(async () => tabNamed("DTCG 2025.10")?.click())
    const dtcgPanel = document.querySelector(
      '[data-testid="themer-code-tab-dtcg"]'
    )
    expect(dtcgPanel?.textContent).toContain('"colorSpace": "oklch"')

    const resolverBtn = document.querySelector<HTMLButtonElement>(
      '[data-testid="themer-code-dtcg-file-resolver"]'
    )!
    await act(async () => resolverBtn.click())
    expect(dtcgPanel?.textContent).toContain('"version": "2025.10"')
    expect(dtcgPanel?.textContent).toContain('"#/modifiers/contrast"')
  })

  it("mounts CodePanelDialog lazily through ThemerDialogs Suspense seam only when dialog === 'code'", async () => {
    useThemerUIStore.setState({
      ...useThemerUIStore.getInitialState(),
      dialog: null,
    })
    container = document.createElement("div")
    document.body.append(container)
    root = createRoot(container)
    await act(async () => root?.render(<ThemerDialogs />))

    expect(
      document.querySelector('[data-testid="themer-theme-code-dialog"]')
    ).toBeNull()

    await act(async () => {
      useThemerUIStore.getState().openDialog("code")
    })
    await vi.waitFor(() => {
      expect(
        document.querySelector('[data-testid="themer-theme-code-dialog"]')
      ).not.toBeNull()
    })
    expect(
      document.querySelector('[data-testid="themer-code-share-bar"]')
        ?.textContent
    ).toContain("b0")

    // Closing keeps the lazy dialog mounted with open=false instead of unmounting synchronously (N-13).
    await act(async () => {
      useThemerUIStore.getState().closeDialog()
    })
    await vi.waitFor(() => {
      expect(
        document.querySelector('[data-testid="themer-theme-code-dialog"]')
      ).toBeNull()
    })

    // Import and Guardrails dialogs also load lazily on first open (S3-18 / Neon #7).
    await act(async () => {
      useThemerUIStore.getState().openDialog("guardrails")
    })
    await vi.waitFor(() => {
      expect(
        document.querySelector('[data-testid="themer-guardrails-dialog"]')
      ).not.toBeNull()
    })

    await act(async () => {
      useThemerUIStore.getState().openDialog("importCss")
    })
    await vi.waitFor(() => {
      expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
        "Import"
      )
    })
  })

  it("names Color format and CSS target directory selects, stacks/scrolls header at phone widths, and memoizes syntax highlighting across package manager switches (N-11, N-12, A-F19)", async () => {
    await mount()

    expect(
      document
        .querySelector('[data-testid="themer-code-format-select"]')
        ?.getAttribute("aria-label")
    ).toBe("Color format")

    const tabsHeader = document.querySelector(
      '[data-testid="themer-code-tabs-header"]'
    )
    expect(tabsHeader?.className).toContain("flex-col")
    expect(tabsHeader?.className).toContain("sm:flex-row")
    expect(tabsHeader?.querySelector(".overflow-x-auto")).not.toBeNull()

    // Switching package manager tabs keeps activeCode identical and does not re-run matchAll tokenization.
    const matchAllSpy = vi.spyOn(String.prototype, "matchAll")
    await act(async () => {
      document
        .querySelector<HTMLElement>('[data-testid="themer-code-package-npm"]')
        ?.click()
    })
    expect(matchAllSpy).not.toHaveBeenCalled()
    matchAllSpy.mockRestore()

    // Switch to registry-item.json tab -> CSS target directory select is named.
    await act(async () => tabNamed("registry-item.json")?.click())
    expect(
      document
        .querySelector('[data-testid="themer-code-css-target-dir"]')
        ?.getAttribute("aria-label")
    ).toBe("CSS target directory")
  })

  it("wires cached QueryClient font catalog metadata into layout.tsx without issuing network fetches (S8, P7)", async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal("fetch", fetchSpy)
    try {
      const client = new QueryClient()
      client.setQueryData(["themer-fonts", "/api/fonts", "", "all", 20], {
        pages: [
          {
            fonts: [
              {
                family: "Schibsted Grotesk",
                category: "sans-serif",
                variants: ["400", "500", "600", "700"],
                variable: true,
              },
              {
                family: "Buda",
                category: "display",
                variants: ["300"],
                variable: false,
              },
            ],
            total: 2,
            offset: 0,
            limit: 20,
            hasMore: false,
          },
        ],
        pageParams: [0],
      })

      useEditorStore.getState().updateTypography({
        fonts: {
          ...defaultThemeState.typography.fonts,
          sans: '"Schibsted Grotesk", sans-serif',
          serif: '"Buda", serif',
        },
      })

      container = document.createElement("div")
      document.body.append(container)
      root = createRoot(container)
      await act(async () =>
        root?.render(
          <QueryClientProvider client={client}>
            <CodePanelDialog open={true} onOpenChange={() => {}} />
          </QueryClientProvider>
        )
      )
      await vi.waitFor(() =>
        expect(
          document.querySelector('[data-testid="themer-theme-code-dialog"]')
        ).not.toBeNull()
      )

      await act(async () => tabNamed("layout.tsx (Next.js)")?.click())
      const layoutText =
        document.querySelector('[data-testid="themer-code-tab-layout.tsx"]')
          ?.textContent ?? ""
      expect(layoutText).toContain("Schibsted_Grotesk")
      expect(layoutText).toMatch(/Buda\(\{[^}]*weight:\s*"300"/)
      expect(layoutText).not.toMatch(/Schibsted_Grotesk\(\{[^}]*weight:/)
      expect(fetchSpy).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
