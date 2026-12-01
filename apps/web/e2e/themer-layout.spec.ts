import { expect, test, type Locator } from "@playwright/test"

import {
  openLayout,
  openToolbarPanel,
  themerToolbar,
  toolbarPanel,
} from "./themer-ui"
import { hydrated } from "./page"

// The Playground sets no `layout`, so it opens the Toolbar; the user
// switches to Overlay, Push or Workspace from its "More actions" menu.

test("the Overlay floats the sidebar over the real page, which stays usable", async ({
  page,
}) => {
  await page.goto("/")
  await hydrated(page)
  await openLayout(page, "Overlay")

  await expect(page.getByTestId("themer-preview")).toHaveCount(0)

  // Right of the 320px sidebar, the page takes the wheel and the click.
  await page.mouse.move(900, 500)
  await page.mouse.wheel(0, 800)
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(0)

  await page.evaluate(() => window.scrollTo(0, 0))
  await page
    .getByRole("banner")
    .getByRole("link", { name: "Pricing", exact: true })
    .click()
  await expect(page).toHaveURL(/\/pricing$/)
  await expect(page.getByRole("button", { name: "Close Themer" })).toBeVisible()
})

test("the user's layout survives a reload", async ({ page }) => {
  await page.goto("/")
  await hydrated(page)
  await openLayout(page, "Overlay")

  await page.reload()
  await hydrated(page)
  await page.getByRole("button", { name: "Open Themer" }).click()

  await expect(
    page.getByRole("button", { name: "Themer layout: Overlay" })
  ).toBeVisible()
  await expect(page.getByTestId("themer-preview")).toHaveCount(0)
})

test.describe("the Toolbar", () => {
  test("puts the controls in a bar over the real page, scrolls beside the popup, and closes the popup on outside click", async ({
    page,
  }) => {
    await page.goto("/")
    await hydrated(page)
    const colors = await openToolbarPanel(page, "Colors")

    await expect(
      page.locator('[data-themer-ui] [data-slot="sidebar"]')
    ).toHaveCount(0)
    await expect(page.getByTestId("themer-preview")).toHaveCount(0)

    const box = await colors.boundingBox()
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(900)

    // Beside the popup, the page takes the wheel; clicking outside closes it.
    await page.mouse.move(120, 700)
    await page.mouse.wheel(0, 800)
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBeGreaterThan(0)
    await page.mouse.click(120, 700)
    await expect(colors).toHaveCount(0)

    // Reopening and switching groups swaps the popup; Escape closes it.
    await themerToolbar(page).getByRole("button", { name: "Colors" }).click()
    await expect(colors).toBeVisible()
    await themerToolbar(page)
      .getByRole("button", { name: "Typography" })
      .click()
    await expect(toolbarPanel(page, "typography")).toBeVisible()
    await expect(colors).toHaveCount(0)

    await page.keyboard.press("Escape")
    await expect(toolbarPanel(page, "typography")).toHaveCount(0)
  })

  test("layers nested popups above the panel popup and keeps the panel popup open while interacting with them", async ({
    page,
  }) => {
    await page.goto("/")
    await hydrated(page)
    const colors = await openToolbarPanel(page, "Colors")

    /** Whether the element is what the browser paints at its own centre. */
    const isOnTop = (locator: Locator) =>
      locator.evaluate((element) => {
        const { x, y, width, height } = element.getBoundingClientRect()
        const hit = document.elementFromPoint(x + width / 2, y + height / 2)
        return hit !== null && element.contains(hit)
      })

    await colors.getByRole("button", { name: /^Primary & Secondary/ }).click()
    await colors
      .getByRole("button", { name: "Open Tailwind colors" })
      .first()
      .click()
    const palette = page.locator('[data-slot="popover-content"]').last()
    await expect(palette).toBeVisible()
    expect(await isOnTop(palette)).toBe(true)

    // Interacting with the nested color palette (switching view + picking a swatch)
    // keeps the parent Colors panel popup open.
    await palette.getByRole("tab", { name: "Palette view" }).click()
    await expect(colors).toBeVisible()
    await palette
      .getByRole("button", { name: /^Select color / })
      .first()
      .click()
    await expect(colors).toBeVisible()

    // Nested FontPicker + its category Select inside Typography panel popup.
    await themerToolbar(page)
      .getByRole("button", { name: "Typography" })
      .click()
    const typography = toolbarPanel(page, "typography")
    await typography.getByRole("button", { name: /^Font Families/ }).click()
    await typography.getByRole("combobox", { name: "Sans-serif" }).click()
    const fonts = page.locator('[data-slot="popover-content"]').last()
    await expect(fonts).toBeVisible()
    expect(await isOnTop(fonts)).toBe(true)

    await fonts.locator('[data-slot="select-trigger"]').click()
    await page.getByRole("option", { name: "Serif Fonts", exact: true }).click()
    await expect(typography).toBeVisible()
    await expect(fonts).toBeVisible()
  })
})

