import { expect, test, type Locator, type Page } from "@playwright/test"

import {
  expectZeroInlineThemeProps,
  hydrated,
  pageColor,
  resolveColor,
  rootTokenProp,
} from "./page"
import { openToolbarPanel, selectToolbarPanel } from "./themer-ui"

/** Sets a SliderWithInput's numeric input and commits the change. */
async function fillSliderInput(panel: Locator, label: string, value: string) {
  const input = panel.getByRole("spinbutton", { name: label, exact: true })
  await input.fill(value)
}

/** Picks a Google font family in a FontPicker combobox inside the Type & Motion panel. */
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
  const escapedFamily = family.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  const option = popover
    .getByRole("option", { name: new RegExp(`^${escapedFamily}\\b`) })
    .first()
  await expect(option).toBeVisible()
  await option.click()
  // Only the parent Toolbar Type & Motion panel popover stays open.
  await expect(page.locator('[data-slot="popover-content"]')).toHaveCount(1)
}

test.describe("Themer panel controls", () => {
  test("Colors panel: search, validation, text & swatch inputs, Tailwind palette, and HSL Adjustments", async ({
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

    // HSL Adjustments inside Colors panel: seed red primary, apply Grayscale, then adjust all 3 sliders.
    await primaryInput.fill("#ff0000")
    await expect.poll(() => pageColor(page, "--primary")).toBe("rgb(255, 0, 0)")
    await colors.getByRole("button", { name: /^HSL Adjustments/ }).click()
    await colors.getByRole("button", { name: "Show more presets" }).click()
    await expect(
      colors.getByRole("button", { name: "Hide presets" })
    ).toBeVisible()

    await colors.getByRole("button", { name: "Grayscale", exact: true }).click()
    await expect
      .poll(() => pageColor(page, "--primary"))
      .toBe("rgb(128, 128, 128)")

    await fillSliderInput(colors, "Saturation Multiplier", "1")
    await fillSliderInput(colors, "Hue Shift", "120")
    await expect.poll(() => pageColor(page, "--primary")).toBe("rgb(0, 255, 0)")

    await fillSliderInput(colors, "Lightness Multiplier", "0.5")
    await expect.poll(() => pageColor(page, "--primary")).toBe("rgb(0, 128, 0)")
    await expectZeroInlineThemeProps(page)
  })

  test("Type & Motion panel: all four Google Font pickers and Letter Spacing presets + slider/input", async ({
    page,
  }) => {
    // Fulfill Google Fonts CSS instantly so font selection never waits on external network.
    await page.route("https://fonts.googleapis.com/**", (route) =>
      route.fulfill({ status: 200, contentType: "text/css", body: "" })
    )
    await page.goto("/")
    await hydrated(page)
    const typePanel = await openToolbarPanel(page, "Type & Motion")

    // Font Families section: pick a Google font for each of the four slots.
    await typePanel.getByRole("button", { name: /^Font Families/ }).click()
    await pickGoogleFont(page, typePanel, "Monospace", "JetBrains Mono")
    await expect
      .poll(() => rootTokenProp(page, "--font-mono"))
      .toContain("JetBrains Mono")
    await expect(
      page.locator('link[data-themer-font="JetBrains Mono"]')
    ).toHaveCount(1)

    await pickGoogleFont(page, typePanel, "Serif", "Lora", "Serif Fonts")
    await expect
      .poll(() => rootTokenProp(page, "--font-serif"))
      .toContain("Lora")

    await pickGoogleFont(page, typePanel, "Sans-serif", "Inter")
    await expect
      .poll(() => rootTokenProp(page, "--font-sans"))
      .toContain("Inter")

    await pickGoogleFont(page, typePanel, "Heading", "Playfair Display")
    await expect
      .poll(() => rootTokenProp(page, "--font-heading"))
      .toContain("Playfair Display")

    // Letter Spacing section: presets + numeric input + keyboard slider step.
    await typePanel.getByRole("button", { name: /^Letter Spacing/ }).click()
    const presets = typePanel.getByRole("group", {
      name: "Letter spacing presets",
    })
    await presets.getByRole("button", { name: "wider", exact: true }).click()
    await expect
      .poll(() => rootTokenProp(page, "--letter-spacing"))
      .toBe("0.05em")
    await expect
      .poll(() => rootTokenProp(page, "--tracking-normal"))
      .toBe("0.05em")
    await expect
      .poll(() => page.locator("style[data-themer-tokens]").textContent())
      .toContain("letter-spacing: 0.05em;")

    await presets.getByRole("button", { name: "tighter", exact: true }).click()
    await expect
      .poll(() => rootTokenProp(page, "--letter-spacing"))
      .toBe("-0.05em")

    await fillSliderInput(typePanel, "Custom Letter Spacing", "0.08")
    await expect
      .poll(() => rootTokenProp(page, "--letter-spacing"))
      .toBe("0.08em")

    const letterSlider = typePanel.getByRole("slider", {
      name: "Custom Letter Spacing",
      exact: true,
    })
    await letterSlider.focus()
    await page.keyboard.press("ArrowRight")
    await expect
      .poll(() => rootTokenProp(page, "--letter-spacing"))
      .toBe("0.085em")
    await expectZeroInlineThemeProps(page)
  })

  test("Framing and Finish & Depth panels: Border Radius, Base Spacing, and all Shadow controls", async ({
    page,
  }) => {
    await page.goto("/")
    await hydrated(page)

    const framing = await openToolbarPanel(page, "Framing")

    // 1. Border Radius: presets + numeric input + slider step.
    await framing.getByRole("button", { name: /^Border Radius/ }).click()
    const radiusPresets = framing.getByRole("group", { name: "Radius presets" })
    await radiusPresets
      .getByRole("button", { name: "none", exact: true })
      .click()
    await expect.poll(() => rootTokenProp(page, "--radius")).toBe("0")
    await radiusPresets
      .getByRole("button", { name: "full", exact: true })
      .click()
    await expect.poll(() => rootTokenProp(page, "--radius")).toBe("9999px")

    await fillSliderInput(framing, "Custom", "1.25")
    await expect.poll(() => rootTokenProp(page, "--radius")).toBe("1.25rem")
    const radiusSlider = framing.getByRole("slider", {
      name: "Custom",
      exact: true,
    })
    await radiusSlider.focus()
    await page.keyboard.press("ArrowRight")
    await expect.poll(() => rootTokenProp(page, "--radius")).toBe("1.275rem")
    await framing.getByRole("button", { name: /^Border Radius/ }).click()

    // 2. Base Spacing: presets + numeric input + slider step.
    await framing.getByRole("button", { name: /^Base Spacing/ }).click()
    const spacingPresets = framing.getByRole("group", {
      name: "Spacing presets",
    })
    await spacingPresets
      .getByRole("button", { name: "tight", exact: true })
      .click()
    await expect.poll(() => rootTokenProp(page, "--spacing")).toBe("0.15rem")
    await spacingPresets
      .getByRole("button", { name: "relaxed", exact: true })
      .click()
    await expect.poll(() => rootTokenProp(page, "--spacing")).toBe("0.35rem")

    await fillSliderInput(framing, "Custom", "0.3")
    await expect.poll(() => rootTokenProp(page, "--spacing")).toBe("0.3rem")
    const spacingSlider = framing.getByRole("slider", {
      name: "Custom",
      exact: true,
    })
    await spacingSlider.focus()
    await page.keyboard.press("ArrowLeft")
    await expect.poll(() => rootTokenProp(page, "--spacing")).toBe("0.29rem")

    // 3. Relocated Borders & Strokes (with pin preservation across Finish switches) + Shadows in Finish & Depth.
    const finish = await selectToolbarPanel(page, "Finish & Depth")
    const bordersSection = finish.getByTestId("themer-finish-borders")
    await bordersSection
      .getByRole("button", { name: /^Borders & Strokes/ })
      .click()
    await bordersSection
      .getByRole("group", { name: "Border Width presets" })
      .getByRole("button", { name: "2px", exact: true })
      .click()
    await expect.poll(() => rootTokenProp(page, "--border-width")).toBe("2px")
    // Switching Finish preserves pinned Border Width.
    await finish
      .getByRole("group", { name: "Finish" })
      .getByRole("button", { name: "Soft", exact: true })
      .click()
    await expect.poll(() => rootTokenProp(page, "--border-width")).toBe("2px")
    await bordersSection
      .getByRole("button", { name: "Reset Border Width" })
      .click()
    await bordersSection
      .getByRole("button", { name: /^Borders & Strokes/ })
      .click()

    await finish.getByRole("button", { name: /^Shadows/ }).click()
    await finish.getByLabel("Shadow Color", { exact: true }).fill("#ff0000")
    await fillSliderInput(finish, "Opacity", "0.4")
    await fillSliderInput(finish, "Blur", "12")
    await fillSliderInput(finish, "Spread", "4")
    await fillSliderInput(finish, "Offset X", "6")
    await fillSliderInput(finish, "Offset Y", "8")

    await expect(page.locator("style[data-themer-overrides]")).toHaveCount(1)
    await expect
      .poll(() => rootTokenProp(page, "--shadow-md"))
      .toContain("6px 8px 12px 4px")
    await expect.poll(() => rootTokenProp(page, "--shadow-md")).toContain("0.4")
    await expectZeroInlineThemeProps(page)
  })
})
