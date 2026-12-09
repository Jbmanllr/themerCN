import AxeBuilder from "@axe-core/playwright"
import { expect, test, type Page } from "@playwright/test"

import {
  openLayout,
  openMobileDrawer,
  openScopeDrawer,
  openSettings,
  openToolbar,
  openToolbarPanel,
  settle,
} from "./themer-ui"

// WCAG 2.0–2.2 A and AA rules (colour contrast included). Only serious and
// critical violations fail; minor and moderate ones are left to review.
async function blockingViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze()
  return results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => ({
      rule: v.id,
      impact: v.impact,
      help: v.help,
      targets: v.nodes.map((node) => node.target.join(" ")),
    }))
}

async function settlePage(page: Page) {
  await expect(page.locator("main#main")).toBeVisible({ timeout: 15_000 })
  await settle(page)
}

test.describe.configure({ mode: "parallel", timeout: 60_000 })

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} mode`, () => {
    test.use({ colorScheme })

    test(`/ has no serious or critical axe violations`, async ({ page }) => {
      await page.goto("/")
      await settlePage(page)
      expect(await blockingViolations(page)).toEqual([])
    })

    test(
      `/this-page-does-not-exist has no serious or critical axe violations`,
      { tag: "@playground" },
      async ({ page }) => {
        await page.goto("/this-page-does-not-exist")
        await settlePage(page)
        expect(await blockingViolations(page)).toEqual([])
      }
    )
  })
}

test(
  "/ Live Theme Island with open dark-island Popover and Select has no serious or critical axe violations",
  { tag: "@playground" },
  async ({ page }) => {
    await page.goto("/")
    await settlePage(page)
    await expect(page.getByTestId("playground-dark-island")).toBeVisible()
    await expect(
      page.getByTestId("playground-nested-light-island")
    ).toBeVisible()

    await page.getByTestId("dark-island-popover-trigger").click()
    await expect(page.getByTestId("dark-island-popover-content")).toBeVisible()
    expect(await blockingViolations(page)).toEqual([])
    await page.keyboard.press("Escape")

    await page.getByTestId("dark-island-select-trigger").click()
    await expect(page.getByTestId("dark-island-select-content")).toBeVisible()
    expect(await blockingViolations(page)).toEqual([])
    await page.keyboard.press("Escape")
  }
)

test(
  "/ with high-contrast Ink preset has no serious or critical axe violations",
  { tag: "@playground" },
  async ({ page }) => {
    await page.goto("/")
    await settlePage(page)
    await openToolbar(page)
    await page.getByTestId("themer-preset-trigger").click()
    const popover = page.locator('[data-slot="popover-content"]').last()
    await expect(popover).toBeVisible()
    await popover.getByPlaceholder("Search themes...").fill("Ink")
    await popover.getByRole("option", { name: /^Ink/ }).first().click()
    await page.getByRole("button", { name: "Close Themer" }).click()
    expect(await blockingViolations(page)).toEqual([])
  }
)

test("the open Workspace has no serious or critical axe violations", async ({
  page,
}) => {
  await page.goto("/")
  await settlePage(page)
  await openLayout(page, "Workspace")
  expect(await blockingViolations(page)).toEqual([])
})

test("the open mobile drawer has no serious or critical axe violations", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/")
  await expect(page.locator("main#main")).toBeVisible({ timeout: 15_000 })
  await page.evaluate(() => document.fonts.ready)
  await openMobileDrawer(page)
  expect(await blockingViolations(page)).toEqual([])
})

test("the open Overlay has no serious or critical axe violations", async ({
  page,
}) => {
  await page.goto("/")
  await settlePage(page)
  await openLayout(page, "Overlay")
  expect(await blockingViolations(page)).toEqual([])
})

test("the open Push has no serious or critical axe violations", async ({
  page,
}) => {
  await page.goto("/")
  await settlePage(page)
  await openLayout(page, "Push")
  expect(await blockingViolations(page)).toEqual([])
})

test("the open Toolbar and its panel popup have no serious or critical axe violations", async ({
  page,
}) => {
  await page.goto("/")
  await settlePage(page)
  const colors = await openToolbarPanel(page, "Colors")
  await expect(
    colors.getByRole("button", { name: /^Primary & Secondary/ })
  ).toBeVisible()
  expect(await blockingViolations(page)).toEqual([])
})

test("the open 320px Contextual Scope Drawer (Card scope) has no serious or critical axe violations", async ({
  page,
}) => {
  await page.goto("/")
  await settlePage(page)
  await openLayout(page, "Overlay")

  const drawer = await openScopeDrawer(page, "cards", "Card")
  await expect(drawer.getByTestId("themer-drawer-field-radius")).toBeVisible()
  await expect(
    drawer.getByTestId("themer-drawer-family-level-pointer")
  ).toBeVisible()
  expect(await blockingViolations(page)).toEqual([])
})

test("the open Guardrails dialog (Normative, Advisory Physics & Preview Harmonize, OS Simulators) has no serious or critical axe violations", async ({
  page,
}) => {
  await page.goto("/")
  await settlePage(page)
  await openLayout(page, "Workspace")

  // Trigger a harmonizable physics conflict so Preview Harmonize is active during audit.
  await page.getByRole("tab", { name: "Finish & Depth" }).click()
  await page.getByRole("button", { name: /^Surface Physics Precision/ }).click()
  await page
    .getByRole("group", { name: "Material" })
    .getByRole("button", { name: "Liquid-Glass", exact: true })
    .click()
  await page
    .getByRole("group", { name: "Surface Contour" })
    .getByRole("button", { name: "Pillow", exact: true })
    .click()

  await page.getByTestId("themer-guardrails-pill").click()
  const dialog = page.getByRole("dialog", { name: "Guardrails" })
  await expect(dialog).toBeVisible()
  expect(await blockingViolations(page), "Normative · Contrast").toEqual([])

  await dialog.getByTestId("themer-guardrails-tab-physics").click()
  await expect(
    dialog.getByTestId("themer-guardrails-advisory-zone")
  ).toBeVisible()
  await dialog.getByTestId("themer-guardrails-preview-harmonize").click()
  await expect(
    dialog.getByTestId("themer-guardrails-harmonize-preview")
  ).toBeVisible()
  expect(
    await blockingViolations(page),
    "Advisory · Physics & W (Preview Harmonize)"
  ).toEqual([])
  await dialog.getByTestId("themer-guardrails-cancel-harmonize").click()

  await dialog.getByTestId("themer-guardrails-tab-simulators").click()
  expect(await blockingViolations(page), "OS Simulators").toEqual([])
})

test("the 53-entry Color Palette visual swatch grid meets WCAG contrast, keyboard navigation, and ARIA semantics", async ({
  page,
}) => {
  await page.goto("/")
  await settlePage(page)
  await openLayout(page, "Overlay")

  const sidebar = page.getByTestId("themer-ui")
  const moodGroup = sidebar.getByRole("group", { name: "Palette mood filter" })
  await expect(moodGroup).toBeVisible()

  const grid = sidebar.getByTestId("themer-palette-grid")
  await expect(grid).toBeVisible()
  const swatches = grid.getByRole("button")
  expect(await swatches.count()).toBeGreaterThanOrEqual(53)

  // Every swatch exposes aria-pressed state and is keyboard-focusable without mutating storage.
  const firstSwatch = swatches.first()
  await expect(firstSwatch).toHaveAttribute("aria-pressed", /^(true|false)$/)
  const secondSwatch = swatches.nth(1)
  await secondSwatch.focus()
  await expect(secondSwatch).toBeFocused()
  await page.keyboard.press("Escape")

  // Mood filtering updates visible count cleanly and restores All.
  await sidebar.getByTestId("themer-palette-mood-warm").click()
  const warmCount = await swatches.count()
  expect(warmCount).toBeGreaterThan(0)
  expect(warmCount).toBeLessThan(53)
  await sidebar.getByTestId("themer-palette-mood-all").click()
  expect(await swatches.count()).toBeGreaterThanOrEqual(53)

  // Brand Accent row exposes accessible swatch buttons and labelled custom input.
  await expect(
    sidebar.getByRole("button", { name: "Apply Indigo brand accent" })
  ).toBeVisible()
  await expect(
    sidebar.getByRole("textbox", { name: "Custom brand accent" })
  ).toBeVisible()

  expect(await blockingViolations(page)).toEqual([])
})

test("the Settings dialog has no serious or critical axe violations across all four tabs", async ({
  page,
}) => {
  await page.goto("/")
  await settlePage(page)
  const dialog = await openSettings(page)

  for (const tabLabel of [
    "Layout & Display",
    "Floating Button",
    "Editor & Export",
    "Shortcuts & Reset",
  ]) {
    await dialog.getByRole("tab", { name: tabLabel }).click()
    await expect(dialog.getByRole("tab", { name: tabLabel })).toHaveAttribute(
      "aria-selected",
      "true"
    )
    expect(await blockingViolations(page), tabLabel).toEqual([])
  }
})

// WCAG 2.1.4: no single-letter shortcut. Speech input dictating a "d" must not
// flip the colour mode; the Themer's mode control is the way to switch.
test("pressing d changes nothing", { tag: "@playground" }, async ({ page }) => {
  await page.goto("/")
  await settlePage(page)
  const html = page.locator("html")
  const before = await html.getAttribute("class")

  await page.keyboard.press("d")
  // Give a listener a frame to commit a change before asserting none came.
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve))
      )
  )

  expect(await html.getAttribute("class")).toBe(before)
  expect(await page.evaluate(() => localStorage.getItem("theme"))).toBeNull()
})