test("the inspector works on the real page beside the Overlay, never on the Themer UI", async ({
  page,
}) => {
  await page.goto("/")
  await hydrated(page)
  await openLayout(page, "Overlay")
  await page.getByRole("tab", { name: "Typography" }).click()
  await page.getByRole("button", { name: "Inspector" }).click()
  const card = page.getByTestId("themer-inspector-overlay")

  await page.getByRole("button", { name: "Close Themer" }).hover()
  await expect(card).toHaveCount(0)

  const link = page
    .getByRole("banner")
    .getByRole("link", { name: "Design system" })
  await link.hover()
  await expect(card).toContainText("text-primary")

  // The click pins the card and opens the colour control; the link does not
  // navigate.
  await link.click()
  await expect(card).toContainText("Pinned")
  await expect(page.getByRole("tab", { name: "Colors" })).toHaveAttribute(
    "aria-selected",
    "true"
  )
  await expect(page).toHaveURL(/\/$/)

  await page.keyboard.press("Escape")
  await expect(card).toHaveCount(0)

  await page.getByRole("button", { name: "Inspector" }).click()
  await link.click()
  await expect(page).toHaveURL(/\/design-system$/)
})

test.describe("the sidebar", () => {
  for (const layout of ["Workspace", "Push"]) {
    test(`expands and collapses at once, without animating, in ${layout}`, async ({
      page,
    }) => {
      await page.goto("/")
      await hydrated(page)
      await openLayout(page, layout)
      const sidebar = page.locator(
        '[data-themer-ui] [data-slot="sidebar-container"]'
      )
      await expect(sidebar).toHaveCSS("width", "320px")

      // One frame after the press: a transition would still be mid-way.
      const widthsAfterPress = () =>
        page.evaluate(async () => {
          document
            .querySelector<HTMLButtonElement>(
              '[data-themer-ui] [data-slot="sidebar-trigger"]'
            )
            ?.click()
          await new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve))
          )
          const container = document.querySelector(
            '[data-themer-ui] [data-slot="sidebar-container"]'
          )
          return {
            sidebar: container?.getBoundingClientRect().width,
            page: getComputedStyle(document.documentElement).marginLeft,
          }
        })

      const collapsed = await widthsAfterPress()
      expect(collapsed.sidebar).toBe(48)
      if (layout === "Push") expect(collapsed.page).toBe("48px")

      const expanded = await widthsAfterPress()
      expect(expanded.sidebar).toBe(320)
      if (layout === "Push") expect(expanded.page).toBe("320px")
    })
  }

  test("collapsed, opens a panel beside the rail, stays collapsed, and closes on outside click", async ({
    page,
  }) => {
    await page.goto("/")
    await hydrated(page)
    await openLayout(page, "Overlay")
    await page.locator('[data-themer-ui] [data-slot="sidebar-trigger"]').click()

    await page
      .locator('[data-themer-ui] [data-slot="sidebar"]')
      .getByRole("button", { name: "Typography" })
      .click()

    const popup = page.getByTestId("themer-rail-panel-typography")
    await expect(popup).toBeVisible()
    await expect(popup).toContainText("Font Families")
    await expect(
      page.locator('[data-themer-ui] [data-slot="sidebar-container"]')
    ).toHaveCSS("width", "48px")

    await page.mouse.click(900, 500)
    await expect(popup).toHaveCount(0)
  })
})

