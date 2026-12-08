import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import NotFound from "@/app/not-found"
import { ComponentSlot } from "@/components/playground/component-slot"
import { CuratedPlayground } from "@/components/playground/playground-shell"
import { SectionForms } from "@/components/playground/section-forms"
import {
  isShellSidebarCollapsible,
  isShellSidebarVariant,
} from "@/components/playground/section-navigation"
import { SpecimenSplitStrip } from "@/components/playground/specimen-split"
import {
  CONTAINER_FRAMINGS,
  filterPlaygroundCatalog,
  playgroundSections,
  visualPlaygroundComponents,
} from "@/lib/design-system"

describe("Curated Canvas Playground SSR render & completeness", () => {
  it("renders all 62/62 visual components, all 9 sections, all 8 Container Framings, and all 3 Local Primitives inside main#main", () => {
    const html = renderToStaticMarkup(<CuratedPlayground />)

    expect(html).toContain('id="main"')
    expect(html).toContain("Curated Canvas Playground")

    for (const section of playgroundSections) {
      expect(html, `section ${section.id}`).toContain(`id="${section.id}"`)
    }

    const renderedSlugs = new Set(
      Array.from(
        html.matchAll(/data-component="([^"]+)"/g),
        (match) => match[1]
      )
    )
    const expectedSlugs = visualPlaygroundComponents.map((c) => c.slug).sort()
    expect([...renderedSlugs].sort()).toEqual(expectedSlugs)
    expect(renderedSlugs.size).toBe(62)

    for (const framing of CONTAINER_FRAMINGS) {
      expect(html, `framing ${framing.id}`).toContain(
        `data-ui-framing="${framing.id}"`
      )
    }

    expect(html).toContain('data-slot="card-surface"')
    expect(html).toContain('data-grid="seamless"')
    expect(html).toContain('data-grid-marks="true"')
    expect(html).toContain('data-depth="sunken"')
  })

  it("renders Split L/D calibration strip with both light and dark data-mode scopes", () => {
    const html = renderToStaticMarkup(<SpecimenSplitStrip />)

    expect(html).toContain('data-mode="light"')
    expect(html).toContain('data-mode="dark"')
    expect(html).toContain('data-slot="card-surface"')
    expect(html).toContain('data-depth="sunken"')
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

  it("renders themed 404 screen with main#main landmark, h1 heading, and link back to /", () => {
    const html = renderToStaticMarkup(<NotFound />)

    expect(html).toContain('id="main"')
    expect(html).toContain("<h1")
    expect(html).toContain("Surface not found")
    expect(html).toContain('href="/"')
  })
})
