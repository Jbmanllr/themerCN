import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { BentoGrid } from "./bento-grid"
import { CardSurface } from "./card-surface"
import { Well } from "./well"

describe("Local Primitives", () => {
  it("renders CardSurface with data-slot='card-surface' as a flex column, never display:contents", () => {
    const html = renderToStaticMarkup(
      <CardSurface className="custom-surface">
        <span>Body</span>
      </CardSurface>
    )

    expect(html).toContain('data-slot="card-surface"')
    expect(html).toContain("flex flex-col")
    expect(html).not.toContain("contents")
    expect(html).toContain("custom-surface")
    expect(html).toContain("<span>Body</span>")
  })

  it("renders BentoGrid as gapped by default and omits registration marks unless seamless", () => {
    const gapped = renderToStaticMarkup(
      <BentoGrid marks>
        <div>Cell</div>
      </BentoGrid>
    )

    expect(gapped).toContain('data-grid="gapped"')
    expect(gapped).not.toContain("data-grid-marks")
    expect(gapped).not.toContain("data-grid-mark=")
  })

  it("renders BentoGrid seamless with 4 out-of-flow registration marks when marks=true", () => {
    const seamless = renderToStaticMarkup(
      <BentoGrid variant="seamless" marks className="grid-cols-2">
        <div>Cell A</div>
        <div>Cell B</div>
      </BentoGrid>
    )

    expect(seamless).toContain('data-grid="seamless"')
    expect(seamless).toContain('data-grid-marks="true"')
    for (const corner of ["tl", "tr", "bl", "br"]) {
      expect(seamless).toContain(`data-grid-mark="${corner}"`)
    }
    expect(seamless.match(/aria-hidden="true"/g)).toHaveLength(4)
    expect(seamless).toContain("grid-cols-2")
  })

  it("renders BentoGrid seamless without marks when marks is false", () => {
    const seamless = renderToStaticMarkup(
      <BentoGrid variant="seamless">
        <div>Cell</div>
      </BentoGrid>
    )

    expect(seamless).toContain('data-grid="seamless"')
    expect(seamless).not.toContain("data-grid-marks")
    expect(seamless).not.toContain("data-grid-mark=")
  })

  it("renders Well with data-depth='sunken' and supports default and sm sizes", () => {
    const standard = renderToStaticMarkup(
      <Well className="extra-well">Recessed</Well>
    )
    const small = renderToStaticMarkup(<Well size="sm">Compact</Well>)

    expect(standard).toContain('data-depth="sunken"')
    expect(standard).toContain('data-size="default"')
    expect(standard).toContain("extra-well")
    expect(small).toContain('data-depth="sunken"')
    expect(small).toContain('data-size="sm"')
  })
})
