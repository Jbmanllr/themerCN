import { describe, expect, it } from "vitest"

import {
  CANVAS_GRID_GAP_OPTIONS,
  DEFAULT_CANVAS_LAYOUT,
  applyPanelOverride,
  getCanvasGridGapClass,
  isCanvasGridColumns,
  isCanvasGridGap,
  isCanvasGridMode,
  isCanvasLayoutCustomized,
  isPageRailWidthOption,
  isPageSectionControl,
  isPageSectionRhythmOption,
  isPageSectionStyleOption,
  isPanelFramingSelectValue,
  isPanelSizeOption,
  resolveGridColsClass,
} from "./canvas-layout"

describe("canvas-layout pure model", () => {
  it("starts on global Macro page sections, 1200px default rail, global Meso panel framing, and seamless marks", () => {
    expect(DEFAULT_CANVAS_LAYOUT).toEqual({
      pageStyle: "global",
      railWidth: "default",
      sectionRhythm: "default",
      panelFraming: "global",
      panelOverrides: {},
      panelSize: "default",
      gridVariant: "seamless",
      gridMarks: true,
      gridGap: "relaxed",
      gridCols: "auto",
    })
    expect(isCanvasLayoutCustomized(DEFAULT_CANVAS_LAYOUT)).toBe(false)
  })

  it("detects customization across Macro page controls, Meso panel controls, and BentoGrid settings", () => {
    expect(
      isCanvasLayoutCustomized({ ...DEFAULT_CANVAS_LAYOUT, pageStyle: "rails" })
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

  it("maps grid spacing and column overrides to static responsive Tailwind classes", () => {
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
    expect(isPageSectionStyleOption("open")).toBe(true)
    expect(isPageSectionStyleOption("rails")).toBe(true)
    expect(isPageSectionStyleOption("crosshairs")).toBe(true)
    expect(isPageSectionStyleOption("ruled")).toBe(true)
    expect(isPageSectionStyleOption("boxed")).toBe(true)
    expect(isPageSectionStyleOption("global")).toBe(false)

    expect(isPageSectionControl("global")).toBe(true)
    expect(isPageSectionControl("crosshairs")).toBe(true)
    expect(isPageSectionControl("cards")).toBe(false)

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

    expect(isCanvasGridMode("seamless")).toBe(true)
    expect(isCanvasGridMode("gapped")).toBe(true)
    expect(isCanvasGridMode("masonry")).toBe(false)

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
