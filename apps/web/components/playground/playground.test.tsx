import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import NotFound from "@/app/not-found"
import { ComponentSlot } from "@/components/playground/component-slot"
import { LiveThemeIsland } from "@/components/playground/live-theme-island"
import { CuratedPlayground } from "@/components/playground/playground-shell"
import { SectionForms } from "@/components/playground/section-forms"
import { frameProps } from "@/components/primitives/frame-props"
import {
  CONTAINER_FRAMINGS,
  filterPlaygroundCatalog,
  isShellSidebarCollapsible,
  isShellSidebarVariant,
  playgroundSections,
  visualPlaygroundComponents,
} from "@/lib/design-system"

describe("Curated Canvas Playground SSR render & completeness", () => {
  it("renders all 62/62 visual components across 9 sections, canonical 3-token framings, all 10 Local Primitives, Live Theme Island, and Escape Hatches inside main#main", () => {
    const html = renderToStaticMarkup(<CuratedPlayground />)

    expect(html).toContain('id="main"')
    expect(html).toContain("themerCN Playground")
    expect(html).toContain('id="overview"')
    expect(html).toContain('id="sec-layout-atlas"')
    expect(html).toContain('id="sec-layers"')
    expect(html).toContain('id="sec-scopes"')
    expect(html).toContain('data-testid="atlas-grid-partition-sandbox"')
    expect(html).toContain('data-testid="atlas-stacked-grids"')
    expect(html).toContain('data-testid="atlas-standalone-marks"')
    expect(html).toContain('data-testid="atlas-vendored-partitions"')
    expect(html).toContain('data-testid="framing-composer"')
    expect(html).toContain('data-testid="surface-optics-lab"')
    expect(html).toContain('data-testid="bento-grid-controls"')
    expect(html).toContain("10 Local Primitives")
    expect(html).not.toMatch(/data-mode="(light|dark)"/)

    for (const section of playgroundSections) {
      expect(html, `section ${section.id}`).toContain(`id="${section.id}"`)
    }

    const renderedSlugs = Array.from(
      html.matchAll(/data-component="([^"]+)"/g),
      (match) => match[1]
    )
    const uniqueSlugs = new Set(renderedSlugs)
    const expectedSlugs = visualPlaygroundComponents.map((c) => c.slug).sort()
    expect(renderedSlugs).toHaveLength(62)
    expect([...uniqueSlugs].sort()).toEqual(expectedSlugs)

    // All 8 canonical Container Framing recipes emit complete 3-token tuples via frameProps.
    for (const framing of CONTAINER_FRAMINGS) {
      const expectedTuple = frameProps(framing.id)["data-ui-framing"]
      expect(html, `framing ${framing.id}`).toContain(
        `data-framing-demo="${framing.id}"`
      )
      expect(html, `framing tuple ${framing.id}`).toContain(
        `data-ui-framing="${expectedTuple}"`
      )
    }

    // Unified flagship Live Theme Island (replacing duplicated Split L/D specimen).
    expect(html).toContain('data-testid="playground-live-theme-island"')
    expect(html).toContain('data-testid="playground-dark-island"')
    expect(html).toContain('data-ui-mode="dark"')
    expect(html).toContain('data-testid="playground-nested-light-island"')
    expect(html).toContain('data-ui-mode="light"')
    expect(html).toContain('data-testid="dark-island-popover-trigger"')
    expect(html).toContain('data-testid="dark-island-select-trigger"')
    expect(html).toContain("data-island-portals")
    expect(html).not.toContain("Split L/D")

    // Local Primitives: <Container>/<Section> + Meso <Panel>/<PanelSurface>, Scoping Composition, and Escape Hatches.
    expect(html).toContain('data-testid="playground-page"')
    expect(html).toContain('data-container=""')
    expect(html).toContain('data-container-width="default"')
    expect(html).toContain('data-section=""')
    expect(html).not.toContain("data-page=")
    expect(html).not.toContain("data-section-break=")
    expect(html).not.toContain('data-edges="flush"')
    expect(html).toContain('data-testid="playground-panel-global"')
    expect(html).toContain('data-frame="panel"')
    expect(html).toContain('data-frame-part="surface"')
    expect(html).toContain('data-testid="playground-card-asymmetric"')
    expect(html).toContain('data-ui-framing="e-nested h-integrated f-nested"')
    expect(html).toContain('data-testid="playground-panel-open-isolation"')
    expect(html).toContain('data-testid="playground-escape-hatches"')
    expect(html).toContain('data-escape-hatch="inline-tokens"')
    expect(html).toContain('data-escape-hatch="unlayered-css"')
    expect(html).toContain('data-escape-hatch="tailwind-utilities"')
    expect(html).toContain("md:shadow-xl")
    expect(html).toContain("rounded-t-none")
    expect(html).toContain("border-b-2")

    // Section 05 AppSidebar inline specimen, Section 06 Table <Panel>, Section 08 ItemGroup <Panel> + <ItemBody>.
    expect(html).toContain('data-testid="section-nav-app-sidebar"')
    expect(html).toContain('data-testid="section-nav-shell-badge"')
    expect(html).toContain('data-testid="playground-panel-table"')
    expect(html).toContain('data-testid="playground-panel-items"')
    expect(html).toContain('data-testid="playground-item-body-demo"')
    expect(html).toContain('data-frame-part="item-body"')

    // Grid & retained Local Primitives mounted cleanly (0-JS default without opt-in GridVertices).
    expect(html).toContain('data-slot="card-surface"')
    expect(html).toContain('data-grid=""')
    expect(html).toContain('data-rules="rows cols"')
    expect(html).toContain('data-edges="all"')
    expect(html).toContain('data-cell=""')
    expect(html).toContain('data-pattern="hatched"')
    expect(html).toContain('data-pattern="dotted"')
    expect(html).toContain('data-grid-mark=""')
    expect(html).toContain('data-marks="crosshair"')
    expect(html).toContain('data-marks-frame=""')
    expect(html).not.toContain('data-mark-layer="vertices"')
    expect(html).toContain('data-depth="sunken"')
  })

  it("renders unified LiveThemeIsland with [data-ui-mode='dark'], nested [data-ui-mode='light'], and [data-island-portals]", () => {
    const html = renderToStaticMarkup(<LiveThemeIsland />)

    expect(html).toContain('data-testid="playground-dark-island"')
    expect(html).toContain('data-ui-mode="dark"')
    expect(html).toContain('data-testid="playground-nested-light-island"')
    expect(html).toContain('data-ui-mode="light"')
    expect(html).toContain('data-testid="dark-island-popover-trigger"')
    expect(html).toContain('data-testid="dark-island-select-trigger"')
    expect(html).toContain("data-island-portals")
    expect(html).toContain('data-slot="card-surface"')
    expect(html).toContain('data-depth="sunken"')
    expect(html).not.toContain("data-mode=")
  })

  it("keeps ancestor ComponentSlot visible when a descendant matches a filter query", () => {
    const filter = filterPlaygroundCatalog("code-block")
    const parentHtml = renderToStaticMarkup(
      <ComponentSlot
        slug="message-scroller"
        descendantSlugs={["code-block"]}
        filter={filter}
      >
        <ComponentSlot slug="code-block" filter={filter}>
          <span>Matched diff</span>
        </ComponentSlot>
      </ComponentSlot>
    )
    const unrelatedHtml = renderToStaticMarkup(
      <ComponentSlot slug="calendar" filter={filter}>
        <span>Hidden calendar</span>
      </ComponentSlot>
    )

    expect(parentHtml).toContain('data-component="message-scroller"')
    expect(parentHtml).toContain('data-component="code-block"')
    expect(parentHtml).toContain('data-search-match="true"')
    expect(unrelatedHtml).toBe("")
  })

  it("keeps nested input visible inside label when filtering email or single-line in SectionForms", () => {
    for (const term of ["email", "single-line"]) {
      const html = renderToStaticMarkup(
        <SectionForms filter={filterPlaygroundCatalog(term)} />
      )
      expect(html, term).toContain('data-component="label"')
      expect(html, term).toContain('data-component="input"')
      expect(html, term).not.toContain('data-component="slider"')
    }
  })

  it("validates sidebar shell variant and collapsible values with type guards", () => {
    expect(isShellSidebarVariant("sidebar")).toBe(true)
    expect(isShellSidebarVariant("floating")).toBe(true)
    expect(isShellSidebarVariant("inset")).toBe(true)
    expect(isShellSidebarVariant("drawer")).toBe(false)
    expect(isShellSidebarVariant(undefined)).toBe(false)

    expect(isShellSidebarCollapsible("icon")).toBe(true)
    expect(isShellSidebarCollapsible("offcanvas")).toBe(true)
    expect(isShellSidebarCollapsible("none")).toBe(false)
    expect(isShellSidebarCollapsible(undefined)).toBe(false)
  })

  it("renders themed 404 screen with main#main landmark, h1 heading, 10 Local Primitives copy, and link back to /", () => {
    const html = renderToStaticMarkup(<NotFound />)

    expect(html).toContain('id="main"')
    expect(html).toContain("<h1")
    expect(html).toContain("Surface not found")
    expect(html).toContain("10 Local Primitives")
    expect(html).toContain('href="/"')
  })
})
