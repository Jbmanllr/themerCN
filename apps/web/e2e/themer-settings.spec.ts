import { expect, test } from "@playwright/test"

import { hydrated, resolveColor } from "./page"
import {
  openMobileDrawer,
  openSettings,
  openToolbarPanel,
  themerToolbar,
  themerTrigger,
  toolbarPanel,
} from "./themer-ui"

test.describe("Themer Settings", () => {
  test("controls floating trigger visibility across real viewport widths and positions all four corners", async ({
    page,
  }) => {
    // Default: visible on phones (xs, 390px) as well as desktop, at bottom-right.
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto("/")
    await hydrated(page)

    const trigger = themerTrigger(page)
    await expect(trigger).toBeVisible()
    const mobileBox = await trigger.boundingBox()
    expect(mobileBox).not.toBeNull()
    expect(Math.round(mobileBox!.width)).toBe(40)
    expect(Math.round(mobileBox!.height)).toBe(40)
    expect(mobileBox!.x + mobileBox!.width).toBeGreaterThan(390 - 24)
    expect(mobileBox!.y + mobileBox!.height).toBeGreaterThan(844 - 24)
    const iconBox = await trigger.locator("svg").boundingBox()
    expect(iconBox).not.toBeNull()
    expect(Math.round(iconBox!.width)).toBe(16)
    expect(Math.round(iconBox!.height)).toBe(16)

    // Switch to desktop, open Settings -> Floating Button.
    await page.setViewportSize({ width: 1440, height: 900 })
    const dialog = await openSettings(page)
    await dialog.getByRole("tab", { name: "Floating Button" }).click()

    // Apply "Desktop (>= lg)" preset: hidden at md (768px), visible at lg (1024px) & 2xl (1536px).
    await dialog.getByTestId("themer-settings-trigger-preset-desktop").click()

    // Close Settings and Themer to verify live trigger visibility across breakpoints.
    await dialog.getByRole("button", { name: "Close" }).click()
    await themerToolbar(page)
      .getByRole("button", { name: "Close Themer" })
      .click()

    await page.setViewportSize({ width: 768, height: 900 })
    await expect(trigger).toBeHidden()

    await page.setViewportSize({ width: 1024, height: 900 })
    await expect(trigger).toBeVisible()

    await page.setViewportSize({ width: 1536, height: 900 })
    await expect(trigger).toBeVisible()

    // Test all four corners at 1440x900 with real boundingBox geometry (~16px inset).
    await page.setViewportSize({ width: 1440, height: 900 })
    for (const corner of [
      "top-left",
      "top-right",
      "bottom-left",
      "bottom-right",
    ] as const) {
      const settings = await openSettings(page)
      await settings.getByRole("tab", { name: "Floating Button" }).click()
      await settings.getByTestId("themer-settings-trigger-preset-all").click()
      await settings
        .getByTestId(`themer-settings-trigger-corner-${corner}`)
        .click()
      await settings.getByRole("button", { name: "Close" }).click()
      await themerToolbar(page)
        .getByRole("button", { name: "Close Themer" })
        .click()

      await expect(trigger).toBeVisible()
      const box = await trigger.boundingBox()
      expect(box, corner).not.toBeNull()

      if (corner.startsWith("top")) {
        expect(box!.y, corner).toBeGreaterThanOrEqual(12)
        expect(box!.y, corner).toBeLessThanOrEqual(24)
      } else {
        expect(900 - (box!.y + box!.height), corner).toBeGreaterThanOrEqual(12)
        expect(900 - (box!.y + box!.height), corner).toBeLessThanOrEqual(24)
      }

      if (corner.endsWith("left")) {
        expect(box!.x, corner).toBeGreaterThanOrEqual(12)
        expect(box!.x, corner).toBeLessThanOrEqual(24)
      } else {
        expect(1440 - (box!.x + box!.width), corner).toBeGreaterThanOrEqual(12)
        expect(1440 - (box!.x + box!.width), corner).toBeLessThanOrEqual(24)
      }
    }
  })

  test("enforces default md (768px) breakpoint, contextual 768px sidebar floor vs compact narrow Toolbar, and keeps Settings open across transitions", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 768, height: 900 })
    await page.goto("/")
    await hydrated(page)

    // Default md (768px): desktop Toolbar at 768px, mobile drawer at 767px.
    await themerTrigger(page).click()
    await expect(themerToolbar(page)).toBeVisible()
    await expect(page.locator('[data-slot="drawer-popup"]')).toHaveCount(0)

    await page.setViewportSize({ width: 767, height: 900 })
    await expect(page.locator('[data-slot="drawer-popup"]')).toBeVisible()
    await expect(themerToolbar(page)).toHaveCount(0)

    // Open Settings from drawer header and choose sm (640px).
    const dialog = await openSettings(page)
    await dialog.getByTestId("themer-settings-mobile-breakpoint-select").click()
    await page.getByTestId("themer-settings-mobile-breakpoint-sm").click()

    // At 680px with Toolbar, compact responsive Toolbar renders inside viewport while Settings stays open!
    await page.setViewportSize({ width: 680, height: 900 })
    await expect(dialog).toBeVisible()
    await expect(themerToolbar(page)).toBeVisible()
    const toolbarBox = await themerToolbar(page).boundingBox()
    expect(toolbarBox).not.toBeNull()
    expect(toolbarBox!.width).toBeLessThanOrEqual(680)

    // Switch layout from Toolbar to Overlay at 680px -> 768px sidebar floor switches to MobileDrawer
    // with an inline notice while Settings stays open.
    await dialog.getByTestId("themer-settings-layout-option-overlay").click()
    await expect(dialog).toBeVisible()
    await expect(
      dialog.getByTestId("themer-settings-sidebar-floor-notice")
    ).toBeVisible()
    await expect(page.locator('[data-slot="drawer-popup"]')).toBeVisible()
  })

  test("shifts page from right for right-docked Push with clean style restoration and flips bottom Toolbar popups upward", async ({
    page,
  }) => {
    await page.goto("/")
    await hydrated(page)

    const dialog = await openSettings(page)
    await dialog.getByTestId("themer-settings-layout-option-push").click()
    await dialog.getByTestId("themer-settings-sidebar-side-right").click()
    await dialog.getByRole("button", { name: "Close" }).click()

    // Right-docked Push applies physical margin-right and --themer-inset-right on <html>.
    const htmlRightInset = () =>
      page.evaluate(() => ({
        marginRight:
          document.documentElement.style.getPropertyValue("margin-right"),
        insetRight: document.documentElement.style.getPropertyValue(
          "--themer-inset-right"
        ),
        marginLeft:
          document.documentElement.style.getPropertyValue("margin-left"),
        insetLeft: document.documentElement.style.getPropertyValue(
          "--themer-inset-left"
        ),
      }))

    await expect.poll(htmlRightInset).toEqual({
      marginRight: "20rem",
      insetRight: "20rem",
      marginLeft: "",
      insetLeft: "",
    })

    // Sidebar sits at the right edge of the 1440px viewport.
    const sidebarBox = await page
      .locator('[data-testid="themer-ui"] [data-slot="sidebar-container"]')
      .boundingBox()
    expect(sidebarBox).not.toBeNull()
    expect(sidebarBox!.x + sidebarBox!.width).toBeGreaterThanOrEqual(1438)

    // Switch to Toolbar + bottom position -> Push right styles are restored cleanly!
    const settingsAgain = await openSettings(page)
    await settingsAgain
      .getByTestId("themer-settings-layout-option-toolbar")
      .click()
    await settingsAgain
      .getByTestId("themer-settings-toolbar-position-bottom")
      .click()
    await settingsAgain.getByRole("button", { name: "Close" }).click()

    await expect.poll(htmlRightInset).toEqual({
      marginRight: "",
      insetRight: "",
      marginLeft: "",
      insetLeft: "",
    })

    const bar = themerToolbar(page)
    await expect(bar).toBeVisible()
    const barBox = await bar.boundingBox()
    expect(barBox).not.toBeNull()
    expect(barBox!.y + barBox!.height).toBeGreaterThan(860)

    // Colors popover opens upward above the bottom Toolbar.
    const colorsButton = bar.getByRole("button", { name: "Colors" })
    const colorsButtonBox = await colorsButton.boundingBox()
    expect(colorsButtonBox).not.toBeNull()
    await colorsButton.click()
    const colorsPopup = toolbarPanel(page, "colors")
    await expect(colorsPopup).toBeVisible()
    await expect(colorsPopup).toHaveAttribute("data-side", "top")
    await expect
      .poll(async () => {
        const box = await colorsPopup.boundingBox()
        return box ? box.y + box.height : Number.POSITIVE_INFINITY
      })
      .toBeLessThanOrEqual(colorsButtonBox!.y)
    const colorsBox = await colorsPopup.boundingBox()
    expect(colorsBox!.y).toBeGreaterThanOrEqual(0)

    // Preset picker opens upward above the bottom Toolbar.
    const presetTrigger = bar.getByTestId("themer-preset-trigger")
    const presetTriggerBox = await presetTrigger.boundingBox()
    expect(presetTriggerBox).not.toBeNull()
    await presetTrigger.click()
    const presetPopup = page.locator('[data-slot="popover-content"]').last()
    await expect(presetPopup).toBeVisible()
    await expect(presetPopup).toHaveAttribute("data-side", "top")
    await expect
      .poll(async () => {
        const box = await presetPopup.boundingBox()
        return box ? box.y + box.height : Number.POSITIVE_INFINITY
      })
      .toBeLessThanOrEqual(presetTriggerBox!.y)
    const presetBox = await presetPopup.boundingBox()
    expect(presetBox!.y).toBeGreaterThanOrEqual(0)
  })

  test("lets mobile drawer default to non-modal (Host page scrollable/interactive) and locks interaction when switched to modal", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto("/")
    await hydrated(page)

    const popup = await openMobileDrawer(page)
    await expect(page.locator('[data-slot="drawer-overlay"]')).toHaveCount(0)

    // Host page can be scrolled while non-modal drawer is open.
    const scrolled = await page.evaluate(() => {
      window.scrollTo(0, 200)
      return {
        scrollY: window.scrollY,
        overflow: document.body.style.overflow,
      }
    })
    expect(scrolled.scrollY).toBeGreaterThan(0)
    expect(scrolled.overflow).not.toBe("hidden")

    // Clicking above the non-modal drawer keeps the drawer open.
    await page.mouse.click(195, 40)
    await expect(popup).toBeVisible()

    // Switch to Modal in Settings -> body scroll locks and backdrop appears.
    const dialog = await openSettings(page)
    await dialog.getByTestId("themer-settings-drawer-mode-modal").click()
    await dialog.getByRole("button", { name: "Close" }).click()
    await expect(dialog).toHaveCount(0)

    await expect(page.locator('[data-slot="drawer-overlay"]')).toBeVisible()
    expect(await page.evaluate(() => document.body.style.overflow)).toBe(
      "hidden"
    )

    // Clicking the backdrop above the modal drawer dismisses it and restores body overflow.
    await page.mouse.click(195, 40)
    await expect(popup).toHaveCount(0)
    expect(await page.evaluate(() => document.body.style.overflow)).not.toBe(
      "hidden"
    )
  })

  test("supports keyboard tab navigation and both Reset flows across a real page reload", async ({
    page,
  }) => {
    await page.goto("/")
    await hydrated(page)

    const initialPrimary = await resolveColor(page, "var(--primary)")

    // Edit primary color via Toolbar -> Colors so the Theme diverges from Clean.
    const colors = await openToolbarPanel(page, "Colors")
    await colors.getByRole("button", { name: /^Primary & Secondary/ }).click()
    await colors.getByLabel("Primary", { exact: true }).fill("#22c55e")
    const editedPrimary = await resolveColor(page, "#22c55e")
    await expect
      .poll(() => resolveColor(page, "var(--primary)"))
      .toBe(editedPrimary)

    // Open Settings and verify keyboard arrow navigation across tabs.
    const dialog = await openSettings(page)
    const layoutTab = dialog.getByRole("tab", { name: "Layout & Display" })
    await layoutTab.focus()
    await page.keyboard.press("ArrowRight")
    await expect(
      dialog.getByRole("tab", { name: "Floating Button" })
    ).toBeFocused()

    // Change a setting (toolbarPosition = bottom), then run "Reset settings".
    await layoutTab.click()
    await dialog.getByTestId("themer-settings-toolbar-position-bottom").click()
    await expect(
      page.locator('[data-themer-layout="toolbar"]')
    ).toHaveAttribute("data-toolbar-position", "bottom")

    await dialog.getByRole("tab", { name: "Shortcuts & Reset" }).click()
    await dialog.getByTestId("themer-settings-reset-preferences").click()
    // Toolbar returns to top immediately, while edited Theme persists across reload.
    await expect(
      page.locator('[data-themer-layout="toolbar"]')
    ).toHaveAttribute("data-toolbar-position", "top")
    await dialog.getByRole("button", { name: "Close" }).click()
    const resetBarBox = await themerToolbar(page).boundingBox()
    expect(resetBarBox).not.toBeNull()
    expect(resetBarBox!.y).toBeLessThan(40)

    await page.reload()
    await hydrated(page)
    expect(await resolveColor(page, "var(--primary)")).toBe(editedPrimary)

    // Now confirm "Reset all data" -> Theme resets to Clean and storage clears across reload.
    const dialogAfterReload = await openSettings(page)
    await dialogAfterReload
      .getByRole("tab", { name: "Shortcuts & Reset" })
      .click()
    await dialogAfterReload.getByTestId("themer-settings-reset-all").click()
    await expect(
      page.getByTestId("themer-settings-reset-all-dialog")
    ).toBeVisible()
    await page.getByTestId("themer-settings-reset-all-confirm").click()

    await expect
      .poll(() => resolveColor(page, "var(--primary)"))
      .toBe(initialPrimary)
    const storageAfterReset = await page.evaluate(() => ({
      editor: localStorage.getItem("themercn:editor"),
      preferences: localStorage.getItem("themercn:preferences"),
    }))
    expect(storageAfterReset).toEqual({ editor: null, preferences: null })

    await page.reload()
    await hydrated(page)
    expect(await resolveColor(page, "var(--primary)")).toBe(initialPrimary)
  })

  test("keeps Themer UI in neutral default light/dark theme while Host page and Workspace Preview show the active Theme, and switches live to Active theme", async ({
    page,
  }) => {
    await page.goto("/")
    await hydrated(page)

    const resolveOn = (selector: string, prop: string) =>
      resolveColor(page, `var(${prop})`, selector)

    const radiusOn = (selector: string) =>
      page.evaluate((sel) => {
        const el = document.querySelector<HTMLElement>(sel)
        if (!el) throw new Error(`missing element: ${sel}`)
        const probe = document.createElement("div")
        probe.style.borderRadius = "var(--radius)"
        el.append(probe)
        const radius = getComputedStyle(probe).borderRadius
        probe.remove()
        return radius
      }, selector)

    const fontOn = (selector: string) =>
      page.evaluate((sel) => {
        const el = document.querySelector<HTMLElement>(sel)
        if (!el) throw new Error(`missing element: ${sel}`)
        return getComputedStyle(el).fontFamily
      }, selector)

    const defaultLightPrimary = await resolveColor(page, "oklch(0.205 0 0)")
    const defaultLightBg = await resolveColor(page, "oklch(1 0 0)")
    const defaultDarkPrimary = await resolveColor(page, "oklch(0.922 0 0)")
    const defaultDarkBg = await resolveColor(page, "oklch(0.145 0 0)")

    const cleanLightPrimary = await resolveColor(page, "var(--primary)")
    const cleanLightBg = await resolveColor(page, "var(--background)")
    expect(cleanLightPrimary).not.toBe(defaultLightPrimary)
    expect(cleanLightBg).not.toBe(defaultLightBg)

    // Default mode in Toolbar: bar uses neutral default theme, while <html> stays Clean.
    await themerTrigger(page).click()
    await expect(themerToolbar(page)).toBeVisible()
    const toolbarSel = '[role="region"][aria-label="Themer toolbar"]'
    expect(await resolveOn(toolbarSel, "--primary")).toBe(defaultLightPrimary)
    expect(await resolveOn(toolbarSel, "--background")).toBe(defaultLightBg)
    expect(await fontOn(toolbarSel)).not.toContain("Inter")
    expect(await fontOn("body")).toContain("Inter")

    // Switch to Workspace: sidebar keeps neutral default, Workspace Preview inherits Clean!
    const dialog = await openSettings(page)
    await dialog.getByTestId("themer-settings-layout-option-workspace").click()
    await dialog.getByRole("button", { name: "Close" }).click()

    const sidebarSel =
      '[data-testid="themer-ui"] [data-slot="sidebar-container"]'
    const previewSel = '[data-testid="themer-preview"] section > div'
    await expect(page.locator(sidebarSel)).toBeVisible()
    await expect(page.locator(previewSel)).toBeVisible()

    expect(await resolveOn(sidebarSel, "--primary")).toBe(defaultLightPrimary)
    expect(await resolveOn(sidebarSel, "--background")).toBe(defaultLightBg)
    expect(await resolveOn(previewSel, "--primary")).toBe(cleanLightPrimary)
    expect(await resolveOn(previewSel, "--background")).toBe(cleanLightBg)
    // Derived `--radius-xl` on SidebarHeader/SidebarContent stays neutral (0.625rem * 1.4 = 14px)
    // even though Clean's active Theme sets `--radius: 0.75rem` (12px, xl = 16.8px).
    expect(await radiusOn(`${sidebarSel} [data-slot="sidebar-content"]`)).toBe(
      "14px"
    )
    expect(await radiusOn(previewSel)).toBe("12px")

    // Toggle dark mode: sidebar switches to neutral dark, preview switches to Clean dark.
    await page.getByTestId("themer-mode-toggle").click()
    await expect(page.locator("html")).toHaveClass(/\bdark\b/)
    const cleanDarkPrimary = await resolveColor(page, "var(--primary)")
    const cleanDarkBg = await resolveColor(page, "var(--background)")
    const cleanDarkAccent = await resolveColor(page, "var(--accent)")
    const defaultDarkAccent = await resolveColor(page, "oklch(0.269 0 0)")
    expect(cleanDarkBg).not.toBe(defaultDarkBg)
    expect(cleanDarkAccent).not.toBe(defaultDarkAccent)

    await expect
      .poll(() => resolveOn(sidebarSel, "--background"))
      .toBe(defaultDarkBg)
    expect(await resolveOn(sidebarSel, "--primary")).toBe(defaultDarkPrimary)
    expect(await resolveOn(previewSel, "--background")).toBe(cleanDarkBg)
    expect(await resolveOn(previewSel, "--primary")).toBe(cleanDarkPrimary)

    // Switch Themer UI theme to "Active theme": sidebar immediately adopts Clean dark & Inter font.
    const settingsForActive = await openSettings(page)
    await settingsForActive
      .getByTestId("themer-settings-themer-theme-active")
      .click()
    await settingsForActive.getByRole("button", { name: "Close" }).click()

    await expect
      .poll(() => resolveOn(sidebarSel, "--background"))
      .toBe(cleanDarkBg)
    expect(await resolveOn(sidebarSel, "--primary")).toBe(cleanDarkPrimary)
    expect(await fontOn(sidebarSel)).toContain("Inter")

    // Preference persists across reload.
    await page.reload()
    await hydrated(page)
    await themerTrigger(page).click()
    await expect(page.locator(sidebarSel)).toBeVisible()
    expect(await resolveOn(sidebarSel, "--background")).toBe(cleanDarkBg)

    // Switching back to "Default" immediately restores neutral dark.
    const settingsForDefault = await openSettings(page)
    await settingsForDefault
      .getByTestId("themer-settings-themer-theme-default")
      .click()
    await settingsForDefault.getByRole("button", { name: "Close" }).click()
    await expect
      .poll(() => resolveOn(sidebarSel, "--background"))
      .toBe(defaultDarkBg)
    expect(await resolveOn(sidebarSel, "--primary")).toBe(defaultDarkPrimary)
  })
})
