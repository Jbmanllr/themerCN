import { describe, expect, it } from "vitest"

import {
  CANVAS_GRID_EDGES_OPTIONS,
  CANVAS_GRID_GAP_OPTIONS,
  CANVAS_GRID_RULES_OPTIONS,
  DEFAULT_CANVAS_LAYOUT,
  applyPanelOverride,
  getCanvasGridGapClass,
  isCanvasGridColumns,
  isCanvasGridEdges,
  isCanvasGridGap,
  isCanvasGridRules,
  isCanvasLayoutCustomized,
  isCornerMarksOption,
  isPageRailWidthOption,
  isPageSectionRhythmOption,
  isPanelFramingSelectValue,
  isPanelSizeOption,
  isSectionGuideOption,
  pageGuideToProps,
  resolveGridColsClass,
} from "./canvas-layout"

describe("canvas-layout pure model", () => {
  it("starts on open page guide, 1200px default width, global Meso panel framing, and flush rows+cols grid", () => {
    expect(DEFAULT_CANVAS_LAYOUT).toEqual({
      railGuide: "none",
      railMarks: "none",
      railWidth: "default",
      sectionRhythm: "default",
      panelFraming: "global",
      panelOverrides: {},
      panelSize: "default",
      gridRules: "rows cols",
      gridEdges: "flush",
      gridMarks: "none",
      gridExactVertices: false,
      gridGap: "relaxed",
      gridCols: "auto",
    })
    expect(isCanvasLayoutCustomized(DEFAULT_CANVAS_LAYOUT)).toBe(false)
  })

  it("maps 2x2 Page guides to orthogonal rails and breaks booleans", () => {
    expect(pageGuideToProps("none")).toEqual({ rails: false, breaks: false })
    expect(pageGuideToProps("ruled")).toEqual({ rails: false, breaks: true })
    expect(pageGuideToProps("rails")).toEqual({ rails: true, breaks: false })
    expect(pageGuideToProps("grid")).toEqual({ rails: true, breaks: true })
  })

  it("detects customization across page guides, Meso panel controls, and local Grid settings", () => {
    expect(
      isCanvasLayoutCustomized({ ...DEFAULT_CANVAS_LAYOUT, railGuide: "grid" })
    ).toBe(true)
    expect(
      isCanvasLayoutCustomized({
        ...DEFAULT_CANVAS_LAYOUT,
        railMarks: "extend",
      })
    ).toBe(true)
    expect(
      isCanvasLayoutCustomized({
        ...DEFAULT_CANVAS_LAYOUT,
        gridRules: "rows",
      })
    ).toBe(true)
    expect(
      isCanvasLayoutCustomized({
        ...DEFAULT_CANVAS_LAYOUT,
        gridEdges: "rounded",
      })
    ).toBe(true)
    expect(
      isCanvasLayoutCustomized({
        ...DEFAULT_CANVAS_LAYOUT,
        gridMarks: "brackets",
      })
    ).toBe(true)
    expect(
      isCanvasLayoutCustomized({
        ...DEFAULT_CANVAS_LAYOUT,
        gridExactVertices: true,
      })
    ).toBe(true)
    expect(
      isCanvasLayoutCustomized({ ...DEFAULT_CANVAS_LAYOUT, railWidth: "wide" })
    ).toBe(true)
    expect(
      isCanvasLayoutCustomized({
        ...DEFAULT_CANVAS_LAYOUT,
        sectionRhythm: "lg",
      })
    ).toBe(true)
    expect(
      isCanvasLayoutCustomized({
        ...DEFAULT_CANVAS_LAYOUT,
        panelFraming: {
          envelope: "split",
          header: "outboard",
          footer: "detached",
        },
      })
    ).toBe(true)
    expect(
      isCanvasLayoutCustomized({
        ...DEFAULT_CANVAS_LAYOUT,
        panelOverrides: { "sec-data": "nested" },
      })
    ).toBe(true)
    expect(
      isCanvasLayoutCustomized({ ...DEFAULT_CANVAS_LAYOUT, panelSize: "sm" })
    ).toBe(true)
    expect(
      isCanvasLayoutCustomized({ ...DEFAULT_CANVAS_LAYOUT, gridGap: "airy" })
    ).toBe(true)
    expect(
      isCanvasLayoutCustomized({ ...DEFAULT_CANVAS_LAYOUT, gridCols: "3" })
    ).toBe(true)
  })

  it("applies and clears per-panel overrides cleanly", () => {
    const empty = DEFAULT_CANVAS_LAYOUT.panelOverrides
    expect(applyPanelOverride(empty, "sec-data", "follow")).toBe(empty)
    const nested = applyPanelOverride(empty, "sec-data", "nested")
    expect(nested).toEqual({ "sec-data": "nested" })
    const cleared = applyPanelOverride(nested, "sec-data", "follow")
    expect(cleared).toEqual({})
  })

  it("maps grid spacing, rules, edges, and column overrides cleanly", () => {
    expect(CANVAS_GRID_RULES_OPTIONS).toEqual([
      { value: "rows cols", label: "Grid (rows + cols)" },
      { value: "rows", label: "Rows only" },
      { value: "cols", label: "Cols only" },
      { value: "none", label: "Gapped" },
    ])
    expect(CANVAS_GRID_EDGES_OPTIONS).toEqual([
      { value: "flush", label: "Flush" },
      { value: "all", label: "All edges" },
      { value: "rounded", label: "Rounded" },
      { value: "none", label: "Inner only" },
    ])
    expect(
      Object.fromEntries(
        CANVAS_GRID_GAP_OPTIONS.map((opt) => [
          opt.value,
          getCanvasGridGapClass(opt.value),
        ])
      )
    ).toEqual({
      tight: "gap-2",
      normal: "gap-4",
      relaxed: "gap-6",
      wide: "gap-8",
      airy: "gap-12",
    })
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
    expect(isSectionGuideOption("none")).toBe(true)
    expect(isSectionGuideOption("ruled")).toBe(true)
    expect(isSectionGuideOption("rails")).toBe(true)
    expect(isSectionGuideOption("grid")).toBe(true)
    expect(isSectionGuideOption("crosshairs")).toBe(false)
    expect(isSectionGuideOption("boxed")).toBe(false)
    expect(isSectionGuideOption("global")).toBe(false)

    expect(isCornerMarksOption("none")).toBe(true)
    expect(isCornerMarksOption("extend")).toBe(true)
    expect(isCornerMarksOption("crosshair")).toBe(true)
    expect(isCornerMarksOption("brackets")).toBe(true)
    expect(isCornerMarksOption("crop")).toBe(true)
    expect(isCornerMarksOption("dots")).toBe(true)
    expect(isCornerMarksOption("crosshairs")).toBe(false)

    expect(isPageRailWidthOption("default")).toBe(true)
    expect(isPageRailWidthOption("wide")).toBe(true)
    expect(isPageRailWidthOption("full")).toBe(true)
    expect(isPageRailWidthOption("narrow")).toBe(false)

    expect(isPageSectionRhythmOption("sm")).toBe(true)
    expect(isPageSectionRhythmOption("default")).toBe(true)
    expect(isPageSectionRhythmOption("lg")).toBe(true)
    expect(isPageSectionRhythmOption("xl")).toBe(false)

    expect(isPanelSizeOption("default")).toBe(true)
    expect(isPanelSizeOption("sm")).toBe(true)
    expect(isPanelSizeOption("lg")).toBe(false)

    expect(isCanvasGridRules("none")).toBe(true)
    expect(isCanvasGridRules("rows")).toBe(true)
    expect(isCanvasGridRules("cols")).toBe(true)
    expect(isCanvasGridRules("rows cols")).toBe(true)
    expect(isCanvasGridRules("seamless")).toBe(false)
    expect(isCanvasGridRules(null)).toBe(false)

    expect(isCanvasGridEdges("none")).toBe(true)
    expect(isCanvasGridEdges("all")).toBe(true)
    expect(isCanvasGridEdges("rounded")).toBe(true)
    expect(isCanvasGridEdges("flush")).toBe(true)
    expect(isCanvasGridEdges("boxed")).toBe(false)
    expect(isCanvasGridEdges(null)).toBe(false)

    expect(isCanvasGridGap("tight")).toBe(true)
    expect(isCanvasGridGap("airy")).toBe(true)
    expect(isCanvasGridGap("huge")).toBe(false)

    expect(isCanvasGridColumns("auto")).toBe(true)
    expect(isCanvasGridColumns("4")).toBe(true)
    expect(isCanvasGridColumns("5")).toBe(false)

    expect(isPanelFramingSelectValue("follow")).toBe(true)
    expect(isPanelFramingSelectValue("global")).toBe(true)
    expect(isPanelFramingSelectValue("sleeve")).toBe(true)
    expect(isPanelFramingSelectValue("floating")).toBe(false)
  })
})
