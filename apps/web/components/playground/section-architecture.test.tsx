import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { SectionHero } from "@/components/playground/section-hero"
import { SectionLayers } from "@/components/playground/section-layers"
import { SectionScopes } from "@/components/playground/section-scopes"

describe("Playground architecture labs SSR render & contracts", () => {
  it("renders SectionHero with editorial H1, actions, live telemetry, and 4 quick-map links", () => {
    const onNavigate = vi.fn()
    const html = renderToStaticMarkup(
      <SectionHero
        direction="rtl"
        sidebarVariant="floating"
        onNavigate={onNavigate}
      />
    )

    expect(html).toContain('id="overview"')
    expect(html).toMatch(
      /<h1[^>]*id="playground-hero-title"[^>]*>themerCN Playground<\/h1>/
    )
    expect(html).toContain('data-testid="hero-open-themer"')
    expect(html).toContain("Open Theme Editor")
    expect(html).toContain("Explore Framing Lab")
    expect(html).toContain("Inspect Scopes")
    expect(html).toContain("Browse 62 Components")

    expect(html).toContain('data-testid="hero-live-telemetry"')
    expect(html).toContain(
      'data-framing-tuple="e-unified h-integrated f-integrated"'
    )
    expect(html).toContain("auto (floating)")
    expect(html).toContain("hairline")
    expect(html).toContain("opaque · round")
    expect(html).toContain("RTL")

    for (const href of [
      "#sec-layers",
      "#sec-scopes",
      "#sec-framing",
      "#sec-ai",
    ]) {
      expect(html, `quick-map ${href}`).toContain(`href="${href}"`)
    }
    expect(html).not.toMatch(/data-mode="(light|dark)"/)
  })

  it("renders SectionLayers with all 3 layer tabs, 5 domain controls, and Plane 2 apply scopes", () => {
    const html = renderToStaticMarkup(<SectionLayers />)

    expect(html).toContain('id="sec-layers"')
    expect(html).toContain('id="sec-layers-heading"')
    expect(html).toContain("Layers, Domains &amp; CSS Cascade")
    expect(html).toContain('data-testid="layers-tab-domains"')
    expect(html).toContain('data-testid="layers-tab-axes"')
    expect(html).toContain('data-testid="layers-tab-cascade"')

    for (const label of ["Color", "Type", "Framing", "Finish", "Motion"]) {
      expect(html, `domain ${label}`).toContain(label)
    }
    expect(html).toContain("Colors &amp; Type")
    expect(html).toContain("Framing &amp; Finish")
    expect(html).not.toMatch(/data-mode="(light|dark)"/)
  })

  it("renders SectionScopes with all Flow 1/2/4/6/8/9 testids, global & isolated framing contracts, Mode Islands, and Escape Hatches", () => {
    const html = renderToStaticMarkup(<SectionScopes />)

    expect(html).toContain('id="sec-scopes"')
    expect(html).toContain('id="sec-scopes-heading"')
    expect(html).toContain("Scopes, Isolation &amp; Mode Islands")
    expect(html).toContain('data-testid="scope-cascade-ladder"')

    // Global <Section> inherits global framing (no local data-ui-framing) and houses all Tier 3 probes.
    const globalSectionOpenTag = html.match(
      /<section[^>]*data-testid="playground-section-global"[^>]*>/
    )
    expect(globalSectionOpenTag).not.toBeNull()
    expect(globalSectionOpenTag?.[0]).toContain('data-frame="section"')
    expect(globalSectionOpenTag?.[0]).not.toContain("data-ui-framing=")
    expect(html).toContain('data-frame-part="surface"')
    expect(html).toContain('data-frame-part="footer"')

    for (const probeTestId of [
      "tier3-probe-card",
      "tier3-probe-button",
      "tier3-probe-badge",
      "tier3-probe-dialog-trigger",
      "tier3-probe-input",
      "tier3-probe-alert",
    ]) {
      expect(html, probeTestId).toContain(`data-testid="${probeTestId}"`)
    }

    // Self-only open Section isolation keeps child Cards free of data-ui-framing.
    const openSectionOpenTag = html.match(
      /<section[^>]*data-testid="playground-section-open-isolation"[^>]*>/
    )
    expect(openSectionOpenTag).not.toBeNull()
    expect(openSectionOpenTag?.[0]).toContain(
      'data-ui-framing="e-open h-integrated f-integrated"'
    )
    for (const childId of [
      "open-isolation-child-card-1",
      "open-isolation-child-card-2",
    ]) {
      const childTag = html.match(
        new RegExp(`<div[^>]*data-testid="${childId}"[^>]*>`)
      )
      expect(childTag, childId).not.toBeNull()
      expect(childTag?.[0]).not.toContain("data-ui-framing=")
    }

    // Asymmetric CardSurface preserves exact 3-token tuple and direct card-surface child.
    expect(html).toMatch(
      /data-testid="playground-card-asymmetric"[^>]*data-ui-framing="e-nested h-integrated f-nested"|data-ui-framing="e-nested h-integrated f-nested"[^>]*data-testid="playground-card-asymmetric"/
    )
    expect(html).toContain('data-slot="card-surface"')

    // Live Mode Islands contracts.
    for (const islandTestId of [
      "playground-live-theme-island",
      "playground-ambient-canvas",
      "playground-dark-island",
      "playground-nested-light-island",
      "dark-island-popover-trigger",
      "dark-island-select-trigger",
      "dark-island-dark-variant-probe",
      "nested-light-dark-variant-probe",
    ]) {
      expect(html, islandTestId).toContain(`data-testid="${islandTestId}"`)
    }
    expect(html).toContain('data-ui-mode="dark"')
    expect(html).toContain('data-ui-mode="light"')
    expect(html).toContain("data-island-portals")
    expect(html).toContain('data-depth="sunken"')

    // Escape Hatches contracts.
    for (const escapeTestId of [
      "playground-escape-hatches",
      "escape-hatch-lane-1",
      "escape-hatch-lane-2",
      "escape-hatch-lane-3",
      "escape-lane-1-card",
      "escape-lane-1-button",
      "escape-lane-2-card",
      "escape-lane-3-card",
      "escape-lane-3-icon-button",
    ]) {
      expect(html, escapeTestId).toContain(`data-testid="${escapeTestId}"`)
    }
    expect(html).toContain("rounded-t-none")
    expect(html).toContain("border-b-2")
    expect(html).toContain("md:shadow-xl")
    expect(html).not.toMatch(/data-mode="(light|dark)"/)
  })

  it("keeps all architecture lab runtime modules free of themercn imports and legacy data-mode attributes", () => {
    const playgroundDir = dirname(fileURLToPath(import.meta.url))
    const webDir = join(playgroundDir, "../..")
    const files = [
      "lib/live-theme-attrs.ts",
      "components/playground/section-hero.tsx",
      "components/playground/section-layers.tsx",
      "components/playground/section-scopes.tsx",
      "components/playground/live-theme-island.tsx",
      "components/playground/escape-hatches-card.tsx",
    ] as const

    for (const relPath of files) {
      const source = readFileSync(join(webDir, relPath), "utf8")
      expect(source, `${relPath} must not import themercn`).not.toMatch(
        /from\s+["']themercn/
      )
      expect(
        source,
        `${relPath} must not dynamically import themercn`
      ).not.toMatch(/import\(\s*["']themercn/)
      expect(source, `${relPath} must not emit data-mode=`).not.toContain(
        "data-mode="
      )
    }
  })
})