test.describe("the mobile drawer", () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test("opens with a swipe handle, snap points, non-selectable title, scrollable body, and closes cleanly", async ({
    page,
  }) => {
    const errors: string[] = []
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text())
    })
    page.on("pageerror", (error) => errors.push(error.message))

    await page.goto("/")
    // The floating trigger is hidden below `sm` (640px); wait for the Themer
    // to mount and toggle it with its keyboard shortcut.
    await expect(page.locator("style[data-themer-style]")).toHaveCount(1)
    const openDrawer = () => page.keyboard.press("Control+Shift+E")
    await openDrawer()

    const popup = page.locator('[data-slot="drawer-popup"]')
    const handle = page.locator('[data-slot="drawer-swipe-handle"]')
    const title = page.locator('[data-slot="drawer-title"]')
    await expect(popup).toBeVisible()
    await expect(popup).toHaveAttribute("data-snap-points", "")
    await expect(handle).toBeVisible()
    await expect(title).toHaveText("Themer")

    // The header title must not select when dragging or tapping.
    await expect(title).toHaveCSS("user-select", "none")
    const selectedText = await page.evaluate(
      () => window.getSelection()?.toString() ?? ""
    )
    expect(selectedText).toBe("")

    // Wait for the drawer's open transition to finish before measuring/dragging.
    const waitSettled = () =>
      page.waitForFunction(() =>
        document
          .getAnimations()
          .every(
            (animation) =>
              animation.playState !== "running" ||
              animation.effect?.getTiming().iterations === Infinity
          )
      )
    await waitSettled()

    // Measure the visible top edge at the default mid snap point (~0.72).
    const topEdge = () =>
      popup.evaluate((el) => Math.round(el.getBoundingClientRect().top))
    const midTop = await topEdge()
    expect(midTop).toBeGreaterThan(100)
    expect(midTop).toBeLessThan(400)

    // Scroll inside the drawer body at the mid snap point: the scroll container
    // stays within the visible viewport and scrolls smoothly to the bottom.
    const scrollPanel = page.locator(
      '[data-slot="drawer-content"] [role="tabpanel"][data-active], [data-slot="drawer-content"] [role="tabpanel"]:not([hidden])'
    )
    await expect(scrollPanel).toBeVisible()
    const scrollMetrics = await scrollPanel.evaluate((el) => {
      el.scrollTop = el.scrollHeight
      return {
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
        scrollTop: el.scrollTop,
        bottom: Math.round(el.getBoundingClientRect().bottom),
      }
    })
    expect(scrollMetrics.scrollHeight).toBeGreaterThan(
      scrollMetrics.clientHeight
    )
    expect(scrollMetrics.scrollTop).toBeGreaterThan(0)
    expect(scrollMetrics.bottom).toBeLessThanOrEqual(844)

    // Drag the swipe handle up to snap to the expanded snap point (1).
    const handleBox = await handle.boundingBox()
    if (!handleBox) throw new Error("no swipe handle bounding box")
    const cx = handleBox.x + handleBox.width / 2
    const cy = handleBox.y + handleBox.height / 2
    await page.mouse.move(cx, cy)
    await page.mouse.down()
    await page.mouse.move(cx, 60, { steps: 10 })
    await page.mouse.up()
    await waitSettled()
    await expect.poll(topEdge).toBeLessThan(midTop - 40)

    // Drag the swipe handle down and hold briefly before release so velocity
    // settles and distance snaps to the peek snap point (0.4).
    const expandedHandleBox = await handle.boundingBox()
    if (!expandedHandleBox) throw new Error("no expanded handle box")
    const ex = expandedHandleBox.x + expandedHandleBox.width / 2
    const ey = expandedHandleBox.y + expandedHandleBox.height / 2
    await page.mouse.move(ex, ey)
    await page.mouse.down()
    await page.mouse.move(ex, 500, { steps: 12 })
    await page.waitForTimeout(150)
    await page.mouse.up()
    await waitSettled()
    await expect.poll(topEdge).toBeGreaterThan(midTop + 60)

    // Swipe down from peek to dismiss the drawer.
    const peekHandleBox = await handle.boundingBox()
    if (!peekHandleBox) throw new Error("no peek handle box")
    const px = peekHandleBox.x + peekHandleBox.width / 2
    const py = peekHandleBox.y + peekHandleBox.height / 2
    await page.mouse.move(px, py)
    await page.mouse.down()
    await page.mouse.move(px, 820, { steps: 8 })
    await page.mouse.up()
    await expect(popup).toHaveCount(0)

    // Reopen and dismiss via the explicit close button.
    await openDrawer()
    await expect(popup).toBeVisible()
    await page.getByRole("button", { name: "Close Themer" }).click()
    await expect(popup).toHaveCount(0)

    // Reopen and dismiss via Escape.
    await openDrawer()
    await expect(popup).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(popup).toHaveCount(0)

    // Reopen and dismiss via backdrop click above the drawer.
    await openDrawer()
    await expect(popup).toBeVisible()
    await page.mouse.click(195, 40)
    await expect(popup).toHaveCount(0)

    expect(errors).toEqual([])
  })
})
