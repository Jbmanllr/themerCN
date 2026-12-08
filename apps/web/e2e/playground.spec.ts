import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { expect, test } from "@playwright/test"

import { cleanPreset } from "../lib/brand/clean"
import {
  CONTAINER_FRAMINGS,
  playgroundSections,
  visualPlaygroundComponents,
} from "../lib/design-system"
import { hydrated, resolveColor } from "./page"

const webRoot = join(dirname(fileURLToPath(import.meta.url)), "..")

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
          name: "Curated Canvas Playground",
        })
      ).toBeVisible()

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

    const hostSidebar = page
      .locator('[data-slot="sidebar"]')
      .filter({ has: page.locator('[data-slot="sidebar-container"]') })
      .first()
    await expect(hostSidebar).toHaveAttribute("data-variant", "sidebar")
    await expect(hostSidebar).toHaveAttribute("data-state", "expanded")

    // Switch Sidebar variant from top bar (sidebar -> floating -> inset).
    const variantGroup = page
      .getByTestId("playground-topbar")
      .getByRole("group", { name: "Sidebar variant", exact: true })
    await variantGroup.getByRole("button", { name: "Floating" }).click()
    await expect(hostSidebar).toHaveAttribute("data-variant", "floating")
    await variantGroup.getByRole("button", { name: "Inset" }).click()
    await expect(hostSidebar).toHaveAttribute("data-variant", "inset")

    // Collapse via Ctrl+B and expand again.
    await page.keyboard.press("Control+b")
    await expect(hostSidebar).toHaveAttribute("data-state", "collapsed")
    await page.keyboard.press("Control+b")
    await expect(hostSidebar).toHaveAttribute("data-state", "expanded")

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

  test("showcases all 8 Container Framings and all 3 Local Primitives", async ({
    page,
  }) => {
    await page.goto("/")
    await hydrated(page)

    for (const framing of CONTAINER_FRAMINGS) {
      await expect(
        page.locator(
          `[data-framing-demo="${framing.id}"][data-ui-framing="${framing.id}"]`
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

    // <BentoGrid variant="seamless" marks> renders 4 out-of-flow corner marks.
    const bento = page.locator('[data-grid="seamless"][data-grid-marks="true"]')
    await expect(bento).toBeVisible()
    await expect(bento.locator("[data-grid-mark]")).toHaveCount(4)

    // <Well data-depth="sunken"> is visible and never stamped on <html>.
    await expect(page.locator('[data-depth="sunken"]').first()).toBeVisible()
    expect(
      await page.evaluate(() =>
        document.documentElement.hasAttribute("data-depth")
      )
    ).toBe(false)
  })

  test("exercises all 8 AI & Agent Workspace primitives interactively", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    await page.goto("/")
    await hydrated(page)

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

  for (const pageMode of ["light", "dark"] as const) {
    test(`Split L/D pins independent light & dark Clean tokens when the page is in ${pageMode} mode`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: pageMode })
      await page.goto("/")
      await hydrated(page)

      await page
        .getByTestId("playground-topbar")
        .getByRole("button", { name: "Split L/D" })
        .click()
      const split = page.getByTestId("playground-split-specimen")
      await expect(split).toBeVisible()

      for (const halfMode of ["light", "dark"] as const) {
        const half = split.locator(`[data-mode="${halfMode}"]`)
        const bg = await half.evaluate(
          (el) => getComputedStyle(el).backgroundColor
        )
        expect(await resolveColor(page, bg)).toBe(
          await resolveColor(page, cleanPreset.styles[halfMode].background)
        )
      }
    })
  }

  test("statically prerenders / and returns HTTP 404 on unknown routes", async ({
    page,
  }) => {
    const manifest = JSON.parse(
      readFileSync(join(webRoot, ".next/prerender-manifest.json"), "utf8")
    ) as { routes: Record<string, unknown> }
    expect(manifest.routes).toHaveProperty("/")

    const response = await page.goto("/does-not-exist")
    expect(response?.status()).toBe(404)
    await expect(
      page.getByRole("heading", { level: 1, name: "Surface not found" })
    ).toBeVisible()
  })
})
