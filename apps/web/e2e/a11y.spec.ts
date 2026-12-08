import AxeBuilder from "@axe-core/playwright"
import { expect, test, type Page } from "@playwright/test"

import {
  openLayout,
  openMobileDrawer,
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
  "/ with Split L/D expanded has no serious or critical axe violations",
  { tag: "@playground" },
  async ({ page }) => {
    await page.goto("/")
    await settlePage(page)
    await page
      .getByTestId("playground-topbar")
      .getByRole("button", { name: "Split L/D" })
      .click()
    await expect(page.getByTestId("playground-split-specimen")).toBeVisible()
    expect(await blockingViolations(page)).toEqual([])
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
