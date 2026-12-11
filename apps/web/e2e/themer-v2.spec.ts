import { expect, test, type Page } from "@playwright/test"

import { frameProps } from "../components/primitives/frame-props"
import { cleanHtmlAttributes, cleanPreset } from "../lib/brand/clean"
import {
  expectZeroInlineThemeProps,
  hydrated,
  pageColor,
  resolveColor,
  rootStyleProp,
  rootTokenProp,
} from "./page"
import {
  openLayout,
  openScopeDrawer,
  openSettings,
  openToolbarPanel,
  selectPreset,
  selectToolbarPanel,
  setPresetApplyScope,
  themerToolbar,
} from "./themer-ui"

/** Parses an `rgb(r, g, b)` string into sRGB channels `[0..255]`. */
function parseRgb(rgb: string): [number, number, number] {
  const match = rgb.match(/^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/)
  if (!match) throw new Error(`unexpected rgb format: ${rgb}`)
  return [Number(match[1]), Number(match[2]), Number(match[3])]
}

/** WCAG 2.2 relative luminance and contrast ratio from sRGB strings. */
function wcagContrast(colorA: string, colorB: string): number {
  const luminance = (rgb: string) => {
    const [r, g, b] = parseRgb(rgb).map((channel) => {
      const s = channel / 255
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
  }
  const l1 = luminance(colorA)
  const l2 = luminance(colorB)
  const lighter = Math.max(l1, l2)
  const darker = Math.min(l1, l2)
  return (lighter + 0.05) / (darker + 0.05)
}

/** True when a computed `box-shadow` renders no visible shadow (either `"none"` or all zero `0 0 #0000` Tailwind v4 layers). */
function isZeroBoxShadow(value: string): boolean {
  return /^(?:none|rgba\(0, 0, 0, 0\) 0px 0px 0px 0px(?:, rgba\(0, 0, 0, 0\) 0px 0px 0px 0px)*)$/.test(
    value
  )
}

/** Configures Editor history debounce to 0ms so each edit gets its own undo step. */
async function disableUndoDebounce(page: Page) {
  const settings = await openSettings(page)
  await settings.getByRole("tab", { name: "Editor & Export" }).click()
  await settings.getByTestId("themer-settings-history-debounce-select").click()
  await page.getByTestId("themer-settings-history-debounce-0").click()
  await settings.getByRole("button", { name: "Close" }).click()
  await expect(settings).toHaveCount(0)
}

test.describe("themerCN v2 orthogonal integration flows", () => {
  test("Flow 1: Live Theme Island (light, dark island, nested light card, portalled overlays) & Section 01 Escape Hatches", async ({
    page,
  }) => {
    test.slow()
    await page.goto("/")
    await hydrated(page)
    await expect(page.locator("style[data-themer-tokens]")).toHaveCount(1)
    await expectZeroInlineThemeProps(page)

    const ambientSel = '[data-testid="playground-ambient-canvas"]'
    const darkIslandSel = '[data-testid="playground-dark-island"]'
    const nestedLightSel = '[data-testid="playground-nested-light-island"]'

    const ambientBg = await resolveColor(page, "var(--background)", ambientSel)
    const darkIslandBg = await resolveColor(
      page,
      "var(--background)",
      darkIslandSel
    )
    const nestedLightBg = await resolveColor(
      page,
      "var(--background)",
      nestedLightSel
    )
    expect(darkIslandBg).not.toBe(ambientBg)
    expect(nestedLightBg).toBe(ambientBg)

    // Nested-island-safe @custom-variant dark activates inside dark island and excludes nested light card.
    const darkProbeBgRaw = await page
      .getByTestId("dark-island-dark-variant-probe")
      .evaluate((el) => getComputedStyle(el).backgroundColor)
    const darkProbeBg = await resolveColor(page, darkProbeBgRaw)
    const darkIslandAccent = await resolveColor(
      page,
      "var(--accent)",
      darkIslandSel
    )
    const nestedProbeBgRaw = await page
      .getByTestId("nested-light-dark-variant-probe")
      .evaluate((el) => getComputedStyle(el).backgroundColor)
    const nestedProbeBg = await resolveColor(page, nestedProbeBgRaw)
    const nestedLightMuted = await resolveColor(
      page,
      "var(--muted)",
      nestedLightSel
    )
    expect(darkProbeBg).toBe(darkIslandAccent)
    expect(nestedProbeBg).toBe(nestedLightMuted)
    expect(nestedProbeBg).not.toBe(darkProbeBg)

    // Portalled Popover and Select inside the dark island mount inside [data-island-portals] and inherit dark tokens.
    const darkPopoverToken = await resolveColor(
      page,
      "var(--popover)",
      darkIslandSel
    )
    await page.getByTestId("dark-island-popover-trigger").click()
    const islandPopover = page.locator(
      `${darkIslandSel} [data-island-portals] [data-testid="dark-island-popover-content"]`
    )
    await expect(islandPopover).toBeVisible()
    expect(
      await resolveColor(
        page,
        "var(--popover)",
        `${darkIslandSel} [data-island-portals] [data-testid="dark-island-popover-content"]`
      )
    ).toBe(darkPopoverToken)
    await page.keyboard.press("Escape")
    await expect(islandPopover).toHaveCount(0)

    await page.getByTestId("dark-island-select-trigger").click()
    const islandSelect = page.locator(
      `${darkIslandSel} [data-island-portals] [data-testid="dark-island-select-content"]`
    )
    await expect(islandSelect).toBeVisible()
    expect(
      await resolveColor(
        page,
        "var(--popover)",
        `${darkIslandSel} [data-island-portals] [data-testid="dark-island-select-content"]`
      )
    ).toBe(darkPopoverToken)
    await page.keyboard.press("Escape")
    await expect(islandSelect).toBeHidden()

    // Simultaneous live light & dark editing updates ambient, dark island, and nested light card with zero inline writes.
    const initialDarkPrimary = await resolveColor(
      page,
      "var(--primary)",
      darkIslandSel
    )
    const colors = await openToolbarPanel(page, "Colors")
    await colors.getByRole("button", { name: /^Primary & Secondary/ }).click()
    await colors.getByLabel("Primary", { exact: true }).fill("#e11d48")

    await expect
      .poll(() => resolveColor(page, "var(--primary)", ambientSel))
      .toBe("rgb(225, 29, 72)")
    expect(await resolveColor(page, "var(--primary)", nestedLightSel)).toBe(
      "rgb(225, 29, 72)"
    )
    expect(await resolveColor(page, "var(--primary)", darkIslandSel)).toBe(
      initialDarkPrimary
    )

    await themerToolbar(page)
      .getByRole("button", { name: "Switch to dark mode" })
      .click()
    await expect(page.locator("html")).toHaveClass(/\bdark\b/)
    const darkColors = await selectToolbarPanel(page, "Colors")
    await darkColors.getByLabel("Primary", { exact: true }).fill("#0ea5e9")

    await expect
      .poll(() => resolveColor(page, "var(--primary)", darkIslandSel))
      .toBe("rgb(14, 165, 233)")
    // Nested light card keeps light primary even when the outer document is dark!
    expect(await resolveColor(page, "var(--primary)", nestedLightSel)).toBe(
      "rgb(225, 29, 72)"
    )

    await themerToolbar(page)
      .getByRole("button", { name: "Switch to light mode" })
      .click()
    await themerToolbar(page)
      .getByRole("button", { name: "Close Themer" })
      .click()
    await expectZeroInlineThemeProps(page)

    // Re-verify portalled Popover and Select inside [data-island-portals] AFTER dark-token mutation.
    await page.getByTestId("dark-island-popover-trigger").click()
    const postMutPopover = page.locator(
      `${darkIslandSel} [data-island-portals] [data-testid="dark-island-popover-content"]`
    )
    await expect(postMutPopover).toBeVisible()
    expect(
      await resolveColor(
        page,
        "var(--primary)",
        `${darkIslandSel} [data-island-portals] [data-testid="dark-island-popover-content"]`
      )
    ).toBe("rgb(14, 165, 233)")
    expect(
      await resolveColor(
        page,
        "var(--popover)",
        `${darkIslandSel} [data-island-portals] [data-testid="dark-island-popover-content"]`
      )
    ).toBe(darkPopoverToken)
    await page.keyboard.press("Escape")
    await expect(postMutPopover).toHaveCount(0)

    await page.getByTestId("dark-island-select-trigger").click()
    const postMutSelect = page.locator(
      `${darkIslandSel} [data-island-portals] [data-testid="dark-island-select-content"]`
    )
    await expect(postMutSelect).toBeVisible()
    expect(
      await resolveColor(
        page,
        "var(--primary)",
        `${darkIslandSel} [data-island-portals] [data-testid="dark-island-select-content"]`
      )
    ).toBe("rgb(14, 165, 233)")
    expect(
      await resolveColor(
        page,
        "var(--popover)",
        `${darkIslandSel} [data-island-portals] [data-testid="dark-island-select-content"]`
      )
    ).toBe(darkPopoverToken)
    await page.keyboard.press("Escape")
    await expect(postMutSelect).toBeHidden()

    // Section 01 "Utility & Token Escape Hatches" proof card: all three lanes win natively with zero !important.
    const escapeHatches = page.getByTestId("playground-escape-hatches")
    await escapeHatches.scrollIntoViewIfNeeded()
    await expect(escapeHatches).toBeVisible()

    // Lane 1: inline --card-radius: 2px and --button-bg: var(--accent) without leaking to sibling cards.
    const lane1CardStyles = await page
      .getByTestId("escape-lane-1-card")
      .evaluate((el) => {
        const s = getComputedStyle(el)
        return { radius: s.borderTopLeftRadius, boxShadow: s.boxShadow }
      })
    expect(lane1CardStyles.radius).toBe("2px")
    const lane1ButtonBgRaw = await page
      .getByTestId("escape-lane-1-button")
      .evaluate((el) => getComputedStyle(el).backgroundColor)
    const lane1ButtonBg = await resolveColor(page, lane1ButtonBgRaw)
    const accentColor = await pageColor(page, "--accent")
    expect(lane1ButtonBg).toBe(accentColor)

    // Lane 2: unlayered author CSS rule in globals.css (border: 2px dashed; border-radius: 4px).
    const lane2Styles = await page
      .getByTestId("escape-lane-2-card")
      .evaluate((el) => {
        const s = getComputedStyle(el)
        return {
          borderStyle: s.borderTopStyle,
          borderWidth: s.borderTopWidth,
          radius: s.borderTopLeftRadius,
        }
      })
    expect(lane2Styles).toEqual({
      borderStyle: "dashed",
      borderWidth: "2px",
      radius: "4px",
    })

    // Lane 3: native Tailwind v4 utilities (rounded-t-none, border-b-2, md:shadow-xl, inline-start icon padding).
    const lane3CardStyles = await page
      .getByTestId("escape-lane-3-card")
      .evaluate((el) => {
        const s = getComputedStyle(el)
        return {
          topLeftRadius: s.borderTopLeftRadius,
          topRightRadius: s.borderTopRightRadius,
          bottomLeftRadius: s.borderBottomLeftRadius,
          borderBottomWidth: s.borderBottomWidth,
          boxShadow: s.boxShadow,
        }
      })
    expect(lane3CardStyles.topLeftRadius).toBe("0px")
    expect(lane3CardStyles.topRightRadius).toBe("0px")
    expect(lane3CardStyles.bottomLeftRadius).not.toBe("0px")
    expect(lane3CardStyles.bottomLeftRadius).not.toBe("2px")
    expect(lane3CardStyles.borderBottomWidth).toBe("2px")
    // Verify md:shadow-xl genuinely wins over default card --shadow-surface.
    const expectedXlShadow = await page.evaluate(() => {
      const probe = document.createElement("div")
      probe.style.boxShadow = "var(--shadow-xl)"
      document.body.append(probe)
      const shadow = getComputedStyle(probe).boxShadow
      probe.remove()
      return shadow
    })
    expect(lane3CardStyles.boxShadow).not.toBe("none")
    expect(lane3CardStyles.boxShadow).not.toBe(lane1CardStyles.boxShadow)
    expect(lane3CardStyles.boxShadow).toContain(expectedXlShadow)

    const iconBtnPadding = await page
      .getByTestId("escape-lane-3-icon-button")
      .evaluate((el) => {
        const s = getComputedStyle(el)
        return {
          start: Number.parseFloat(s.paddingInlineStart),
          end: Number.parseFloat(s.paddingInlineEnd),
        }
      })
    expect(iconBtnPadding.start).toBeLessThan(iconBtnPadding.end)
  })

  test("a partitioned Grid keeps directly framed Cards flush at their inherited height", async ({
    page,
  }) => {
    await page.goto("/")
    await hydrated(page)

    // The Unified example has stock CardContent and an in-flow CardFooter, without CardSurface.
    const grid = page.locator('[data-framing-demo="unified"]')
    for (const recipe of ["nested", "immersive", "segmented"] as const) {
      const { inheritedHeight, local } = await grid.evaluate(
        (grid, framing) => {
          grid.dataset.grid = ""
          grid.dataset.edges = "all"
          grid.dataset.uiFraming = framing
          grid.style.alignSelf = "start"
          const card = grid.querySelector<HTMLElement>(
            ':scope > [data-slot="card"]'
          )!
          const content = card.querySelector(
            ':scope > [data-slot="card-content"]'
          )!
          const footer = card.querySelector(
            ':scope > [data-slot="card-footer"]'
          )!
          delete card.dataset.uiFraming
          const inheritedHeight = card.getBoundingClientRect().height
          card.dataset.uiFraming = framing
          const style = getComputedStyle(content)
          return {
            inheritedHeight,
            local: {
              height: card.getBoundingClientRect().height,
              padding: style.paddingBlock,
              border: style.borderWidth,
              radius: style.borderRadius,
              shadow: style.boxShadow,
              footer: getComputedStyle(footer).position,
            },
          }
        },
        frameProps(recipe)["data-ui-framing"]
      )
      expect(local, recipe).toEqual({
        height: inheritedHeight,
        padding: "0px",
        border: "0px",
        radius: "0px",
        shadow: "none",
        footer: "static",
      })
    }
  })

  test("Flow 2: frameProps asymmetric CardSurface, open Section self-only isolation, and opted-in ItemBody", async ({
    page,
  }) => {
    await page.goto("/")
    await hydrated(page)

    // Asymmetric <CardSurface> carries exact 3-token tuple and keeps flex-column surface (never display: contents).
    const asymmetricCard = page.getByTestId("playground-card-asymmetric")
    await asymmetricCard.scrollIntoViewIfNeeded()
    await expect(asymmetricCard).toHaveAttribute(
      "data-ui-framing",
      "e-nested h-integrated f-nested"
    )
    const cardSurfaceStyles = await asymmetricCard
      .locator('[data-slot="card-surface"]')
      .evaluate((el) => {
        const s = getComputedStyle(el)
        return { display: s.display, flexDirection: s.flexDirection }
      })
    expect(cardSurfaceStyles).toEqual({
      display: "flex",
      flexDirection: "column",
    })

    // <Panel {...frameProps("open")}> scopes strictly to itself and beats Tailwind v4 @layer utilities.
    const openPanel = page.getByTestId("playground-panel-open-isolation")
    await expect(openPanel).toHaveAttribute("data-frame", "panel")
    await expect(openPanel).toHaveAttribute(
      "data-ui-framing",
      "e-open h-integrated f-integrated"
    )
    const openPanelStyles = await openPanel.evaluate((el) => {
      const s = getComputedStyle(el)
      return {
        backgroundColor: s.backgroundColor,
        borderTopLeftRadius: s.borderTopLeftRadius,
        paddingTop: s.paddingTop,
        paddingBottom: s.paddingBottom,
        paddingLeft: s.paddingLeft,
        boxShadow: s.boxShadow,
        borderLeftWidth: Number.parseFloat(s.borderLeftWidth),
      }
    })
    expect(openPanelStyles.backgroundColor).toBe("rgba(0, 0, 0, 0)")
    expect(openPanelStyles.borderTopLeftRadius).toBe("0px")
    // e-open overrides Panel size="sm"'s default py-(--panel-spacing) (16px) down to 0.25rem (4px), matching open Card.
    expect(openPanelStyles.paddingTop).toBe("4px")
    expect(openPanelStyles.paddingBottom).toBe("4px")
    expect(openPanelStyles.paddingLeft).toBe("16px")
    expect(isZeroBoxShadow(openPanelStyles.boxShadow)).toBe(true)
    expect(openPanelStyles.borderLeftWidth).toBeGreaterThanOrEqual(2)

    const globalPanel = page.getByTestId("playground-panel-global")
    const childCard1 = page.getByTestId("open-isolation-child-card-1")
    const childCard2 = page.getByTestId("open-isolation-child-card-2")
    await expect(childCard1).not.toHaveAttribute("data-ui-framing")
    await expect(childCard2).not.toHaveAttribute("data-ui-framing")

    const beforeNestedBg = await childCard1.evaluate(
      (el) => getComputedStyle(el).backgroundColor
    )
    const beforeNestedPanelShadow = await globalPanel.evaluate(
      (el) => getComputedStyle(el).boxShadow
    )

    // Switch global Container Framing to Nested: open Panel stays open, global Panel + child Cards adopt nested tray,
    // and Macro editorial <Section> bands stay completely unboxed!
    const framing = await openToolbarPanel(page, "Framing")
    await framing.getByTestId("themer-framing-recipe-nested").click()
    await expect(page.locator("html")).toHaveAttribute(
      "data-ui-framing",
      "e-nested h-nested f-nested"
    )
    await expect(openPanel).toHaveAttribute(
      "data-ui-framing",
      "e-open h-integrated f-integrated"
    )
    const afterNestedBg = await childCard1.evaluate(
      (el) => getComputedStyle(el).backgroundColor
    )
    expect(afterNestedBg).not.toBe(beforeNestedBg)

    // Global <Panel> under e-nested beats Tailwind utilities (bg-card, py-(--panel-spacing), shadow-md).
    const nestedPanelStyles = await globalPanel.evaluate((el) => {
      const s = getComputedStyle(el)
      const surface = el.querySelector<HTMLElement>(
        ':scope > [data-frame-part="surface"]'
      )
      const ss = surface ? getComputedStyle(surface) : null
      return {
        outerBg: s.backgroundColor,
        outerPaddingTop: s.paddingTop,
        outerPaddingLeft: s.paddingLeft,
        outerRadius: s.borderTopLeftRadius,
        outerShadow: s.boxShadow,
        surfaceBg: ss?.backgroundColor ?? null,
        surfaceRadius: ss?.borderTopLeftRadius ?? null,
        surfacePaddingTop: ss?.paddingTop ?? null,
        surfaceShadow: ss?.boxShadow ?? null,
      }
    })
    const surfaceTrayColor = await pageColor(page, "--surface-tray")
    const cardColor = await pageColor(page, "--card")
    expect(await resolveColor(page, nestedPanelStyles.outerBg)).toBe(
      surfaceTrayColor
    )
    expect(surfaceTrayColor).not.toBe(cardColor)
    expect(nestedPanelStyles.outerPaddingTop).toBe("4px")
    expect(nestedPanelStyles.outerPaddingLeft).toBe("4px")
    const globalNestedCardShadow = await childCard1.evaluate(
      (el) => getComputedStyle(el).boxShadow
    )
    expect(nestedPanelStyles.outerRadius).toBe("12px")
    // e-nested strips Panel's drop shadow (leaving only Clean's 0.5px subtle tray ring, matching global nested <Card>).
    expect(nestedPanelStyles.outerShadow).not.toBe(beforeNestedPanelShadow)
    expect(nestedPanelStyles.outerShadow).toBe(globalNestedCardShadow)
    if (!nestedPanelStyles.surfaceBg) {
      throw new Error("missing nested Panel surface background")
    }
    expect(await resolveColor(page, nestedPanelStyles.surfaceBg)).toBe(
      cardColor
    )
    expect(nestedPanelStyles.surfaceRadius).toBe("8px")
    expect(nestedPanelStyles.surfacePaddingTop).toBe("20px")
    if (!nestedPanelStyles.surfaceShadow) {
      throw new Error("missing nested Panel surface shadow")
    }
    expect(isZeroBoxShadow(nestedPanelStyles.surfaceShadow)).toBe(false)

    // Style-agnostic editorial <Section> stays unboxed under Meso Container Framing (no Theme `data-ui-page` coupling).
    const editorialBand = page.locator("section#sec-framing")
    await expect(editorialBand).toHaveAttribute("data-section", "")
    await expect(editorialBand).not.toHaveAttribute("data-ui-framing")
    const sectionBorders = await editorialBand.evaluate((el) => {
      const cs = getComputedStyle(el)
      const beforeCs = getComputedStyle(el, "::before")
      return {
        borderLeftWidth: Number.parseFloat(cs.borderLeftWidth),
        beforeContent: beforeCs.content,
        beforeBorderLeftWidth: Number.parseFloat(beforeCs.borderLeftWidth),
      }
    })
    expect(sectionBorders.borderLeftWidth).toBe(0)
    expect(sectionBorders.beforeContent).toBe("none")
    expect(sectionBorders.beforeBorderLeftWidth).toBe(0)
    await expect(page.locator("html")).not.toHaveAttribute("data-ui-page")

    await themerToolbar(page)
      .getByRole("button", { name: "Close Themer" })
      .click()

    // Section 08 opted-in segmented <Item> with <ItemBody> beats Tailwind utilities (p-2.5, border) & preserves flex-wrap.
    const itemDemo = page.getByTestId("playground-item-body-demo")
    await itemDemo.scrollIntoViewIfNeeded()
    await expect(itemDemo).toBeVisible()
    await expect(itemDemo).toHaveAttribute("data-slot", "item")
    await expect(itemDemo).toHaveAttribute(
      "data-ui-framing",
      "e-split h-segmented f-segmented"
    )
    const itemFramingStyles = await itemDemo.evaluate((el) => {
      const s = getComputedStyle(el)
      const body = el.querySelector<HTMLElement>(
        ':scope > [data-frame-part="item-body"]'
      )
      const bs = body ? getComputedStyle(body) : null
      return {
        outerBg: s.backgroundColor,
        outerPaddingTop: s.paddingTop,
        outerPaddingLeft: s.paddingLeft,
        outerBorderTopWidth: s.borderTopWidth,
        bodyDisplay: bs?.display ?? null,
        bodyFlexDirection: bs?.flexDirection ?? null,
        bodyFlexWrap: bs?.flexWrap ?? null,
        bodyBg: bs?.backgroundColor ?? null,
        bodyRadius: bs?.borderTopLeftRadius ?? null,
        bodyPaddingTop: bs?.paddingTop ?? null,
        bodyPaddingLeft: bs?.paddingLeft ?? null,
      }
    })
    expect(itemFramingStyles.outerBg).toBe("rgba(0, 0, 0, 0)")
    expect(itemFramingStyles.outerPaddingTop).toBe("0px")
    expect(itemFramingStyles.outerPaddingLeft).toBe("0px")
    expect(itemFramingStyles.outerBorderTopWidth).toBe("0px")
    expect(itemFramingStyles.bodyDisplay).toBe("flex")
    expect(itemFramingStyles.bodyFlexDirection).toBe("row")
    expect(itemFramingStyles.bodyFlexWrap).toBe("wrap")
    if (!itemFramingStyles.bodyBg) {
      throw new Error("missing ItemBody background")
    }
    expect(await resolveColor(page, itemFramingStyles.bodyBg)).toBe(cardColor)
    expect(itemFramingStyles.bodyRadius).toBe("12px")
    expect(itemFramingStyles.bodyPaddingTop).toBe("12px")
    expect(itemFramingStyles.bodyPaddingLeft).toBe("16px")
  })

  test("Flow 3: live macro App Shell switching across Overlay, Push, and Workspace (normal & fullscreen) with Themer UI isolation", async ({
    page,
  }) => {
    await page.goto("/")
    await hydrated(page)
    await openLayout(page, "Overlay")

    await page.getByRole("tab", { name: "Framing" }).click()
    await page.getByRole("button", { name: /^App Shell/ }).click()

    const html = page.locator("html")
    const hostSidebar = page
      .locator('[data-slot="sidebar"]')
      .filter({
        hasNot: page.locator("[data-themer-ui]"),
      })
      .first()
    const themerSidebar = page
      .locator('[data-themer-ui] [data-slot="sidebar"]')
      .first()
    const inlineSidebar = page.getByTestId("section-nav-app-sidebar")
    const shellBadge = page.getByTestId("section-nav-shell-badge")

    // Default Auto: html omits data-ui-shell, Host keeps native variant.
    await expect(html).not.toHaveAttribute("data-ui-shell")
    await expect(shellBadge).toHaveText("Auto (Host: sidebar)")
    await expect(themerSidebar).toHaveAttribute("data-variant", "sidebar")

    // Switch App Shell to Docked: stamps html[data-ui-shell="docked"] and keeps docked sidebar variant.
    await page.getByTestId("themer-shell-docked").click()
    await expect(html).toHaveAttribute("data-ui-shell", "docked")
    await expect(hostSidebar).toHaveAttribute("data-variant", "sidebar")
    await expect(inlineSidebar).toHaveAttribute("data-variant", "sidebar")
    await expect(shellBadge).toHaveText("data-ui-shell: docked")
    await expect(themerSidebar).toHaveAttribute("data-variant", "sidebar")

    // Switch App Shell to Floating: Host viewport sidebar + Section 05 inline specimen transform; Themer UI stays isolated.
    await page.getByTestId("themer-shell-floating").click()
    await expect(html).toHaveAttribute("data-ui-shell", "floating")
    await expect(hostSidebar).toHaveAttribute("data-variant", "floating")
    await expect(inlineSidebar).toHaveAttribute("data-variant", "floating")
    await expect(shellBadge).toHaveText("data-ui-shell: floating")
    await expect(themerSidebar).toHaveAttribute("data-variant", "sidebar")

    // <Sidebar> floating shell + opt-in e-nested framing beat Tailwind @layer utilities (bg-sidebar, rounded-2xl, shadow-sm).
    const floatingSidebarStyles = await hostSidebar.evaluate((el) => {
      const container = el.querySelector<HTMLElement>(
        ':scope > [data-slot="sidebar-container"]'
      )
      const inner = container?.querySelector<HTMLElement>(
        ':scope > [data-slot="sidebar-inner"]'
      )
      const cs = container ? getComputedStyle(container) : null
      const is = inner ? getComputedStyle(inner) : null
      return {
        containerPadding: cs?.paddingTop ?? null,
        innerRadius: is?.borderTopLeftRadius ?? null,
        innerShadow: is?.boxShadow ?? null,
      }
    })
    expect(floatingSidebarStyles.containerPadding).toBe("8px")
    expect(floatingSidebarStyles.innerRadius).toBe("12px")
    expect(floatingSidebarStyles.innerShadow).not.toBeNull()
    expect(floatingSidebarStyles.innerShadow).not.toBe("none")

    const nestedSidebarStyles = await hostSidebar.evaluate((el) => {
      el.setAttribute("data-ui-framing", "e-nested h-nested f-nested")
      const inner = el.querySelector<HTMLElement>('[data-slot="sidebar-inner"]')
      const content = el.querySelector<HTMLElement>(
        '[data-slot="sidebar-content"]'
      )
      const is = inner ? getComputedStyle(inner) : null
      const cs = content ? getComputedStyle(content) : null
      const result = {
        innerBg: is?.backgroundColor ?? null,
        innerPadding: is?.paddingTop ?? null,
        contentBg: cs?.backgroundColor ?? null,
        contentRadius: cs?.borderTopLeftRadius ?? null,
      }
      el.removeAttribute("data-ui-framing")
      return result
    })
    if (!nestedSidebarStyles.innerBg || !nestedSidebarStyles.contentBg) {
      throw new Error("missing nested Sidebar inner/content background")
    }
    expect(await resolveColor(page, nestedSidebarStyles.innerBg)).toBe(
      await pageColor(page, "--surface-tray")
    )
    expect(nestedSidebarStyles.innerPadding).toBe("4px")
    expect(await resolveColor(page, nestedSidebarStyles.contentBg)).toBe(
      await pageColor(page, "--sidebar")
    )
    expect(nestedSidebarStyles.contentRadius).toBe("8px")

    // Switch App Shell to Inset: both Host AppSidebars switch live; Themer UI stays isolated.
    await page.getByTestId("themer-shell-inset").click()
    await expect(html).toHaveAttribute("data-ui-shell", "inset")
    await expect(hostSidebar).toHaveAttribute("data-variant", "inset")
    await expect(inlineSidebar).toHaveAttribute("data-variant", "inset")
    await expect(shellBadge).toHaveText("data-ui-shell: inset")
    await expect(themerSidebar).toHaveAttribute("data-variant", "sidebar")

    // Switch to Push layout: App Shell remains inset while Push physical offset applies cleanly.
    await page.getByRole("button", { name: "Themer layout: Overlay" }).click()
    await page.getByRole("menuitemradio", { name: "Push" }).click()
    await expect(html).toHaveAttribute("data-ui-shell", "inset")
    await expect
      .poll(() => rootStyleProp(page, "--themer-inset-left"))
      .toBe("20rem")
    await expect(themerSidebar).toHaveAttribute("data-variant", "sidebar")

    // Switch to Workspace layout (normal & fullscreen): Workspace <main> stays decoupled from sidebar-inset.
    await page.getByRole("button", { name: "Themer layout: Push" }).click()
    await page.getByRole("menuitemradio", { name: "Workspace" }).click()
    const workspaceMain = page.locator("main[data-themer-workspace-main]")
    await expect(workspaceMain).toBeVisible()
    await expect(workspaceMain).not.toHaveAttribute(
      "data-slot",
      "sidebar-inset"
    )
    const workspaceMainMargin = await workspaceMain.evaluate(
      (el) => getComputedStyle(el).marginTop
    )
    expect(workspaceMainMargin).toBe("0px")

    // Fullscreen toggle inside Workspace stays intact with active App Shell.
    await page.getByTestId("themer-preview-fullscreen").click()
    await expect(page.getByTestId("themer-preview")).toHaveAttribute(
      "data-fullscreen",
      ""
    )
    await page.getByRole("button", { name: "Exit full screen" }).click()
    await expect(page.getByTestId("themer-preview")).not.toHaveAttribute(
      "data-fullscreen",
      ""
    )

    // Returning App Shell to Auto removes data-ui-shell from <html>.
    await page.getByRole("tab", { name: "Framing" }).click()
    await page.getByTestId("themer-shell-auto").click()
    await expect(html).not.toHaveAttribute("data-ui-shell")
  })

  test("Flow 4: Inspector Tier 3 jump, 320px Scope Drawer zero overflow, Cascade Trace, separated 1-undo resets, and 1-click Copy CSS", async ({
    page,
    context,
  }) => {
    test.slow()
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    await page.goto("/")
    await hydrated(page)
    await openLayout(page, "Push")
    await disableUndoDebounce(page)

    const globalPanel = page.getByTestId("playground-panel-global")
    await globalPanel.scrollIntoViewIfNeeded()

    // Activate Inspector in Overlay and verify curated Tier 3 recognition across core probes.
    await page.getByRole("button", { name: "Inspector" }).click()
    const overlay = page.getByTestId("themer-inspector-overlay")

    for (const [probeTestId, compId] of [
      ["tier3-probe-button", "button"],
      ["tier3-probe-input", "input"],
      ["tier3-probe-badge", "badge"],
      ["tier3-probe-alert", "alert"],
    ] as const) {
      await page.getByTestId(probeTestId).hover()
      await expect(overlay).toBeVisible()
      await expect(
        overlay.getByTestId(`themer-inspector-component-${compId}`)
      ).toBeVisible()
      // Dismiss the hover card before hovering an adjacent probe so the overlay
      // positioned above/below this probe cannot intercept pointer events.
      await page.keyboard.press("Escape")
      await expect(overlay).toHaveCount(0)
    }

    // Hover Panel footer to verify Panel scope, then pin Card and click "Edit Card scope".
    await globalPanel.locator('[data-frame-part="footer"]').hover()
    await expect(
      overlay.getByTestId("themer-inspector-component-panel")
    ).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(overlay).toHaveCount(0)

    const probeCard = page.getByTestId("tier3-probe-card")
    // Hover the card's outer padding edge so Inspector targets the Card slot rather than inner buttons/badges.
    await probeCard.hover({ position: { x: 6, y: 6 } })
    await expect(
      overlay.getByTestId("themer-inspector-component-card")
    ).toBeVisible()
    await probeCard.click({ position: { x: 6, y: 6 } })
    await expect(overlay).toContainText("Pinned")
    await overlay.getByTestId("themer-inspector-component-card").click()

    // Turn off Inspector so clicks interact normally while auditing the 320px Scope Drawer.
    await page.keyboard.press("Escape")
    await page.getByRole("button", { name: "Inspector" }).click()

    const drawer = page.getByTestId("themer-family-drawer-cards")
    await expect(drawer).toBeVisible()
    await expect(drawer.getByTestId("themer-drawer-provenance")).toContainText(
      "Tier 3 · --card-*"
    )
    await expect(
      drawer.getByTestId("themer-drawer-inspector-sampled")
    ).toBeVisible()
    await expect(
      drawer.getByTestId("themer-drawer-family-level-pointer")
    ).toContainText("Family-level")

    // Zero horizontal overflow inside the 320px sidebar drawer.
    const drawerOverflow = await drawer.evaluate(
      (el) => el.scrollWidth - el.clientWidth
    )
    expect(drawerOverflow).toBeLessThanOrEqual(1)

    // Cascade Trace starts at Global, shifts to Component when Card radius is overridden, and isolates <Section>.
    const radiusField = drawer.getByTestId("themer-drawer-field-radius")
    const radiusCascade = drawer.getByTestId("themer-drawer-cascade-radius")
    await expect(
      radiusCascade.locator('[data-tier="global"][data-active="true"]')
    ).toHaveCount(1)

    const panelRadiusBefore = await globalPanel.evaluate(
      (el) => getComputedStyle(el).borderTopLeftRadius
    )
    await radiusField
      .getByRole("group", { name: "Radius presets" })
      .getByRole("button", { name: "0px", exact: true })
      .click()

    await expect(
      radiusCascade.locator('[data-tier="component"][data-active="true"]')
    ).toHaveCount(1)
    await expect(
      drawer.getByTestId("themer-drawer-configured-radius")
    ).toContainText("Card (0px)")
    await expect
      .poll(() =>
        probeCard.evaluate((el) => getComputedStyle(el).borderTopLeftRadius)
      )
      .toBe("0px")
    // --card-radius never leaks onto sibling/parent <Panel>!
    expect(
      await globalPanel.evaluate(
        (el) => getComputedStyle(el).borderTopLeftRadius
      )
    ).toBe(panelRadiusBefore)

    // 1-click Copy CSS copies strictly the active Card override block with confirmation feedback.
    const copyBtn = drawer.getByTestId("themer-drawer-copy-css")
    await copyBtn.click()
    await expect(copyBtn).toContainText("Copied")
    const cardCss = await page.evaluate(() => navigator.clipboard.readText())
    expect(cardCss).toContain("--card-radius: 0px;")
    expect(cardCss).not.toContain("--primary:")

    // Jump to Family-level defaults, add a family framing + borderWidth override (top-to-bottom in drawer order), and verify Copy CSS includes frameProps.
    await drawer.getByTestId("themer-drawer-jump-family-level").click()
    const framingNested = drawer
      .getByTestId("themer-drawer-field-framing")
      .getByRole("group", { name: "Container Framing" })
      .getByRole("button", { name: "Nested", exact: true })
    await framingNested.scrollIntoViewIfNeeded()
    await framingNested.click()
    const borderWidth3px = drawer
      .getByTestId("themer-drawer-field-borderWidth")
      .getByRole("group", { name: "Border Width presets" })
      .getByRole("button", { name: "3px", exact: true })
    await borderWidth3px.scrollIntoViewIfNeeded()
    await borderWidth3px.click()
    await copyBtn.click()
    const familyCss = await page.evaluate(() => navigator.clipboard.readText())
    expect(familyCss).toContain("--cards-border-width: 3px;")
    expect(familyCss).toContain('frameProps("nested")')

    // Switch back to Card scope and verify strictly separated 1-undo resets (Reset Card leaves Family intact).
    await drawer.getByTestId("themer-drawer-scope-select").click()
    await page.getByRole("option", { name: /^Card \(1\)$/ }).click()

    await drawer.getByTestId("themer-drawer-reset-component").click()
    await expect
      .poll(() => rootTokenProp(page, "--card-radius"))
      .not.toBe("0px")
    expect(await rootTokenProp(page, "--cards-border-width")).toBe("3px")

    // 1 undo restores the Card override cleanly.
    await page.keyboard.press("Control+z")
    await expect.poll(() => rootTokenProp(page, "--card-radius")).toBe("0px")

    // Reset family defaults clears --cards-border-width while keeping Card's --card-radius intact!
    await drawer.getByTestId("themer-family-reset").click()
    await expect
      .poll(() => rootTokenProp(page, "--cards-border-width"))
      .not.toBe("3px")
    expect(await rootTokenProp(page, "--card-radius")).toBe("0px")

    // 1 undo restores family defaults (--cards-border-width) cleanly while keeping Card intact.
    await page.keyboard.press("Control+z")
    await expect
      .poll(() => rootTokenProp(page, "--cards-border-width"))
      .toBe("3px")
    expect(await rootTokenProp(page, "--card-radius")).toBe("0px")

    // Inspector <Dialog> click-to-jump via tier3-probe-dialog-trigger opens Overlays drawer on Dialog scope.
    await drawer.getByTestId("themer-family-drawer-back").click()
    await page.getByTestId("tier3-probe-dialog-trigger").click()
    const dialogContent = page.locator('[data-slot="dialog-content"]').first()
    await expect(dialogContent).toBeVisible()
    await page.keyboard.press("Control+i")
    await dialogContent.hover({ position: { x: 10, y: 10 } })
    await expect(overlay).toBeVisible()
    await expect(
      overlay.getByTestId("themer-inspector-component-dialog")
    ).toBeVisible()
    await dialogContent.click({ position: { x: 10, y: 10 } })
    await expect(overlay).toContainText("Pinned")
    await overlay.getByTestId("themer-inspector-component-dialog").click()
    await page.keyboard.press("Control+i")
    await page.keyboard.press("Escape")
    await expect(dialogContent).toHaveCount(0)

    const overlaysDrawer = page.getByTestId("themer-family-drawer-overlays")
    await expect(overlaysDrawer).toBeVisible()
    await expect(
      overlaysDrawer.getByTestId("themer-drawer-provenance")
    ).toContainText("Tier 3 · --dialog-*")
  })

  test("Flow 5: Composable domain-locked ApplyScope Shuffle, Hover Preview (0 undo pollution), 53-palette D1 apply, Custom Mix, and 1-undo Reset", async ({
    page,
  }) => {
    test.slow()
    await page.goto("/")
    await hydrated(page)
    await openLayout(page, "Overlay")
    await disableUndoDebounce(page)

    // Clean-state Hover Preview on Color Palette swatch: previews live after ~60ms debounce,
    // reverts on leave with ZERO undo history entry (Undo remains disabled).
    await page.getByRole("tab", { name: "Colors" }).click()
    const undoButton = page.getByRole("button", { name: "Undo" })
    await expect(undoButton).toBeDisabled()
    const initialPrimary = await pageColor(page, "--primary")
    const editorBeforeCleanHover = await page.evaluate(() =>
      localStorage.getItem("themercn:editor")
    )

    const cleanHoverSwatch = page.getByTestId("themer-palette-swatch-cyberpunk")
    await cleanHoverSwatch.scrollIntoViewIfNeeded()
    await cleanHoverSwatch.hover()
    await expect
      .poll(() => pageColor(page, "--primary"))
      .not.toBe(initialPrimary)
    await page.mouse.move(900, 500)
    await expect.poll(() => pageColor(page, "--primary")).toBe(initialPrimary)
    await expect(undoButton).toBeDisabled()
    expect(
      await page.evaluate(() => localStorage.getItem("themercn:editor"))
    ).toBe(editorBeforeCleanHover)

    // Pin Framing = Nested and Finish = Soft so we can prove locked domains stay preserved.
    await page.getByRole("tab", { name: "Framing" }).click()
    await page.getByTestId("themer-framing-recipe-nested").click()
    await expect(page.locator("html")).toHaveAttribute(
      "data-ui-framing",
      "e-nested h-nested f-nested"
    )
    await page.getByRole("tab", { name: "Finish & Depth" }).click()
    await page
      .getByRole("group", { name: "Finish" })
      .getByRole("button", { name: "Soft", exact: true })
      .click()
    await expect(page.locator("html")).toHaveAttribute("data-ui-finish", "soft")

    // Hover Preview after real commits still leaves undo stack untouched.
    await page.getByRole("tab", { name: "Colors" }).click()
    const primaryBeforeHover = await pageColor(page, "--primary")
    const editorBeforeHover = await page.evaluate(() =>
      localStorage.getItem("themercn:editor")
    )

    const cyberpunkSwatch = page.getByTestId("themer-palette-swatch-cyberpunk")
    await cyberpunkSwatch.scrollIntoViewIfNeeded()
    await cyberpunkSwatch.hover()
    await expect
      .poll(() => pageColor(page, "--primary"))
      .not.toBe(primaryBeforeHover)

    // Leaving the palette grid reverts immediately with zero storage writes or undo entries.
    await page.mouse.move(900, 500)
    await expect
      .poll(() => pageColor(page, "--primary"))
      .toBe(primaryBeforeHover)
    expect(
      await page.evaluate(() => localStorage.getItem("themercn:editor"))
    ).toBe(editorBeforeHover)

    // Click a 53-palette swatch (Claude): commits D1 Colors only, preserving Framing & Finish, and marks Custom Mix.
    const claudeSwatch = page.getByTestId("themer-palette-swatch-claude")
    await claudeSwatch.scrollIntoViewIfNeeded()
    await claudeSwatch.click()
    await expect
      .poll(() => pageColor(page, "--primary"))
      .not.toBe(primaryBeforeHover)
    await expect(page.locator("html")).toHaveAttribute(
      "data-ui-framing",
      "e-nested h-nested f-nested"
    )
    await expect(page.locator("html")).toHaveAttribute("data-ui-finish", "soft")

    const presetTrigger = page.getByTestId("themer-preset-trigger")
    await expect(presetTrigger).toContainText("Custom mix")
    await expect(presetTrigger).toHaveAttribute("title", /Color: Claude/)

    // Composable ApplyScope: choose "Colors & Type" shortcut, audition a preset row on hover -> Escape clears cleanly.
    const popover = await setPresetApplyScope(page, "colors-type", {
      keepOpen: true,
    })
    const primaryAfterClaude = await pageColor(page, "--primary")
    await popover.getByPlaceholder("Search themes...").fill("cyberpunk")
    await popover
      .getByRole("option", { name: /Cyberpunk/ })
      .first()
      .hover()
    await expect
      .poll(() => pageColor(page, "--primary"))
      .not.toBe(primaryAfterClaude)
    await page.keyboard.press("Escape")
    await expect(popover).toHaveCount(0)
    await expect
      .poll(() => pageColor(page, "--primary"))
      .toBe(primaryAfterClaude)

    // Prove hover-dismiss pushed ZERO undo entries: 1 Ctrl+Z reverts Claude back to primaryBeforeHover (not Cyberpunk).
    await page.keyboard.press("Control+z")
    await expect
      .poll(() => pageColor(page, "--primary"))
      .toBe(primaryBeforeHover)
    await page.keyboard.press("Control+Shift+z")
    await expect
      .poll(() => pageColor(page, "--primary"))
      .toBe(primaryAfterClaude)

    // Closed-popover partial-scope strip renders and -> cycling updates colors while keeping Framing & Finish locked.
    const scopeStrip = page.getByTestId("themer-preset-scope-strip")
    await expect(scopeStrip).toBeVisible()
    await expect(scopeStrip).toContainText("Colors & Type")
    await page.getByTestId("themer-preset-next").click()
    await expect
      .poll(() => pageColor(page, "--primary"))
      .not.toBe(primaryAfterClaude)
    await expect(page.locator("html")).toHaveAttribute(
      "data-ui-framing",
      "e-nested h-nested f-nested"
    )
    await expect(page.locator("html")).toHaveAttribute("data-ui-finish", "soft")

    // Custom per-domain locks during Shuffle: lock Typography so only Color shuffles while Font, Framing & Finish stay locked.
    const fontBeforeShuffle = await rootTokenProp(page, "--font-sans")
    const primaryBeforeShuffle = await pageColor(page, "--primary")
    const customPopover = await setPresetApplyScope(page, "colors-type", {
      toggleDomains: ["typography"],
      keepOpen: true,
    })
    await customPopover.getByPlaceholder("Search themes...").fill("")
    await expect(
      customPopover.getByTestId("themer-scope-domain-typography")
    ).toHaveAttribute("aria-pressed", "false")
    await customPopover.getByTestId("themer-preset-random").click()
    await expect
      .poll(() => pageColor(page, "--primary"))
      .not.toBe(primaryBeforeShuffle)
    expect(await rootTokenProp(page, "--font-sans")).toBe(fontBeforeShuffle)
    await expect(page.locator("html")).toHaveAttribute(
      "data-ui-framing",
      "e-nested h-nested f-nested"
    )
    await expect(page.locator("html")).toHaveAttribute("data-ui-finish", "soft")
    await page.keyboard.press("Escape")

    // Dismiss scope strip with 1-click "Full theme" reset.
    await page.getByTestId("themer-preset-scope-reset").click()
    await expect(scopeStrip).toHaveCount(0)

    // Reset to <Preset> (full theme) restores Clean completely and reverts in 1 undo.
    const mixedPrimary = await pageColor(page, "--primary")
    await page.getByRole("button", { name: /^Reset to Clean/ }).click()
    await expect(page.locator("html")).toHaveAttribute(
      "data-ui-framing",
      "e-unified h-integrated f-integrated"
    )
    await expect(page.locator("html")).toHaveAttribute(
      "data-ui-finish",
      "minimal"
    )
    await page.keyboard.press("Control+z")
    await expect.poll(() => pageColor(page, "--primary")).toBe(mixedPrimary)
    await expect(page.locator("html")).toHaveAttribute(
      "data-ui-framing",
      "e-nested h-nested f-nested"
    )
  })

  test("Flow 6: 1-click Brand Accent seed pick updates light/dark primary & WCAG AA foreground without altering destructive", async ({
    page,
  }) => {
    await page.goto("/")
    await hydrated(page)
    const colors = await openToolbarPanel(page, "Colors")

    const darkIslandSel = '[data-testid="playground-dark-island"]'
    const initialLightPrimary = await pageColor(page, "--primary")
    const initialLightRing = await pageColor(page, "--ring")
    const initialLightSidebarPrimary = await pageColor(
      page,
      "--sidebar-primary"
    )
    const initialLightSidebarRing = await pageColor(page, "--sidebar-ring")
    const initialLightDestructive = await pageColor(page, "--destructive")
    const initialDarkPrimary = await resolveColor(
      page,
      "var(--primary)",
      darkIslandSel
    )
    const initialDarkRing = await resolveColor(
      page,
      "var(--ring)",
      darkIslandSel
    )
    const initialDarkSidebarPrimary = await resolveColor(
      page,
      "var(--sidebar-primary)",
      darkIslandSel
    )
    const initialDarkSidebarRing = await resolveColor(
      page,
      "var(--sidebar-ring)",
      darkIslandSel
    )
    const initialDarkDestructive = await resolveColor(
      page,
      "var(--destructive)",
      darkIslandSel
    )

    await colors.getByTestId("themer-brand-accent-swatch-emerald").click()

    await expect
      .poll(() => pageColor(page, "--primary"))
      .not.toBe(initialLightPrimary)
    const lightPrimary = await pageColor(page, "--primary")
    const lightPrimaryFg = await pageColor(page, "--primary-foreground")
    expect(wcagContrast(lightPrimary, lightPrimaryFg)).toBeGreaterThanOrEqual(
      4.5
    )
    expect(await pageColor(page, "--ring")).not.toBe(initialLightRing)
    expect(await pageColor(page, "--sidebar-primary")).toBe(lightPrimary)
    expect(await pageColor(page, "--sidebar-ring")).not.toBe(
      initialLightSidebarRing
    )
    expect(await pageColor(page, "--destructive")).toBe(initialLightDestructive)

    // Dark island updates simultaneously with WCAG AA >= 4.5:1 foreground, ring/sidebar accents, and untouched destructive.
    const darkPrimary = await resolveColor(
      page,
      "var(--primary)",
      darkIslandSel
    )
    const darkPrimaryFg = await resolveColor(
      page,
      "var(--primary-foreground)",
      darkIslandSel
    )
    expect(darkPrimary).not.toBe(initialDarkPrimary)
    expect(wcagContrast(darkPrimary, darkPrimaryFg)).toBeGreaterThanOrEqual(4.5)
    expect(await resolveColor(page, "var(--ring)", darkIslandSel)).not.toBe(
      initialDarkRing
    )
    expect(
      await resolveColor(page, "var(--sidebar-primary)", darkIslandSel)
    ).toBe(darkPrimary)
    expect(
      await resolveColor(page, "var(--sidebar-ring)", darkIslandSel)
    ).not.toBe(initialDarkSidebarRing)
    expect(await resolveColor(page, "var(--destructive)", darkIslandSel)).toBe(
      initialDarkDestructive
    )

    // Single undo reverts all Brand Accent tokens cleanly.
    await page.keyboard.press("Control+z")
    await expect
      .poll(() => pageColor(page, "--primary"))
      .toBe(initialLightPrimary)
    expect(await pageColor(page, "--ring")).toBe(initialLightRing)
    expect(await pageColor(page, "--sidebar-primary")).toBe(
      initialLightSidebarPrimary
    )
    expect(await pageColor(page, "--sidebar-ring")).toBe(
      initialLightSidebarRing
    )
    expect(await resolveColor(page, "var(--primary)", darkIslandSel)).toBe(
      initialDarkPrimary
    )
    expect(await resolveColor(page, "var(--ring)", darkIslandSel)).toBe(
      initialDarkRing
    )
    expect(
      await resolveColor(page, "var(--sidebar-primary)", darkIslandSel)
    ).toBe(initialDarkSidebarPrimary)
    expect(await resolveColor(page, "var(--sidebar-ring)", darkIslandSel)).toBe(
      initialDarkSidebarRing
    )
  })

  test("Flow 6b: non-destructive synced-sidebar renders Synced badge and auto-unbinds in 1 atomic undo step on direct edit", async ({
    page,
  }) => {
    await page.goto("/")
    await hydrated(page)
    await openLayout(page, "Overlay")
    await disableUndoDebounce(page)

    await page.getByRole("tab", { name: "Colors" }).click()
    await page
      .getByRole("button", { name: /^Color & Region Precision/ })
      .click()
    const regionPolarityGroup = page.getByRole("group", {
      name: "Region Polarity",
    })
    const syncedBtn = regionPolarityGroup.getByRole("button", {
      name: "Synced Sidebar",
      exact: true,
    })
    const matchedBtn = regionPolarityGroup.getByRole("button", {
      name: "Matched",
      exact: true,
    })
    await syncedBtn.click()
    await expect(syncedBtn).toHaveAttribute("aria-pressed", "true")

    const syncedBackground = await pageColor(page, "--background")
    await expect.poll(() => pageColor(page, "--sidebar")).toBe(syncedBackground)

    // Open Sidebar color group and verify Synced banner & badges.
    const themerUi = page.locator("[data-themer-ui]")
    const sidebarSectionBtn = themerUi.getByRole("button", {
      name: /^Sidebar Sidebar-specific/,
    })
    await expect(
      sidebarSectionBtn
        .locator("xpath=ancestor::div[1]")
        .getByText("Synced", { exact: true })
    ).toBeVisible()
    await sidebarSectionBtn.click()
    const syncedBanner = themerUi.getByTestId("themer-sidebar-synced-banner")
    await expect(syncedBanner).toBeVisible()
    await expect(
      themerUi
        .locator('[data-color-picker="sidebar"]')
        .getByText("Synced", { exact: true })
    ).toBeVisible()

    // Editing Sidebar Background auto-unbinds synced-sidebar to matched in 1 atomic undo step.
    const sidebarBgInput = themerUi
      .locator('[data-color-picker="sidebar"] input:not([type="color"])')
      .first()
    await sidebarBgInput.fill("#334155")
    await expect(syncedBanner).toHaveCount(0)
    await expect(matchedBtn).toHaveAttribute("aria-pressed", "true")
    await expect
      .poll(() => pageColor(page, "--sidebar"))
      .toBe("rgb(51, 65, 85)")

    // Single Ctrl+Z (after blurring text input so global Theme Undo fires) reverts BOTH the auto-unbind and the sidebar edit together!
    await sidebarBgInput.blur()
    await page.keyboard.press("Control+z")
    await expect(syncedBtn).toHaveAttribute("aria-pressed", "true")
    await expect(syncedBanner).toBeVisible()
    await expect.poll(() => pageColor(page, "--sidebar")).toBe(syncedBackground)
  })

  test("Flow 7: W3C DTCG 2025.10 JSON export -> re-import lossless round-trip across all domains & Tier 3 overrides", async ({
    page,
    context,
  }) => {
    test.slow()
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    await page.goto("/")
    await hydrated(page)
    await openLayout(page, "Overlay")

    // Customize across presets, Framing (Sleeve + Floating shell), Brand Accent, and curated Tier 3 Card override.
    await selectPreset(page, "brutalism", "Neo Brutalism")
    await page.getByTestId("themer-brand-accent-swatch-violet").click()

    await page.getByRole("tab", { name: "Framing" }).click()
    await page.getByTestId("themer-framing-recipe-sleeve").click()
    await page.getByRole("button", { name: /^App Shell/ }).click()
    await page.getByTestId("themer-shell-floating").click()

    const cardsDrawer = await openScopeDrawer(page, "cards", "Card")
    await cardsDrawer
      .getByTestId("themer-drawer-field-radius")
      .getByRole("group", { name: "Radius presets" })
      .getByRole("button", { name: "1rem", exact: true })
      .click()
    await expect.poll(() => rootTokenProp(page, "--card-radius")).toBe("1rem")
    await cardsDrawer.getByTestId("themer-family-drawer-back").click()

    const expectedPrimary = await pageColor(page, "--primary")
    const expectedDarkPrimary = await resolveColor(
      page,
      "var(--primary)",
      '[data-testid="playground-dark-island"]'
    )
    await expect(page.locator("html")).toHaveAttribute(
      "data-ui-framing",
      "e-split h-integrated f-sleeve"
    )
    await expect(page.locator("html")).toHaveAttribute(
      "data-ui-shell",
      "floating"
    )

    // Export W3C DTCG 2025.10 JSON (verify both tokens.json and themer.resolver.json tabs, copy tokens.json).
    await page.getByRole("button", { name: "Code" }).click()
    const codeDialog = page.getByTestId("themer-theme-code-dialog")
    await expect(codeDialog).toBeVisible()
    await codeDialog.getByRole("tab", { name: "DTCG 2025.10" }).click()
    const dtcgPanel = codeDialog.getByTestId("themer-code-tab-dtcg")
    await expect(dtcgPanel).toContainText('"colorSpace": "oklch"')

    await codeDialog.getByTestId("themer-code-dtcg-file-resolver").click()
    await expect(dtcgPanel).toContainText('"version": "2025.10"')
    await codeDialog.getByTestId("themer-code-dtcg-file-tokens").click()
    await codeDialog.getByRole("button", { name: "Copy code" }).click()
    await expect(
      codeDialog.getByRole("button", { name: "Code copied" })
    ).toBeVisible()

    const exportedDtcgJson = await page.evaluate(() =>
      navigator.clipboard.readText()
    )
    expect(() => JSON.parse(exportedDtcgJson)).not.toThrow()
    await codeDialog.getByRole("button", { name: "Close" }).click()
    await expect(codeDialog).toHaveCount(0)

    // Switch back to Clean so every customized axis & override visibly resets before re-import.
    await selectPreset(page, "clean", "Clean")
    await expect(page.locator("html")).toHaveAttribute(
      "data-ui-framing",
      "e-unified h-integrated f-integrated"
    )
    await expect(page.locator("html")).not.toHaveAttribute("data-ui-shell")
    await expect
      .poll(() => rootTokenProp(page, "--card-radius"))
      .not.toBe("1rem")

    // Re-import the exported W3C DTCG 2025.10 JSON and verify lossless full-state restoration.
    await page.getByTestId("themer-import-trigger").click()
    const importDialog = page.getByTestId("themer-css-import-dialog")
    await expect(importDialog).toBeVisible()
    await importDialog
      .getByTestId("themer-css-import-input")
      .fill(exportedDtcgJson)
    await importDialog.getByRole("button", { name: "Import" }).click()
    await expect(
      importDialog.getByTestId("themer-css-import-result")
    ).toContainText("W3C DTCG theme applied")
    await importDialog
      .getByRole("button", { name: "Close", exact: true })
      .first()
      .click()
    await expect(importDialog).toHaveCount(0)

    await expect.poll(() => pageColor(page, "--primary")).toBe(expectedPrimary)
    expect(
      await resolveColor(
        page,
        "var(--primary)",
        '[data-testid="playground-dark-island"]'
      )
    ).toBe(expectedDarkPrimary)
    await expect(page.locator("html")).toHaveAttribute(
      "data-ui-framing",
      "e-split h-integrated f-sleeve"
    )
    await expect(page.locator("html")).toHaveAttribute(
      "data-ui-shell",
      "floating"
    )
    await expect.poll(() => rootTokenProp(page, "--card-radius")).toBe("1rem")
    await expectZeroInlineThemeProps(page)
  })

  test("Flow 8: More Contrast simulator preserves non-cyclic border-width and concentric radius, and updates Host body foreground", async ({
    page,
  }) => {
    await page.goto("/")
    await hydrated(page)

    const hostMain = page.locator("main").first()
    const nestedCardSurface = page.locator(
      '[data-testid="playground-card-asymmetric"] > [data-slot="card-surface"]'
    )
    const initialHostColor = await hostMain.evaluate(
      (el) => getComputedStyle(el).color
    )
    const initialHostRgb = await resolveColor(page, initialHostColor)
    const cleanLightFgRgb = await resolveColor(
      page,
      cleanPreset.color.light.foreground
    )
    expect(initialHostRgb).toBe(cleanLightFgRgb)
    expect(
      await nestedCardSurface.evaluate(
        (el) => getComputedStyle(el).borderTopLeftRadius
      )
    ).toBe("8px")

    await openLayout(page, "Overlay")
    await page.getByTestId("themer-guardrails-pill").click()
    const guardrails = page.getByTestId("themer-guardrails-dialog")
    await expect(guardrails).toBeVisible()
    await guardrails.getByTestId("themer-guardrails-tab-simulators").click()

    const moreContrastSwitch = guardrails.getByTestId(
      "themer-sim-switch-moreContrast"
    )
    await moreContrastSwitch.click()
    await expect(moreContrastSwitch).toHaveAttribute("aria-checked", "true")
    await expect(page.locator("html")).toHaveAttribute(
      "data-themer-sim-contrast-more",
      ""
    )
    await expect(page.locator("style[data-themer-sim]")).toHaveCount(1)

    // Non-cyclic --border-width evaluates to 1px (never IACVT / 3px medium fallback), keeping concentric inner radius valid (12px - (4px + 1px) = 7px).
    const simAudit = await page.evaluate(() => {
      const main = document.querySelector<HTMLElement>("main")
      if (!main) throw new Error("missing host main")
      const probe = document.createElement("div")
      probe.style.borderStyle = "solid"
      probe.style.borderWidth = "var(--border-width)"
      main.append(probe)
      const probeBorderWidth = getComputedStyle(probe).borderTopWidth
      probe.remove()

      const card = document.querySelector<HTMLElement>(
        '[data-testid="tier3-probe-card"]'
      )
      const cardBorderWidth = card
        ? getComputedStyle(card).borderTopWidth
        : null
      const surface = document.querySelector<HTMLElement>(
        '[data-testid="playground-card-asymmetric"] > [data-slot="card-surface"]'
      )
      const surfaceInnerRadius = surface
        ? getComputedStyle(surface).borderTopLeftRadius
        : null
      const hostColor = getComputedStyle(main).color
      return {
        probeBorderWidth,
        cardBorderWidth,
        surfaceInnerRadius,
        hostColor,
      }
    })
    expect(simAudit.probeBorderWidth).toBe("1px")
    expect(simAudit.probeBorderWidth).not.toBe("3px")
    expect(simAudit.cardBorderWidth).toBe("1px")
    expect(simAudit.surfaceInnerRadius).toBe("7px")

    // High-contrast foreground color updates Host body text live.
    const simHostRgb = await resolveColor(page, simAudit.hostColor)
    const highContrastLightFgRgb = await resolveColor(page, "oklch(0.08 0 0)")
    expect(simHostRgb).toBe(highContrastLightFgRgb)
    expect(simHostRgb).not.toBe(initialHostRgb)

    // Resetting simulators removes simulation styles and restores Clean foreground & concentric radius cleanly.
    await guardrails.getByTestId("themer-sim-reset-all").click()
    await expect(page.locator("html")).not.toHaveAttribute(
      "data-themer-sim-contrast-more"
    )
    await expect
      .poll(async () =>
        resolveColor(
          page,
          await hostMain.evaluate((el) => getComputedStyle(el).color)
        )
      )
      .toBe(initialHostRgb)
    await expect
      .poll(() =>
        nestedCardSurface.evaluate(
          (el) => getComputedStyle(el).borderTopLeftRadius
        )
      )
      .toBe("8px")
  })

  test("Flow 9: equal light/dark primary updates Live Theme Island live, 3-level dark->light->dark holds, and Theme override off restores server-rendered Clean attributes", async ({
    page,
  }) => {
    await page.goto("/")
    await hydrated(page)

    const ambientSel = '[data-testid="playground-ambient-canvas"]'
    const darkIslandSel = '[data-testid="playground-dark-island"]'
    const nestedLightSel = '[data-testid="playground-nested-light-island"]'

    // 1. Equal light & dark primary must update [data-ui-mode="dark"] live (never stay frozen on Clean).
    const colors = await openToolbarPanel(page, "Colors")
    await colors.getByRole("button", { name: /^Primary & Secondary/ }).click()
    await colors.getByLabel("Primary", { exact: true }).fill("#10b981")
    await expect
      .poll(() => resolveColor(page, "var(--primary)", ambientSel))
      .toBe("rgb(16, 185, 129)")

    await themerToolbar(page)
      .getByRole("button", { name: "Switch to dark mode" })
      .click()
    await expect(page.locator("html")).toHaveClass(/\bdark\b/)
    const darkColors = await selectToolbarPanel(page, "Colors")
    await darkColors.getByLabel("Primary", { exact: true }).fill("#10b981")

    await expect
      .poll(() => resolveColor(page, "var(--primary)", darkIslandSel))
      .toBe("rgb(16, 185, 129)")
    expect(await resolveColor(page, "var(--primary)", nestedLightSel)).toBe(
      "rgb(16, 185, 129)"
    )

    // Return to light mode and verify dark island STILL holds the equal edited primary (not Clean's static dark primary).
    await themerToolbar(page)
      .getByRole("button", { name: "Switch to light mode" })
      .click()
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/)
    expect(await resolveColor(page, "var(--primary)", darkIslandSel)).toBe(
      "rgb(16, 185, 129)"
    )

    // 2. 3-level nesting: dark -> light -> dark re-enables Tailwind `dark:` variant via @scope.
    const thirdLevelDarkBgRaw = await page.evaluate(() => {
      const nestedLight = document.querySelector<HTMLElement>(
        '[data-testid="playground-nested-light-island"]'
      )
      if (!nestedLight) throw new Error("missing nested light island")
      const innerDark = document.createElement("div")
      innerDark.setAttribute("data-ui-mode", "dark")
      const probe = document.createElement("div")
      probe.className = "bg-muted dark:bg-accent"
      innerDark.append(probe)
      nestedLight.append(innerDark)
      const bg = getComputedStyle(probe).backgroundColor
      innerDark.remove()
      return bg
    })
    const thirdLevelDarkBg = await resolveColor(page, thirdLevelDarkBgRaw)
    expect(thirdLevelDarkBg).toBe(
      await resolveColor(page, "var(--accent)", darkIslandSel)
    )
    expect(thirdLevelDarkBg).not.toBe(
      await resolveColor(page, "var(--muted)", nestedLightSel)
    )

    // 3. Mutate away from Clean (including an editor-introduced data-ui-shell), then toggle Theme override OFF:
    //    restores all 16 server-rendered Clean data-ui-* attributes and removes editor-only attributes.
    await selectPreset(page, "luma", "Luma")
    await expect(page.locator("html")).toHaveAttribute(
      "data-ui-control-shape",
      "pill"
    )
    await expect(page.locator("html")).toHaveAttribute(
      "data-ui-field-fill",
      "filled"
    )
    const framingPanel = await selectToolbarPanel(page, "Framing")
    await framingPanel.getByRole("button", { name: /^App Shell/ }).click()
    await framingPanel.getByTestId("themer-shell-floating").click()
    await expect(page.locator("html")).toHaveAttribute(
      "data-ui-shell",
      "floating"
    )

    const settings = await openSettings(page)
    const overrideSwitch = settings.getByTestId(
      "themer-settings-override-switch"
    )
    await expect(overrideSwitch).toHaveAttribute("aria-checked", "true")
    await overrideSwitch.click()
    await expect(overrideSwitch).toHaveAttribute("aria-checked", "false")
    await settings.getByRole("button", { name: "Close" }).click()
    await expect(settings).toHaveCount(0)

    await expect(page.locator("style[data-themer-tokens]")).toHaveCount(0)
    await expect(page.locator("html")).not.toHaveAttribute("data-ui-shell")
    const restoredAttrs = await page.evaluate(() => {
      const result: Record<string, string | null> = {}
      for (const attr of Array.from(document.documentElement.attributes)) {
        if (attr.name.startsWith("data-ui-")) {
          result[attr.name] = attr.value
        }
      }
      return result
    })
    expect(restoredAttrs).toEqual(cleanHtmlAttributes)

    // Reloading while Theme override stays OFF still preserves all 16 Clean SSR attributes after hydration.
    await page.reload()
    await hydrated(page)
    await expect(page.locator("style[data-themer-tokens]")).toHaveCount(0)
    const reloadedAttrs = await page.evaluate(() => {
      const result: Record<string, string | null> = {}
      for (const attr of Array.from(document.documentElement.attributes)) {
        if (attr.name.startsWith("data-ui-")) {
          result[attr.name] = attr.value
        }
      }
      return result
    })
    expect(reloadedAttrs).toEqual(cleanHtmlAttributes)
  })
})
