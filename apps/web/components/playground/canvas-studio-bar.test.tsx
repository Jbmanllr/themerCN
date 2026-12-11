import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { CanvasLayoutProvider } from "@/components/playground/canvas-layout-context"
import {
  CanvasStudioBar,
  CustomPanelFramingPanel,
} from "@/components/playground/canvas-studio-bar"
import { CuratedPlayground } from "@/components/playground/playground-shell"
import { SectionHero } from "@/components/playground/section-hero"

const FORBIDDEN_THEMER_GROUP_LABELS = [
  "Material",
  "Surface Contour",
  "Finish",
  "Container Framing",
  "Page Sections",
  "Region Polarity",
  "Preview width",
  "Radius presets",
  "Spacing presets",
  "Border Width presets",
] as const

function extractAriaLabels(html: string): string[] {
  return Array.from(
    html.matchAll(/aria-label="([^"]+)"/g),
    (match) => match[1] ?? ""
  )
}

describe("CanvasStudioBar SSR render & accessibility contracts", () => {
  it("renders Container & Section, Meso Panel Framing, and local Grid controls with unique non-colliding labels", () => {
    const html = renderToStaticMarkup(
      <CanvasLayoutProvider>
        <CanvasStudioBar />
      </CanvasLayoutProvider>
    )

    expect(html).toContain('data-testid="canvas-studio-bar"')
    expect(html).toContain('data-section=""')
    expect(html).toContain('data-section-tone="muted"')
    expect(html).toContain('data-section-space="none"')
    expect(html).toContain('data-container=""')
    expect(html).toContain('data-container-width="default"')
    expect(html).not.toContain("data-bare=")
    expect(html).toContain('data-testid="canvas-studio-container-width"')
    expect(html).toContain("width: default")
    expect(html).toContain('data-testid="canvas-studio-framing-tuple"')
    expect(html).toContain("e-unified h-integrated f-integrated")
    expect(html).toContain('data-testid="canvas-studio-custom-toggle"')
    expect(html).toContain("Custom 5×7")
    expect(html).toContain('data-testid="canvas-studio-reset"')

    // All 9 primary studio Select triggers render with unique aria-labels.
    for (const controlLabel of [
      "Page container width",
      "Page section rhythm",
      "Playground panel framing",
      "Panel spacing density",
      "Page grid rules",
      "Page grid edges",
      "Page grid spacing",
      "Page grid columns",
      "Studio grid marks",
    ]) {
      expect(html, `select ${controlLabel}`).toContain(
        `aria-label="${controlLabel}"`
      )
    }

    // Base UI <Select> renders active human labels (never raw values) in SSR trigger markup.
    const activeSelectValues = Array.from(
      html.matchAll(/data-slot="select-value"[^>]*>([^<]+)</g),
      (match) => match[1] ?? ""
    )
    expect(activeSelectValues).toEqual([
      "1200px",
      "Default",
      "Global",
      "Default",
      "Grid (rows + cols)",
      "All edges",
      "Relaxed (24px)",
      "Auto",
      "None",
    ])
    for (const rawValue of [
      "none",
      "sm",
      "relaxed",
      "auto",
      "global",
      "all",
      "rows cols",
    ]) {
      expect(activeSelectValues).not.toContain(rawValue)
    }

    // Inline Grid opt-in switch stays labeled beside the dropdown controls.
    expect(html, "switch Exact vertices").toContain("Exact vertices")
    expect(html).toContain('id="studio-grid-exact-vertices"')

    const labels = extractAriaLabels(html)
    expect(new Set(labels).size).toBe(labels.length)
    for (const forbidden of FORBIDDEN_THEMER_GROUP_LABELS) {
      expect(labels).not.toContain(forbidden)
    }
  })

  it("renders Custom 5x7 Panel Envelope, Header Cap, and Footer Cap controls with compatibility enforcement and live tuple", () => {
    const html = renderToStaticMarkup(
      <CustomPanelFramingPanel
        composition={{
          envelope: "split",
          header: "outboard",
          footer: "detached",
        }}
        onCompositionChange={() => undefined}
      />
    )

    expect(html).toContain('id="canvas-studio-custom-framing"')
    expect(html).toContain('aria-label="Custom panel envelope"')
    expect(html).toContain('aria-label="Custom panel header cap"')
    expect(html).toContain('aria-label="Custom panel footer cap"')
    expect(html).toContain("e-split h-outboard f-detached")
    expect(html).toContain("5 / 7 compatible caps")

    // Active Select triggers show human labels (`Split`, `Outboard`, `Detached`) in SSR output.
    const activeSelectValues = Array.from(
      html.matchAll(/data-slot="select-value"[^>]*>([^<]+)</g),
      (match) => match[1] ?? ""
    )
    expect(activeSelectValues).toEqual(["Split", "Outboard", "Detached"])

    const labels = extractAriaLabels(html)
    expect(new Set(labels).size).toBe(labels.length)
    for (const forbidden of FORBIDDEN_THEMER_GROUP_LABELS) {
      expect(labels).not.toContain(forbidden)
    }
  })

  it("imports zero themercn modules and avoids legacy data-mode or inline styles", () => {
    const playgroundDir = dirname(fileURLToPath(import.meta.url))
    const source = readFileSync(
      join(playgroundDir, "canvas-studio-bar.tsx"),
      "utf8"
    )

    expect(source).not.toMatch(/from\s+["']themercn/)
    expect(source).not.toMatch(/import\(\s*["']themercn/)
    expect(source).not.toContain("data-mode=")
    expect(source).not.toContain("style={{")
  })

  it("renders open editorial SectionHero with Swiss telemetry matrix, 6 live surface chips, and 4 quick links", () => {
    const html = renderToStaticMarkup(
      <SectionHero
        direction="ltr"
        sidebarVariant="sidebar"
        onNavigate={() => undefined}
      />
    )

    expect(html).toContain('id="overview"')
    expect(html).toContain('data-section=""')
    expect(html).toContain('data-section-space="lg"')
    expect(html).toContain('data-container=""')
    expect(html).toContain('data-container-width="default"')
    expect(html).not.toContain("data-bare=")
    expect(html).toContain("10 Local Primitives")
    expect(html).not.toContain('data-frame-part="section-container"')
    expect(html).toContain('id="playground-hero-title"')
    expect(html).toContain('data-testid="hero-open-themer"')
    expect(html).toContain('data-testid="hero-live-telemetry"')
    expect(html).not.toContain("data-page-style=")

    for (const label of [
      "Framing &amp; Surfaces",
      "Sections &amp; Grids",
      "Layers &amp; Cascade",
      "Scopes &amp; Islands",
      "62 Components",
    ]) {
      expect(html, `hero link ${label}`).toContain(label)
    }

    for (const swatchClass of [
      "bg-background",
      "bg-card",
      "bg-primary",
      "bg-accent",
      "bg-muted",
      "bg-destructive",
    ]) {
      expect(html, `surface chip ${swatchClass}`).toContain(swatchClass)
    }
  })

  it("boots CuratedPlayground full-screen with collapsed offcanvas sidebar, Studio Bar, Container/Section bands, and Meso Panel showcases", () => {
    const html = renderToStaticMarkup(<CuratedPlayground />)

    expect(html).toContain('data-testid="canvas-studio-bar"')
    expect(html).toContain('data-testid="playground-canvas"')
    expect(html).toContain('data-testid="playground-page"')
    expect(html).toContain('data-container=""')
    expect(html).toContain('data-container-width="default"')
    expect(html).not.toContain("data-page=")
    expect(html).not.toContain("data-section-break=")
    expect(html).not.toContain('data-edges="flush"')
    expect(html).toMatch(
      /data-state="collapsed"[^>]*data-collapsible="offcanvas"/
    )

    // Unique topbar component filter vs sidebar filter.
    expect(html.match(/aria-label="Filter components"/g)).toHaveLength(1)
    expect(
      html.match(/aria-label="Filter components in sidebar"/g)
    ).toHaveLength(1)

    // Editorial <Section> bands live inside <Page> with zero Meso data-ui-framing on outer bands.
    for (const id of [
      "sec-framing",
      "sec-layout-atlas",
      "sec-layers",
      "sec-scopes",
      "sec-ai",
      "sec-actions",
      "sec-forms",
      "sec-nav",
      "sec-data",
      "sec-overlays",
      "sec-media",
      "sec-feedback",
    ]) {
      expect(html, `Editorial section ${id}`).toContain(`id="${id}"`)
    }

    // Meso <Panel> framing selects mount cleanly on the inner Panel showcases.
    for (const panelId of ["sec-data", "sec-media"]) {
      expect(html, `PanelFramingSelect ${panelId}`).toContain(
        `data-testid="panel-framing-select-${panelId}"`
      )
    }

    // Topbar CTA must not collide with Themer's own "Open Themer" trigger button.
    expect(html).toContain('data-testid="topbar-open-themer"')
    expect(html).not.toMatch(/<button[^>]*>[\s\S]*?Open Themer<\/button>/)
  })
})
