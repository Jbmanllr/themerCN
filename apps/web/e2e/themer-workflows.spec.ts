import { expect, test, type Page } from "@playwright/test"

import { hydrated, resolveColor } from "./page"
import {
  openLayout,
  openSettings,
  openToolbar,
  selectToolbarPanel,
  themerToolbar,
  themerTrigger,
} from "./themer-ui"

const pageColor = (page: Page, variable: string) =>
  resolveColor(page, `var(${variable})`)

const rootStyleProp = (page: Page, property: string) =>
  page.evaluate(
    (prop) => document.documentElement.style.getPropertyValue(prop).trim(),
    property
  )

/** Selects a built-in Preset from PresetSelect's searchable popover. */
async function selectPreset(page: Page, query: string, label: string) {
  await page.getByTestId("themer-preset-trigger").click()
  const popover = page.locator('[data-slot="popover-content"]').last()
  await expect(popover).toBeVisible()
  await popover.getByPlaceholder("Search themes...").fill(query)
  await popover.getByRole("option", { name: label }).first().click()
  await expect(popover).toHaveCount(0)
}

test.describe("Themer end-to-end workflows", () => {
  test("Presets (search, pick, prev/next/random), Undo/Redo/Reset + shortcuts, and Theme Override across reload", async ({
    page,
  }) => {
    await page.goto("/")
    await hydrated(page)
    await openToolbar(page)

    const nightjarPrimary = await pageColor(page, "--primary")

    // Search and select a built-in preset, then step with Next / Previous / Random.
    await selectPreset(page, "brutalism", "Neo Brutalism")
    const brutalismPrimary = await pageColor(page, "--primary")
    expect(brutalismPrimary).not.toBe(nightjarPrimary)
    await expect(page.getByTestId("themer-preset-trigger")).toContainText(
      "Neo Brutalism"
    )

    await page.getByTestId("themer-preset-next").click()
    await expect(page.getByTestId("themer-preset-trigger")).not.toContainText(
      "Neo Brutalism"
    )
    await page.getByTestId("themer-preset-previous").click()
    await expect(page.getByTestId("themer-preset-trigger")).toContainText(
      "Neo Brutalism"
    )

    // Random theme inside popover applies another preset while keeping popover open for browsing.
    await page.getByTestId("themer-preset-trigger").click()
    const presetPopover = page.locator('[data-slot="popover-content"]').last()
    await expect(
      presetPopover.getByTestId("themer-preset-count")
    ).toContainText(/themes$/)
    await presetPopover.getByTestId("themer-preset-random").click()
    await expect(page.getByTestId("themer-preset-trigger")).not.toContainText(
      "Neo Brutalism"
    )
    await page.keyboard.press("Escape")
    await expect(presetPopover).toHaveCount(0)

    // Return to Neo Brutalism and set Undo batching window to 0ms for instant distinct undo entries.
    await selectPreset(page, "brutalism", "Neo Brutalism")
    const settings = await openSettings(page)
    await settings.getByRole("tab", { name: "Editor & Export" }).click()
    await settings
      .getByTestId("themer-settings-history-debounce-select")
      .click()
    await page.getByTestId("themer-settings-history-debounce-0").click()
    await settings.getByRole("button", { name: "Close" }).click()

    // Edit primary twice -> unsaved * shows, Undo/Redo buttons & Ctrl+Z / Ctrl+Shift+Z step cleanly.
    const colors = await selectToolbarPanel(page, "Colors")
    await colors.getByRole("button", { name: /^Primary & Secondary/ }).click()
    const primary = colors.getByLabel("Primary", { exact: true })
    await primary.fill("#ff0000")
    await expect.poll(() => pageColor(page, "--primary")).toBe("rgb(255, 0, 0)")
    await expect(page.getByTestId("themer-preset-trigger")).toContainText("*")

    await primary.fill("#00ff00")
    await expect.poll(() => pageColor(page, "--primary")).toBe("rgb(0, 255, 0)")

    // Blur input so keyboard shortcuts are not ignored as typing targets.
    await primary.blur()

    const bar = themerToolbar(page)
    await bar.getByRole("button", { name: "Undo" }).click()
    await expect.poll(() => pageColor(page, "--primary")).toBe("rgb(255, 0, 0)")

    await page.keyboard.press("Control+z")
    await expect.poll(() => pageColor(page, "--primary")).toBe(brutalismPrimary)

    await bar.getByRole("button", { name: "Redo" }).click()
    await expect.poll(() => pageColor(page, "--primary")).toBe("rgb(255, 0, 0)")

    await page.keyboard.press("Control+Shift+z")
    await expect.poll(() => pageColor(page, "--primary")).toBe("rgb(0, 255, 0)")

    // Reset to preset restores Neo Brutalism and removes the unsaved marker.
    await bar.getByRole("button", { name: "More actions" }).click()
    await page.getByRole("menuitem", { name: "Reset to preset" }).click()
    await expect.poll(() => pageColor(page, "--primary")).toBe(brutalismPrimary)
    await expect(page.getByTestId("themer-preset-trigger")).not.toContainText(
      "*"
    )

    // Theme override OFF removes inline styles from <html> and persists across reload.
    await bar.getByRole("button", { name: "More actions" }).click()
    const overrideItem = page.getByTestId("themer-theme-override-switch")
    await expect(overrideItem).toHaveAttribute("aria-checked", "true")
    await overrideItem.click()
    await expect.poll(() => rootStyleProp(page, "--primary")).toBe("")
    await expect.poll(() => pageColor(page, "--primary")).toBe(nightjarPrimary)

    await page.reload()
    await hydrated(page)
    expect(await pageColor(page, "--primary")).toBe(nightjarPrimary)

    // Turning Theme override back ON reapplies Neo Brutalism immediately.
    await openToolbar(page)
    await themerToolbar(page)
      .getByRole("button", { name: "More actions" })
      .click()
    await page.getByTestId("themer-theme-override-switch").click()
    await expect.poll(() => pageColor(page, "--primary")).toBe(brutalismPrimary)
  })

  test("Code Dialog (Tailwind v3/v4, formats, tabs, package managers, Copy) and Import CSS Dialog (invalid, replace, undo)", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    await page.goto("/")
    await hydrated(page)
    await openToolbar(page)

    // Pick an unmodified tweakcn preset so the registry install command renders.
    await selectPreset(page, "brutalism", "Neo Brutalism")
    await themerToolbar(page)
      .getByRole("button", { name: "More actions" })
      .click()
    await page.getByRole("menuitem", { name: "Code" }).click()

    const codeDialog = page.getByTestId("themer-theme-code-dialog")
    await expect(codeDialog).toBeVisible()
    await expect(codeDialog).toContainText(
      "pnpm dlx shadcn@latest add https://tweakcn.com/r/themes/neo-brutalism.json"
    )

    // Package manager tabs update the registry command and Copy copies it.
    await codeDialog.getByTestId("themer-code-package-bun").click()
    await expect(codeDialog).toContainText("bunx shadcn@latest add")
    await codeDialog
      .getByRole("button", { name: "Copy registry command" })
      .click()
    await expect(
      codeDialog.getByRole("button", { name: "Registry command copied" })
    ).toBeVisible()

    // Switch Tailwind v4 -> v3: tailwind.config.ts tab appears, format switches off oklch to hsl.
    await codeDialog.getByTestId("themer-code-tailwind-select").click()
    await page.getByRole("option", { name: "Tailwind v3" }).click()
    await expect(
      codeDialog.getByRole("tab", { name: "tailwind.config.ts" })
    ).toBeVisible()
    await expect(
      codeDialog.getByTestId("themer-code-format-select")
    ).toContainText("hsl")

    await codeDialog.getByRole("tab", { name: "tailwind.config.ts" }).click()
    await expect(
      codeDialog.getByTestId("themer-code-tab-tailwind.config.ts")
    ).toContainText("darkMode")

    // Switch color format to hex, inspect layout.tsx tab, and copy active code.
    await codeDialog.getByTestId("themer-code-format-select").click()
    await page.getByRole("option", { name: "hex", exact: true }).click()
    await codeDialog.getByRole("tab", { name: "index.css" }).click()
    await expect(
      codeDialog.getByTestId("themer-code-tab-index.css")
    ).toContainText("#")

    await codeDialog.getByRole("tab", { name: "layout.tsx (Next.js)" }).click()
    await expect(
      codeDialog.getByTestId("themer-code-tab-layout.tsx")
    ).toContainText("RootLayout")
    await codeDialog.getByRole("button", { name: "Copy code" }).click()
    await expect(
      codeDialog.getByRole("button", { name: "Code copied" })
    ).toBeVisible()

    // Switch back to Tailwind v4 -> tailwind.config.ts disappears, @theme inline returns.
    await codeDialog.getByTestId("themer-code-tailwind-select").click()
    await page.getByRole("option", { name: "Tailwind v4" }).click()
    await expect(
      codeDialog.getByRole("tab", { name: "tailwind.config.ts" })
    ).toHaveCount(0)
    await codeDialog.getByRole("tab", { name: "index.css" }).click()
    await expect(
      codeDialog.getByTestId("themer-code-tab-index.css")
    ).toContainText("@theme inline")

    await codeDialog.getByRole("button", { name: "Close" }).click()
    await expect(codeDialog).toHaveCount(0)

    // Import CSS Dialog: disabled when empty, error on non-theme CSS, replace import + undo.
    await themerToolbar(page)
      .getByRole("button", { name: "More actions" })
      .click()
    await page.getByTestId("themer-import-trigger").click()
    const importDialog = page.getByTestId("themer-css-import-dialog")
    await expect(importDialog).toBeVisible()

    const submit = importDialog.getByRole("button", { name: "Import" })
    await expect(submit).toBeDisabled()

    await importDialog
      .getByTestId("themer-css-import-input")
      .fill("body { color: red; }")
    await expect(submit).toBeEnabled()
    await submit.click()
    await expect(
      importDialog.getByTestId("themer-css-import-empty")
    ).toBeVisible()

    const beforeImport = await pageColor(page, "--primary")
    await importDialog.getByTestId("themer-css-import-replace").click()
    await importDialog
      .getByTestId("themer-css-import-input")
      .fill(
        ":root { --primary: #123456; --radius: 2rem; } .dark { --primary: #654321; }"
      )
    await submit.click()
    await expect(
      importDialog.getByTestId("themer-css-import-result")
    ).toBeVisible()
    await importDialog
      .getByRole("button", { name: "Close", exact: true })
      .first()
      .click()
    await expect(importDialog).toHaveCount(0)

    await expect
      .poll(() => pageColor(page, "--primary"))
      .toBe("rgb(18, 52, 86)")
    expect(await rootStyleProp(page, "--radius")).toBe("2rem")

    // Imported CSS is a single undoable step.
    await page.keyboard.press("Control+z")
    await expect.poll(() => pageColor(page, "--primary")).toBe(beforeImport)
  })

  test("Contrast Checker controls: Light/Dark mode switch, All/Passing/Failing filters, and warning badge toggle", async ({
    page,
  }) => {
    await page.goto("/")
    await hydrated(page)
    await openLayout(page, "Workspace")

    // Create a guaranteed contrast failure on primary / primary-foreground.
    await page.getByRole("button", { name: /^Primary & Secondary/ }).click()
    await page.getByLabel("Primary", { exact: true }).fill("#ffffff")
    await page.getByLabel("Primary Foreground", { exact: true }).fill("#ffffff")

    const badge = page.getByTestId("themer-contrast-warning-badge")
    await expect(badge).toBeVisible()

    // Open Contrast checker and exercise filters + opposite-mode view.
    await page.getByRole("button", { name: "Contrast checker" }).click()
    const dialog = page.getByRole("dialog", { name: "WCAG Contrast Checker" })
    await expect(dialog).toBeVisible()

    const rows = dialog.getByRole("listitem")
    const totalRows = await rows.count()
    expect(totalRows).toBeGreaterThan(2)

    await dialog.getByRole("button", { name: "Failing", exact: true }).click()
    const failingRows = await rows.count()
    expect(failingRows).toBeGreaterThanOrEqual(1)
    expect(failingRows).toBeLessThan(totalRows)
    await expect(dialog).toContainText("Primary Button Text")

    await dialog.getByRole("button", { name: "Passing", exact: true }).click()
    expect(await rows.count()).toBe(totalRows - failingRows)

    await dialog.getByRole("button", { name: "All", exact: true }).click()
    expect(await rows.count()).toBe(totalRows)

    // Switching dialog view to Dark does not flip page .dark and disables jump buttons.
    await dialog.getByRole("button", { name: "Dark", exact: true }).click()
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/)
    await expect(dialog).toContainText(
      "Viewing the dark theme. Switch the editor to dark mode to jump to these colors."
    )
    await expect(
      dialog.getByRole("button", { name: "primary", exact: true }).first()
    ).toBeDisabled()

    await dialog.getByRole("button", { name: "Close" }).click()
    await expect(dialog).toHaveCount(0)

    // Turning off "Show contrast warnings" in Settings hides the badge immediately.
    const settings = await openSettings(page)
    await settings.getByRole("tab", { name: "Editor & Export" }).click()
    await settings
      .getByTestId("themer-settings-contrast-warnings-switch")
      .click()
    await settings.getByRole("button", { name: "Close" }).click()
    await expect(badge).toHaveCount(0)
  })

  test("Workspace preview tabs (all 7), Live iframe sync/controls, Fullscreen, Ctrl+I Inspector, and Collapsed Rail menu", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    await page.goto("/")
    await hydrated(page)
    await openLayout(page, "Workspace")

    // Cycle through every built-in preview tab.
    for (const id of ["dashboard", "mail", "pricing", "cards"]) {
      await page.getByTestId(`themer-preview-tab-${id}`).click()
      await expect(
        page.getByTestId(`themer-preview-tab-${id}`)
      ).toHaveAttribute("aria-selected", "true")
    }

    // Overflow "More previews" -> Typography tab.
    await page.getByRole("button", { name: /^More previews/ }).click()
    await page.getByTestId("themer-preview-tab-typography").click()
    await expect(page.getByTestId("themer-preview-scroll")).toContainText(
      "Font Showcase"
    )

    // Color Palette tab: Copy Primary and Edit Primary (jumps to Primary input).
    await page.getByTestId("themer-preview-tab-colors").click()
    await page
      .getByRole("button", { name: "Copy Primary", exact: true })
      .click()
    await expect(
      page.getByRole("button", { name: "Copied to clipboard" }).first()
    ).toBeVisible()
    await page
      .getByRole("button", { name: "Edit Primary", exact: true })
      .click()
    await expect(page.getByLabel("Primary", { exact: true })).toBeFocused()

    // Live tab: iframe loads, receives live edits, responds to width presets, URL navigation & Refresh.
    await page.getByTestId("themer-preview-tab-live").click()
    const frameEl = page.getByTestId("themer-live-preview-frame")
    await expect(frameEl).toBeVisible()
    const frame = await (await frameEl.elementHandle())!.contentFrame()
    if (!frame) throw new Error("missing live preview contentFrame")
    await expect.poll(() => new URL(frame.url()).pathname).toBe("/")

    await page.getByLabel("Primary", { exact: true }).fill("#ef4444")
    await expect
      .poll(() =>
        frame.evaluate(() =>
          document.documentElement.style.getPropertyValue("--primary").trim()
        )
      )
      .toBe("#ef4444")

    // Width presets (Tablet, Mobile, Desktop) toggle pressed state.
    const widthGroup = page.getByRole("group", { name: "Preview width" })
    await widthGroup.getByRole("button", { name: "Tablet" }).click()
    await expect(
      widthGroup.getByRole("button", { name: "Tablet" })
    ).toHaveAttribute("aria-pressed", "true")
    await widthGroup.getByRole("button", { name: "Mobile" }).click()
    await expect(
      widthGroup.getByRole("button", { name: "Mobile" })
    ).toHaveAttribute("aria-pressed", "true")
    await widthGroup.getByRole("button", { name: "Desktop" }).click()

    // URL navigation inside Live iframe + Refresh.
    const urlInput = page.getByLabel("Preview URL", { exact: true })
    await urlInput.fill("/pricing")
    await urlInput.press("Enter")
    await expect.poll(() => new URL(frame.url()).pathname).toBe("/pricing")
    await page.getByRole("button", { name: "Refresh", exact: true }).click()
    await expect.poll(() => new URL(frame.url()).pathname).toBe("/pricing")

    // Fullscreen preview toggle + Exit full screen button (native Fullscreen API).
    await page.getByTestId("themer-preview-tab-cards").click()
    await page.getByTestId("themer-preview-fullscreen").click()
    await expect(page.getByTestId("themer-preview")).toHaveAttribute(
      "data-fullscreen",
      ""
    )
    const exitFullscreen = page.getByRole("button", {
      name: "Exit full screen",
    })
    await expect(exitFullscreen).toBeVisible()
    await exitFullscreen.click()
    await expect(page.getByTestId("themer-preview")).not.toHaveAttribute(
      "data-fullscreen",
      ""
    )

    // Ctrl+I activates Workspace Inspector on the Cards preview tab.
    await page.keyboard.press("Control+i")
    await expect(page.getByTestId("themer-preview-inspector")).toHaveAttribute(
      "aria-pressed",
      "true"
    )
    const previewCard = page
      .getByTestId("themer-preview-scroll")
      .locator("[class*='bg-card'], [class*='bg-primary']")
      .first()
    await previewCard.hover()
    await expect(page.getByTestId("themer-inspector-overlay")).toBeVisible()
    await page.keyboard.press("Control+i")
    await expect(page.getByTestId("themer-preview-inspector")).toHaveAttribute(
      "aria-pressed",
      "false"
    )

    // Collapsed rail More actions menu in Overlay keeps an opened dialog open when sidebar expands.
    await page.getByRole("button", { name: "Themer layout: Workspace" }).click()
    await page.getByRole("menuitemradio", { name: "Overlay" }).click()
    await page.locator('[data-themer-ui] [data-slot="sidebar-trigger"]').click()
    await page
      .locator("[data-themer-ui]")
      .getByRole("button", { name: "More actions" })
      .click()
    await page.getByRole("menuitem", { name: "Import CSS" }).click()
    await expect(page.getByTestId("themer-css-import-dialog")).toBeVisible()
  })

  test("Settings: reopenOnLoad across reload, shortcutsEnabled + custom toggleShortcut recorder, and Editor & Export preferences", async ({
    page,
  }) => {
    await page.goto("/")
    await hydrated(page)

    // 1. Enable Reopen on page reload -> reload opens Themer automatically.
    const dialog = await openSettings(page)
    await dialog.getByTestId("themer-settings-reopen-on-load-switch").click()
    await dialog.getByRole("button", { name: "Close" }).click()

    await page.reload()
    await hydrated(page)
    await expect(themerToolbar(page)).toBeVisible()

    // 2. Editor & Export controls persist cleanly.
    const editorSettings = await openSettings(page)
    await editorSettings.getByRole("tab", { name: "Editor & Export" }).click()
    await editorSettings.getByTestId("themer-settings-tailwind-3").click()
    await editorSettings.getByTestId("themer-settings-color-format-hex").click()
    await editorSettings
      .getByTestId("themer-settings-package-manager-yarn")
      .click()
    await editorSettings
      .getByTestId("themer-settings-theme-transitions-switch")
      .click()
    await editorSettings
      .getByTestId("themer-settings-history-limit-select")
      .click()
    await page.getByTestId("themer-settings-history-limit-10").click()

    const savedPrefs = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("themercn:preferences") ?? "{}")
    )
    expect(savedPrefs.state).toMatchObject({
      tailwindVersion: "3",
      colorFormat: "hex",
      packageManager: "yarn",
      themeTransitions: false,
      historyLimit: 10,
      reopenOnLoad: true,
    })

    // 3. Shortcuts & Reset: disable shortcuts -> Ctrl+Shift+E does nothing; re-enable & record custom shortcut.
    await editorSettings.getByRole("tab", { name: "Shortcuts & Reset" }).click()
    const shortcutsSwitch = editorSettings.getByTestId(
      "themer-settings-shortcuts-enabled-switch"
    )
    await shortcutsSwitch.click()
    await editorSettings.getByRole("button", { name: "Close" }).click()

    await page.keyboard.press("Control+Shift+E")
    await expect(themerToolbar(page)).toBeVisible()

    const shortcutSettings = await openSettings(page)
    await shortcutSettings
      .getByRole("tab", { name: "Shortcuts & Reset" })
      .click()
    await shortcutSettings
      .getByTestId("themer-settings-shortcuts-enabled-switch")
      .click()

    // Record invalid bare key -> shows error; then record Alt+Shift+T -> works to close & reopen.
    await shortcutSettings
      .getByTestId("themer-settings-shortcut-record")
      .click()
    const recorder = shortcutSettings.getByTestId(
      "themer-settings-shortcut-input"
    )
    await expect(recorder).toBeFocused()
    await page.keyboard.press("k")
    await expect(
      shortcutSettings.getByTestId("themer-settings-shortcut-error")
    ).toBeVisible()
    await page.keyboard.press("Alt+Shift+T")
    await expect(
      shortcutSettings.getByTestId("themer-settings-shortcut-reset")
    ).toBeVisible()
    await shortcutSettings.getByRole("button", { name: "Close" }).click()

    await page.keyboard.press("Alt+Shift+T")
    await expect(themerToolbar(page)).toHaveCount(0)
    await expect(themerTrigger(page)).toBeVisible()

    await page.keyboard.press("Alt+Shift+T")
    await expect(themerToolbar(page)).toBeVisible()

    // Reset shortcut to default -> Ctrl+Shift+E closes Themer again.
    const resetSettings = await openSettings(page)
    await resetSettings.getByRole("tab", { name: "Shortcuts & Reset" }).click()
    await resetSettings.getByTestId("themer-settings-shortcut-reset").click()
    await resetSettings.getByRole("button", { name: "Close" }).click()

    await page.keyboard.press("Control+Shift+E")
    await expect(themerToolbar(page)).toHaveCount(0)
  })
})
