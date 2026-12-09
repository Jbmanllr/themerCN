import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { CanvasLayoutProvider } from "@/components/playground/canvas-layout-context"
import {
  CanvasStudioBar,
  CustomSectionFramingPanel,
} from "@/components/playground/canvas-studio-bar"
import { CuratedPlayground } from "@/components/playground/playground-shell"
import { SectionHero } from "@/components/playground/section-hero"

const FORBIDDEN_THEMER_GROUP_LABELS = [
  "Material",
  "Surface Contour",
  "Finish",
  "Container Framing",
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
  it("renders all Section Framing, Section Size, Grid Mode/Marks, Grid Spacing, Columns, and Canvas Width controls with unique non-colliding labels", () => {
    const html = renderToStaticMarkup(
      <CanvasLayoutProvider>
        <CanvasStudioBar />
      </CanvasLayoutProvider>
    )

    expect(html).toContain('data-testid="canvas-studio-bar"')
    expect(html).toContain('data-testid="canvas-studio-framing-tuple"')
    expect(html).toContain("e-unified h-integrated f-integrated")
    expect(html).toContain('data-testid="canvas-studio-custom-toggle"')
    expect(html).toContain("Custom 5×7")
    expect(html).toContain('data-testid="canvas-studio-reset"')

    // All 6 primary studio control groups.
    for (const groupLabel of [
      "Page section framing",
      "Section spacing density",
      "Page grid layout mode",
      "Page grid spacing",
      "Page grid columns",
      "Page canvas width",
    ]) {
      expect(html, `group ${groupLabel}`).toContain(
        `aria-label="${groupLabel}"`
      )
    }

    // Section Framing quick options (Global + 8 named recipes).
    for (const label of [
      "Global",
      "Unified",
      "Nested",
      "Segmented",
      "Outboard",
      "Detached",
      "Open",
      "Sleeve",
      "Immersive",
    ]) {
      expect(html, `framing option ${label}`).toContain(label)
    }

    // Section Size, Grid Mode & Corner Marks, Grid Spacing, Columns, Width options.
    for (const label of [
      "Default",
      "Compact",
      "Seamless",
      "Gapped",
      "Corner marks",
      "Tight (8px)",
      "Normal (16px)",
      "Relaxed (24px)",
      "Wide (32px)",
      "Airy (48px)",
      "Auto",
      "2 Cols",
      "3 Cols",
      "4 Cols",
      "Full Screen",
      "1440px",
      "1120px",
    ]) {
      expect(html, `control option ${label}`).toContain(label)
    }

    const labels = extractAriaLabels(html)
    expect(new Set(labels).size).toBe(labels.length)
    for (const forbidden of FORBIDDEN_THEMER_GROUP_LABELS) {
      expect(labels).not.toContain(forbidden)
    }
  })

  it("renders Custom 5x7 Envelope, Header Cap, and Footer Cap controls with compatibility enforcement and live tuple", () => {
    const html = renderToStaticMarkup(
      <CustomSectionFramingPanel
        composition={{
          envelope: "split",
          header: "outboard",
          footer: "detached",
        }}
        onCompositionChange={() => undefined}
      />
    )

    expect(html).toContain('id="canvas-studio-custom-framing"')
    expect(html).toContain('aria-label="Custom section envelope"')
    expect(html).toContain('aria-label="Custom section header cap"')
    expect(html).toContain('aria-label="Custom section footer cap"')
    expect(html).toContain("e-split h-outboard f-detached")

    // Under `split` envelope, `nested` and `immersive` caps are incompatible (disabled)
    // across both Header Cap and Footer Cap (4 disabled cap items total).
    const disabledCount = (html.match(/\sdisabled=""/g) ?? []).length
    expect(disabledCount).toBe(4)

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

  it("renders full-screen SectionHero with Swiss telemetry matrix, 6 live semantic surface chips, and 4 quick links", () => {
    const html = renderToStaticMarkup(
      <SectionHero
        direction="ltr"
        sidebarVariant="sidebar"
        onNavigate={() => undefined}
      />
    )

    expect(html).toContain('id="overview"')
    expect(html).toContain('id="playground-hero-title"')
    expect(html).toContain('data-testid="hero-open-themer"')
    expect(html).toContain('data-testid="hero-live-telemetry"')

    for (const label of [
      "Framing &amp; Sections",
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

  it("boots CuratedPlayground full-screen with collapsed offcanvas sidebar, topbar filter, Studio Bar, and real Section bands", () => {
    const html = renderToStaticMarkup(<CuratedPlayground />)

    expect(html).toContain('data-testid="canvas-studio-bar"')
    expect(html).toContain('data-testid="playground-canvas"')
    expect(html).toMatch(
      /data-state="collapsed"[^>]*data-collapsible="offcanvas"/
    )

    // Unique topbar component filter vs sidebar filter.
    expect(html.match(/aria-label="Filter components"/g)).toHaveLength(1)
    expect(
      html.match(/aria-label="Filter components in sidebar"/g)
    ).toHaveLength(1)

    // Real <Section> bands mounted for framing, layers, and showcase sections without inner <Section>s.
    for (const id of [
      "sec-framing",
      "sec-layers",
      "sec-ai",
      "sec-actions",
      "sec-forms",
      "sec-nav",
      "sec-overlays",
      "sec-feedback",
    ]) {
      expect(html, `PlaygroundSection ${id}`).toContain(
        `data-testid="section-framing-select-${id}"`
      )
    }

    // Topbar CTA must not collide with Themer's own "Open Themer" trigger button.
    expect(html).toContain('data-testid="topbar-open-themer"')
    expect(html).not.toMatch(/<button[^>]*>[\s\S]*?Open Themer<\/button>/)
  })
})
