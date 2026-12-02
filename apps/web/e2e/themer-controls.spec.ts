import { expect, test, type Locator, type Page } from "@playwright/test"

import { hydrated, resolveColor } from "./page"
import { openToolbarPanel, selectToolbarPanel } from "./themer-ui"

const rootStyleProp = (page: Page, property: string) =>
  page.evaluate(
    (prop) => document.documentElement.style.getPropertyValue(prop).trim(),
    property
  )

const pageColor = (page: Page, variable: string) =>
  resolveColor(page, `var(${variable})`)

/** Sets a SliderWithInput's numeric input and commits the change. */
async function fillSliderInput(panel: Locator, label: string, value: string) {
  const input = panel.getByRole("spinbutton", { name: label, exact: true })
  await input.fill(value)
}

/** Picks a Google font family in a FontPicker combobox inside the Typography panel. */
async function pickGoogleFont(
  page: Page,
  panel: Locator,
  slotLabel: string,
  family: string,
  category?: string
) {
  await panel.getByRole("combobox", { name: slotLabel, exact: true }).click()
  const popover = page.locator('[data-slot="popover-content"]').last()
  await expect(popover).toBeVisible()

  if (category) {
    await popover.locator('[data-slot="select-trigger"]').click()
    await page.getByRole("option", { name: category, exact: true }).click()
  }

  const search = popover.getByPlaceholder("Search Google fonts...")
  await search.fill(family)
  const option = popover.getByRole("option", { name: family }).first()
  await expect(option).toBeVisible()
  await option.click()
  // Only the parent Toolbar Typography panel popover stays open.
  await expect(page.locator('[data-slot="popover-content"]')).toHaveCount(1)
}

