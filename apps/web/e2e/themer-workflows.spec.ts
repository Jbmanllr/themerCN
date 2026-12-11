import { expect, test } from "@playwright/test"

import {
  expectZeroInlineThemeProps,
  hydrated,
  pageColor,
  rootTokenProp,
} from "./page"
import {
  openLayout,
  openSettings,
  openToolbar,
  selectPreset,
  selectToolbarPanel,
  themerToolbar,
  themerTrigger,
} from "./themer-ui"

test.describe("Themer end-to-end workflows", () => {
  test("Presets (search, pick, prev/next/random), Undo/Redo/Reset + shortcuts, and Theme Override across reload", async ({
    page,
  }) => {
    await page.goto("/")
    await hydrated(page)
    await openToolbar(page)

    const cleanPrimary = await pageColor(page, "--primary")

    // Search and select a built-in preset, then step with Next / Previous / Random.
    await selectPreset(page, "brutalism", "Neo Brutalism")
    const brutalismPrimary = await pageColor(page, "--primary")
    expect(brutalismPrimary).not.toBe(cleanPrimary)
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

    // Reset to <Preset> restores Neo Brutalism, removes the unsaved marker, and reverts in 1 undo.
    await bar.getByRole("button", { name: "More actions" }).click()
    await page.getByRole("menuitem", { name: "Reset to Neo Brutalism" }).click()
    await expect.poll(() => pageColor(page, "--primary")).toBe(brutalismPrimary)
    await expect(page.getByTestId("themer-preset-trigger")).not.toContainText(
      "*"
    )
    await page.keyboard.press("Control+z")
    await expect.poll(() => pageColor(page, "--primary")).toBe("rgb(0, 255, 0)")
    await page.keyboard.press("Control+Shift+z")
    await expect.poll(() => pageColor(page, "--primary")).toBe(brutalismPrimary)

    // Persisted EditorStore carries EDITOR_STATE_VERSION = 2.
    const savedEditor = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("themercn:editor") ?? "{}")
    )
    expect(savedEditor.version).toBe(2)

    // Theme override OFF removes <style data-themer-tokens> (with zero inline writes) and persists across reload.
    await bar.getByRole("button", { name: "More actions" }).click()
    const overrideItem = page.getByTestId("themer-theme-override-switch")
    await expect(overrideItem).toHaveAttribute("aria-checked", "true")
    await overrideItem.click()
    await expect(page.locator("style[data-themer-tokens]")).toHaveCount(0)
    await expectZeroInlineThemeProps(page)
    await expect.poll(() => pageColor(page, "--primary")).toBe(cleanPrimary)

    await page.reload()
    await hydrated(page)
    expect(await pageColor(page, "--primary")).toBe(cleanPrimary)

    // Turning Theme override back ON reapplies Neo Brutalism immediately via managed token sheet.
    await openToolbar(page)
    await themerToolbar(page)
      .getByRole("button", { name: "More actions" })
      .click()
    await page.getByTestId("themer-theme-override-switch").click()
    await expect(page.locator("style[data-themer-tokens]")).toHaveCount(1)
    await expectZeroInlineThemeProps(page)
    await expect.poll(() => pageColor(page, "--primary")).toBe(brutalismPrimary)
  })

  test("Code Dialog (4 Tailwind v4 tabs, Full/Minimal Diff, Registry, DTCG, Share Code) and Universal Import Dialog (Share Code, CSS, replace, undo)", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    await page.goto("/")
    await hydrated(page)
    await openToolbar(page)

    await selectPreset(page, "brutalism", "Neo Brutalism")
    await themerToolbar(page)
      .getByRole("button", { name: "More actions" })
      .click()
    await page.getByRole("menuitem", { name: "Code" }).click()

    const codeDialog = page.getByTestId("themer-theme-code-dialog")
    await expect(codeDialog).toBeVisible()

    // Share Code bar renders with fidelity badge and Copy share code button.
    const shareBar = codeDialog.getByTestId("themer-code-share-bar")
    await expect(shareBar).toBeVisible()
    await expect(
      codeDialog.getByTestId("themer-code-share-fidelity")
    ).toContainText("Exact")
    await codeDialog.getByRole("button", { name: "Copy share code" }).click()
    await expect(
      codeDialog.getByRole("button", { name: "Share code copied" })
    ).toBeVisible()
    const copiedShareCode = await page.evaluate(() =>
      navigator.clipboard.readText()
    )
    expect(copiedShareCode).toMatch(/^b[0-9A-Za-z]+/)

    // Universal registry CLI command works for every theme and updates per package manager.
    await expect(codeDialog).toContainText(
      "pnpm dlx shadcn@latest add ./themer-neo-brutalism.json"
    )
    await codeDialog.getByTestId("themer-code-package-bun").click()
    await expect(codeDialog).toContainText(
      "bunx shadcn@latest add ./themer-neo-brutalism.json"
    )
    await codeDialog
      .getByRole("button", { name: "Copy registry command" })
      .click()
    await expect(
      codeDialog.getByRole("button", { name: "Registry command copied" })
    ).toBeVisible()

    // Tailwind v3 controls are gone; all 4 Tailwind v4 tabs are present.
    await expect(
      codeDialog.getByTestId("themer-code-tailwind-select")
    ).toHaveCount(0)
    await expect(
      codeDialog.getByRole("tab", { name: "tailwind.config.ts" })
    ).toHaveCount(0)

    const cssPanel = codeDialog.getByTestId("themer-code-tab-globals.css")
    await expect(cssPanel).toContainText('@import "tailwindcss";')
    await expect(cssPanel).toContainText(
      "@layer theme, base, components, utilities, themer-shadow-base, themer-bridge, themer-shadow-variants;"
    )
    await expect(cssPanel).toContainText("--themer-tier-a-radii: 1")
    await expect(cssPanel).toContainText("@theme inline")
    await expect(cssPanel).toContainText("@layer themer-bridge")

    // Full / Minimal Diff toggle omits boilerplate in Minimal Diff mode.
    await codeDialog.getByTestId("themer-code-css-mode-minimal").click()
    await expect(cssPanel).not.toContainText('@import "tailwindcss";')
    await codeDialog.getByTestId("themer-code-css-mode-full").click()
    await expect(cssPanel).toContainText('@import "tailwindcss";')

    // Switch color format to hex.
    await codeDialog.getByTestId("themer-code-format-select").click()
    await page.getByRole("option", { name: "hex", exact: true }).click()
    await expect(cssPanel).toContainText("#")

    // registry-item.json tab with Local Primitives toggle (all 10 modules).
    await codeDialog.getByRole("tab", { name: "registry-item.json" }).click()
    const registryPanel = codeDialog.getByTestId(
      "themer-code-tab-registry-item.json"
    )
    await expect(registryPanel).toContainText('"registry:theme"')
    await expect(registryPanel).not.toContainText("card-surface.tsx")
    await codeDialog.getByTestId("themer-code-include-primitives").click()
    for (const primitiveFile of [
      "frame-props.ts",
      "section.tsx",
      "panel.tsx",
      "card-surface.tsx",
      "app-sidebar.tsx",
      "item-body.tsx",
      "grid.tsx",
      "grid-vertices.tsx",
      "marks.tsx",
      "well.tsx",
    ]) {
      await expect(registryPanel).toContainText(primitiveFile)
    }
    await expect(registryPanel).not.toContainText("bento-grid.tsx")

    // layout.tsx tab and Copy code button.
    await codeDialog.getByRole("tab", { name: "layout.tsx (Next.js)" }).click()
    const layoutPanel = codeDialog.getByTestId("themer-code-tab-layout.tsx")
    await expect(layoutPanel).toContainText("RootLayout")
    await expect(layoutPanel).toContainText("suppressHydrationWarning")
    await codeDialog.getByRole("button", { name: "Copy code" }).click()
    await expect(
      codeDialog.getByRole("button", { name: "Code copied" })
    ).toBeVisible()

    // DTCG 2025.10 tab (`tokens.json` + `themer.resolver.json`).
    await codeDialog.getByRole("tab", { name: "DTCG 2025.10" }).click()
    const dtcgPanel = codeDialog.getByTestId("themer-code-tab-dtcg")
    await expect(dtcgPanel).toContainText('"colorSpace": "oklch"')
    await codeDialog.getByTestId("themer-code-dtcg-file-resolver").click()
    await expect(dtcgPanel).toContainText('"version": "2025.10"')
    await expect(dtcgPanel).toContainText('"#/modifiers/contrast"')

    await codeDialog.getByRole("button", { name: "Close" }).click()
    await expect(codeDialog).toHaveCount(0)

    // Universal Import Dialog: disabled when empty, error on non-theme CSS, Share Code & CSS replace import + undo.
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

    // Round-trip paste the copied Base62 Share Code.
    await importDialog
      .getByTestId("themer-css-import-input")
      .fill(copiedShareCode)
    await submit.click()
    await expect(
      importDialog.getByTestId("themer-css-import-result")
    ).toContainText("Share code applied")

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
    expect(await rootTokenProp(page, "--radius")).toBe("2rem")
    await expectZeroInlineThemeProps(page)

    // Imported CSS is a single undoable step.
    await page.keyboard.press("Control+z")
    await expect.poll(() => pageColor(page, "--primary")).toBe(beforeImport)
  })

  test("Guardrails dialog controls: Light/Dark mode switch, All/Passing/Failing filters, and warning badge toggle", async ({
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

    // Open Guardrails and verify split Normative Contrast vs Advisory Physics & W + Preview Harmonize.
    await page.getByTestId("themer-guardrails-pill").click()
    const dialog = page.getByRole("dialog", { name: "Guardrails" })
    await expect(dialog).toBeVisible()
    await expect(
      dialog.getByTestId("themer-guardrails-normative-zone")
    ).toBeVisible()

    const rows = dialog.getByRole("listitem")
    const totalRows = await rows.count()
    expect(totalRows).toBeGreaterThan(2)

    await dialog.getByRole("button", { name: "Failing", exact: true }).click()
    const failingRows = await rows.count()
    expect(failingRows).toBeGreaterThanOrEqual(1)
    expect(failingRows).toBeLessThan(totalRows)
    await expect(dialog).toContainText("Primary Button Text")

    await dialog.getByRole("button", { name: "Passing", exact: true }).click()
    const passingRows = await rows.count()
    expect(passingRows).toBeGreaterThan(0)
    expect(passingRows).toBeLessThanOrEqual(totalRows - failingRows)

    await dialog.getByRole("button", { name: "All", exact: true }).click()
    expect(await rows.count()).toBe(totalRows)

    // Switching dialog view to Dark does not flip page .dark and disables jump buttons.
    await dialog.getByRole("button", { name: "Dark", exact: true }).click()
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/)
    await expect(
      dialog.getByRole("button", { name: "primary", exact: true }).first()
    ).toBeDisabled()

    // Advisory Physics & W tab is strictly separated from Normative Contrast.
    await dialog.getByTestId("themer-guardrails-tab-physics").click()
    await expect(
      dialog.getByTestId("themer-guardrails-advisory-zone")
    ).toBeVisible()
    await expect(
      dialog.getByTestId("themer-guardrails-advisory-zone")
    ).toContainText("Visual Weight Budget (W)")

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

    // Trigger a physics conflict (Liquid-Glass + Pillow) and verify Preview Harmonize -> Commit Harmonize (1 undo).
    await page.getByRole("tab", { name: "Finish & Depth" }).click()
    await page
      .getByRole("button", { name: /^Surface Physics Precision/ })
      .click()
    await page
      .getByRole("group", { name: "Material" })
      .getByRole("button", { name: "Liquid-Glass", exact: true })
      .click()
    await page
      .getByRole("group", { name: "Surface Contour" })
      .getByRole("button", { name: "Pillow", exact: true })
      .click()
    await page.getByTestId("themer-guardrails-pill").click()
    await expect(dialog).toBeVisible()
    await dialog.getByTestId("themer-guardrails-tab-physics").click()
    await dialog.getByTestId("themer-guardrails-preview-harmonize").click()
    await expect(
      dialog.getByTestId("themer-guardrails-harmonize-preview")
    ).toBeVisible()
    await dialog.getByTestId("themer-guardrails-commit-harmonize").click()
    await expect(
      dialog.getByTestId("themer-guardrails-harmonize-preview")
    ).toHaveCount(0)
    await dialog.getByRole("button", { name: "Close" }).click()
    await expect(dialog).toHaveCount(0)
  })

  test("Workspace preview tabs (all 7) and Live iframe sync, width presets, URL navigation & refresh", async ({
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
    await expect(frame.locator("style[data-themer-tokens]")).toHaveCount(1)
    await expect
      .poll(() =>
        frame.evaluate(() =>
          getComputedStyle(document.documentElement)
            .getPropertyValue("--primary")
            .trim()
        )
      )
      .toBe("#ef4444")
    expect(
      await frame.evaluate(() =>
        document.documentElement.style.getPropertyValue("--primary").trim()
      )
    ).toBe("")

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

    // URL navigation inside Live iframe + Refresh (navigates to themed 404 route).
    const urlInput = page.getByLabel("Preview URL", { exact: true })
    await urlInput.fill("/not-found-preview")
    await urlInput.press("Enter")
    await expect
      .poll(() => new URL(frame.url()).pathname)
      .toBe("/not-found-preview")
    await page.getByRole("button", { name: "Refresh", exact: true }).click()
    await expect
      .poll(() => new URL(frame.url()).pathname)
      .toBe("/not-found-preview")
  })

  test("Workspace Fullscreen, Ctrl+I Inspector, and Collapsed Rail menu", async ({
    page,
  }) => {
    await page.goto("/")
    await hydrated(page)
    await openLayout(page, "Workspace")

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

    // Collapsed rail More actions menu in Overlay opens dialogs (e.g. Import CSS) cleanly.
    await page.getByRole("button", { name: "Themer layout: Workspace" }).click()
    await page.getByRole("menuitemradio", { name: "Overlay" }).click()
    await page.locator('[data-themer-ui] [data-slot="sidebar-trigger"]').click()
    await page
      .locator("[data-themer-ui]")
      .getByRole("button", { name: "More actions" })
      .click()
    await page.getByRole("menuitem", { name: "Import CSS" }).click()
    await expect(page.getByTestId("themer-css-import-dialog")).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(page.getByTestId("themer-css-import-dialog")).toHaveCount(0)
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
    expect(savedPrefs.version).toBe(3)
    expect(savedPrefs.state).toMatchObject({
      colorFormat: "hex",
      packageManager: "yarn",
      themeTransitions: false,
      historyLimit: 10,
      reopenOnLoad: true,
    })
    expect(savedPrefs.state).not.toHaveProperty("tailwindVersion")
    expect(savedPrefs.state).not.toHaveProperty("sidebarColorSync")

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
