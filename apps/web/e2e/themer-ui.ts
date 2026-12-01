import { expect, type Page } from "@playwright/test"

import { hydrated } from "./page"

// The Themer UI's helpers, shared by the Themer specs. Hydration, colours and
// accessible queries live in page.ts.

/** The floating button that opens the Themer UI. */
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

/** The Toolbar layout's bar. */
export const themerToolbar = (page: Page) =>
  page.getByRole("region", { name: "Themer toolbar" })

/** The Toolbar's popup for the panel group `id` (colors, typography, other). */
export const toolbarPanel = (page: Page, id: string) =>
  page.getByTestId(`themer-toolbar-panel-${id}`)

/**
 * Opens the Themer UI in the default Toolbar layout and waits for the bar.
 */
export async function openToolbar(page: Page) {
  await themerTrigger(page).click()
  await expect(themerToolbar(page)).toBeVisible()
}

/**
 * Opens the Toolbar and the popup of its panel group `label` ("Colors",
 * "Typography", "Other"), and returns the popup once it shows.
 */
export async function openToolbarPanel(page: Page, label: string) {
  await openToolbar(page)
  await themerToolbar(page).getByRole("button", { name: label }).click()
  const popup = toolbarPanel(page, label.toLowerCase())
  await expect(popup).toBeVisible()
  return popup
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
 * Opens the mobile drawer on viewports where the floating trigger is hidden
 * (`< sm` / 640px) by waiting for the Themer to mount and toggling its
 * keyboard shortcut. Returns the drawer popup locator once visible.
 */
export async function openMobileDrawer(page: Page) {
  await expect(page.locator("style[data-themer-style]")).toHaveCount(1)
  await page.keyboard.press("Control+Shift+E")
  const popup = page.locator('[data-slot="drawer-popup"]')
  await expect(popup).toBeVisible()
  return popup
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
