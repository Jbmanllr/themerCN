import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { SectionLayoutAtlas } from "@/components/playground/section-layout-atlas"

describe("SectionLayoutAtlas SSR contracts", () => {
  it("renders the Section & Grid Atlas landmark with token cascade controls and all 4 SectionRail guide modes", () => {
    const html = renderToStaticMarkup(<SectionLayoutAtlas />)

    expect(html).toContain('id="sec-layout-atlas"')
    expect(html).toContain('data-testid="atlas-token-cascade-bar"')
    expect(html).toContain('data-testid="atlas-specimens"')
    expect(html).toContain('data-testid="atlas-section-guides"')
    expect(html).toContain('data-testid="atlas-section-tones-layouts"')

    // Exposes live token cascade readout names without legacy hairline jargon.
    expect(html).toContain("--border-width")
    expect(html).toContain("--border-subtle")
    expect(html).toContain("--section-border-width")
    expect(html).toContain("--grid-border-width")
    expect(html.toLowerCase()).not.toContain("hairline")

    // All 4 SectionRail guide modes rendered with real primitives.
    expect(html).toContain('data-rail-guide="ruled"')
    expect(html).toContain('data-rail-guide="rails"')
    expect(html).toContain('data-rail-guide="crosshairs"')
    expect(html).toContain('data-section-marks="false"')

    // All 4 section tones + bleed layout specimen.
    for (const tone of ["default", "muted", "accent", "inverted"]) {
      expect(html, `tone ${tone}`).toContain(`data-section-tone="${tone}"`)
    }
    expect(html).toContain('data-section-layout="bleed"')
  })

  it("renders all 4 SectionContent frame modes and SectionFooter frames with explicit element names", () => {
    const html = renderToStaticMarkup(<SectionLayoutAtlas />)

    expect(html).toContain('data-testid="atlas-content-frames"')
    for (const frame of ["open", "ruled", "flush", "surface"]) {
      expect(html, `content frame ${frame}`).toContain(
        `data-content-frame="${frame}"`
      )
    }
    expect(html).toContain('data-footer-frame="ruled"')
    expect(html).toContain('data-footer-frame="open"')
    expect(html).toContain("&lt;SectionRail")
    expect(html).toContain("&lt;SectionContainer&gt;")
    expect(html).toContain("&lt;SectionContent")
    expect(html).toContain("&lt;SectionFooter")
  })

  it("renders all 5 BentoGrid arrangements including rounded frame wrapper, marks, flush, 5-cell orphan proof, and nested seamless guard", () => {
    const html = renderToStaticMarkup(<SectionLayoutAtlas />)

    expect(html).toContain('data-testid="atlas-bento-grids"')
    expect(html).toContain('data-grid="gapped"')
    expect(html).toContain('data-grid="seamless"')
    expect(html).toContain('data-grid-frame="rounded"')
    expect(html).not.toContain('data-grid-framed="true"')
    expect(html).toContain('data-grid-marks="true"')
    expect(html).toContain('data-grid-flush="true"')

    // 5-cell / 3-column orphan-cell proof specimen.
    expect(html).toContain('data-testid="atlas-orphan-proof"')
    expect(html).toContain("Cell 5 of 5")

    // Nested seamless grid auto-degradation proof specimen.
    expect(html).toContain('data-testid="atlas-nested-guard"')

    // Quick reference ownership matrix.
    expect(html).toContain('data-testid="atlas-reference-matrix"')
  })
})
