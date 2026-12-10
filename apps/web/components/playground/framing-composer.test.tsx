import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { FramingComposer } from "@/components/playground/framing-composer"
import { SectionFraming } from "@/components/playground/section-framing"
import { frameProps } from "@/components/primitives/frame-props"
import {
  CONTAINER_FRAMINGS,
  filterPlaygroundCatalog,
} from "@/lib/design-system"

describe("SectionFraming & FramingComposer SSR contracts", () => {
  it("renders 5 dedicated Macro Section bands (including flush & padded BentoGrid comparison) without box-in-box wrappers, exact 6 unique ComponentSlot slugs, all 8 framing demos, composer, optics lab, seamless BentoGrids with marks, and Well", () => {
    const html = renderToStaticMarkup(
      <SectionFraming filter={filterPlaygroundCatalog("")} />
    )

    for (const sectionId of [
      "sec-framing",
      "sec-framing-recipes",
      "sec-surface-optics",
      "sec-bento-grid",
      "sec-bento-grid-padded",
    ]) {
      expect(html, `band ${sectionId}`).toContain(`id="${sectionId}"`)
    }
    expect(html.match(/<section[^>]*data-frame="section"/g)).toHaveLength(5)
    // FramingComposer & SurfaceOpticsLab sit directly inside SectionContent without fake wrapper cards.
    expect(html).not.toContain("bg-card/50")

    const renderedSlugs = Array.from(
      html.matchAll(/data-component="([^"]+)"/g),
      (match) => match[1]
    )
    expect(renderedSlugs).toHaveLength(6)
    expect([...new Set(renderedSlugs)].sort()).toEqual([
      "accordion",
      "aspect-ratio",
      "card",
      "collapsible",
      "empty",
      "separator",
    ])

    for (const framing of CONTAINER_FRAMINGS) {
      const expectedTuple = frameProps(framing.id)["data-ui-framing"]
      expect(html, `demo ${framing.id}`).toContain(
        `data-framing-demo="${framing.id}"`
      )
      expect(html, `tuple ${framing.id}`).toContain(
        `data-ui-framing="${expectedTuple}"`
      )
    }

    expect(html).toContain('data-testid="framing-composer"')
    expect(html).toContain('data-testid="framing-composer-tuple"')
    expect(html).toContain('data-testid="composer-apply-to-panels"')
    expect(html).toContain("Apply to Panels")
    expect(html).toContain('data-testid="surface-optics-lab"')
    expect(html).toContain('data-testid="surface-optics-stage"')
    expect(html).toContain('data-testid="bento-grid-controls"')
    expect(html).toContain('data-testid="bento-grid-padded-controls"')
    expect(html).toContain('aria-label="This section guide override"')
    expect(html).toContain('aria-label="This section marks override"')
    expect(html).toContain('aria-label="BentoGrid layout variant"')
    expect(html).toContain('aria-label="BentoGrid corner marks"')
    expect(html).toContain('aria-label="Padded section guide override"')
    expect(html).toContain('aria-label="Padded section marks override"')
    expect(html).toContain('aria-label="Padded BentoGrid layout variant"')
    expect(html).toContain('aria-label="Padded BentoGrid corner marks"')
    expect(html).toContain('data-content-frame="flush"')
    expect(html).toContain('data-grid-flush="true"')
    expect(html).toContain('data-grid="seamless"')
    expect(html).toContain('data-grid-marks="crosshair"')
    expect(html.match(/data-grid-mark="/g)).toHaveLength(4)
    expect(html).toContain('data-depth="sunken"')

    // Seamless BentoGrid must keep border-collapse seams (never inject gapped gap-6 utility).
    const seamlessBentoTag = html.match(/<div[^>]*data-grid="seamless"[^>]*>/)
    expect(seamlessBentoTag).not.toBeNull()
    expect(seamlessBentoTag?.[0]).not.toContain("gap-6")

    // 8-recipe gallery wires CanvasLayoutContext gridGapClass + mobile-safe resolveCols.
    expect(html).toContain(
      "grid gap-6 grid-cols-[minmax(0,1fr)] sm:grid-cols-2 xl:grid-cols-4"
    )

    // Initial composer state is `unified`, so `nested` renders an outline footer button
    // (`.border-border`) and `section#sec-framing` contains an outline badge (`.border-border`).
    expect(html).toMatch(
      /data-framing-demo="nested"[\s\S]*?data-slot="button"[^>]*border-border/
    )
    expect(html).toMatch(/data-slot="badge"[^>]*border-border/)

    // Moved scope/escape-hatch cards belong to section-scopes.tsx and must not duplicate here.
    expect(html).not.toContain('data-testid="playground-panel-global"')
    expect(html).not.toContain('data-testid="playground-card-asymmetric"')
    expect(html).not.toContain('data-testid="playground-panel-open-isolation"')
    expect(html).not.toContain('data-testid="playground-escape-hatches"')
  })

  it("renders asymmetric tuples across Card, Panel, and Item with surface wrappers when required", () => {
    const html = renderToStaticMarkup(
      <FramingComposer
        composition={{
          envelope: "split",
          header: "outboard",
          footer: "detached",
        }}
        onCompositionChange={() => undefined}
      />
    )

    expect(html).toContain("e-split h-outboard f-detached")
    expect(html).toContain("Asymmetric")
    expect(html).toContain('aria-label="Named Recipe"')
    expect(html).toContain('aria-label="Preview Width"')
    expect(html).toContain('aria-label="Outer Framing Envelope"')
    expect(html).toContain('aria-label="Header Cap"')
    expect(html).toContain('aria-label="Footer Cap"')
    const activeSelectValues = Array.from(
      html.matchAll(/data-slot="select-value"[^>]*>([^<]+)</g),
      (match) => match[1] ?? ""
    )
    expect(activeSelectValues).toEqual([
      "Asymmetric",
      "Full",
      "Split",
      "Outboard",
      "Detached",
    ])
    expect(html).toContain('data-testid="composer-apply-to-panels"')
    expect(html).toContain("Apply to Panels")
    expect(html).toContain("grid-cols-[minmax(0,1fr)]")
    expect(html).toContain('data-slot="card-surface"')
    expect(html).toContain('data-frame="panel"')
    expect(html).toContain('data-frame-part="surface"')
    expect(html).toContain('data-frame-part="item-body"')
  })

  it("hides non-slot interactive labs while search filtering and retains matching ComponentSlots", () => {
    const html = renderToStaticMarkup(
      <SectionFraming filter={filterPlaygroundCatalog("accordion")} />
    )

    expect(html).not.toContain('data-testid="framing-composer"')
    expect(html).not.toContain('data-testid="surface-optics-lab"')
    expect(html).not.toContain('id="sec-framing"')
    expect(html).not.toContain('id="sec-framing-recipes"')
    expect(html).not.toContain('id="sec-surface-optics"')
    expect(html).toContain('id="sec-bento-grid"')
    expect(html).toContain('data-component="accordion"')
    expect(html).not.toContain('data-component="card"')
  })
})
