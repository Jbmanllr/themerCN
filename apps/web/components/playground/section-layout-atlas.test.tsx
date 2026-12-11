import * as React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

interface CapturedSelect {
  readonly ariaLabel?: string
  readonly value?: string
  readonly items?: readonly { readonly value: string; readonly label: string }[]
  readonly onValueChange?: (value: string | null) => void
}

interface CapturedSwitch {
  readonly id?: string
  readonly checked?: boolean
  readonly onCheckedChange?: (checked: boolean) => void
}

const capturedSelects: CapturedSelect[] = []
const capturedSwitches: CapturedSwitch[] = []

function findSelectAriaLabel(node: React.ReactNode): string | undefined {
  let found: string | undefined
  const visit = (child: React.ReactNode) => {
    React.Children.forEach(child, (el) => {
      if (found !== undefined || !React.isValidElement(el)) return
      const props = el.props as Record<string, unknown>
      if (typeof props["aria-label"] === "string") {
        found = props["aria-label"]
        return
      }
      if (props.children !== undefined) {
        visit(props.children as React.ReactNode)
      }
    })
  }
  visit(node)
  return found
}

vi.mock("@workspace/ui/components/select", async () => {
  const actual = await vi.importActual<
    typeof import("@workspace/ui/components/select")
  >("@workspace/ui/components/select")
  return {
    ...actual,
    Select: (props: React.ComponentProps<typeof actual.Select>) => {
      capturedSelects.push({
        ariaLabel: findSelectAriaLabel(props.children),
        value: typeof props.value === "string" ? props.value : undefined,
        items: Array.isArray(props.items)
          ? (props.items as readonly {
              readonly value: string
              readonly label: string
            }[])
          : undefined,
        onValueChange: props.onValueChange
          ? (value: string | null) => props.onValueChange?.(value, {} as never)
          : undefined,
      })
      return actual.Select(props)
    },
  }
})

vi.mock("@workspace/ui/components/switch", async () => {
  const actual = await vi.importActual<
    typeof import("@workspace/ui/components/switch")
  >("@workspace/ui/components/switch")
  return {
    ...actual,
    Switch: (props: React.ComponentProps<typeof actual.Switch>) => {
      capturedSwitches.push({
        id: typeof props.id === "string" ? props.id : undefined,
        checked: typeof props.checked === "boolean" ? props.checked : undefined,
        onCheckedChange: props.onCheckedChange
          ? (checked: boolean) => props.onCheckedChange?.(checked, {} as never)
          : undefined,
      })
      return actual.Switch(props)
    },
  }
})

import { SectionLayoutAtlas } from "@/components/playground/section-layout-atlas"

afterEach(() => {
  capturedSelects.length = 0
  capturedSwitches.length = 0
})

