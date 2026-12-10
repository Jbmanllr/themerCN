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

import { FramingComposer } from "@/components/playground/framing-composer"
import { SectionFraming } from "@/components/playground/section-framing"
import { frameProps } from "@/components/primitives/frame-props"
import {
  CONTAINER_FRAMINGS,
  filterPlaygroundCatalog,
} from "@/lib/design-system"

afterEach(() => {
  capturedSelects.length = 0
  capturedSwitches.length = 0
})

describe("SectionFraming & FramingComposer SSR contracts", () => {
  it("renders 5 Partition Architecture <Section> bands with <Grid>, <Cell>, 0-JS default marks, exact 6 unique ComponentSlot slugs, all 8 framing demos, composer, optics lab, and Well", () => {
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
    expect(html.match(/<section[^>]*data-section=""/g)).toHaveLength(5)
    expect(html).not.toContain('data-frame="section"')
    expect(html).not.toContain('data-frame-part="section-container"')
    expect(html).not.toContain('data-frame-part="section-content"')
    expect(html).not.toContain('data-grid="seamless"')
    expect(html).not.toContain("data-grid-flush")
    expect(html).not.toContain("data-grid-marks")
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
    expect(html).toContain('aria-label="This section marks override"')
    expect(html).toContain('aria-label="Grid partition rules"')
    expect(html).toContain('aria-label="Grid outer edges"')
    expect(html).toContain('aria-label="Grid corner marks"')
    expect(html).toContain('aria-label="Grid cell spacing"')
    expect(html).toContain('aria-label="Grid columns"')
    expect(html).toContain('aria-label="Padded section marks override"')
    expect(html).toContain('aria-label="Padded grid partition rules"')
    expect(html).toContain('aria-label="Padded grid outer edges"')
    expect(html).toContain('aria-label="Padded grid corner marks"')

    // Flush showcase grid uses <Grid rules="rows cols" edges="flush"> with clip frame and 0-JS default.
    expect(html).toContain('data-grid-frame="flush"')
    expect(html).toContain('data-grid-clip=""')
    expect(html).toContain('data-rules="rows cols"')
    expect(html).toContain('data-edges="flush"')
    // Framed showcase grid uses <Grid rules="rows cols" edges="all" marks="crosshair"> with 0-JS 4-corner marks.
    expect(html).toContain('data-grid-frame="all"')
    expect(html).toContain('data-marks="crosshair"')
    expect(html).toContain('data-edges="all"')
    // Both default grids mount zero client <GridVertices /> overlay layers until opted in.
    expect(html).not.toContain('data-mark-layer="vertices"')
    expect(html).toContain('data-cell=""')
    expect(html).toContain('data-cell-padded=""')
    expect(html).toContain('data-depth="sunken"')

    // Partitioned <Grid> must never inject gapped gap-6 utility.
    const partitionedGridTag = html.match(
      /<div[^>]*data-grid=""[^>]*data-rules="rows cols"[^>]*>/
    )
    expect(partitionedGridTag).not.toBeNull()
    expect(partitionedGridTag?.[0]).not.toContain("gap-6")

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

  it("wires all Partition Grid controls (rules, edges, marks, gap, cols, section marks, bare, and opt-in GridVertices switches) with null-safe handlers", () => {
    renderToStaticMarkup(
      <SectionFraming filter={filterPlaygroundCatalog("")} />
    )

    const byLabel = (label: string) =>
      capturedSelects.find((select) => select.ariaLabel === label)
    const switchById = (id: string) =>
      capturedSwitches.find((sw) => sw.id === id)

    const rulesSelect = byLabel("Grid partition rules")
    const edgesSelect = byLabel("Grid outer edges")
    const marksSelect = byLabel("Grid corner marks")
    const gapSelect = byLabel("Grid cell spacing")
    const colsSelect = byLabel("Grid columns")
    const sectionMarksSelect = byLabel("This section marks override")

    expect(rulesSelect?.value).toBe("rows cols")
    expect(rulesSelect?.items?.map((item) => item.value)).toEqual([
      "rows cols",
      "rows",
      "cols",
      "none",
    ])
    rulesSelect?.onValueChange?.("rows")
    rulesSelect?.onValueChange?.("none")
    rulesSelect?.onValueChange?.(null)

    expect(edgesSelect?.value).toBe("flush")
    expect(edgesSelect?.items?.map((item) => item.value)).toEqual([
      "flush",
      "all",
      "rounded",
      "none",
    ])
    edgesSelect?.onValueChange?.("all")
    edgesSelect?.onValueChange?.("rounded")
    edgesSelect?.onValueChange?.(null)

    expect(marksSelect?.value).toBe("none")
    marksSelect?.onValueChange?.("brackets")
    marksSelect?.onValueChange?.(null)

    expect(gapSelect?.value).toBe("relaxed")
    gapSelect?.onValueChange?.("wide")
    gapSelect?.onValueChange?.(null)

    expect(colsSelect?.value).toBe("auto")
    colsSelect?.onValueChange?.("3")
    colsSelect?.onValueChange?.(null)

    expect(sectionMarksSelect?.value).toBe("extend")
    sectionMarksSelect?.onValueChange?.("dots")
    sectionMarksSelect?.onValueChange?.(null)

    const paddedRulesSelect = byLabel("Padded grid partition rules")
    const paddedEdgesSelect = byLabel("Padded grid outer edges")
    const paddedMarksSelect = byLabel("Padded grid corner marks")
    const paddedSectionMarksSelect = byLabel("Padded section marks override")

    expect(paddedRulesSelect?.value).toBe("rows cols")
    paddedRulesSelect?.onValueChange?.("cols")
    paddedRulesSelect?.onValueChange?.(null)

    expect(paddedEdgesSelect?.value).toBe("all")
    paddedEdgesSelect?.onValueChange?.("rounded")
    paddedEdgesSelect?.onValueChange?.(null)

    expect(paddedMarksSelect?.value).toBe("crosshair")
    paddedMarksSelect?.onValueChange?.("crop")
    paddedMarksSelect?.onValueChange?.(null)

    expect(paddedSectionMarksSelect?.value).toBe("none")
    paddedSectionMarksSelect?.onValueChange?.("brackets")
    paddedSectionMarksSelect?.onValueChange?.(null)

    const exactVerticesSwitch = switchById("bento-exact-vertices")
    const bareSwitch = switchById("bento-section-bare")
    const anatomySwitch = switchById("bento-anatomy-tags")
    const paddedExactVerticesSwitch = switchById("bento-padded-exact-vertices")

    expect(exactVerticesSwitch?.checked).toBe(false)
    exactVerticesSwitch?.onCheckedChange?.(true)
    exactVerticesSwitch?.onCheckedChange?.(false)

    expect(bareSwitch?.checked).toBe(false)
    bareSwitch?.onCheckedChange?.(true)

    expect(anatomySwitch?.checked).toBe(false)
    anatomySwitch?.onCheckedChange?.(true)

    expect(paddedExactVerticesSwitch?.checked).toBe(false)
    paddedExactVerticesSwitch?.onCheckedChange?.(true)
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