test.describe("Themer panel controls", () => {
  test("Colors panel: search, validation, text & swatch inputs, Tailwind palette list & grid, and Sidebar Sync", async ({
    page,
  }) => {
    await page.goto("/")
    await hydrated(page)
    const colors = await openToolbarPanel(page, "Colors")

    // Search filters groups, shows empty state on miss, and Clear search restores all groups.
    const search = colors.getByLabel("Search colors", { exact: true })
    await search.fill("destructive")
    await expect(
      colors.locator('[data-color-picker="destructive"]')
    ).toBeVisible()
    await expect(colors.locator('[data-color-picker="chart-1"]')).toHaveCount(0)

    await search.fill("zzzz-no-match")
    await expect(colors.getByText("No colors found")).toBeVisible()
    await colors.getByRole("button", { name: "Clear search" }).click()
    await expect(search).toHaveValue("")

    // Expand Primary & Secondary and verify invalid text rejection vs valid commit.
    await colors.getByRole("button", { name: /^Primary & Secondary/ }).click()
    const primaryInput = colors.getByLabel("Primary", { exact: true })
    const initialPrimary = await pageColor(page, "--primary")
    await primaryInput.fill("not-a-color")
    await expect(primaryInput).toHaveAttribute("aria-invalid", "true")
    expect(await pageColor(page, "--primary")).toBe(initialPrimary)

    await primaryInput.fill("#22c55e")
    await expect(primaryInput).not.toHaveAttribute("aria-invalid", "true")
    await expect
      .poll(() => pageColor(page, "--primary"))
      .toBe("rgb(34, 197, 94)")

    // Native <input type="color"> swatch updates the token live.
    const primarySwatch = colors.getByLabel("Primary colour swatch", {
      exact: true,
    })
    await primarySwatch.fill("#3b82f6")
    await expect
      .poll(() => pageColor(page, "--primary"))
      .toBe("rgb(59, 130, 246)")

    // Tailwind palette popover: List view search + pick, then Palette view swatch pick.
    const primaryPicker = colors.locator('[data-color-picker="primary"]')
    await primaryPicker
      .getByRole("button", { name: "Open Tailwind colors" })
      .click()
    const palette = page.locator('[data-slot="popover-content"]').last()
    await expect(palette).toBeVisible()

    await palette
      .getByPlaceholder("Search Tailwind colors...")
      .fill("amber 500")
    await palette.getByRole("option", { name: "amber-500" }).click()
    await expect(page.locator('[data-slot="popover-content"]')).toHaveCount(1)
    const amber500 = await resolveColor(page, "oklch(76.9% 0.188 70.08)")
    await expect.poll(() => pageColor(page, "--primary")).toBe(amber500)

    await primaryPicker
      .getByRole("button", { name: "Open Tailwind colors" })
      .click()
    const palette2 = page.locator('[data-slot="popover-content"]').last()
    await palette2.getByRole("tab", { name: "Palette view" }).click()
    await palette2
      .getByRole("button", { name: "Select color emerald-500", exact: true })
      .click()
    await expect(page.locator('[data-slot="popover-content"]')).toHaveCount(1)
    const emerald500 = await resolveColor(page, "oklch(69.6% 0.17 162.48)")
    await expect.poll(() => pageColor(page, "--primary")).toBe(emerald500)

    // Sidebar Sync aligns sidebar twins, disables sidebar inputs, and follows base edits.
    await colors.getByRole("button", { name: /^Sidebar/ }).click()
    const syncToggle = colors.getByRole("button", {
      name: "Sync sidebar colors",
    })
    const sidebarPrimaryInput = colors.getByLabel("Sidebar Primary", {
      exact: true,
    })
    await expect(sidebarPrimaryInput).toBeEnabled()

    await syncToggle.click()
    await expect(syncToggle).toHaveAttribute("aria-pressed", "true")
    await expect(sidebarPrimaryInput).toBeDisabled()
    await expect
      .poll(() => pageColor(page, "--sidebar-primary"))
      .toBe(emerald500)

    await primaryInput.fill("#ec4899")
    await expect
      .poll(() => pageColor(page, "--primary"))
      .toBe("rgb(236, 72, 153)")
    await expect
      .poll(() => pageColor(page, "--sidebar-primary"))
      .toBe("rgb(236, 72, 153)")

    await syncToggle.click()
    await expect(syncToggle).toHaveAttribute("aria-pressed", "false")
    await expect(sidebarPrimaryInput).toBeEnabled()
  })

  test("Typography panel: all four Google Font pickers and Letter Spacing presets + slider/input", async ({
    page,
  }) => {
    // Fulfill Google Fonts CSS instantly so font selection never waits on external network.
    await page.route("https://fonts.googleapis.com/**", (route) =>
      route.fulfill({ status: 200, contentType: "text/css", body: "" })
    )
    await page.goto("/")
    await hydrated(page)
    const typography = await openToolbarPanel(page, "Typography")

    // Font Families section: pick a Google font for each of the four slots.
    await typography.getByRole("button", { name: /^Font Families/ }).click()
    await pickGoogleFont(page, typography, "Monospace", "JetBrains Mono")
    await expect
      .poll(() => rootStyleProp(page, "--font-mono"))
      .toContain("JetBrains Mono")
    await expect(
      page.locator('link[data-themer-font="JetBrains Mono"]')
    ).toHaveCount(1)

    await pickGoogleFont(page, typography, "Serif", "Lora", "Serif Fonts")
    await expect
      .poll(() => rootStyleProp(page, "--font-serif"))
      .toContain("Lora")

    await pickGoogleFont(page, typography, "Sans-serif", "Inter")
    await expect
      .poll(() => rootStyleProp(page, "--font-sans"))
      .toContain("Inter")

    await pickGoogleFont(page, typography, "Heading", "Playfair Display")
    await expect
      .poll(() => rootStyleProp(page, "--font-heading"))
      .toContain("Playfair Display")

    // Letter Spacing section: presets + numeric input + keyboard slider step.
    await typography.getByRole("button", { name: /^Letter Spacing/ }).click()
    const presets = typography.getByRole("group", {
      name: "Letter spacing presets",
    })
    await presets.getByRole("button", { name: "wider", exact: true }).click()
    await expect
      .poll(() => rootStyleProp(page, "letter-spacing"))
      .toBe("0.05em")
    await expect
      .poll(() => rootStyleProp(page, "--tracking-normal"))
      .toBe("var(--letter-spacing)")

    await presets.getByRole("button", { name: "tighter", exact: true }).click()
    await expect
      .poll(() => rootStyleProp(page, "letter-spacing"))
      .toBe("-0.05em")

    await fillSliderInput(typography, "Custom Letter Spacing", "0.08")
    await expect
      .poll(() => rootStyleProp(page, "letter-spacing"))
      .toBe("0.08em")

    const letterSlider = typography.getByRole("slider", {
      name: "Custom Letter Spacing",
      exact: true,
    })
    await letterSlider.focus()
    await page.keyboard.press("ArrowRight")
    await expect
      .poll(() => rootStyleProp(page, "letter-spacing"))
      .toBe("0.085em")
  })

  test("Other panel: HSL presets & sliders, Border Radius, Base Spacing, and all Shadow controls", async ({
    page,
  }) => {
    await page.goto("/")
    await hydrated(page)

    // Seed a saturated primary so HSL hue/saturation/lightness shifts are unambiguous.
    const colors = await openToolbarPanel(page, "Colors")
    await colors.getByRole("button", { name: /^Primary & Secondary/ }).click()
    await colors.getByLabel("Primary", { exact: true }).fill("#ff0000")
    await expect.poll(() => pageColor(page, "--primary")).toBe("rgb(255, 0, 0)")

    const other = await selectToolbarPanel(page, "Other")

    // 1. HSL Adjustments: expand preset grid, apply Grayscale, then adjust all 3 sliders/inputs.
    await other.getByRole("button", { name: /^HSL Adjustments/ }).click()
    await other.getByRole("button", { name: "Show more presets" }).click()
    await expect(
      other.getByRole("button", { name: "Hide presets" })
    ).toBeVisible()

    await other.getByRole("button", { name: "Grayscale", exact: true }).click()
    await expect
      .poll(() => pageColor(page, "--primary"))
      .toBe("rgb(128, 128, 128)")

    await fillSliderInput(other, "Saturation Multiplier", "1")
    await fillSliderInput(other, "Hue Shift", "120")
    await expect.poll(() => pageColor(page, "--primary")).toBe("rgb(0, 255, 0)")

    await fillSliderInput(other, "Lightness Multiplier", "0.5")
    await expect.poll(() => pageColor(page, "--primary")).toBe("rgb(0, 128, 0)")

    // Collapse HSL so lower sections stay cleanly in view.
    await other.getByRole("button", { name: /^HSL Adjustments/ }).click()

    // 2. Border Radius: presets + numeric input + slider step.
    await other.getByRole("button", { name: /^Border Radius/ }).click()
    const radiusPresets = other.getByRole("group", { name: "Radius presets" })
    await radiusPresets
      .getByRole("button", { name: "none", exact: true })
      .click()
    await expect.poll(() => rootStyleProp(page, "--radius")).toBe("0")
    await radiusPresets
      .getByRole("button", { name: "full", exact: true })
      .click()
    await expect.poll(() => rootStyleProp(page, "--radius")).toBe("9999px")

    await fillSliderInput(other, "Custom", "1.25")
    await expect.poll(() => rootStyleProp(page, "--radius")).toBe("1.25rem")
    const radiusSlider = other.getByRole("slider", {
      name: "Custom",
      exact: true,
    })
    await radiusSlider.focus()
    await page.keyboard.press("ArrowRight")
    await expect.poll(() => rootStyleProp(page, "--radius")).toBe("1.275rem")
    await other.getByRole("button", { name: /^Border Radius/ }).click()

    // 3. Base Spacing: presets + numeric input + slider step.
    await other.getByRole("button", { name: /^Base Spacing/ }).click()
    const spacingPresets = other.getByRole("group", { name: "Spacing presets" })
    await spacingPresets
      .getByRole("button", { name: "tight", exact: true })
      .click()
    await expect.poll(() => rootStyleProp(page, "--spacing")).toBe("0.15rem")
    await spacingPresets
      .getByRole("button", { name: "relaxed", exact: true })
      .click()
    await expect.poll(() => rootStyleProp(page, "--spacing")).toBe("0.35rem")

    await fillSliderInput(other, "Custom", "0.3")
    await expect.poll(() => rootStyleProp(page, "--spacing")).toBe("0.3rem")
    const spacingSlider = other.getByRole("slider", {
      name: "Custom",
      exact: true,
    })
    await spacingSlider.focus()
    await page.keyboard.press("ArrowLeft")
    await expect.poll(() => rootStyleProp(page, "--spacing")).toBe("0.29rem")
    await other.getByRole("button", { name: /^Base Spacing/ }).click()

    // 4. Shadows: color + all five sliders/inputs + override stylesheet injection.
    await other.getByRole("button", { name: /^Shadows/ }).click()
    await other.getByLabel("Shadow Color", { exact: true }).fill("#ff0000")
    await fillSliderInput(other, "Opacity", "0.4")
    await fillSliderInput(other, "Blur", "12")
    await fillSliderInput(other, "Spread", "4")
    await fillSliderInput(other, "Offset X", "6")
    await fillSliderInput(other, "Offset Y", "8")

    await expect(page.locator("style[data-themer-overrides]")).toHaveCount(1)
    await expect
      .poll(() => rootStyleProp(page, "--shadow-md"))
      .toContain("6px 8px 12px 4px")
    await expect.poll(() => rootStyleProp(page, "--shadow-md")).toContain("0.4")
  })
})
