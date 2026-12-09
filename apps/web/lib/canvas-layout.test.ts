import { describe, expect, it } from "vitest"

import {
  CANVAS_GRID_GAP_CLASS,
  CANVAS_WIDTH_CLASS,
  DEFAULT_CANVAS_LAYOUT,
  isCanvasGridColumns,
  isCanvasGridGap,
  isCanvasGridMode,
  isCanvasLayoutCustomized,
  isCanvasWidthOption,
  isSectionFramingSelectValue,
  isSectionSizeOption,
  resolveGridColsClass,
  resolveStackGapClass,
} from "./canvas-layout"

describe("canvas-layout pure model", () => {
  it("starts full-screen with seamless marks, global section framing, and relaxed spacing", () => {
    expect(DEFAULT_CANVAS_LAYOUT).toEqual({
      sectionFraming: "global",
      sectionSize: "default",
      gridVariant: "seamless",
      gridMarks: true,
      gridGap: "relaxed",
      gridCols: "auto",
      canvasWidth: "full",
    })
    expect(isCanvasLayoutCustomized(DEFAULT_CANVAS_LAYOUT)).toBe(false)
    expect(CANVAS_WIDTH_CLASS.full).toBe("w-full")
  })

  it("detects customization across every canvas control field", () => {
    expect(
      isCanvasLayoutCustomized({
        ...DEFAULT_CANVAS_LAYOUT,
        sectionFraming: {
          envelope: "split",
          header: "outboard",
          footer: "detached",
        },
      })
    ).toBe(true)
    expect(
      isCanvasLayoutCustomized({ ...DEFAULT_CANVAS_LAYOUT, gridGap: "airy" })
    ).toBe(true)
    expect(
      isCanvasLayoutCustomized({ ...DEFAULT_CANVAS_LAYOUT, gridCols: "3" })
    ).toBe(true)
    expect(
      isCanvasLayoutCustomized({
        ...DEFAULT_CANVAS_LAYOUT,
        canvasWidth: "focused",
      })
    ).toBe(true)
  })

  it("maps grid spacing and column overrides to static responsive Tailwind classes", () => {
    expect(CANVAS_GRID_GAP_CLASS).toEqual({
      tight: "gap-2",
      normal: "gap-4",
      relaxed: "gap-6",
      wide: "gap-8",
      airy: "gap-12",
    })
    expect(resolveStackGapClass("wide")).toBe("gap-8")
    expect(resolveGridColsClass("auto", "lg:grid-cols-2")).toBe(
      "lg:grid-cols-2"
    )
    expect(resolveGridColsClass("2", "lg:grid-cols-3")).toContain(
      "md:grid-cols-2"
    )
    expect(resolveGridColsClass("3", "lg:grid-cols-2")).toContain(
      "xl:grid-cols-3"
    )
    expect(resolveGridColsClass("4", "lg:grid-cols-2")).toContain(
      "xl:grid-cols-4"
    )
  })

  it("validates all control unions with strict type guards", () => {
    expect(isSectionSizeOption("default")).toBe(true)
    expect(isSectionSizeOption("sm")).toBe(true)
    expect(isSectionSizeOption("lg")).toBe(false)

    expect(isCanvasGridMode("seamless")).toBe(true)
    expect(isCanvasGridMode("gapped")).toBe(true)
    expect(isCanvasGridMode("masonry")).toBe(false)

    expect(isCanvasGridGap("tight")).toBe(true)
    expect(isCanvasGridGap("airy")).toBe(true)
    expect(isCanvasGridGap("huge")).toBe(false)

    expect(isCanvasGridColumns("auto")).toBe(true)
    expect(isCanvasGridColumns("4")).toBe(true)
    expect(isCanvasGridColumns("5")).toBe(false)

    expect(isCanvasWidthOption("full")).toBe(true)
    expect(isCanvasWidthOption("wide")).toBe(true)
    expect(isCanvasWidthOption("focused")).toBe(true)
    expect(isCanvasWidthOption("narrow")).toBe(false)

    expect(isSectionFramingSelectValue("global")).toBe(true)
    expect(isSectionFramingSelectValue("sleeve")).toBe(true)
    expect(isSectionFramingSelectValue("floating")).toBe(false)
  })
})
