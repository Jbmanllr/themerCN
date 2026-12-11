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
  readonly disabled?: boolean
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
        disabled:
          typeof props.disabled === "boolean" ? props.disabled : undefined,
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
  it("renders the Layout Atlas Section + Container landmark with 0-JS defaults and zero retired Page/SectionBreak/flush attributes", () => {
    const html = renderToStaticMarkup(<SectionLayoutAtlas />)

    expect(html).toContain('id="sec-layout-atlas"')
    expect(html).toContain('aria-labelledby="sec-layout-atlas-heading"')
    expect(html).toContain('data-section=""')
    expect(html).toContain('data-section-tone="default"')
    expect(html).toContain('data-section-space="default"')
    expect(html).toContain('data-container=""')
    expect(html).toContain('data-container-width="default"')
    expect(html).toContain("3 Primitives · 0-JS Default")
    expect(html).toContain("--rule-*")

    // Uses compact shadcn Select controls (no ToggleGroups).
    expect(html).toContain('data-slot="select-trigger"')
    expect(html).toContain('aria-label="Atlas grid rules"')
    expect(html).toContain('aria-label="Atlas grid edges"')
    expect(html).toContain('aria-label="Atlas corner marks"')
    expect(html).toContain('aria-label="Atlas rule style"')
    expect(html).not.toContain('data-slot="toggle-group"')

    // Retired Page/SectionBreak/bleed/bare/flush attributes must not appear.
    expect(html).not.toContain("data-page=")
    expect(html).not.toContain("data-section-break=")
    expect(html).not.toContain("data-bleed=")
    expect(html).not.toContain("data-bare=")
    expect(html).not.toContain('data-edges="flush"')
    expect(html).not.toContain("data-rail-guide")
    expect(html).not.toContain("data-rail-marks")
    expect(html.toLowerCase()).not.toContain("hairline")
  })

  it("renders stacked Grids, spanning Cell, hatched & dotted filler Cells, and pure-CSS GridMark pins with 0-JS default", () => {
    const html = renderToStaticMarkup(<SectionLayoutAtlas />)

    const stackedStart = html.indexOf('data-testid="atlas-stacked-grids"')
    const standaloneStart = html.indexOf('data-testid="atlas-standalone-marks"')
    expect(stackedStart).toBeGreaterThan(-1)
    expect(standaloneStart).toBeGreaterThan(stackedStart)

    const stackedHtml = html.slice(stackedStart, standaloneStart)
    expect(stackedHtml.match(/data-grid=""/g)).toHaveLength(3)
    expect(stackedHtml).toContain('data-rules="rows cols"')
    expect(stackedHtml).toContain('data-edges="all"')
    expect(stackedHtml).toContain('data-marks="crosshair"')
    expect(stackedHtml).toContain("--_cols:1")
    expect(stackedHtml).toContain("--_cols:3")
    expect(stackedHtml).toContain("--span:2")

    // Pure-CSS explicit <GridMark> pins at (2, 2) and (3, 2) with dot override.
    expect(stackedHtml).toContain('data-grid-mark=""')
    expect(stackedHtml).toContain("--mark-col:2;--mark-row:2")
    expect(stackedHtml).toContain("--mark-col:3;--mark-row:2")
    expect(stackedHtml).toContain('data-grid-mark-finish="dots"')

    // Hatched & dotted unpadded filler cells replace <SectionBreak>.
    expect(stackedHtml).toContain('data-pattern="dotted"')
    expect(stackedHtml).toContain('data-pattern="hatched"')

    // Opt-in <GridVertices /> stays unmounted until toggled on.
    expect(stackedHtml).not.toContain('data-mark-layer="vertices"')
  })

  it("renders standalone <Marks> specimens wrapping untouched Cards with 0 JS", () => {
    const html = renderToStaticMarkup(<SectionLayoutAtlas />)

    const standaloneStart = html.indexOf('data-testid="atlas-standalone-marks"')
    const vendoredStart = html.indexOf(
      'data-testid="atlas-vendored-partitions"'
    )
    expect(standaloneStart).toBeGreaterThan(-1)
    expect(vendoredStart).toBeGreaterThan(standaloneStart)

    const standaloneHtml = html.slice(standaloneStart, vendoredStart)
    expect(standaloneHtml.match(/data-marks-frame=""/g)).toHaveLength(2)
    expect(standaloneHtml).toContain('data-marks="crosshair"')
    expect(standaloneHtml).toContain('data-marks="brackets"')
    expect(standaloneHtml).toContain('data-slot="card"')
    expect(standaloneHtml).not.toContain('data-mark-layer="vertices"')
  })

  it("renders transversal vendored packages/ui partitions for ItemGroup, Table, and Accordion", () => {
    const html = renderToStaticMarkup(<SectionLayoutAtlas />)

    expect(html).toContain('data-testid="atlas-vendored-partitions"')
    expect(html).toContain('data-testid="atlas-item-group-1d"')
    expect(html).toContain('data-testid="atlas-table-partition"')
    expect(html).toContain('data-testid="atlas-accordion-partition"')

    // Vendored ItemGroup preserves role="list" and opts into 1D rows + rounded edges.
    expect(html).toMatch(
      /role="list"[^>]*data-slot="item-group"[^>]*data-rules="rows"[^>]*data-edges="rounded"/
    )
    expect(html).toContain('data-slot="item"')

    // Vendored Table opts into data-rules="rows cols" data-edges="rounded" and reports live tokens.
    expect(html).toMatch(
      /data-slot="table"[^>]*data-rules="rows cols"[^>]*data-edges="rounded"/
    )
    expect(html).toContain("--rule-style")
    expect(html).toContain("--rule-width")

    // Vendored Accordion opts into data-rules="rows" data-edges="rounded".
    expect(html).toMatch(
      /data-slot="accordion"[^>]*data-rules="rows"[^>]*data-edges="rounded"/
    )
  })

  it("wires all 4 shadcn Select controls and the Exact vertices Switch with explicit Base UI items and null-safe handlers", () => {
    renderToStaticMarkup(<SectionLayoutAtlas />)

    const byLabel = (label: string) =>
      capturedSelects.find((select) => select.ariaLabel === label)

    const rulesSelect = byLabel("Atlas grid rules")
    const edgesSelect = byLabel("Atlas grid edges")
    const marksSelect = byLabel("Atlas corner marks")
    const styleSelect = byLabel("Atlas rule style")

    expect(capturedSelects).toHaveLength(4)

    expect(rulesSelect?.value).toBe("rows cols")
    expect(rulesSelect?.items?.map((item) => item.label)).toEqual([
      "Grid (rows + cols)",
      "Rows only",
      "Cols only",
      "Gapped",
    ])
    rulesSelect?.onValueChange?.("rows")
    rulesSelect?.onValueChange?.("cols")
    rulesSelect?.onValueChange?.("none")
    rulesSelect?.onValueChange?.(null)
    rulesSelect?.onValueChange?.("invalid")

    expect(edgesSelect?.value).toBe("all")
    expect(edgesSelect?.items?.map((item) => item.label)).toEqual([
      "All edges",
      "Rounded",
      "Inner only",
    ])
    edgesSelect?.onValueChange?.("rounded")
    edgesSelect?.onValueChange?.("none")
    edgesSelect?.onValueChange?.("all")
    edgesSelect?.onValueChange?.(null)
    edgesSelect?.onValueChange?.("flush")

    expect(marksSelect?.value).toBe("crosshair")
    expect(marksSelect?.items?.map((item) => item.label)).toEqual([
      "None",
      "Extend",
      "Crosshair",
      "Brackets",
      "Crop",
      "Dots",
    ])
    marksSelect?.onValueChange?.("brackets")
    marksSelect?.onValueChange?.("dots")
    marksSelect?.onValueChange?.("none")
    marksSelect?.onValueChange?.(null)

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

    expect(capturedSwitches).toHaveLength(1)
    const verticesSwitch = capturedSwitches[0]
    expect(verticesSwitch?.checked).toBe(false)
    expect(verticesSwitch?.disabled).toBe(false)
    verticesSwitch?.onCheckedChange?.(true)
    verticesSwitch?.onCheckedChange?.(false)
  })
})
