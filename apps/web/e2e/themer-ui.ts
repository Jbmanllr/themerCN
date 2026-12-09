import { expect, type Page } from "@playwright/test"

import { hydrated } from "./page"

// The Themer UI's helpers, shared by the Themer specs. Hydration and colours
// live in page.ts.

const TOOLBAR_PANEL_IDS: Readonly<Record<string, string>> = {
  Colors: "colors",
  Framing: "framing",
  "Finish & Depth": "finish",
  "Type & Motion": "type",
}

export const themerTrigger = (page: Page) =>
  page.getByRole("button", { name: "Open Themer" })

/**
 * Opens the Themer UI and switches it from the default Toolbar to the sidebar
 * Themer layout named `label` ("Workspace", "Overlay", "Push").
 */
export async function openLayout(page: Page, label: string) {
  await switchFromToolbar(page, label)
  await expect(
    page.getByRole("button", { name: `Themer layout: ${label}` })
  ).toBeVisible()
  await expect(
    page.getByRole("button", { name: /^Primary & Secondary/ })
  ).toBeVisible()
}

export const themerToolbar = (page: Page) =>
  page.getByRole("region", { name: "Themer toolbar" })

export const toolbarPanel = (page: Page, id: string) =>
  page.getByTestId(`themer-toolbar-panel-${id}`)

export async function openToolbar(page: Page) {
  await themerTrigger(page).click()
  await expect(themerToolbar(page)).toBeVisible()
}

export async function selectToolbarPanel(page: Page, label: string) {
  await themerToolbar(page).getByRole("button", { name: label }).click()
  const panelId = TOOLBAR_PANEL_IDS[label] ?? label.toLowerCase()
  const popup = toolbarPanel(page, panelId)
  await expect(popup).toBeVisible()
  return popup
}

export async function openToolbarPanel(page: Page, label: string) {
  await openToolbar(page)
  return selectToolbarPanel(page, label)
}

/** Waits until every finite time-based CSS/Web animation on the page has finished. */
export async function waitForAnimations(page: Page) {
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (animation) =>
          animation.timeline !== document.timeline ||
          animation.playState !== "running" ||
          animation.effect?.getTiming().iterations === Infinity
      )
  )
}

async function switchFromToolbar(page: Page, label: string) {
  await openToolbar(page)
  await themerToolbar(page)
    .getByRole("button", { name: "More actions" })
    .click()
  await page.getByRole("menuitem", { name: /^Themer layout:/ }).click()
  await page.getByRole("menuitemradio", { name: label }).click()
}

/**
 * Opens the Settings dialog from the default Toolbar (opening the Toolbar
 * first if the Themer UI is closed) and returns the Settings dialog locator.
 */
export async function openSettings(page: Page) {
  const trigger = page.getByTestId("themer-settings-trigger")
  if (await trigger.isVisible()) {
    await trigger.click()
  } else {
    if (!(await themerToolbar(page).isVisible())) {
      await openToolbar(page)
    }
    await themerToolbar(page)
      .getByRole("button", { name: "More actions" })
      .click()
    await page.getByRole("menuitem", { name: "Settings" }).click()
  }
  const dialog = page.getByTestId("themer-settings-dialog")
  await expect(dialog).toBeVisible()
  return dialog
}

/**
 * Opens the mobile drawer on narrow viewports by waiting for the Themer to
 * mount and toggling its keyboard shortcut. Returns the drawer popup locator
 * once visible.
 */
export async function openMobileDrawer(page: Page) {
  await expect(page.locator("style[data-themer-style]")).toHaveCount(1)
  await page.keyboard.press("Control+Shift+E")
  const popup = page.locator('[data-slot="drawer-popup"]')
  await expect(popup).toBeVisible()
  return popup
}

/**
 * Selects a built-in Preset from PresetSelect's searchable popover.
 */
export async function selectPreset(page: Page, query: string, label: string) {
  await page.getByTestId("themer-preset-trigger").click()
  const popover = page.locator('[data-slot="popover-content"]').last()
  await expect(popover).toBeVisible()
  await popover.getByPlaceholder("Search themes...").fill(query)
  await popover.getByRole("option", { name: label }).first().click()
  await expect(popover).toHaveCount(0)
}

/**
 * Selects one of the three composable ApplyScope shortcuts inside PresetSelect
 * ("full" | "colors-type" | "framing-finish") and optionally locks/unlocks
 * individual domains before closing the popover.
 */
export async function setPresetApplyScope(
  page: Page,
  shortcut: "full" | "colors-type" | "framing-finish",
  options?: {
    toggleDomains?: ReadonlyArray<
      "color" | "typography" | "framing" | "finish" | "interaction"
    >
    keepOpen?: boolean
  }
) {
  await page.getByTestId("themer-preset-trigger").click()
  const popover = page.locator('[data-slot="popover-content"]').last()
  await expect(popover).toBeVisible()
  await popover.getByTestId(`themer-scope-${shortcut}`).click()

  if (options?.toggleDomains && options.toggleDomains.length > 0) {
    const customToggle = popover.getByTestId("themer-scope-custom-toggle")
    if ((await customToggle.getAttribute("aria-expanded")) !== "true") {
      await customToggle.click()
    }
    for (const domain of options.toggleDomains) {
      await popover.getByTestId(`themer-scope-domain-${domain}`).click()
    }
  }

  if (!options?.keepOpen) {
    await page.keyboard.press("Escape")
    await expect(popover).toHaveCount(0)
  }
  return popover
}

/**
 * Opens the 320px Contextual Scope Drawer for `family` from the active Themer
 * panel and optionally switches the Scope `<Select>` to a curated Tier 3
 * component option (`componentLabel`, e.g. `"Card"`).
 */
export async function openScopeDrawer(
  page: Page,
  family: string,
  componentLabel?: string
) {
  await page.getByTestId(`themer-family-chip-${family}`).click()
  const drawer = page.getByTestId(`themer-family-drawer-${family}`)
  await expect(drawer).toBeVisible()

  if (componentLabel) {
    await drawer.getByTestId("themer-drawer-scope-select").click()
    await page
      .getByRole("option", {
        name: new RegExp(`^${componentLabel}(?: \\(\\d+\\))?$`),
      })
      .click()
  }

  return drawer
}

/**
 * Waits for hydration (and so the Themer UI) and for web fonts, then parks
 * the mouse, so nothing shifts or hovers while a page is checked.
 */
export async function settle(page: Page) {
  await hydrated(page)
  await page.evaluate(() => document.fonts.ready)
  await page.mouse.move(0, 0)
}
