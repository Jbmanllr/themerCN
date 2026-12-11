import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { expect, test, type Locator, type Page } from "@playwright/test"

import { frameProps } from "../components/primitives/frame-props"
import { cleanPreset } from "../lib/brand/clean"
import {
  CONTAINER_FRAMINGS,
  playgroundSections,
  visualPlaygroundComponents,
} from "../lib/design-system"
import { expectZeroInlineThemeProps, hydrated, resolveColor } from "./page"
import { openToolbar, waitForAnimations } from "./themer-ui"

const webRoot = join(dirname(fileURLToPath(import.meta.url)), "..")

async function selectOption(
  container: Locator,
  page: Page,
  label: string,
  optionName: string | RegExp
) {
  const trigger = container.getByRole("combobox", { name: label, exact: true })
  await trigger.click()
  const openPopup = page.locator('[data-slot="select-content"][data-open]')
  const option =
    typeof optionName === "string"
      ? openPopup.getByRole("option", { name: optionName, exact: true })
      : openPopup.getByRole("option", { name: optionName })
  await option.click()
  await expect(openPopup).toHaveCount(0)
  await expect(trigger).toHaveAttribute("aria-expanded", "false")
}

test.describe("Curated Canvas Playground", { tag: "@playground" }, () => {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`renders all 62/62 visual components across 9 sections with zero page errors in ${colorScheme} mode`, async ({
      page,
    }) => {
      const errors: string[] = []
      page.on("pageerror", (error) => errors.push(error.message))

      await page.emulateMedia({ colorScheme })
      await page.goto("/")
      await hydrated(page)
      // Initial load stays anchored at the top (no inline Command/combobox scroll hijack).
      expect(await page.evaluate(() => window.scrollY)).toBe(0)

      await expect(
        page.getByRole("heading", {
          level: 1,
          name: "themerCN Playground",
        })
      ).toBeVisible()
      await expect(page.locator("section#overview")).toBeVisible()
      await expect(page.locator("section#sec-layout-atlas")).toBeVisible()
      await expect(page.locator("section#sec-layers")).toBeVisible()
      await expect(page.locator("section#sec-scopes")).toBeVisible()

      for (const section of playgroundSections) {
        await expect(page.locator(`section#${section.id}`)).toBeVisible()
      }

      const rendered = await page.evaluate(() =>
        [...document.querySelectorAll("[data-component]")].map((el) =>
          el.getAttribute("data-component")
        )
      )
      const unique = [...new Set(rendered)].sort()
      const expected = visualPlaygroundComponents.map((c) => c.slug).sort()
      expect(unique).toEqual(expected)
      expect(errors).toEqual([])
    })
  }

  test("live App Shell Sidebar supports variants, collapse, Cmd/Ctrl+B, search filter, and LTR/RTL direction", async ({
    page,
  }) => {
    await page.goto("/")
    await hydrated(page)

    // Full-screen home page boots with App Shell sidebar offcanvas-collapsed; Ctrl+B expands and collapses it live.
    const hostSidebar = page
      .locator('[data-slot="sidebar"]')
      .filter({ has: page.locator('[data-slot="sidebar-container"]') })
      .first()
    await expect(hostSidebar).toHaveAttribute("data-variant", "sidebar")
    await expect(hostSidebar).toHaveAttribute("data-state", "collapsed")
    await page.keyboard.press("Control+b")
    await expect(hostSidebar).toHaveAttribute("data-state", "expanded")

    // Switch Sidebar variant from top bar (sidebar -> floating -> inset).
    const variantGroup = page
      .getByTestId("playground-topbar")
      .getByRole("group", { name: "Sidebar variant", exact: true })
    await variantGroup.getByRole("button", { name: "Floating" }).click()
    await expect(hostSidebar).toHaveAttribute("data-variant", "floating")
    await variantGroup.getByRole("button", { name: "Inset" }).click()
    await expect(hostSidebar).toHaveAttribute("data-variant", "inset")

    // Collapse back via Ctrl+B to restore full-screen canvas.
    await page.keyboard.press("Control+b")
    await expect(hostSidebar).toHaveAttribute("data-state", "collapsed")

    // Ancestor-safe search keeps nested `code-block` visible inside `message-scroller`.
    const search = page.getByLabel("Filter components", { exact: true })
    await search.fill("code-block")
    await expect(page.locator('[data-component="code-block"]')).toBeVisible()
    await expect(
      page.locator('[data-component="message-scroller"]')
    ).toBeVisible()
    await expect(page.locator('[data-component="calendar"]')).toHaveCount(0)

    // Ancestor-safe search keeps nested `input` visible inside `label` when filtering "email" / "single-line".
    for (const query of ["email", "single-line"]) {
      await search.fill(query)
      await expect(page.locator('[data-component="input"]')).toBeVisible()
      await expect(page.locator('[data-component="label"]')).toBeVisible()
      await expect(page.locator('[data-component="calendar"]')).toHaveCount(0)
    }

    await page.getByRole("button", { name: "Clear component filter" }).click()
    await expect(page.locator('[data-component="calendar"]')).toBeVisible()

    // Live DirectionProvider toggle switches LTR <-> RTL.
    const dirToggle = page.getByRole("button", {
      name: /Text direction:/i,
    })
    await dirToggle.click()
    await expect(page.locator('[data-playground-dir="rtl"]')).toBeVisible()
    await dirToggle.click()
    await expect(page.locator('[data-playground-dir="ltr"]')).toBeVisible()
  })

  test("showcases all 8 Container Framings and all 10 Local Primitives", async ({
    page,
  }) => {
    await page.goto("/")
    await hydrated(page)
    await expectZeroInlineThemeProps(page)

    for (const framing of CONTAINER_FRAMINGS) {
      const expectedTuple = frameProps(framing.id)["data-ui-framing"]
      await expect(
        page.locator(
          `[data-framing-demo="${framing.id}"][data-ui-framing="${expectedTuple}"]`
        )
      ).toBeVisible()
    }

    // <CardSurface> never uses display:contents and carries non-zero height.
    const cardSurfaceMetrics = await page
      .locator('[data-framing-demo="sleeve"] [data-slot="card-surface"]')
      .evaluate((el) => ({
        display: getComputedStyle(el).display,
        height: el.getBoundingClientRect().height,
      }))
    expect(cardSurfaceMetrics.display).toBe("flex")
    expect(cardSurfaceMetrics.height).toBeGreaterThan(20)

    // Dumb <Section> + <Container> live cleanly alongside Meso <Panel> + <PanelSurface>.
    await expect(page.locator("section#sec-framing")).toHaveAttribute(
      "data-section",
      ""
    )
    await expect(
      page.locator("section#sec-framing > [data-container]")
    ).toHaveAttribute("data-container-width", "default")
    await expect(page.locator("section#sec-framing")).not.toHaveAttribute(
      "data-ui-framing"
    )

    // <Panel> + <PanelSurface> (global), asymmetric <CardSurface>, and open <Panel> isolation.
    const globalPanel = page.getByTestId("playground-panel-global")
    await expect(globalPanel).toHaveAttribute("data-frame", "panel")
    const panelSurfaceDisplay = await globalPanel
      .locator('[data-frame-part="surface"]')
      .evaluate((el) => getComputedStyle(el).display)
    expect(panelSurfaceDisplay).toBe("flex")

    await expect(
      page.getByTestId("playground-card-asymmetric")
    ).toHaveAttribute("data-ui-framing", "e-nested h-integrated f-nested")
    await expect(
      page.getByTestId("playground-panel-open-isolation")
    ).toHaveAttribute("data-ui-framing", "e-open h-integrated f-integrated")

    // <AppSidebar> inline specimen + readout badge in Section 05.
    await expect(page.getByTestId("section-nav-app-sidebar")).toHaveAttribute(
      "data-variant",
      "sidebar"
    )
    await expect(page.getByTestId("section-nav-shell-badge")).toContainText(
      "Auto (Host: sidebar)"
    )

    // <ItemBody> preserves horizontal flex-wrap inside opted-in segmented <Item> in Section 08.
    const itemDemo = page.getByTestId("playground-item-body-demo")
    await expect(itemDemo).toHaveAttribute(
      "data-ui-framing",
      "e-split h-segmented f-segmented"
    )
    const itemBodyLayout = await itemDemo
      .locator('[data-frame-part="item-body"]')
      .evaluate((el) => {
        const cs = getComputedStyle(el)
        return {
          display: cs.display,
          flexDirection: cs.flexDirection,
          flexWrap: cs.flexWrap,
        }
      })
    expect(itemBodyLayout).toEqual({
      display: "flex",
      flexDirection: "row",
      flexWrap: "wrap",
    })

    // <Grid rules="rows cols" edges="all" marks="crosshair"> paints pure-CSS 4-corner marks with 0 JS by default,
    // standalone <Marks finish="crosshair"> sharpens a vendored Card with 0 JS, and opt-in <GridVertices /> mounts measured vertices.
    const framedGridFrame = page.locator(
      'section#sec-bento-grid-padded [data-grid-frame="all"][data-marks="crosshair"]'
    )
    await expect(framedGridFrame).toBeVisible()
    await expect(
      framedGridFrame.locator('[data-mark-layer="vertices"]')
    ).toHaveCount(0)
    const framedGridAfter = await framedGridFrame.evaluate(
      (el) => getComputedStyle(el, "::after").content
    )
    expect(framedGridAfter).not.toBe("none")

    const standaloneMarks = page.locator(
      '[data-testid="atlas-standalone-marks"] [data-marks-frame][data-marks="crosshair"]'
    )
    await expect(standaloneMarks).toBeVisible()
    await expect(
      standaloneMarks.locator('[data-mark-layer="vertices"]')
    ).toHaveCount(0)
    const standaloneCardRadius = await standaloneMarks
      .locator('> [data-slot="card"]')
      .evaluate((el) => getComputedStyle(el).borderTopLeftRadius)
    expect(standaloneCardRadius).toBe("0px")

    // <Well data-depth="sunken"> and all Partition Architecture Namespace 4 attributes stay strictly off <html>.
    await expect(page.locator('[data-depth="sunken"]').first()).toBeVisible()
    const rootNamespace4 = await page.evaluate(() => ({
      hasDepth: document.documentElement.hasAttribute("data-depth"),
      hasFrame: document.documentElement.hasAttribute("data-frame"),
      hasContainer: document.documentElement.hasAttribute("data-container"),
      hasSection: document.documentElement.hasAttribute("data-section"),
      hasGrid: document.documentElement.hasAttribute("data-grid"),
      hasRules: document.documentElement.hasAttribute("data-rules"),
      hasEdges: document.documentElement.hasAttribute("data-edges"),
      hasMarks: document.documentElement.hasAttribute("data-marks"),
    }))
    expect(rootNamespace4).toEqual({
      hasDepth: false,
      hasFrame: false,
      hasContainer: false,
      hasSection: false,
      hasGrid: false,
      hasRules: false,
      hasEdges: false,
      hasMarks: false,
    })
  })

  test("exercises interactive Layers & Cascade, Scopes, 5x7 Framing Composer, Local Surface Optics, Partition Layout Atlas, and Grid controls", async ({
    page,
  }) => {
    await page.goto("/")
    await hydrated(page)

    // Hero live telemetry strip reflects Clean defaults and Open Theme Editor opens Themer.
    const telemetry = page.getByTestId("hero-live-telemetry")
    await expect(telemetry).toBeVisible()
    await expect(telemetry).toContainText("minimal")
    await expect(telemetry).toContainText("unified")

    await page.getByTestId("hero-open-themer").click()
    await expect(
      page.getByRole("button", { name: "Close Themer" })
    ).toBeVisible()
    await page.getByRole("button", { name: "Close Themer" }).click()

    // Live Studio Bar controls Container width, Section rhythm, Meso Panel Framing, and local <Grid> independently.
    const studioBar = page.getByTestId("canvas-studio-bar")
    await studioBar.scrollIntoViewIfNeeded()

    await selectOption(studioBar, page, "Page container width", "1440px")
    await expect(
      page.locator("section#sec-framing > [data-container]")
    ).toHaveAttribute("data-container-width", "wide")
    await expect(page.locator("html")).not.toHaveAttribute("data-ui-page")

    await selectOption(studioBar, page, "Page container width", "1200px")
    await expect(
      page.locator("section#sec-framing > [data-container]")
    ).toHaveAttribute("data-container-width", "default")

    const bentoSection = page.locator("section#sec-bento-grid")
    const bentoGrid = bentoSection.locator("[data-grid]").first()
    await expect(bentoGrid).toHaveAttribute("data-rules", "rows cols")
    await expect(bentoGrid).toHaveAttribute("data-edges", "all")

    // Studio Bar Grid Edges switches sec-bento-grid from All edges to Rounded and back.
    await selectOption(studioBar, page, "Page grid edges", "Rounded")
    await expect(bentoGrid).toHaveAttribute("data-edges", "rounded")
    await selectOption(studioBar, page, "Page grid edges", "All edges")
    await expect(bentoGrid).toHaveAttribute("data-edges", "all")

    // Grid & Tokens Atlas: Geist-style stacked <Grid edges="all"> 1px seam collapse,
    // <Cell pattern="hatched"|"dotted">, pure-CSS <GridMark>, opt-in <GridVertices />,
    // standalone <Marks>, and transversal vendored ItemGroup/Table/Accordion sharing --rule-style.
    const atlas = page.locator("section#sec-layout-atlas")
    await atlas.scrollIntoViewIfNeeded()

    const stackedMetrics = await atlas
      .getByTestId("atlas-stacked-grids")
      .evaluate((root) => {
        const frames = Array.from(
          root.querySelectorAll(':scope > [data-grid-frame="all"]')
        )
        const r0 = frames[0]!.getBoundingClientRect()
        const r1 = frames[1]!.getBoundingClientRect()
        const r2 = frames[2]!.getBoundingClientRect()
        const hatched = root.querySelector(
          '[data-cell][data-pattern="hatched"]'
        )!
        const dotted = root.querySelector('[data-cell][data-pattern="dotted"]')!
        return {
          frameCount: frames.length,
          seam01: Math.round((r1.top - r0.bottom) * 10) / 10,
          seam12: Math.round((r2.top - r1.bottom) * 10) / 10,
          grid1TopBorder: getComputedStyle(
            frames[1]!.querySelector("[data-grid]")!
          ).borderTopWidth,
          grid2TopBorder: getComputedStyle(
            frames[2]!.querySelector("[data-grid]")!
          ).borderTopWidth,
          hatchedBg: getComputedStyle(hatched).backgroundImage,
          dottedBg: getComputedStyle(dotted).backgroundImage,
          gridMarkCount: root.querySelectorAll("[data-grid-mark]").length,
        }
      })
    expect(stackedMetrics.frameCount).toBe(3)
    expect(stackedMetrics.seam01).toBe(0)
    expect(stackedMetrics.seam12).toBe(0)
    expect(stackedMetrics.grid1TopBorder).toBe("0px")
    expect(stackedMetrics.grid2TopBorder).toBe("0px")
    expect(stackedMetrics.hatchedBg).toContain("repeating-linear-gradient")
    expect(stackedMetrics.dottedBg).toContain("radial-gradient")
    expect(stackedMetrics.gridMarkCount).toBe(2)

    // Opt-in <GridVertices /> mounts live on the middle stacked grid and unmounts cleanly.
    const atlasSandbox = atlas.getByTestId("atlas-grid-partition-sandbox")
    const atlasVerticesSwitch = atlasSandbox.getByRole("switch", {
      name: /Exact vertices/i,
    })
    const middleFrame = atlas
      .getByTestId("atlas-stacked-grids")
      .locator(":scope > [data-grid-frame]")
      .nth(1)
    await expect(
      middleFrame.locator('[data-mark-layer="vertices"]')
    ).toHaveCount(0)
    await atlasVerticesSwitch.click()
    await expect(
      middleFrame.locator('[data-mark-layer="vertices"][data-measured="true"]')
    ).toHaveCount(1)
    expect(
      await middleFrame.locator("[data-mark-vertex]").count()
    ).toBeGreaterThanOrEqual(8)
    await atlasVerticesSwitch.click()
    await expect(middleFrame.locator("[data-mark-vertex]")).toHaveCount(0)

    // Unified --rule-style token cascades across Grid, ItemGroup, Table, and Accordion together.
    await selectOption(atlasSandbox, page, "Atlas rule style", "Dashed")
    const atlasCascadedStyles = await atlas.evaluate((root) => ({
      gridCellStyle: getComputedStyle(
        root.querySelector(
          '[data-testid="atlas-stacked-grids"] [data-grid][data-rules="rows cols"] [data-cell]'
        )!
      ).borderRightStyle,
      itemGroupStyle: getComputedStyle(
        root.querySelector('[data-testid="atlas-item-group-1d"]')!
      ).borderTopStyle,
      tableStyle: getComputedStyle(
        root
          .querySelector('[data-testid="atlas-table-partition"]')!
          .closest('[data-slot="table-container"]')!
      ).borderTopStyle,
      accordionStyle: getComputedStyle(
        root.querySelector('[data-testid="atlas-accordion-partition"]')!
      ).borderTopStyle,
    }))
    expect(atlasCascadedStyles).toEqual({
      gridCellStyle: "dashed",
      itemGroupStyle: "dashed",
      tableStyle: "dashed",
      accordionStyle: "dashed",
    })
    await selectOption(atlasSandbox, page, "Atlas rule style", "Solid")

    // Studio Bar Panel Framing, Grid Spacing, and Reset restore all defaults cleanly.
    await studioBar.scrollIntoViewIfNeeded()
    await selectOption(studioBar, page, "Page container width", "1440px")
    await selectOption(studioBar, page, "Playground panel framing", "Segmented")
    await expect(page.getByTestId("playground-panel-table")).toHaveAttribute(
      "data-ui-framing",
      "e-split h-segmented f-segmented"
    )
    await expect(page.locator("section#sec-framing")).not.toHaveAttribute(
      "data-ui-framing"
    )
    await selectOption(studioBar, page, "Page grid spacing", "Wide (32px)")
    await studioBar.getByRole("button", { name: "Reset", exact: true }).click()
    await expect(
      page.locator("section#sec-framing > [data-container]")
    ).toHaveAttribute("data-container-width", "default")
    await expect(bentoGrid).toHaveAttribute("data-edges", "all")
    await expect(
      page.getByTestId("playground-panel-table")
    ).not.toHaveAttribute("data-ui-framing")

    // Layers & Cascade interactive tabs and Selects switch between Domains, Design Axes, and 7-Layer CSS Cascade.
    const layers = page.locator("section#sec-layers")
    await layers.scrollIntoViewIfNeeded()
    await selectOption(
      layers,
      page,
      "Inspect Theme domain",
      "Framing & Geometry"
    )
    await expect(layers).toContainText("Active Container Framing tuple")
    await layers.getByRole("tab", { name: /Layer 2/i }).click()
    await expect(layers).toContainText("data-ui-framing")
    await expect(layers).not.toContainText("data-ui-page")
    await selectOption(layers, page, "Filter by domain", "Finish & Depth")
    await expect(layers).toContainText("data-ui-finish")
    await selectOption(layers, page, "Filter by domain", "All domains")
    await layers.getByRole("tab", { name: /Layer 3/i }).click()
    await expect(layers).toContainText("themer-shadow-variants")

    // Scopes interactive 4-Tier Cascade picker and Self-Scoped Sidebar framing Select switch scopes cleanly.
    const scopes = page.locator("section#sec-scopes")
    await scopes.scrollIntoViewIfNeeded()
    await selectOption(scopes, page, "Inspect component scope cascade", "Panel")
    await expect(scopes).toContainText("--panel-radius")

    const isolation = page.locator("section#sec-isolation")
    await isolation.scrollIntoViewIfNeeded()
    await selectOption(isolation, page, "Self-scoped sidebar framing", "Open")
    await expect(
      page.getByTestId("playground-sidebar-self-scope")
    ).toHaveAttribute("data-ui-framing", "e-open h-integrated f-integrated")
    await selectOption(isolation, page, "Self-scoped sidebar framing", "Nested")
    await expect(
      page.getByTestId("playground-sidebar-self-scope")
    ).toHaveAttribute("data-ui-framing", "e-nested h-nested f-nested")

    // Interactive 5x7 Container Framing Composer composes asymmetric legal tuples across Card, Section, and Item.
    const composer = page.getByTestId("framing-composer")
    await composer.scrollIntoViewIfNeeded()
    await expect(page.getByTestId("framing-composer-tuple")).toHaveText(
      "e-unified h-integrated f-integrated"
    )
    await selectOption(composer, page, "Outer Framing Envelope", "Split")
    await selectOption(composer, page, "Header Cap", "Outboard")
    await selectOption(composer, page, "Footer Cap", "Detached")
    await expect(page.getByTestId("framing-composer-tuple")).toHaveText(
      "e-split h-outboard f-detached"
    )

    // Clicking a recipe card below loads it straight into the composer.
    const sleeveCard = page.locator('[data-framing-demo="sleeve"]')
    await sleeveCard.scrollIntoViewIfNeeded()
    await sleeveCard.getByRole("button", { name: "Load" }).click()
    await expect(page.getByTestId("framing-composer-tuple")).toHaveText(
      "e-split h-integrated f-sleeve"
    )

    // Local Surface Optics Lab mutates strictly local attributes without touching <html>
    // and genuinely applies translucent frosted / liquid-glass optics over the abstract backdrop.
    const opticsLab = page.getByTestId("surface-optics-lab")
    const opticsStage = page.getByTestId("surface-optics-stage")
    const opticsCard = opticsStage.locator('[data-slot="card"]')
    await opticsLab.scrollIntoViewIfNeeded()

    // Abstract backdrop image loads with non-zero intrinsic dimensions.
    await expect
      .poll(() =>
        opticsStage
          .locator("img")
          .evaluate((img: HTMLImageElement) => img.naturalWidth)
      )
      .toBeGreaterThan(0)

    const measureOpticsMaterial = () =>
      opticsCard.evaluate((el) => {
        const cs = getComputedStyle(el)
        const canvas = document.createElement("canvas")
        canvas.width = 1
        canvas.height = 1
        const ctx = canvas.getContext("2d")!
        ctx.fillStyle = cs.backgroundColor
        ctx.fillRect(0, 0, 1, 1)
        return {
          alpha: ctx.getImageData(0, 0, 1, 1).data[3] ?? 0,
          backdropFilter: cs.backdropFilter,
        }
      })

    // Initial state boots with frosted translucency + blur(12px).
    const frostedMetrics = await measureOpticsMaterial()
    expect(frostedMetrics.alpha).toBeGreaterThan(0)
    expect(frostedMetrics.alpha).toBeLessThan(255)
    expect(frostedMetrics.backdropFilter).toContain("blur(12px)")

    // Switching to Opaque restores full opacity and removes backdrop blur.
    await selectOption(opticsLab, page, "Specimen material", "Opaque")
    const opaqueMetrics = await measureOpticsMaterial()
    expect(opaqueMetrics.alpha).toBe(255)
    expect(opaqueMetrics.backdropFilter).toBe("none")

    // Switching to Liquid Glass increases translucency + blur(22px).
    await selectOption(opticsLab, page, "Specimen material", "Liquid Glass")
    await selectOption(opticsLab, page, "Specimen control bevel", "Machined")
    const liquidGlassMetrics = await measureOpticsMaterial()
    expect(liquidGlassMetrics.alpha).toBeGreaterThan(0)
    expect(liquidGlassMetrics.alpha).toBeLessThan(frostedMetrics.alpha)
    expect(liquidGlassMetrics.backdropFilter).toContain("blur(22px)")
    await expect(opticsStage).toContainText('data-ui-material="liquid-glass"')
    await expect(opticsStage).toContainText('data-ui-bevel="machined"')
    await expect(page.locator("html")).toHaveAttribute(
      "data-ui-material",
      "opaque"
    )
    await expect(page.locator("html")).toHaveAttribute("data-ui-bevel", "none")

    // Interactive <Grid> controls toggle rules, edges, pure-CSS 4-corner marks (0 JS), and opt-in <GridVertices /> live.
    const bentoControls = page.getByTestId("bento-grid-controls")
    await bentoControls.scrollIntoViewIfNeeded()
    await selectOption(bentoControls, page, "Grid partition rules", "Gapped")
    await selectOption(bentoControls, page, "Grid outer edges", "Inner only")
    const mainGrid = bentoSection.locator("[data-grid]")
    await expect(mainGrid).toBeVisible()
    await expect(mainGrid).not.toHaveAttribute("data-rules")
    await expect(mainGrid).not.toHaveAttribute("data-edges")
    await expect(bentoSection.locator("[data-mark-vertex]")).toHaveCount(0)

    await selectOption(
      bentoControls,
      page,
      "Grid partition rules",
      "Grid (rows + cols)"
    )
    await selectOption(bentoControls, page, "Grid outer edges", "All edges")
    await selectOption(bentoControls, page, "Grid corner marks", "Brackets")
    await expect(
      bentoSection.locator('[data-grid-frame="all"][data-marks="brackets"]')
    ).toBeVisible()
    // 0-JS default: 4-corner CSS marks render with zero vertex overlay spans.
    await expect(bentoSection.locator("[data-mark-vertex]")).toHaveCount(0)

    // Opt-in <GridVertices /> mounts all 8 measured subpixel vertices (4 corners + 2 top T + 2 bottom T).
    const bentoVerticesSwitch = bentoControls.getByRole("switch", {
      name: "Exact vertices (<GridVertices />)",
    })
    await bentoVerticesSwitch.evaluate((el) =>
      el.scrollIntoView({ block: "center" })
    )
    await bentoVerticesSwitch.click()
    await expect(
      bentoSection.locator('[data-mark-layer="vertices"][data-measured="true"]')
    ).toHaveCount(1)
    await expect(bentoSection.locator("[data-mark-vertex]")).toHaveCount(8)
    const markSize = await bentoSection
      .locator('[data-mark-vertex="tl"]')
      .evaluate((el) => {
        const cs = getComputedStyle(el)
        return {
          width: Number.parseFloat(cs.width),
          height: Number.parseFloat(cs.height),
        }
      })
    expect(markSize).toEqual({ width: 10, height: 10 })
    const topTSize = await bentoSection
      .locator('[data-mark-vertex="t"]')
      .first()
      .evaluate((el) => {
        const cs = getComputedStyle(el)
        return {
          width: Number.parseFloat(cs.width),
          height: Number.parseFloat(cs.height),
        }
      })
    expect(topTSize).toEqual({ width: 19, height: 10 })
    // Live edges toggle (`all` -> `rounded` -> `none` -> `all`) while <GridVertices /> stays mounted
    // must rebind seamlessly across [data-grid-clip] mount/unmount without losing vertices.
    await selectOption(bentoControls, page, "Grid outer edges", "Rounded")
    await expect(
      bentoSection.locator('[data-grid-frame="rounded"][data-marks="brackets"]')
    ).toBeVisible()
    await expect(bentoSection.locator("[data-mark-vertex]")).toHaveCount(8)
    await selectOption(bentoControls, page, "Grid outer edges", "Inner only")
    await expect(
      bentoSection.locator('[data-grid-frame="inner"][data-marks="brackets"]')
    ).toBeVisible()
    await expect(bentoSection.locator("[data-mark-vertex]")).toHaveCount(8)
    await selectOption(bentoControls, page, "Grid outer edges", "All edges")
    await expect(bentoSection.locator("[data-mark-vertex]")).toHaveCount(8)

    // RTL vertex alignment: GridVertices stamps dir="rtl" on its layer so --_gv-ax
    // stays aligned to the 1px border stroke (immune to LightningCSS :dir(rtl) downleveling).
    await page.evaluate(() =>
      document.documentElement.setAttribute("dir", "rtl")
    )
    await expect(
      bentoSection.locator('[data-mark-layer="vertices"][dir="rtl"]')
    ).toHaveCount(1)
    const rtlTlLeft = await bentoSection
      .locator('[data-mark-vertex="tl"]')
      .evaluate((el) => Number.parseFloat(getComputedStyle(el).left))
    expect(rtlTlLeft).toBeCloseTo(0, 1)
    await page.evaluate(() =>
      document.documentElement.setAttribute("dir", "ltr")
    )
    await expect(
      bentoSection.locator('[data-mark-layer="vertices"][dir="rtl"]')
    ).toHaveCount(0)

    await bentoVerticesSwitch.click()
    await expect(bentoSection.locator("[data-mark-vertex]")).toHaveCount(0)

    const paddedControls = page.getByTestId("bento-grid-padded-controls")
    await selectOption(paddedControls, page, "Padded grid corner marks", "Crop")
    const paddedCropGeometry = await page
      .locator("section#sec-bento-grid-padded [data-grid-frame]")
      .first()
      .evaluate((frame) => {
        const after = getComputedStyle(frame, "::after")
        return {
          afterTop: after.top,
          afterLeft: after.left,
          afterBgSize: after.backgroundSize,
        }
      })
    expect(paddedCropGeometry.afterTop).toBe("-14px")
    expect(paddedCropGeometry.afterLeft).toBe("-14px")
    expect(paddedCropGeometry.afterBgSize).toContain("1px 10px")
    expect(paddedCropGeometry.afterBgSize).not.toContain("1px 0px")

    const standaloneMarksGeometry = await page
      .locator('[data-testid="atlas-standalone-marks"] [data-marks-frame]')
      .first()
      .evaluate((frame) => {
        const after = getComputedStyle(frame, "::after")
        return { afterTop: after.top, afterLeft: after.left }
      })
    expect(standaloneMarksGeometry).toEqual({
      afterTop: "-5px",
      afterLeft: "-5px",
    })

    const truncatedCombos = await page.evaluate(() =>
      Array.from(document.querySelectorAll('button[role="combobox"]'))
        .map((btn) => {
          const val = btn.querySelector('[data-slot="select-value"]') || btn
          return {
            label: btn.getAttribute("aria-label"),
            sw: val.scrollWidth,
            cw: val.clientWidth,
          }
        })
        .filter((entry) => entry.sw > entry.cw + 1)
    )
    expect(truncatedCombos).toEqual([])
  })

  test("exercises all 8 AI & Agent Workspace primitives interactively", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    await page.goto("/")
    await hydrated(page)
    await page.evaluate(() => document.fonts.ready)

    const aiSection = page.locator("section#sec-ai")
    await aiSection.scrollIntoViewIfNeeded()

    // Exercise TraceCollapsibleTrigger: open a closed trace step and verify detail reveals.
    const closedTraceTrigger = aiSection
      .locator('[data-slot="trace-collapsible-trigger"]')
      .filter({ hasText: "Verifying @scope Container Framing parity" })
    await expect(closedTraceTrigger).toHaveAttribute("aria-expanded", "false")
    await closedTraceTrigger.click()
    await expect(closedTraceTrigger).toHaveAttribute("aria-expanded", "true")
    await expect(aiSection).toContainText(
      "Checking <CardSurface> overlap under sleeve framing"
    )
    await waitForAnimations(page)

    // Exercise MessageScrollerButton: scroll viewport up so jump-to-end appears, then click it.
    const viewport = aiSection.locator(
      '[data-slot="message-scroller-viewport"]'
    )
    const scrollerButton = aiSection.locator(
      '[data-slot="message-scroller-button"]'
    )
    const maxScroll = await viewport.evaluate(
      (el) => el.scrollHeight - el.clientHeight
    )
    expect(maxScroll).toBeGreaterThan(20)
    await viewport.evaluate((el) => {
      el.scrollTop = 0
      el.dispatchEvent(new Event("scroll"))
    })
    await expect(scrollerButton).toHaveAttribute("data-active", "true")
    await scrollerButton.click()
    await expect
      .poll(() =>
        viewport.evaluate(
          (el) => el.scrollHeight - el.clientHeight - el.scrollTop
        )
      )
      .toBeLessThanOrEqual(8)
    await expect(scrollerButton).toHaveAttribute("data-active", "false")

    // Retry failed attachment -> error state transitions to done.
    const retryBtn = aiSection.getByRole("button", {
      name: "Retry playground-hero-framing.png",
    })
    await expect(retryBtn).toBeVisible()
    await retryBtn.click()
    await expect(retryBtn).toHaveCount(0)
    await expect(aiSection).toContainText("Retried · 1440×900 verified")

    // Copy diff CodeBlock -> clipboard receives CardSurface snippet.
    await aiSection
      .locator('[data-slot="code-block-copy-button"]')
      .first()
      .click()
    const copied = await page.evaluate(() => navigator.clipboard.readText())
    expect(copied).toContain("<CardSurface>")

    // Send prompt -> scripted assistant replies deterministically.
    await aiSection
      .getByLabel("Ask Design System Assistant", { exact: true })
      .fill("Check WCAG contrast on Clean")
    await aiSection.getByRole("button", { name: "Send", exact: true }).click()
    await expect(aiSection).toContainText("29 WCAG 2.2")

    // Complete 3-step interactive Questionnaire.
    await aiSection
      .getByRole("radio", { name: /Sleeve \(Tucked summary lip\)/i })
      .click()
    await aiSection.getByRole("button", { name: "Next", exact: true }).click()
    await aiSection
      .getByRole("checkbox", { name: /Cards & Containers/i })
      .click()
    await aiSection.getByRole("button", { name: "Next", exact: true }).click()
    await aiSection
      .getByLabel("Release tag for exported registry-item.json")
      .fill("v2.4.0")
    await aiSection
      .getByRole("button", { name: "Submit plan", exact: true })
      .click()
    await expect(aiSection).toContainText("Rollout plan locked")
    await expect(aiSection).toContainText("v2.4.0")
  })

  test("validates forms, preserves Law 3 Textarea pill cap, and launches floating overlays", async ({
    page,
  }) => {
    await page.goto("/")
    await hydrated(page)

    // Invalid email shows error until fixed.
    const formsSection = page.locator("section#sec-forms")
    await formsSection.scrollIntoViewIfNeeded()
    const emailInput = formsSection.getByLabel(
      "Guardrails notification email",
      { exact: true }
    )
    await expect(emailInput).toHaveAttribute("aria-invalid", "true")
    await emailInput.fill("team@themercn.dev")
    await expect(emailInput).toHaveAttribute("aria-invalid", "false")

    // Law 3: pill Control Shape (`data-ui-control-shape="pill"` + `--radius: 9999px`)
    // keeps Textarea border-radius capped at <= 16px via the CSS Bridge.
    await page.evaluate(() => {
      document.documentElement.setAttribute("data-ui-control-shape", "pill")
      document.documentElement.style.setProperty("--radius", "9999px")
      document.documentElement.style.setProperty("--radius-outer", "9999px")
    })
    const textareaRadius = await formsSection
      .locator('[data-slot="textarea"]')
      .evaluate((el) => Number.parseFloat(getComputedStyle(el).borderRadius))
    expect(textareaRadius).toBeLessThanOrEqual(16)
    await page.evaluate(() => {
      document.documentElement.setAttribute("data-ui-control-shape", "matched")
      document.documentElement.style.removeProperty("--radius")
      document.documentElement.style.removeProperty("--radius-outer")
    })

    // Launch Dialog, Sheet, Drawer, Command palette, and Toast from Section 07.
    const overlays = page.locator("section#sec-overlays")
    await overlays.scrollIntoViewIfNeeded()

    await overlays.getByRole("button", { name: "Open Dialog" }).click()
    await expect(
      page.getByRole("dialog", { name: "Export Theme Snapshot" })
    ).toBeVisible()
    await page.keyboard.press("Escape")

    await overlays.getByRole("button", { name: "Open Sheet" }).click()
    await expect(
      page.getByRole("dialog", { name: "Token Inspector Sheet" })
    ).toBeVisible()
    await page.keyboard.press("Escape")

    await overlays.getByRole("button", { name: "Open Drawer" }).click()
    await expect(
      page.getByRole("dialog", { name: "Swipeable Surface Drawer" })
    ).toBeVisible()
    await page.keyboard.press("Escape")

    // Live Law 2 sunken-portal blocking probe: PopoverContent carries data-depth="sunken"
    // yet floating surface tokens (--surface-floating, non-inset --shadow-floating) win.
    await overlays.getByRole("button", { name: "Open Popover" }).click()
    const popoverProbe = page.locator(
      '[data-slot="popover-content"][data-depth="sunken"]'
    )
    await expect(popoverProbe).toBeVisible()
    const popoverStyle = await popoverProbe.evaluate((el) => ({
      bg: getComputedStyle(el).backgroundColor,
      boxShadow: getComputedStyle(el).boxShadow,
    }))
    const floatingBg = await resolveColor(page, "var(--surface-floating)")
    const wellBg = await resolveColor(page, "var(--surface-well)")
    expect(await resolveColor(page, popoverStyle.bg)).toBe(floatingBg)
    expect(await resolveColor(page, popoverStyle.bg)).not.toBe(wellBg)
    expect(popoverStyle.boxShadow).not.toBe("none")
    expect(popoverStyle.boxShadow).not.toContain("inset")
    await page.keyboard.press("Escape")

    await overlays
      .getByRole("button", { name: "Open Command Palette (⌘K)" })
      .click()
    await expect(
      page.getByPlaceholder("Jump to section or action…")
    ).toBeVisible()
    await page.keyboard.press("Escape")

    await overlays.getByRole("button", { name: "Trigger Toast" }).click()
    await expect(page.getByText("Clean tokens verified")).toBeVisible()
  })

  test("prevents cross-axis CSS Bridge leaks across Control Shape, Framing, Density, Contour, Field Fill, Tabs, ButtonGroup, NavigationMenu, and State Response", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "light" })
    await page.goto("/")
    await hydrated(page)

    // Disable CSS transitions so synchronous getComputedStyle reads settled values
    // on elements with `transition-all` (Button, Badge, TabsTrigger).
    await page.evaluate(() => {
      document.documentElement.setAttribute("data-ui-motion", "instant")
      document.documentElement.style.setProperty(
        "--default-transition-duration",
        "0ms"
      )
    })

    // 1. Control Shape: pill must NOT mutate Immersive header/footer or Detached footer,
    //    must keep checkbox consistent, must cap multi-line InputGroup/ComboboxChips/vertical Tabs
    //    via --radius-textarea (<= 16px), and must honor Family Override radii.
    await page.evaluate(() => {
      document.documentElement.setAttribute("data-ui-control-shape", "pill")
      document.documentElement.style.setProperty("--radius-control", "9999px")
    })
    const pillIsolation = await page.evaluate(() => {
      const html = document.documentElement
      const base = {
        immersiveHeader: getComputedStyle(
          document.querySelector(
            '[data-framing-demo="immersive"] [data-slot="card-header"]'
          )!
        ).borderRadius,
        immersiveFooter: getComputedStyle(
          document.querySelector(
            '[data-framing-demo="immersive"] [data-slot="card-footer"]'
          )!
        ).borderRadius,
        detachedFooter: getComputedStyle(
          document.querySelector(
            '[data-framing-demo="detached"] [data-slot="card-footer"]'
          )!
        ).borderRadius,
        checkbox: getComputedStyle(
          document.querySelector('section#sec-forms [data-slot="checkbox"]')!
        ).borderRadius,
        button: getComputedStyle(
          document.querySelector('section#sec-actions [data-slot="button"]')!
        ).borderRadius,
        lineTabsList: getComputedStyle(
          document.querySelector(
            'section#sec-nav [data-slot="tabs-list"][data-variant="line"]'
          )!
        ).borderRadius,
      }

      // Law 3 multi-line cap probe even at extreme outer radius (9999px).
      html.style.setProperty("--radius", "9999px")
      html.style.setProperty("--radius-outer", "9999px")
      const forms = document.querySelector("section#sec-forms")!
      const probeHost = document.createElement("div")
      probeHost.innerHTML = [
        '<div data-slot="input-group" class="rounded-4xl"><textarea></textarea></div>',
        '<div data-slot="combobox-chips" class="rounded-3xl"></div>',
        '<div data-slot="tabs" data-orientation="vertical"><div data-slot="tabs-list" class="group-data-vertical/tabs:rounded-2xl"><button data-slot="tabs-trigger" class="group-data-vertical/tabs:rounded-2xl">Tab</button></div></div>',
      ].join("")
      forms.appendChild(probeHost)
      try {
        return {
          ...base,
          multiLineInputGroup: Number.parseFloat(
            getComputedStyle(
              probeHost.querySelector('[data-slot="input-group"]')!
            ).borderRadius
          ),
          comboboxChips: Number.parseFloat(
            getComputedStyle(
              probeHost.querySelector('[data-slot="combobox-chips"]')!
            ).borderRadius
          ),
          verticalTabsList: Number.parseFloat(
            getComputedStyle(
              probeHost.querySelector('[data-slot="tabs-list"]')!
            ).borderRadius
          ),
          verticalTabsTrigger: Number.parseFloat(
            getComputedStyle(
              probeHost.querySelector('[data-slot="tabs-trigger"]')!
            ).borderRadius
          ),
        }
      } finally {
        probeHost.remove()
        html.style.removeProperty("--radius")
        html.style.removeProperty("--radius-outer")
      }
    })
    expect(pillIsolation.immersiveHeader).toBe("8px")
    expect(pillIsolation.immersiveFooter).toBe("8px")
    expect(pillIsolation.detachedFooter).toBe("8px")
    expect(pillIsolation.checkbox).toBe("6px")
    expect(pillIsolation.button).toBe("9999px")
    expect(pillIsolation.lineTabsList).toBe("0px")
    expect(pillIsolation.multiLineInputGroup).toBeLessThanOrEqual(16)
    expect(pillIsolation.comboboxChips).toBeLessThanOrEqual(16)
    expect(pillIsolation.verticalTabsList).toBeLessThanOrEqual(16)
    expect(pillIsolation.verticalTabsTrigger).toBeLessThanOrEqual(16)

    // Family Override radii win over pill Control Shape.
    const familyUnderPill = await page.evaluate(() => {
      const html = document.documentElement
      html.style.setProperty("--buttons-radius", "4px")
      html.style.setProperty("--fields-radius", "4px")
      html.style.setProperty("--nav-radius", "4px")
      html.style.setProperty("--badges-radius", "4px")
      const r = (sel: string) =>
        getComputedStyle(document.querySelector(sel)!).borderRadius
      const res = {
        button: r('section#sec-actions [data-slot="button"]'),
        input: r('section#sec-forms [data-slot="input"]'),
        tabsList: r(
          'section#sec-nav [data-slot="tabs-list"][data-variant="default"]'
        ),
        badge: r('section#sec-framing [data-slot="badge"]'),
      }
      html.style.removeProperty("--buttons-radius")
      html.style.removeProperty("--fields-radius")
      html.style.removeProperty("--nav-radius")
      html.style.removeProperty("--badges-radius")
      return res
    })
    expect(familyUnderPill).toEqual({
      button: "4px",
      input: "4px",
      tabsList: "4px",
      badge: "4px",
    })

    // 2. ButtonGroup joined inner edges stay flat (0px) and trailing outer corners match Control Shape;
    //    ToggleGroup spacing=0 outer edges follow Control Shape.
    const readGroupRadii = () =>
      page.evaluate(() => {
        const radiiOf = (selector: string) =>
          [...document.querySelectorAll(selector)].map((el) => {
            const cs = getComputedStyle(el)
            return { tl: cs.borderTopLeftRadius, tr: cs.borderTopRightRadius }
          })
        return {
          bg: radiiOf(
            'section#sec-actions [data-slot="button-group"]:first-of-type > [data-slot]'
          ),
          tg: radiiOf(
            'section#sec-actions [data-slot="toggle-group"] > [data-slot="toggle-group-item"]'
          ),
        }
      })

    const groupRadiiPill = await readGroupRadii()
    expect(groupRadiiPill.bg[0]).toEqual({ tl: "9999px", tr: "0px" })
    expect(groupRadiiPill.bg[1]).toEqual({ tl: "0px", tr: "0px" })
    expect(groupRadiiPill.bg[2]).toEqual({ tl: "0px", tr: "9999px" })
    expect(groupRadiiPill.tg[0]).toEqual({ tl: "9999px", tr: "0px" })
    expect(groupRadiiPill.tg[2]).toEqual({ tl: "0px", tr: "9999px" })

    await page.evaluate(() => {
      document.documentElement.setAttribute("data-ui-control-shape", "matched")
      document.documentElement.style.removeProperty("--radius-control")
    })
    const groupRadiiMatched = await readGroupRadii()
    const lineActive = await page.evaluate(() => {
      const cs = getComputedStyle(
        document.querySelector(
          'section#sec-nav [data-slot="tabs-list"][data-variant="line"] > [data-slot="tabs-trigger"][data-active]'
        )!
      )
      return { bg: cs.backgroundColor, shadow: cs.boxShadow }
    })
    expect(groupRadiiMatched.bg[0]).toEqual({ tl: "8px", tr: "0px" })
    expect(groupRadiiMatched.bg[2]).toEqual({ tl: "0px", tr: "8px" })
    expect(groupRadiiMatched.tg[0]).toEqual({ tl: "8px", tr: "0px" })
    expect(groupRadiiMatched.tg[2]).toEqual({ tl: "0px", tr: "8px" })
    expect(lineActive.bg).toBe("rgba(0, 0, 0, 0)")
    expect(lineActive.shadow).toBe("none")

    // 3. Global Container Framing x Clean (density=compact, border-style=ring) x pillow contour x CardSurface.
    await page.evaluate(() => {
      document.documentElement.setAttribute("data-ui-contour", "pillow")
    })
    for (const framing of [
      "nested",
      "segmented",
      "outboard",
      "open",
      "detached",
      "sleeve",
      "immersive",
    ] as const) {
      await page.evaluate((tuple) => {
        document.documentElement.setAttribute("data-ui-framing", tuple)
      }, frameProps(framing)["data-ui-framing"])
      const metrics = await page.evaluate(() => {
        const regular = document.querySelector(
          'section#sec-data [data-slot="card"]'
        )!
        const surfaceCard = document.querySelector(
          'section#sec-ai [data-slot="card"]'
        )!
        const surface = surfaceCard.querySelector('[data-slot="card-surface"]')!
        const surfaceHeader = surfaceCard.querySelector(
          '[data-slot="card-header"]'
        )!
        const cs = getComputedStyle(regular)
        const surfaceCardCs = getComputedStyle(surfaceCard)
        return {
          padTop: cs.paddingTop,
          boxShadow: cs.boxShadow,
          bgImg: cs.backgroundImage,
          surfaceCardPadTop: surfaceCardCs.paddingTop,
          surfaceCardBoxShadow: surfaceCardCs.boxShadow,
          surfaceCardBgImg: surfaceCardCs.backgroundImage,
          surfaceBgImg: getComputedStyle(surface).backgroundImage,
          surfacePadBottom: Number.parseFloat(
            getComputedStyle(surface).paddingBottom
          ),
          surfaceHeaderPos: getComputedStyle(surfaceHeader).position,
        }
      })
      if (framing === "nested") {
        expect(metrics.padTop).toBe("4px")
        expect(metrics.bgImg).toBe("none")
        expect(metrics.surfaceBgImg).toContain("linear-gradient")
      } else if (framing === "open") {
        expect(metrics.padTop).toBe("4px")
        expect(metrics.boxShadow).not.toContain("0.5px")
        expect(metrics.bgImg).toBe("none")
      } else if (framing === "immersive") {
        expect(metrics.padTop).toBe("0px")
        expect(metrics.bgImg).toContain("linear-gradient")
        expect(metrics.surfaceHeaderPos).toBe("relative")
        expect(metrics.surfacePadBottom).toBeGreaterThanOrEqual(60)
      } else if (framing === "sleeve") {
        // Under v2 e-split h-integrated f-sleeve, outer card is a 0px transparent
        // wrapper both with <CardSurface> and on unwrapped adjacent-tile fallback.
        expect(metrics.padTop).toBe("0px")
        expect(metrics.boxShadow).not.toContain("0.5px")
        expect(metrics.bgImg).toBe("none")
        expect(metrics.surfaceCardPadTop).toBe("0px")
        expect(metrics.surfaceCardBoxShadow).not.toContain("0.5px")
        expect(metrics.surfaceCardBgImg).toBe("none")
        expect(metrics.surfaceBgImg).toContain("linear-gradient")
      } else {
        // segmented, outboard, detached
        expect(metrics.padTop).toBe("0px")
        expect(metrics.boxShadow).not.toContain("0.5px")
        expect(metrics.bgImg).toBe("none")
        if (framing === "segmented") {
          // Cross-framing boundary check: global segmented + pillow must NOT leak
          // pillow gradients onto inner slots of a local `open` card.
          const openDemoBgImgs = await page.evaluate(() => [
            getComputedStyle(
              document.querySelector(
                '[data-framing-demo="open"] [data-slot="card-header"]'
              )!
            ).backgroundImage,
            getComputedStyle(
              document.querySelector(
                '[data-framing-demo="open"] [data-slot="card-content"]'
              )!
            ).backgroundImage,
            getComputedStyle(
              document.querySelector(
                '[data-framing-demo="open"] [data-slot="card-footer"]'
              )!
            ).backgroundImage,
          ])
          expect(openDemoBgImgs).toEqual(["none", "none", "none"])
        }
      }
    }
    await page.evaluate((tuple) => {
      document.documentElement.setAttribute("data-ui-framing", tuple)
      document.documentElement.setAttribute("data-ui-contour", "flat")
    }, frameProps("unified")["data-ui-framing"])

    // 4. Region Polarity: inverted-overlays keeps BOTH local & global immersive/detached bars
    //    on light card polarity (zero leak onto local open/outboard/sleeve cards) and preserves
    //    dark-mode frosted translucency.
    const cardBg = await resolveColor(page, "var(--card)")
    await page.evaluate((tuple) => {
      document.documentElement.setAttribute(
        "data-ui-region-polarity",
        "inverted-overlays"
      )
      document.documentElement.setAttribute("data-ui-framing", tuple)
      document.documentElement.style.setProperty(
        "--surface-floating",
        "oklch(0.265 0.006 286)"
      )
    }, frameProps("immersive")["data-ui-framing"])
    const invertedCardBars = await page.evaluate(() => ({
      localImmersiveHeader: getComputedStyle(
        document.querySelector(
          '[data-framing-demo="immersive"] [data-slot="card-header"]'
        )!
      ).backgroundColor,
      localDetachedFooter: getComputedStyle(
        document.querySelector(
          '[data-framing-demo="detached"] [data-slot="card-footer"]'
        )!
      ).backgroundColor,
      globalImmersiveHeader: getComputedStyle(
        document.querySelector('section#sec-data [data-slot="card-header"]')!
      ).backgroundColor,
      localOpenHeader: getComputedStyle(
        document.querySelector(
          '[data-framing-demo="open"] [data-slot="card-header"]'
        )!
      ).backgroundColor,
      localOutboardHeader: getComputedStyle(
        document.querySelector(
          '[data-framing-demo="outboard"] [data-slot="card-header"]'
        )!
      ).backgroundColor,
    }))
    expect(
      await resolveColor(page, invertedCardBars.localImmersiveHeader)
    ).toBe(cardBg)
    expect(await resolveColor(page, invertedCardBars.localDetachedFooter)).toBe(
      cardBg
    )
    expect(
      await resolveColor(page, invertedCardBars.globalImmersiveHeader)
    ).toBe(cardBg)
    expect(invertedCardBars.localOpenHeader).toBe("rgba(0, 0, 0, 0)")
    expect(invertedCardBars.localOutboardHeader).toBe("rgba(0, 0, 0, 0)")

    // Dark-mode frosted translucency is preserved under inverted-overlays.
    const darkFrostedBarBg = await page.evaluate(() => {
      const html = document.documentElement
      html.classList.add("dark")
      html.setAttribute("data-ui-material", "frosted")
      html.style.setProperty("--surface-floating", "rgba(24, 24, 27, 0.84)")
      const bg = getComputedStyle(
        document.querySelector(
          '[data-framing-demo="immersive"] [data-slot="card-header"]'
        )!
      ).backgroundColor
      html.classList.remove("dark")
      html.setAttribute("data-ui-material", "opaque")
      html.setAttribute(
        "data-ui-framing",
        "e-unified h-integrated f-integrated"
      )
      html.removeAttribute("data-ui-region-polarity")
      html.style.removeProperty("--surface-floating")
      return bg
    })
    expect(darkFrostedBarBg).toBe("rgba(24, 24, 27, 0.84)")

    // 5. Field Fill: underlined stays >= 1px even under Clean's --border-width: 0px (including InputOTP).
    const underlinedMetrics = await page.evaluate(() => {
      const probeInput = getComputedStyle(
        document.querySelector(
          'section#sec-forms [data-ui-field-fill="underlined"] [data-slot="input"]'
        )!
      )
      const inputTop = probeInput.borderTopWidth
      const inputBottom = probeInput.borderBottomWidth
      document.documentElement.setAttribute("data-ui-field-fill", "underlined")
      const otp = getComputedStyle(
        document.querySelector(
          'section#sec-forms [data-slot="input-otp-slot"]'
        )!
      )
      const otpTop = otp.borderTopWidth
      const otpBottom = otp.borderBottomWidth
      const otpRadius = otp.borderRadius
      document.documentElement.setAttribute("data-ui-field-fill", "outlined")
      return { inputTop, inputBottom, otpTop, otpBottom, otpRadius }
    })
    expect(underlinedMetrics).toEqual({
      inputTop: "0px",
      inputBottom: "1px",
      otpTop: "0px",
      otpBottom: "1px",
      otpRadius: "0px",
    })

    // 6. NavigationMenu popup :has() selector never leaks border or backdrop-filter onto <body>.
    await page.evaluate(() => {
      document.documentElement.setAttribute("data-ui-material", "frosted")
      document.documentElement.style.setProperty("--material-blur", "12px")
      document.documentElement.style.setProperty("--border-width", "2px")
    })
    const navTrigger = page
      .locator('section#sec-nav [data-slot="navigation-menu-trigger"]')
      .first()
    await navTrigger.scrollIntoViewIfNeeded()
    await navTrigger.click()
    await expect(
      page.locator('[data-slot="navigation-menu-content"]')
    ).toBeVisible()
    const bodyAfterNavOpen = await page.evaluate(() => {
      const cs = getComputedStyle(document.body)
      return {
        backdropFilter: cs.backdropFilter,
        borderTopWidth: cs.borderTopWidth,
      }
    })
    expect(bodyAfterNavOpen).toEqual({
      backdropFilter: "none",
      borderTopWidth: "0px",
    })
    await page.keyboard.press("Escape")
    await page.evaluate(() => {
      document.documentElement.setAttribute("data-ui-material", "opaque")
      document.documentElement.style.removeProperty("--material-blur")
      document.documentElement.style.removeProperty("--border-width")
    })

    // 7. State Response: invert & border-brighten beat Tailwind utilities on hover.
    const fgResolved = await resolveColor(page, "var(--foreground)")
    const bgResolved = await resolveColor(page, "var(--background)")
    await page.evaluate(() => {
      document.documentElement.setAttribute("data-ui-state-response", "invert")
    })
    const inactiveTab = page
      .locator(
        'section#sec-nav [data-slot="tabs-trigger"]:not([data-active]):not([disabled])'
      )
      .first()
    await inactiveTab.evaluate((el) => el.scrollIntoView({ block: "center" }))
    await inactiveTab.hover()
    const tabInvert = await inactiveTab.evaluate((el) => {
      const cs = getComputedStyle(el)
      return { bg: cs.backgroundColor, color: cs.color }
    })
    expect(await resolveColor(page, tabInvert.bg)).toBe(fgResolved)
    expect(await resolveColor(page, tabInvert.color)).toBe(bgResolved)

    const outlineBtn = page
      .locator('section#sec-actions [data-slot="button"].border-border')
      .first()
    await outlineBtn.evaluate((el) => el.scrollIntoView({ block: "center" }))
    const btnBorderBefore = await outlineBtn.evaluate(
      (el) => getComputedStyle(el).borderColor
    )
    await outlineBtn.hover()
    const btnInvert = await outlineBtn.evaluate((el) => {
      const cs = getComputedStyle(el)
      return { bg: cs.backgroundColor, color: cs.color }
    })
    expect(await resolveColor(page, btnInvert.bg)).toBe(fgResolved)
    expect(await resolveColor(page, btnInvert.color)).toBe(bgResolved)

    await page.evaluate(() => {
      document.documentElement.setAttribute(
        "data-ui-state-response",
        "border-brighten"
      )
    })
    await outlineBtn.hover()
    const btnBorderBright = await outlineBtn.evaluate(
      (el) => getComputedStyle(el).borderColor
    )
    expect(await resolveColor(page, btnBorderBright)).not.toBe(
      await resolveColor(page, btnBorderBefore)
    )

    // 8. Border Opacity (0%): scales ALL 8 framings (including nested inner CardSurface,
    //    segmented tiles, outboard, open rule, detached, sleeve, immersive), outline buttons,
    //    outline badges, separators, tables, and outlined inputs from non-zero (100%) to transparent (0%).
    const opacityProbe = await page.evaluate(() => {
      const html = document.documentElement
      html.setAttribute("data-ui-border-style", "solid")
      html.style.setProperty("--border-width", "1px")
      const canvas = document.createElement("canvas")
      canvas.width = 1
      canvas.height = 1
      const ctx = canvas.getContext("2d")!
      const alphaOf = (color: string) => {
        ctx.clearRect(0, 0, 1, 1)
        ctx.fillStyle = color
        ctx.fillRect(0, 0, 1, 1)
        return ctx.getImageData(0, 0, 1, 1).data[3]
      }
      const bc = (sel: string) =>
        alphaOf(getComputedStyle(document.querySelector(sel)!).borderTopColor)
      const measure = () => ({
        unifiedCard: bc('[data-framing-demo="unified"] [data-slot="card"]'),
        nestedOuter: bc('[data-framing-demo="nested"] [data-slot="card"]'),
        nestedSurface: bc(
          '[data-framing-demo="nested"] [data-slot="card-surface"]'
        ),
        segmentedTile: bc(
          '[data-framing-demo="segmented"] [data-slot="card-content"]'
        ),
        outboardBody: bc(
          '[data-framing-demo="outboard"] [data-slot="card-content"]'
        ),
        openRule: alphaOf(
          getComputedStyle(
            document.querySelector(
              '[data-framing-demo="open"] [data-slot="card"]'
            )!
          ).borderInlineStartColor
        ),
        detachedSurface: bc(
          '[data-framing-demo="detached"] [data-slot="card-surface"]'
        ),
        detachedFooter: bc(
          '[data-framing-demo="detached"] [data-slot="card-footer"]'
        ),
        immersiveCard: bc('[data-framing-demo="immersive"] [data-slot="card"]'),
        sleeveSurface: bc(
          '[data-framing-demo="sleeve"] [data-slot="card-surface"]'
        ),
        sleeveLip: alphaOf(
          getComputedStyle(
            document.querySelector(
              '[data-framing-demo="sleeve"] [data-slot="card-footer"]'
            )!
          ).borderBottomColor
        ),
        outlineButton: bc(
          '[data-framing-demo="nested"] [data-slot="button"].border-border'
        ),
        outlineBadge: bc(
          'section#sec-bento-grid [data-slot="badge"].border-border'
        ),
        separator: alphaOf(
          getComputedStyle(
            document.querySelector(
              'section#sec-bento-grid [data-slot="separator"]'
            )!
          ).backgroundColor
        ),
        tableRow: alphaOf(
          getComputedStyle(
            document.querySelector('section#sec-data [data-slot="table-row"]')!
          ).borderBottomColor
        ),
        outlinedInput: bc('section#sec-forms [data-slot="input"]'),
        questionnaireChoice: bc(
          'section#sec-ai [data-slot="questionnaire-choice"]:not([data-checked])'
        ),
      })

      html.style.setProperty("--border-subtle", "var(--border)")
      html.style.setProperty("--ui-border-opacity", "100%")
      const fullOpacity = measure()

      html.style.setProperty(
        "--border-subtle",
        "color-mix(in oklab, var(--border) 0%, transparent)"
      )
      html.style.setProperty("--ui-border-opacity", "0%")
      const zeroOpacity = measure()

      html.setAttribute("data-ui-border-style", "ring")
      html.style.removeProperty("--border-width")
      html.style.removeProperty("--border-subtle")
      html.style.removeProperty("--ui-border-opacity")
      return { fullOpacity, zeroOpacity }
    })
    for (const [label, alpha] of Object.entries(opacityProbe.fullOpacity)) {
      expect(
        alpha,
        `${label} must be visible at 100% border opacity`
      ).toBeGreaterThan(0)
    }
    for (const [label, alpha] of Object.entries(opacityProbe.zeroOpacity)) {
      expect(alpha, `${label} must be transparent at 0% border opacity`).toBe(0)
    }
  })

  test("wires button wrappers, concentric AI/choice/code radii, circular MessageAvatar, and live shadcn Flagship Presets", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "light" })
    await page.goto("/")
    await hydrated(page)

    await page.evaluate(() => {
      document.documentElement.setAttribute("data-ui-motion", "instant")
      document.documentElement.style.setProperty(
        "--default-transition-duration",
        "0ms"
      )
    })

    const readAiRadii = () =>
      page.evaluate(() => {
        const ai = "section#sec-ai"
        const r = (sel: string) =>
          getComputedStyle(document.querySelector(sel)!).borderRadius
        return {
          card: r(`${ai} [data-slot="card"]`),
          sendButton: r(`${ai} [data-slot="button"]`),
          skipButton: r(`${ai} [data-slot="questionnaire-skip"]`),
          nextButton: r(`${ai} [data-slot="questionnaire-next"]`),
          bubbleContent: r(
            `${ai} [data-slot="bubble"]:not([data-variant="ghost"]) > [data-slot="bubble-content"]`
          ),
          ghostBubble: r(
            `${ai} [data-slot="bubble"][data-variant="ghost"] > [data-slot="bubble-content"]`
          ),
          questionnaireChoice: r(`${ai} [data-slot="questionnaire-choice"]`),
          codeBlock: r(`${ai} [data-slot="code-block"]`),
        }
      })

    // 1. Under default Clean (`radius: 0.75rem = 12px`, `framePad: 4px`, `controlShape: matched`):
    //    Send (`button`), Skip (`questionnaire-skip`), and Next (`questionnaire-next`) share
    //    the exact same 8px control radius; BubbleContent (non-ghost), QuestionnaireChoice,
    //    and card-nested CodeBlock step concentrically to 8px; ghost Bubble stays 0px;
    //    MessageAvatar & Avatar render as matching 32x32 circles; Calendar range-middle stays 0px.
    const cleanRadii = await readAiRadii()
    expect(cleanRadii).toEqual({
      card: "12px",
      sendButton: "8px",
      skipButton: "8px",
      nextButton: "8px",
      bubbleContent: "8px",
      ghostBubble: "0px",
      questionnaireChoice: "8px",
      codeBlock: "8px",
    })
    const avatarAndRangeAudit = await page.evaluate(() => {
      const msgAvatar = document
        .querySelector('section#sec-ai [data-slot="message-avatar"]')!
        .getBoundingClientRect()
      const innerAvatar = document
        .querySelector(
          'section#sec-ai [data-slot="message-avatar"] [data-slot="avatar"]'
        )!
        .getBoundingClientRect()
      const rangeMiddleNodes = document.querySelectorAll(
        'section#sec-data [data-day][data-range-middle="true"]'
      )
      const rangeMiddle = rangeMiddleNodes[0]
      return {
        msgAvatarW: Math.round(msgAvatar.width),
        msgAvatarH: Math.round(msgAvatar.height),
        innerAvatarW: Math.round(innerAvatar.width),
        innerAvatarH: Math.round(innerAvatar.height),
        rangeMiddleCount: rangeMiddleNodes.length,
        rangeMiddleRadius: rangeMiddle
          ? getComputedStyle(rangeMiddle).borderRadius
          : null,
      }
    })
    expect(avatarAndRangeAudit.msgAvatarW).toBe(32)
    expect(avatarAndRangeAudit.msgAvatarH).toBe(32)
    expect(avatarAndRangeAudit.innerAvatarW).toBe(32)
    expect(avatarAndRangeAudit.innerAvatarH).toBe(32)
    expect(avatarAndRangeAudit.rangeMiddleCount).toBeGreaterThan(0)
    expect(avatarAndRangeAudit.rangeMiddleRadius).toBe("0px")

    // 2. Open Themer toolbar and apply shadcn Flagship Presets live: Luma, Lyra, and Sera.
    await openToolbar(page)
    const selectPreset = async (label: string) => {
      await page.getByTestId("themer-preset-trigger").click()
      const popover = page.locator('[data-slot="popover-content"]').last()
      await expect(popover).toBeVisible()
      await popover.getByPlaceholder("Search themes...").fill(label)
      await popover.getByRole("option", { name: label, exact: true }).click()
      await expect(popover).toHaveCount(0)
    }

    await selectPreset("Luma")
    await expect(page.locator("html")).toHaveAttribute(
      "data-ui-control-shape",
      "pill"
    )
    await waitForAnimations(page)
    const lumaRadii = await readAiRadii()
    const lumaAttrs = await page.evaluate(() => ({
      controlShape: document.documentElement.getAttribute(
        "data-ui-control-shape"
      ),
      fieldFill: document.documentElement.getAttribute("data-ui-field-fill"),
    }))
    expect(lumaAttrs).toEqual({ controlShape: "pill", fieldFill: "filled" })
    expect(lumaRadii.card).toBe("24px")
    expect(lumaRadii.sendButton).toBe("9999px")
    expect(lumaRadii.nextButton).toBe("9999px")
    expect(
      Number.parseFloat(lumaRadii.questionnaireChoice)
    ).toBeLessThanOrEqual(16)
    expect(Number.parseFloat(lumaRadii.bubbleContent)).toBeLessThanOrEqual(16)

    await selectPreset("Lyra")
    await expect(page.locator("html")).toHaveAttribute(
      "data-ui-control-shape",
      "matched"
    )
    await waitForAnimations(page)
    const lyraRadii = await readAiRadii()
    expect(lyraRadii).toEqual({
      card: "0px",
      sendButton: "0px",
      skipButton: "0px",
      nextButton: "0px",
      bubbleContent: "0px",
      ghostBubble: "0px",
      questionnaireChoice: "0px",
      codeBlock: "0px",
    })

    await selectPreset("Sera")
    await expect(page.locator("html")).toHaveAttribute(
      "data-ui-framing",
      frameProps("open")["data-ui-framing"]
    )
    const seraAttrs = await page.evaluate(() => ({
      framing: document.documentElement.getAttribute("data-ui-framing"),
      fieldFill: document.documentElement.getAttribute("data-ui-field-fill"),
    }))
    expect(seraAttrs).toEqual({
      framing: frameProps("open")["data-ui-framing"],
      fieldFill: "underlined",
    })
  })

  test("Live Theme Island boots under prefers-color-scheme: dark with localized light/dark tokens, nested dark:-exclusion, and portalled overlays", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "dark" })
    await page.goto("/")
    await hydrated(page)
    await expectZeroInlineThemeProps(page)

    const darkIsland = page.getByTestId("playground-dark-island")
    const nestedLight = page.getByTestId("playground-nested-light-island")
    await expect(darkIsland).toBeVisible()
    await expect(nestedLight).toBeVisible()

    const darkBg = await darkIsland.evaluate(
      (el) => getComputedStyle(el).backgroundColor
    )
    expect(await resolveColor(page, darkBg)).toBe(
      await resolveColor(page, cleanPreset.color.dark.background)
    )

    const nestedLightBg = await nestedLight.evaluate(
      (el) => getComputedStyle(el).backgroundColor
    )
    expect(await resolveColor(page, nestedLightBg)).toBe(
      await resolveColor(page, cleanPreset.color.light.background)
    )

    // Nested `[data-ui-mode="light"]` excludes `dark:` variant utilities while outer dark island activates them.
    const darkProbeBg = await page
      .getByTestId("dark-island-dark-variant-probe")
      .evaluate((el) => getComputedStyle(el).backgroundColor)
    const nestedLightProbeBg = await page
      .getByTestId("nested-light-dark-variant-probe")
      .evaluate((el) => getComputedStyle(el).backgroundColor)
    expect(await resolveColor(page, darkProbeBg)).toBe(
      await resolveColor(page, cleanPreset.color.dark.accent)
    )
    expect(await resolveColor(page, nestedLightProbeBg)).toBe(
      await resolveColor(page, cleanPreset.color.light.muted)
    )

    // Portalled Popover and Select render inside `[data-island-portals]` within `playground-dark-island`.
    await page.getByTestId("dark-island-popover-trigger").click()
    const popoverContent = darkIsland.locator(
      '[data-island-portals] [data-testid="dark-island-popover-content"]'
    )
    await expect(popoverContent).toBeVisible()
    await page.keyboard.press("Escape")

    await page.getByTestId("dark-island-select-trigger").click()
    const selectContent = darkIsland.locator(
      '[data-island-portals] [data-testid="dark-island-select-content"]'
    )
    await expect(selectContent).toBeVisible()
    await page.keyboard.press("Escape")
  })

  test("renders /concepts, /concepts/grid, and /concepts/items-framing with 0px shift, -1px stacked grid seams, and live JSX", async ({
    page,
  }) => {
    for (const route of [
      "/concepts",
      "/concepts/grid",
      "/concepts/items-framing",
    ]) {
      await page.goto(route)
      await hydrated(page)
      const h1 = page.getByRole("heading", { level: 1 })
      await expect(h1).toBeVisible()
      const initialY = (await h1.boundingBox())!.y

      const chips = page.locator('[aria-label="Highlight element"] button')
      const chipCount = await chips.count()
      expect(chipCount).toBeGreaterThanOrEqual(4)
      for (let i = 0; i < chipCount; i++) {
        await chips.nth(i).hover()
        const y = (await h1.boundingBox())!.y
        expect(Math.abs(y - initialY)).toBe(0)
      }

      const scopes = page.locator('[aria-label$="parameter group"] button')
      const scopeCount = await scopes.count()
      for (let i = 0; i < scopeCount; i++) {
        await scopes.nth(i).click()
        const y = (await h1.boundingBox())!.y
        expect(Math.abs(y - initialY)).toBe(0)
      }

      await expect(
        page.getByRole("region", { name: "Best-practice JSX" })
      ).toBeVisible()
    }

    await page.goto("/concepts")
    await hydrated(page)
    const stackedGap = await page.evaluate(() => {
      const frames = Array.from(
        document.querySelectorAll(
          '[data-testid="case-1-stacked"] > [data-grid-frame="all"]'
        )
      )
      const r0 = frames[0]!.getBoundingClientRect()
      const r1 = frames[1]!.getBoundingClientRect()
      return {
        count: frames.length,
        seamPx: Math.round((r1.top - r0.bottom) * 10) / 10,
        lowerTopBorder: getComputedStyle(
          frames[1]!.querySelector("[data-grid]")!
        ).borderTopWidth,
      }
    })
    expect(stackedGap).toEqual({
      count: 4,
      seamPx: 0,
      lowerTopBorder: "0px",
    })

    const case5Geometry = await page.evaluate(() => {
      const comp = document.querySelector('[data-testid="case-5-composition"]')
      if (!comp) return null
      const ruledSections = Array.from(
        comp.querySelectorAll(
          ':scope > [data-section][data-section-ruled="top bottom"]'
        )
      )
      const inlineFrame = comp.querySelector('[data-grid-frame="inline"]')
      const floatingFrame = comp.querySelector('[data-grid-frame="all"]')
      if (ruledSections.length < 2 || !inlineFrame || !floatingFrame) {
        return null
      }
      const inlineRect = inlineFrame.getBoundingClientRect()
      const floatingRect = floatingFrame.getBoundingClientRect()
      return {
        ruledCount: ruledSections.length,
        firstTopBorder: getComputedStyle(ruledSections[0]!).borderTopWidth,
        secondTopBorder: getComputedStyle(ruledSections[1]!).borderTopWidth,
        leftDelta: Math.abs(inlineRect.left - floatingRect.left),
        widthDelta: Math.abs(inlineRect.width - floatingRect.width),
      }
    })
    expect(case5Geometry).not.toBeNull()
    expect(case5Geometry!.ruledCount).toBe(4)
    expect(case5Geometry!.firstTopBorder).not.toBe("0px")
    expect(case5Geometry!.secondTopBorder).toBe("0px")
    expect(case5Geometry!.leftDelta).toBeLessThanOrEqual(0.5)
    expect(case5Geometry!.widthDelta).toBeLessThanOrEqual(0.5)
  })

  test("statically prerenders / and /concepts routes and returns HTTP 404 on unknown routes", async ({
    page,
  }) => {
    const manifest = JSON.parse(
      readFileSync(join(webRoot, ".next/prerender-manifest.json"), "utf8")
    ) as { routes: Record<string, unknown> }
    expect(manifest.routes).toHaveProperty("/")
    expect(manifest.routes).toHaveProperty("/concepts")
    expect(manifest.routes).toHaveProperty("/concepts/grid")
    expect(manifest.routes).toHaveProperty("/concepts/items-framing")

    const response = await page.goto("/does-not-exist")
    expect(response?.status()).toBe(404)
    await expect(
      page.getByRole("heading", { level: 1, name: "Surface not found" })
    ).toBeVisible()
  })
})