describe("SectionLayoutAtlas SSR contracts", () => {
  it("renders the Layout Atlas landmark, unified token cascade bar, and Subsection 1 Page & Section 2x2 geometry + bare/bleed/tones/space", () => {
    const html = renderToStaticMarkup(<SectionLayoutAtlas />)

    expect(html).toContain('id="sec-layout-atlas"')
    expect(html).toContain('data-section=""')
    expect(html).toContain('data-testid="atlas-token-cascade-bar"')
    expect(html).toContain('data-testid="atlas-specimens"')
    expect(html).toContain('data-testid="atlas-section-guides"')
    expect(html).toContain('data-testid="atlas-section-tones-layouts"')
    expect(html).toContain('data-testid="atlas-section-space"')

    // Uses compact shadcn Select controls (no ToggleGroups).
    expect(html).toContain('data-slot="select-trigger"')
    expect(html).toContain('aria-label="Atlas scoped rule width"')
    expect(html).toContain('aria-label="Atlas scoped rule style"')
    expect(html).toContain('aria-label="Atlas scoped rule color"')
    expect(html).toContain('aria-label="Atlas scoped mark color"')
    expect(html).toContain('aria-label="Atlas scoped mark size"')
    expect(html).not.toContain('data-slot="toggle-group"')

    // Unified Partition token readout names without legacy jargon.
    expect(html).toContain("--rule-width")
    expect(html).toContain("--rule-style")
    expect(html).toContain("--rule-color")
    expect(html).toContain("--mark-color")
    expect(html).toContain("--mark-size")
    expect(html).toContain("--border-width")
    expect(html.toLowerCase()).not.toContain("hairline")

    // All 4 orthogonal 2x2 <Page rails breaks> modes rendered with real <Page> primitives.
    expect(html).toContain('data-atlas-guide="none"')
    expect(html).toContain('data-atlas-guide="ruled"')
    expect(html).toContain('data-atlas-guide="rails"')
    expect(html).toContain('data-atlas-guide="grid"')
    expect(html).toContain('data-page=""')
    expect(html).toContain('data-rails=""')
    expect(html).toContain('data-breaks=""')
    expect(html).not.toContain("data-rail-guide")
    expect(html).not.toContain("data-rail-marks")

    // All 4 section tones, bare opt-out, data-bleed child, marks="none" override, and all 4 space tiers.
    for (const tone of ["default", "muted", "accent", "inverted"]) {
      expect(html, `tone ${tone}`).toContain(`data-section-tone="${tone}"`)
    }
    for (const space of ["none", "sm", "default", "lg"]) {
      expect(html, `space ${space}`).toContain(`data-section-space="${space}"`)
    }
    expect(html).toContain('data-bare=""')
    expect(html).toContain('data-bleed=""')
    expect(html).toContain('data-marks="none"')
    expect(html).toContain('data-footer-ruled=""')
  })

  it("renders Subsection 2 unified 5-finish marks, standalone <Marks>, zero-JS default sandbox, and opt-in <GridVertices /> comparison", () => {
    const html = renderToStaticMarkup(<SectionLayoutAtlas />)

    expect(html).toContain('data-testid="atlas-corner-marks"')
    expect(html).toContain('data-testid="atlas-corner-marks-stage"')
    expect(html).toContain('data-testid="atlas-corner-marks-grid-stage"')
    expect(html).toContain('data-testid="atlas-standalone-marks"')
    expect(html).toContain('data-testid="atlas-opt-in-vertices-specimen"')

    for (const finish of ["extend", "crosshair", "brackets", "crop", "dots"]) {
      expect(html, `mark ${finish}`).toContain(`data-marks="${finish}"`)
    }

    // Standalone <Marks finish="crosshair"> wraps a vendored component with zero JS.
    expect(html).toContain('data-marks-frame=""')
    const standaloneStart = html.indexOf('data-testid="atlas-standalone-marks"')
    const optInStart = html.indexOf(
      'data-testid="atlas-opt-in-vertices-specimen"'
    )
    expect(standaloneStart).toBeGreaterThan(-1)
    expect(optInStart).toBeGreaterThan(standaloneStart)
    const standaloneHtml = html.slice(standaloneStart, optInStart)
    expect(standaloneHtml).toContain('data-marks-frame=""')
    expect(standaloneHtml).toContain('data-marks="crosshair"')
    expect(standaloneHtml).not.toContain('data-mark-layer="vertices"')

    // Interactive complex multi-span sandbox defaults to 0-JS pure-CSS 4-corner marks (0 vertex layers).
    const gridStageStart = html.indexOf(
      'data-testid="atlas-corner-marks-grid-stage"'
    )
    expect(gridStageStart).toBeGreaterThan(-1)
    const gridStageHtml = html.slice(gridStageStart, standaloneStart)
    expect(gridStageHtml).toContain("--span:2")
    expect(gridStageHtml).toContain("--row-span:2")
    expect(gridStageHtml).toContain("--span:3")
    expect(gridStageHtml).not.toContain('data-mark-layer="vertices"')

    // Opt-in <GridVertices /> comparison specimen mounts the vertex overlay layer cleanly.
    const optInHtml = html.slice(optInStart, optInStart + 4000)
    expect(optInHtml).toContain('data-mark-layer="vertices"')

    // Pure-CSS explicit <GridMark col={x} row={y} /> specimen (0 JS).
    expect(html).toContain('data-testid="atlas-grid-mark-specimen"')
    expect(html).toContain('data-testid="atlas-grid-mark-crosshair-grid"')
    expect(html).toContain('data-testid="atlas-grid-mark-dots-grid"')
    expect(html).toContain('data-grid-mark=""')
    expect(html).toContain('data-grid-mark-finish="dots"')
    expect(html).toContain("--mark-col:2;--mark-row:2")
  })

  it("renders Subsection 3 subgrid-native <SectionBreak> interactive sandbox and 4-variant gallery", () => {
    const html = renderToStaticMarkup(<SectionLayoutAtlas />)

    expect(html).toContain('data-testid="atlas-section-breaks"')
    expect(html).toContain('data-testid="atlas-section-breaks-stage"')
    expect(html).toContain('data-testid="atlas-section-break-live"')
    expect(html).toContain('aria-label="Section break sandbox variant"')
    expect(html).toContain('aria-label="Section break sandbox size"')
    expect(html).toContain('aria-label="Section break sandbox page guide"')
    expect(html).toContain('aria-label="Section break sandbox corner marks"')

    // All 4 subgrid-native break variants rendered in gallery with zero JS.
    for (const variant of ["gap", "rails", "hatched", "dotted"]) {
      expect(html, `break variant ${variant}`).toContain(
        `data-section-break="${variant}"`
      )
    }
    expect(html).toContain('data-atlas-break="gap"')
    expect(html).toContain('data-atlas-break="rails"')
    expect(html).toContain('data-atlas-break="hatched"')
    expect(html).toContain('data-atlas-break="dotted-bleed"')
  })

  it("renders Subsection 4 <Grid> & <Cell> partitions: rules, edges, 5-cell orphan proof, columns={3} span clamping, min auto-fit, and independent nested <Grid>", () => {
    const html = renderToStaticMarkup(<SectionLayoutAtlas />)

    expect(html).toContain('data-testid="atlas-bento-grids"')
    expect(html).toContain('data-testid="atlas-grid-partition-sandbox"')
    expect(html).toContain('data-grid=""')
    expect(html).toContain('data-rules="rows cols"')
    expect(html).toContain('data-rules="rows"')
    expect(html).toContain('data-edges="all"')
    expect(html).toContain('data-edges="rounded"')
    expect(html).toContain('data-edges="flush"')
    expect(html).toContain('data-grid-frame="rounded"')
    expect(html).toContain('data-grid-frame="flush"')
    expect(html).toContain('data-grid-clip=""')
    expect(html).not.toContain('data-grid="seamless"')
    expect(html).not.toContain('data-grid-flush="true"')

    // 5-cell / 3-column orphan proof specimen.
    expect(html).toContain('data-testid="atlas-orphan-proof"')
    expect(html).toContain('data-atlas-orphan-cell="1"')
    expect(html).toContain("Cell 5 of 5")
    expect(html).toContain('data-cols=""')
    expect(html).toContain("--cols:3")

    // Responsive columns={3} + <Cell span={5}> safe clamping & min auto-fit.
    expect(html).toContain('data-testid="atlas-span-clamp"')
    expect(html).toContain("--span:5")
    expect(html).toContain('data-min=""')

    // Independent nested <Grid> inside <Cell padded={false}>.
    expect(html).toContain('data-testid="atlas-nested-guard"')
    expect(html).toContain('data-cell=""')
  })

  it("renders Subsection 5 transversal vendored packages/ui partitions for ItemGroup (1D & 2D), Table, and Accordion", () => {
    const html = renderToStaticMarkup(<SectionLayoutAtlas />)

    expect(html).toContain('data-testid="atlas-vendored-partitions"')
    expect(html).toContain('data-testid="atlas-item-group-1d"')
    expect(html).toContain('data-testid="atlas-item-group-2d"')
    expect(html).toContain('data-testid="atlas-table-partition"')
    expect(html).toContain('data-testid="atlas-accordion-partition"')
    expect(html).toContain('data-testid="atlas-accordion-flush"')
    expect(html).toContain('data-testid="atlas-accordion-sharp"')
    expect(html).toContain('data-testid="atlas-accordion-stock"')

    // Vendored ItemGroup preserves role="list" and opts into 1D & 2D partitions cleanly.
    expect(html).toMatch(
      /role="list"[^>]*data-slot="item-group"[^>]*data-rules="rows"/
    )
    expect(html).toMatch(
      /role="list"[^>]*data-slot="item-group"[^>]*data-rules="rows cols"[^>]*data-cols=""/
    )
    expect(html).toContain('role="listitem"')
    expect(html).toContain("--cols:2")

    // Vendored Table opts into data-rules="rows cols" data-edges="all".
    expect(html).toMatch(
      /data-slot="table"[^>]*data-rules="rows cols"[^>]*data-edges="all"/
    )

    // Vendored Accordion showcases flush (data-rules="rows"), sharp (data-edges="all"), and stock rounded.
    expect(html).toMatch(/data-slot="accordion"[^>]*data-rules="rows"/)
    expect(html).toMatch(
      /data-slot="accordion"[^>]*data-rules="rows"[^>]*data-edges="all"/
    )
  })

  it("renders Subsection 6 Scoped Token Cascade & updated Primitive Reference Table with zero legacy primitives", () => {
    const html = renderToStaticMarkup(<SectionLayoutAtlas />)

    expect(html).toContain('data-testid="atlas-reference-matrix"')
    expect(html).toContain("&lt;Page&gt;")
    expect(html).toContain("&lt;Section&gt;")
    expect(html).toContain("&lt;SectionBreak&gt;")
    expect(html).toContain("&lt;Grid&gt;")
    expect(html).toContain("&lt;Cell&gt;")
    expect(html).toContain("&lt;Marks&gt;")
    expect(html).toContain("&lt;GridMark&gt;")
    expect(html).toContain("&lt;GridVertices /&gt;")
    expect(html).toContain("ItemGroup / Table / Accordion")
    expect(html).toContain("data-rules")
    expect(html).toContain("data-edges")
    expect(html).toContain("data-cols")
    expect(html).toContain("--break-size")
    expect(html).toContain("--pattern-size")

    // Legacy removed primitives must not appear in reference matrix or DOM.
    expect(html).not.toContain("SectionRail")
    expect(html).not.toContain("SectionContainer")
    expect(html).not.toContain("SectionContent")
    expect(html).not.toContain("BentoGrid")
  })

  it("wires all 17 shadcn Select controls and both Switches with explicit Base UI items and null-safe handlers", () => {
    renderToStaticMarkup(<SectionLayoutAtlas />)

    const byLabel = (label: string) =>
      capturedSelects.find((select) => select.ariaLabel === label)

    const widthSelect = byLabel("Atlas scoped rule width")
    const styleSelect = byLabel("Atlas scoped rule style")
    const colorSelect = byLabel("Atlas scoped rule color")
    const markColorSelect = byLabel("Atlas scoped mark color")
    const scopedMarkSizeSelect = byLabel("Atlas scoped mark size")
    const marksGuideSelect = byLabel("Corner marks sandbox page guide")
    const marksFinishSelect = byLabel("Corner marks sandbox mark finish")
    const marksSizeSelect = byLabel("Corner marks sandbox mark size")
    const breakVariantSelect = byLabel("Section break sandbox variant")
    const breakSizeSelect = byLabel("Section break sandbox size")
    const breakGuideSelect = byLabel("Section break sandbox page guide")
    const breakMarksSelect = byLabel("Section break sandbox corner marks")
    const gridRulesSelect = byLabel("Atlas grid sandbox rules")
    const gridEdgesSelect = byLabel("Atlas grid sandbox edges")
    const itemEdgesSelect = byLabel("Atlas ItemGroup outer edges")
    const tableRulesSelect = byLabel("Atlas table partition rules")
    const tableEdgesSelect = byLabel("Atlas table outer edges")

    expect(capturedSelects).toHaveLength(17)

    expect(widthSelect?.value).toBe("theme")
    expect(widthSelect?.items?.map((item) => item.label)).toEqual([
      "Follow Theme",
      "0px",
      "0.5px",
      "1px",
      "2px",
    ])
    widthSelect?.onValueChange?.("2px")
    widthSelect?.onValueChange?.("0px")
    widthSelect?.onValueChange?.("0.5px")
    widthSelect?.onValueChange?.("1px")
    widthSelect?.onValueChange?.("theme")
    widthSelect?.onValueChange?.(null)
    widthSelect?.onValueChange?.("invalid")

    expect(styleSelect?.value).toBe("solid")
    expect(styleSelect?.items?.map((item) => item.label)).toEqual([
      "Solid",
      "Dashed",
      "Dotted",
    ])
    styleSelect?.onValueChange?.("dashed")
    styleSelect?.onValueChange?.("dotted")
    styleSelect?.onValueChange?.("solid")
    styleSelect?.onValueChange?.(null)
    styleSelect?.onValueChange?.("invalid")

    expect(colorSelect?.value).toBe("default")
    expect(colorSelect?.items?.map((item) => item.label)).toEqual([
      "Default (--border)",
      "Subtle (--border-subtle)",
      "Accent tint",
    ])
    colorSelect?.onValueChange?.("subtle")
    colorSelect?.onValueChange?.("primary")
    colorSelect?.onValueChange?.("default")
    colorSelect?.onValueChange?.(null)

    expect(markColorSelect?.value).toBe("cascade")
    markColorSelect?.onValueChange?.("border")
    markColorSelect?.onValueChange?.("strong")
    markColorSelect?.onValueChange?.("primary")
    markColorSelect?.onValueChange?.("cascade")
    markColorSelect?.onValueChange?.(null)

    expect(scopedMarkSizeSelect?.value).toBe("10px")
    scopedMarkSizeSelect?.onValueChange?.("8px")
    scopedMarkSizeSelect?.onValueChange?.("14px")
    scopedMarkSizeSelect?.onValueChange?.(null)

    expect(marksGuideSelect?.value).toBe("grid")
    marksGuideSelect?.onValueChange?.("none")
    marksGuideSelect?.onValueChange?.("ruled")
    marksGuideSelect?.onValueChange?.("rails")
    marksGuideSelect?.onValueChange?.(null)

    expect(marksFinishSelect?.value).toBe("brackets")
    expect(marksFinishSelect?.items?.map((item) => item.label)).toEqual([
      "None",
      "Extend",
      "Crosshair",
      "Brackets",
      "Crop",
      "Dots",
    ])
    marksFinishSelect?.onValueChange?.("extend")
    marksFinishSelect?.onValueChange?.("crop")
    marksFinishSelect?.onValueChange?.("dots")
    marksFinishSelect?.onValueChange?.(null)

    expect(marksSizeSelect?.value).toBe("10px")
    marksSizeSelect?.onValueChange?.("8px")
    marksSizeSelect?.onValueChange?.("14px")
    marksSizeSelect?.onValueChange?.(null)

    expect(breakVariantSelect?.value).toBe("hatched")
    expect(breakVariantSelect?.items?.map((item) => item.label)).toEqual([
      "Gap (open)",
      "Rails",
      "Hatched",
      "Dotted",
    ])
    breakVariantSelect?.onValueChange?.("gap")
    breakVariantSelect?.onValueChange?.("rails")
    breakVariantSelect?.onValueChange?.("dotted")
    breakVariantSelect?.onValueChange?.("hatched")
    breakVariantSelect?.onValueChange?.(null)

    expect(breakSizeSelect?.value).toBe("default")
    breakSizeSelect?.onValueChange?.("sm")
    breakSizeSelect?.onValueChange?.("lg")
    breakSizeSelect?.onValueChange?.("default")
    breakSizeSelect?.onValueChange?.(null)

    expect(breakGuideSelect?.value).toBe("grid")
    breakGuideSelect?.onValueChange?.("none")
    breakGuideSelect?.onValueChange?.("ruled")
    breakGuideSelect?.onValueChange?.("rails")
    breakGuideSelect?.onValueChange?.(null)

    expect(breakMarksSelect?.value).toBe("extend")
    breakMarksSelect?.onValueChange?.("crosshair")
    breakMarksSelect?.onValueChange?.("none")
    breakMarksSelect?.onValueChange?.(null)

    expect(gridRulesSelect?.value).toBe("rows cols")
    gridRulesSelect?.onValueChange?.("rows")
    gridRulesSelect?.onValueChange?.("cols")
    gridRulesSelect?.onValueChange?.("none")
    gridRulesSelect?.onValueChange?.(null)

    expect(gridEdgesSelect?.value).toBe("all")
    gridEdgesSelect?.onValueChange?.("rounded")
    gridEdgesSelect?.onValueChange?.("flush")
    gridEdgesSelect?.onValueChange?.("none")
    gridEdgesSelect?.onValueChange?.(null)

    expect(itemEdgesSelect?.value).toBe("all")
    itemEdgesSelect?.onValueChange?.("rounded")
    itemEdgesSelect?.onValueChange?.("none")
    itemEdgesSelect?.onValueChange?.(null)

    expect(tableRulesSelect?.value).toBe("rows cols")
    tableRulesSelect?.onValueChange?.("rows")
    tableRulesSelect?.onValueChange?.("cols")
    tableRulesSelect?.onValueChange?.("none")
    tableRulesSelect?.onValueChange?.(null)

    expect(tableEdgesSelect?.value).toBe("all")
    tableEdgesSelect?.onValueChange?.("rounded")
    tableEdgesSelect?.onValueChange?.("flush")
    tableEdgesSelect?.onValueChange?.("none")
    tableEdgesSelect?.onValueChange?.(null)

    const exactVerticesSwitch = capturedSwitches.find(
      (sw) => sw.id === "atlas-marks-exact-vertices"
    )
    expect(exactVerticesSwitch?.checked).toBe(false)
    exactVerticesSwitch?.onCheckedChange?.(true)
    exactVerticesSwitch?.onCheckedChange?.(false)

    const breakBleedSwitch = capturedSwitches.find(
      (sw) => sw.id === "atlas-section-break-bleed"
    )
    expect(breakBleedSwitch?.checked).toBe(false)
    breakBleedSwitch?.onCheckedChange?.(true)
    breakBleedSwitch?.onCheckedChange?.(false)
  })
})
