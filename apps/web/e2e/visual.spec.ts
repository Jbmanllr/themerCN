import { expect, test, type Page } from "@playwright/test"

import { hydrated } from "./page"
import { openLayout, openToolbarPanel, settle } from "./themer-ui"

// Baselines are Linux renders from the pinned mcr.microsoft.com/playwright
// image (`pnpm e2e:update-snapshots`, which CI's e2e job also runs in).
// Elsewhere fonts and anti-aliasing differ, so the comparison is skipped
// rather than failing on rendering noise.
test.skip(
  process.platform !== "linux",
  "visual baselines are Linux-only: run `pnpm e2e:visual` (Docker) instead"
)

// Every screen waits for its own content, then settles (the Themer UI and
// web fonts), so nothing shifts mid-capture.

const heading = (page: Page, name: string, level = 1) =>
  page.getByRole("heading", { level, name, exact: true })

const screens: {
  name: string
  show: (page: Page) => Promise<void>
  // The Themer UI and scrolled Playground frames capture the viewport only.
  fullPage?: false
  // A screen of the Playground's own pages, not of the Themer UI: it runs
  // only with PLAYGROUND_E2E=1 (see the README).
  tag?: "@playground"
}[] = [
  {
    name: "playground-hero-framing",
    tag: "@playground",
    fullPage: false,
    show: async (page) => {
      await page.goto("/")
      await expect(heading(page, "Curated Canvas Playground")).toBeVisible()
    },
  },
  {
    name: "playground-ai-workspace",
    tag: "@playground",
    fullPage: false,
    show: async (page) => {
      await page.goto("/")
      await expect(heading(page, "Curated Canvas Playground")).toBeVisible()
      await page.locator("section#sec-ai").scrollIntoViewIfNeeded()
      await expect(page.locator("section#sec-ai")).toBeVisible()
    },
  },
  {
    name: "playground-live-theme-island",
    tag: "@playground",
    fullPage: false,
    show: async (page) => {
      await page.goto("/")
      await expect(heading(page, "Curated Canvas Playground")).toBeVisible()
      await hydrated(page)
      const island = page.getByTestId("playground-live-theme-island")
      await island.scrollIntoViewIfNeeded()
      await expect(page.getByTestId("playground-dark-island")).toBeVisible()
      await expect(
        page.getByTestId("playground-nested-light-island")
      ).toBeVisible()
    },
  },
  {
    name: "playground-sidebar-inset",
    tag: "@playground",
    fullPage: false,
    show: async (page) => {
      await page.goto("/")
      await expect(heading(page, "Curated Canvas Playground")).toBeVisible()
      await hydrated(page)
      await page
        .getByTestId("playground-topbar")
        .getByRole("group", { name: "Sidebar variant", exact: true })
        .getByRole("button", { name: "Inset" })
        .click()
      await page.keyboard.press("Control+b")
      await expect(
        page.locator(
          '[data-slot="sidebar"][data-variant="inset"][data-state="collapsed"]'
        )
      ).toBeVisible()
    },
  },
  {
    name: "not-found",
    tag: "@playground",
    show: async (page) => {
      await page.goto("/this-page-does-not-exist")
      await expect(heading(page, "Surface not found")).toBeVisible()
    },
  },
  {
    name: "themer-open",
    fullPage: false,
    show: async (page) => {
      await page.goto("/")
      await expect(heading(page, "Curated Canvas Playground")).toBeVisible()
      await hydrated(page)
      await openLayout(page, "Workspace")
      await expect(page.getByTestId("themer-preview")).toBeVisible()
    },
  },
  {
    name: "themer-overlay",
    fullPage: false,
    show: async (page) => {
      await page.goto("/")
      await expect(heading(page, "Curated Canvas Playground")).toBeVisible()
      await hydrated(page)
      await openLayout(page, "Overlay")
    },
  },
  {
    name: "themer-push",
    fullPage: false,
    show: async (page) => {
      await page.goto("/")
      await expect(heading(page, "Curated Canvas Playground")).toBeVisible()
      await hydrated(page)
      await openLayout(page, "Push")
    },
  },
  {
    name: "themer-toolbar",
    fullPage: false,
    show: async (page) => {
      await page.goto("/")
      await expect(heading(page, "Curated Canvas Playground")).toBeVisible()
      await hydrated(page)
      const colors = await openToolbarPanel(page, "Colors")
      await expect(
        colors.getByRole("button", { name: /^Primary & Secondary/ })
      ).toBeVisible()
    },
  },
]

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} mode`, () => {
    test.use({ colorScheme })

    for (const screen of screens) {
      test(
        `${screen.name} matches its baseline`,
        { tag: screen.tag ?? [] },
        async ({ page }) => {
          await screen.show(page)
          await settle(page)
          await expect(page).toHaveScreenshot(
            `${screen.name}-${colorScheme}.png`,
            {
              animations: "disabled",
              fullPage: screen.fullPage ?? true,
            }
          )
        }
      )
    }
  })
}
