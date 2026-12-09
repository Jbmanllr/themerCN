import { describe, expect, it } from "vitest"

import {
  BEVEL_OPTIONS,
  CONTOUR_OPTIONS,
  CORNER_SHAPE_OPTIONS,
  DEFAULT_SURFACE_OPTICS,
  FIELD_FILL_OPTIONS,
  FRAME_CAP_BY_ID,
  FRAME_ENVELOPE_CATALOG,
  LEGAL_FRAMING_COMPOSITIONS,
  MATERIAL_OPTIONS,
  formatFramePropsSnippet,
  getLegalCompositionIndex,
  isControlBevel,
  isCornerShape,
  isFieldFill,
  isSurfaceContour,
  isSurfaceMaterial,
  matchCanonicalRecipe,
  usesSurfaceWrapper,
} from "@/lib/framing-catalog"

describe("framing-catalog", () => {
  it("enumerates all 5 envelopes, 7 caps, and 50 unique legal compositions", () => {
    expect(FRAME_ENVELOPE_CATALOG).toHaveLength(5)
    expect(Object.keys(FRAME_CAP_BY_ID)).toHaveLength(7)

    const countsByEnvelope = Object.fromEntries(
      FRAME_ENVELOPE_CATALOG.map((env) => [env.id, env.legalCount])
    )
    expect(countsByEnvelope).toEqual({
      unified: 1,
      nested: 4,
      split: 25,
      immersive: 4,
      open: 16,
    })

    const total = FRAME_ENVELOPE_CATALOG.reduce(
      (sum, env) => sum + env.legalCount,
      0
    )
    expect(total).toBe(50)
    expect(LEGAL_FRAMING_COMPOSITIONS).toHaveLength(50)

    const keys = new Set(
      LEGAL_FRAMING_COMPOSITIONS.map(
        (c) => `${c.envelope}|${c.header}|${c.footer}`
      )
    )
    expect(keys.size).toBe(50)

    const indices = LEGAL_FRAMING_COMPOSITIONS.map((c) =>
      getLegalCompositionIndex(c)
    )
    expect(indices).toEqual(Array.from({ length: 50 }, (_, i) => i + 1))
  })

  it("matches all 8 canonical recipes and returns null for asymmetric tuples", () => {
    expect(
      matchCanonicalRecipe({
        envelope: "unified",
        header: "integrated",
        footer: "integrated",
      })
    ).toBe("unified")
    expect(
      matchCanonicalRecipe({
        envelope: "nested",
        header: "nested",
        footer: "nested",
      })
    ).toBe("nested")
    expect(
      matchCanonicalRecipe({
        envelope: "split",
        header: "segmented",
        footer: "segmented",
      })
    ).toBe("segmented")
    expect(
      matchCanonicalRecipe({
        envelope: "split",
        header: "outboard",
        footer: "outboard",
      })
    ).toBe("outboard")
    expect(
      matchCanonicalRecipe({
        envelope: "split",
        header: "integrated",
        footer: "detached",
      })
    ).toBe("detached")
    expect(
      matchCanonicalRecipe({
        envelope: "open",
        header: "integrated",
        footer: "integrated",
      })
    ).toBe("open")
    expect(
      matchCanonicalRecipe({
        envelope: "split",
        header: "integrated",
        footer: "sleeve",
      })
    ).toBe("sleeve")
    expect(
      matchCanonicalRecipe({
        envelope: "immersive",
        header: "immersive",
        footer: "immersive",
      })
    ).toBe("immersive")

    expect(
      matchCanonicalRecipe({
        envelope: "split",
        header: "outboard",
        footer: "detached",
      })
    ).toBeNull()
    expect(
      matchCanonicalRecipe({
        envelope: "nested",
        header: "integrated",
        footer: "nested",
      })
    ).toBeNull()
  })

  it("identifies compositions requiring a surface wrapper and formats deterministic frameProps snippets", () => {
    expect(
      usesSurfaceWrapper({
        envelope: "nested",
        header: "nested",
        footer: "nested",
      })
    ).toBe(true)
    expect(
      usesSurfaceWrapper({
        envelope: "split",
        header: "integrated",
        footer: "detached",
      })
    ).toBe(true)
    expect(
      usesSurfaceWrapper({
        envelope: "split",
        header: "integrated",
        footer: "sleeve",
      })
    ).toBe(true)
    expect(
      usesSurfaceWrapper({
        envelope: "split",
        header: "sleeve",
        footer: "outboard",
      })
    ).toBe(true)
    expect(
      usesSurfaceWrapper({
        envelope: "split",
        header: "integrated",
        footer: "segmented",
      })
    ).toBe(true)
    expect(
      usesSurfaceWrapper({
        envelope: "unified",
        header: "integrated",
        footer: "integrated",
      })
    ).toBe(false)
    expect(
      usesSurfaceWrapper({
        envelope: "split",
        header: "segmented",
        footer: "segmented",
      })
    ).toBe(false)
    expect(
      usesSurfaceWrapper({
        envelope: "immersive",
        header: "immersive",
        footer: "immersive",
      })
    ).toBe(false)
    expect(
      usesSurfaceWrapper({
        envelope: "open",
        header: "integrated",
        footer: "integrated",
      })
    ).toBe(false)
    expect(
      usesSurfaceWrapper({
        envelope: "open",
        header: "integrated",
        footer: "detached",
      })
    ).toBe(false)
    expect(
      usesSurfaceWrapper({
        envelope: "open",
        header: "detached",
        footer: "detached",
      })
    ).toBe(false)

    expect(
      formatFramePropsSnippet({
        envelope: "split",
        header: "integrated",
        footer: "sleeve",
      })
    ).toBe('frameProps("sleeve")')
    expect(
      formatFramePropsSnippet({
        envelope: "split",
        header: "outboard",
        footer: "detached",
      })
    ).toBe(
      'frameProps({ envelope: "split", header: "outboard", footer: "detached" })'
    )
  })

  it("exposes complete local Class B surface optics options and verifying type guards", () => {
    expect(MATERIAL_OPTIONS.map((o) => o.value)).toEqual([
      "opaque",
      "frosted",
      "liquid-glass",
    ])
    expect(CONTOUR_OPTIONS.map((o) => o.value)).toEqual(["flat", "pillow"])
    expect(BEVEL_OPTIONS.map((o) => o.value)).toEqual([
      "none",
      "subtle",
      "machined",
      "press",
    ])
    expect(CORNER_SHAPE_OPTIONS.map((o) => o.value)).toEqual([
      "round",
      "squircle",
      "chamfer",
    ])
    expect(FIELD_FILL_OPTIONS.map((o) => o.value)).toEqual([
      "outlined",
      "filled",
      "underlined",
      "ghost",
    ])

    expect(DEFAULT_SURFACE_OPTICS).toEqual({
      material: "opaque",
      contour: "flat",
      bevel: "none",
      cornerShape: "round",
      fieldFill: "outlined",
    })

    expect(isSurfaceMaterial("frosted")).toBe(true)
    expect(isSurfaceMaterial("glass")).toBe(false)
    expect(isSurfaceContour("pillow")).toBe(true)
    expect(isSurfaceContour("concave")).toBe(false)
    expect(isControlBevel("machined")).toBe(true)
    expect(isControlBevel("glossy")).toBe(false)
    expect(isCornerShape("squircle")).toBe(true)
    expect(isCornerShape("bevel")).toBe(false)
    expect(isFieldFill("underlined")).toBe(true)
    expect(isFieldFill("solid")).toBe(false)
  })
})
