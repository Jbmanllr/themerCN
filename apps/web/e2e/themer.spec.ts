import { expect, test, type Page } from "@playwright/test"

import { cleanPreset } from "../lib/brand/clean"
import { expectZeroInlineThemeProps, hydrated, resolveColor } from "./page"
import {
  openToolbarPanel,
  selectToolbarPanel,
  themerToolbar,
} from "./themer-ui"

const pagePrimary = (page: Page) => resolveColor(page, "var(--primary)")
const home = (page: Page) =>
  page.getByRole("heading", { level: 1, name: "Curated Canvas Playground" })

test("the page starts on Clean, and the Themer applying it changes nothing", async ({
  page,
}) => {
  await page.goto("/")
  await hydrated(page)
  await expect(home(page)).toBeVisible()
  await expect(page.locator("html")).toHaveAttribute(
    "data-ui-finish",
    "hairline"
  )
  await expect(page.locator("html")).toHaveAttribute(
    "data-ui-framing",
    "e-unified h-integrated f-integrated"
  )
  await expect(page.locator("style[data-themer-tokens]")).toHaveCount(1)
  await expectZeroInlineThemeProps(page)

  const cleanPrimary = await resolveColor(page, cleanPreset.color.light.primary)
  expect(await pagePrimary(page)).toBe(cleanPrimary)

  const colors = await openToolbarPanel(page, "Colors")
  await expect(
    colors.getByRole("button", { name: /^Primary & Secondary/ })
  ).toBeVisible()
  expect(await pagePrimary(page)).toBe(cleanPrimary)
  await expectZeroInlineThemeProps(page)
})

test(
  "a token edited in the Themer restyles the page and survives a reload",
  { tag: "@smoke" },
  async ({ page }) => {
    await page.goto("/")
    await hydrated(page)
    await expect(home(page)).toBeVisible()
    expect(await pagePrimary(page)).not.toBe("rgb(255, 0, 0)")

    const colors = await openToolbarPanel(page, "Colors")
    await colors.getByRole("button", { name: /^Primary & Secondary/ }).click()
    await colors.getByLabel("Primary", { exact: true }).fill("#ff0000")

    await expect.poll(() => pagePrimary(page)).toBe("rgb(255, 0, 0)")
    await expect(page.locator("style[data-themer-tokens]")).toHaveCount(1)
    await expectZeroInlineThemeProps(page)

    await page.reload()
    await expect(home(page)).toBeVisible()
    expect(await pagePrimary(page)).toBe("rgb(255, 0, 0)")
    await expectZeroInlineThemeProps(page)
  }
)

test(
  "a Layer 2 Container Framing edit updates html[data-ui-framing] and survives a reload",
  { tag: "@smoke" },
  async ({ page }) => {
    await page.goto("/")
    await hydrated(page)
    await expect(page.locator("html")).toHaveAttribute(
      "data-ui-framing",
      "e-unified h-integrated f-integrated"
    )

    const framing = await openToolbarPanel(page, "Framing")
    await framing
      .getByRole("group", { name: "Container Framing" })
      .getByRole("button", { name: /nested/i })
      .click()

    await expect(page.locator("html")).toHaveAttribute(
      "data-ui-framing",
      "e-nested h-nested f-nested"
    )

    await page.reload()
    await expect(home(page)).toBeVisible()
    await expect(page.locator("html")).toHaveAttribute(
      "data-ui-framing",
      "e-nested h-nested f-nested"
    )
  }
)

test("a reload paints the saved Theme in the mode next-themes restores, whatever mode it was saved in", async ({
  page,
}) => {
  await page.goto("/")
  await hydrated(page)
  await expect(home(page)).toBeVisible()

  // Dark primary blue, then light primary red: the Theme is saved in light.
  const colors = await openToolbarPanel(page, "Colors")
  await colors.getByRole("button", { name: /^Primary & Secondary/ }).click()

  await themerToolbar(page)
    .getByRole("button", { name: "Switch to dark mode" })
    .click()
  await expect(page.locator("html")).toHaveClass(/\bdark\b/)
  const darkColors = await selectToolbarPanel(page, "Colors")
  await darkColors.getByLabel("Primary", { exact: true }).fill("#0000ff")
  await expect.poll(() => pagePrimary(page)).toBe("rgb(0, 0, 255)")

  await themerToolbar(page)
    .getByRole("button", { name: "Switch to light mode" })
    .click()
  await expect(page.locator("html")).not.toHaveClass(/\bdark\b/)
  const lightColors = await selectToolbarPanel(page, "Colors")
  await lightColors.getByLabel("Primary", { exact: true }).fill("#ff0000")
  await expect.poll(() => pagePrimary(page)).toBe("rgb(255, 0, 0)")

  // next-themes restores dark on the next load (switched in another tab).
  await page.evaluate(() => localStorage.setItem("theme", "dark"))

  // The first paint: only the inline scripts run (the head script, then
  // next-themes' class script), no bundle and so no Themer.
  await page.route("**/*.js", (route) => route.abort())
  await page.reload()

  await expect(page.locator("html")).toHaveClass(/\bdark\b/)
  await expect(page.locator("style#themercn-restore")).toHaveCount(1)
  await expectZeroInlineThemeProps(page)
  expect(await pagePrimary(page)).toBe("rgb(0, 0, 255)")

  await page.evaluate(() => {
    document.documentElement.classList.replace("dark", "light")
  })
  expect(await pagePrimary(page)).toBe("rgb(255, 0, 0)")
})

test("the font picker reads the Playground's font catalog route", async ({
  page,
}) => {
  await page.goto("/")
  await hydrated(page)

  const typePanel = await openToolbarPanel(page, "Type & Motion")
  await typePanel.getByRole("button", { name: /^Font Families/ }).click()
  await typePanel.getByRole("combobox", { name: "Monospace" }).click()

  const searchInput = page.getByPlaceholder("Search Google fonts...")
  await expect(searchInput).toBeVisible()

  const catalogResponsePromise = page.waitForResponse(
    (res) =>
      res.url().includes("/api/themer/fonts") &&
      new URL(res.url()).searchParams.get("q") === "jetbrains"
  )
  await searchInput.fill("jetbrains")
  const response = await catalogResponsePromise
  expect(response.ok()).toBe(true)

  const body = (await response.json()) as {
    offset: number
    limit: number
    fonts: { family: string }[]
  }
  expect(body).toMatchObject({ offset: 0 })
  expect(body.fonts.map((f) => f.family)).toContain("JetBrains Mono")
  await expect(
    page.getByRole("option", { name: /JetBrains Mono/ }).first()
  ).toBeVisible()
})
