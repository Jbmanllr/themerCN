import * as React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

interface CapturedSelect {
  readonly ariaLabel?: string
  readonly value?: string
  readonly items?: readonly { readonly value: string; readonly label: string }[]
  readonly onValueChange?: (value: string | null) => void
}

const capturedSelects: CapturedSelect[] = []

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

import { SectionLayoutAtlas } from "@/components/playground/section-layout-atlas"

afterEach(() => {
  capturedSelects.length = 0
})

describe("SectionLayoutAtlas SSR contracts", () => {
  it("renders the Layout Atlas landmark with Select cascade controls and all 4 SectionRail guide modes", () => {
    const html = renderToStaticMarkup(<SectionLayoutAtlas />)

    expect(html).toContain('id="sec-layout-atlas"')
    expect(html).toContain('data-testid="atlas-token-cascade-bar"')
    expect(html).toContain('data-testid="atlas-specimens"')
    expect(html).toContain('data-testid="atlas-section-guides"')
    expect(html).toContain('data-testid="atlas-section-tones-layouts"')

    // Uses compact shadcn Select controls (no ToggleGroups).
    expect(html).toContain('data-slot="select-trigger"')
    expect(html).toContain('aria-label="Atlas scoped border width"')
    expect(html).toContain('aria-label="Atlas scoped border color"')
    expect(html).toContain('aria-label="Atlas scoped mark color"')
    expect(html).not.toContain('data-slot="toggle-group"')

    // Exposes live token cascade readout names without legacy jargon.
    expect(html).toContain("--border-width")
    expect(html).toContain("--border-subtle")
    expect(html).toContain("--section-border-width")
    expect(html).toContain("--grid-border-width")
    expect(html).toContain("--mark-color")
    expect(html).toContain("--section-break-size")
    expect(html.toLowerCase()).not.toContain("hairline")

    // All 4 orthogonal 2x2 SectionRail guide modes + 5 corner finishes rendered with real primitives.
    expect(html).toContain('data-atlas-guide="none"')
    expect(html).toContain('data-atlas-guide="ruled"')
    expect(html).toContain('data-atlas-guide="rails"')
    expect(html).toContain('data-atlas-guide="grid"')
    expect(html).toContain('data-rail-guide="ruled"')
    expect(html).toContain('data-rail-guide="rails"')
    expect(html).toContain('data-rail-guide="grid"')
    expect(html).not.toContain('data-rail-guide="crosshairs"')
    expect(html).toContain('data-testid="atlas-corner-marks"')
    for (const mark of ["extend", "crosshair", "brackets", "crop", "dots"]) {
      expect(html, `mark ${mark}`).toContain(`data-rail-marks="${mark}"`)
    }
    expect(html).toContain('data-section-marks="none"')

    // All 4 section tones + bleed layout specimen.
    for (const tone of ["default", "muted", "accent", "inverted"]) {
      expect(html, `tone ${tone}`).toContain(`data-section-tone="${tone}"`)
    }
    expect(html).toContain('data-section-layout="bleed"')
  })

  it("renders the interactive Section Breaks sandbox and all 3 SectionBreak variants side by side", () => {
    const html = renderToStaticMarkup(<SectionLayoutAtlas />)

    expect(html).toContain('data-testid="atlas-section-breaks"')
    expect(html).toContain('aria-label="Section break variant"')
    expect(html).toContain('aria-label="Section break size"')
    expect(html).toContain('aria-label="Section break rail guide"')

    expect(html).toContain('data-frame-part="section-break"')
    for (const variant of ["gap", "rails", "hatched"]) {
      expect(html, `break variant ${variant}`).toContain(
        `data-section-break="${variant}"`
      )
    }
    expect(html).toContain("--section-break-size")
    expect(html).toContain('data-testid="atlas-section-breaks-stage"')
    expect(html).toContain('data-testid="atlas-section-break-custom-tokens"')
    expect(html).toContain("[--section-break-pattern-size:14px]")
    expect(html).toContain("[--section-break-pattern-angle:45deg]")
    expect(html).toContain("&lt;SectionBreak")
  })

  it("wires all 13 shadcn Select controls with explicit Base UI items and null-safe value handlers", () => {
    renderToStaticMarkup(<SectionLayoutAtlas />)

    const byLabel = (label: string) =>
      capturedSelects.find((select) => select.ariaLabel === label)

    const widthSelect = byLabel("Atlas scoped border width")
    const colorSelect = byLabel("Atlas scoped border color")
    const markColorSelect = byLabel("Atlas scoped mark color")
    const marksGuideSelect = byLabel("Corner marks sandbox rail guide")
    const marksFinishSelect = byLabel("Corner marks sandbox corner finish")
    const marksScopeSelect = byLabel("Corner marks sandbox grid vertices")
    const marksSizeSelect = byLabel("Corner marks sandbox mark size")
    const variantSelect = byLabel("Section break variant")
    const sizeSelect = byLabel("Section break size")
    const guideSelect = byLabel("Section break rail guide")
    const breakMarksSelect = byLabel("Section break corner marks")
    const bentoMarksSelect = byLabel("Atlas BentoGrid corner finish")
    const bentoMarkScopeSelect = byLabel("Atlas BentoGrid grid vertices")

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

    expect(marksGuideSelect?.value).toBe("grid")
    marksGuideSelect?.onValueChange?.("none")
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

    expect(marksScopeSelect?.value).toBe("all")
    marksScopeSelect?.onValueChange?.("corners")
    marksScopeSelect?.onValueChange?.("all")
    marksScopeSelect?.onValueChange?.(null)

    expect(marksSizeSelect?.value).toBe("10px")
    marksSizeSelect?.onValueChange?.("8px")
    marksSizeSelect?.onValueChange?.("14px")
    marksSizeSelect?.onValueChange?.(null)

    expect(variantSelect?.value).toBe("hatched")
    expect(variantSelect?.items?.map((item) => item.label)).toEqual([
      "Gap",
      "Rails",
      "Hatched",
    ])
    variantSelect?.onValueChange?.("gap")
    variantSelect?.onValueChange?.("rails")
    variantSelect?.onValueChange?.("hatched")
    variantSelect?.onValueChange?.(null)

    expect(sizeSelect?.value).toBe("default")
    expect(sizeSelect?.items?.map((item) => item.label)).toEqual([
      "Small (1.5rem)",
      "Default (3rem)",
      "Large (5rem)",
    ])
    sizeSelect?.onValueChange?.("sm")
    sizeSelect?.onValueChange?.("lg")
    sizeSelect?.onValueChange?.("default")
    sizeSelect?.onValueChange?.(null)

    expect(guideSelect?.value).toBe("grid")
    expect(guideSelect?.items?.map((item) => item.label)).toEqual([
      "Open",
      "Ruled",
      "Rails",
      "Grid",
    ])
    guideSelect?.onValueChange?.("none")
    guideSelect?.onValueChange?.("ruled")
    guideSelect?.onValueChange?.("rails")
    guideSelect?.onValueChange?.("grid")
    guideSelect?.onValueChange?.(null)

    expect(breakMarksSelect?.value).toBe("extend")
    breakMarksSelect?.onValueChange?.("crosshair")
    breakMarksSelect?.onValueChange?.("none")
    breakMarksSelect?.onValueChange?.(null)

    expect(bentoMarksSelect?.value).toBe("brackets")
    bentoMarksSelect?.onValueChange?.("extend")
    bentoMarksSelect?.onValueChange?.("dots")
    bentoMarksSelect?.onValueChange?.(null)

    expect(bentoMarkScopeSelect?.value).toBe("all")
    bentoMarkScopeSelect?.onValueChange?.("corners")
    bentoMarkScopeSelect?.onValueChange?.("all")
    bentoMarkScopeSelect?.onValueChange?.(null)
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

  it("renders all BentoGrid arrangements including rounded frame wrapper, marks, flush, 5-cell orphan proof, nested guard, and reference matrix", () => {
    const html = renderToStaticMarkup(<SectionLayoutAtlas />)

    expect(html).toContain('data-testid="atlas-bento-grids"')
    expect(html).toContain('data-grid="gapped"')
    expect(html).toContain('data-grid="seamless"')
    expect(html).toContain('data-grid-frame="rounded"')
    expect(html).not.toContain('data-grid-framed="true"')
    expect(html).toContain('data-grid-marks="brackets"')
    expect(html).toContain('data-grid-flush="true"')

    // 5-cell / 3-column orphan-cell proof specimen.
    expect(html).toContain('data-testid="atlas-orphan-proof"')
    expect(html).toContain('data-atlas-orphan-cell="1"')
    expect(html).toContain("Cell 5 of 5")

    // Nested seamless grid auto-degradation proof specimen.
    expect(html).toContain('data-testid="atlas-nested-guard"')

    // Quick reference ownership matrix (including SectionBreak).
    expect(html).toContain('data-testid="atlas-reference-matrix"')
    expect(html).toContain("&lt;SectionBreak /&gt;")
  })
})
