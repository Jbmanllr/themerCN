import { existsSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import type { CSSProperties } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemFooter,
  ItemHeader,
  ItemMedia,
  ItemTitle,
} from "@workspace/ui/components/item"
import { SidebarProvider } from "@workspace/ui/components/sidebar"
import {
  AppSidebar,
  getAppShellSnapshot,
  resolveAppSidebarVariant,
  stripMobileFramingProps,
  subscribeAppShell,
} from "./app-sidebar"
import { CardSurface } from "./card-surface"
import {
  ENVELOPE_COMPATIBLE_CAPS,
  FRAME_CAPS,
  FRAME_ENVELOPES,
  FRAMING_PRESET_RECIPES,
  coerceFrameComposition,
  frameProps,
} from "./frame-props"
import { Cell, Grid, GridMark } from "./grid"
import {
  GridVertices,
  computeGridVertices,
  observeGridVertices,
} from "./grid-vertices"
import { ItemBody } from "./item-body"
import { Marks } from "./marks"
import {
  Panel,
  PanelAction,
  PanelBody,
  PanelDescription,
  PanelFooter,
  PanelHeader,
  PanelSurface,
  PanelTitle,
} from "./panel"
import {
  Container,
  Section,
  SectionAction,
  SectionDescription,
  SectionEyebrow,
  SectionFooter,
  SectionHeader,
  SectionTitle,
} from "./section"
import { Well } from "./well"

describe("frameProps Local Primitive helper", () => {
  it("defines 5 envelopes, 7 caps (never floating), and exactly 50 legal compositions", () => {
    expect(FRAME_ENVELOPES).toEqual([
      "unified",
      "nested",
      "split",
      "immersive",
      "open",
    ])
    expect(FRAME_CAPS).toEqual([
      "integrated",
      "nested",
      "segmented",
      "outboard",
      "detached",
      "sleeve",
      "immersive",
    ])
    expect(FRAME_CAPS).not.toContain("floating")

    let totalLegal = 0
    for (const envelope of FRAME_ENVELOPES) {
      const caps = ENVELOPE_COMPATIBLE_CAPS[envelope]
      totalLegal += caps.length * caps.length
    }
    expect(totalLegal).toBe(50)
  })

  it("emits complete canonical 3-token tuples for all 8 named recipes", () => {
    expect(frameProps("unified")).toEqual({
      "data-ui-framing": "e-unified h-integrated f-integrated",
    })
    expect(frameProps("nested")).toEqual({
      "data-ui-framing": "e-nested h-nested f-nested",
    })
    expect(frameProps("segmented")).toEqual({
      "data-ui-framing": "e-split h-segmented f-segmented",
    })
    expect(frameProps("outboard")).toEqual({
      "data-ui-framing": "e-split h-outboard f-outboard",
    })
    expect(frameProps("detached")).toEqual({
      "data-ui-framing": "e-split h-integrated f-detached",
    })
    expect(frameProps("open")).toEqual({
      "data-ui-framing": "e-open h-integrated f-integrated",
    })
    expect(frameProps("sleeve")).toEqual({
      "data-ui-framing": "e-split h-integrated f-sleeve",
    })
    expect(frameProps("immersive")).toEqual({
      "data-ui-framing": "e-immersive h-immersive f-immersive",
    })
    expect(Object.keys(FRAMING_PRESET_RECIPES)).toHaveLength(8)
  })

  it("defaults omitted sibling cap to integrated when one cap is explicit, and to envelope default when both are omitted", () => {
    expect(frameProps({ envelope: "nested" })).toEqual({
      "data-ui-framing": "e-nested h-nested f-nested",
    })
    expect(frameProps({ envelope: "nested", footer: "nested" })).toEqual({
      "data-ui-framing": "e-nested h-integrated f-nested",
    })
    expect(frameProps({ envelope: "split", header: "sleeve" })).toEqual({
      "data-ui-framing": "e-split h-sleeve f-integrated",
    })
    expect(frameProps({ envelope: "open", footer: "outboard" })).toEqual({
      "data-ui-framing": "e-open h-integrated f-outboard",
    })
  })

  it("resolves base overrides and coerces illegal cross-envelope cap combinations cleanly", () => {
    expect(
      frameProps({ base: "nested", header: "integrated", footer: "nested" })
    ).toEqual({
      "data-ui-framing": "e-nested h-integrated f-nested",
    })
    // Switching from nested to split coerces incompatible "nested" caps to split's default ("segmented").
    expect(frameProps({ base: "nested", envelope: "split" })).toEqual({
      "data-ui-framing": "e-split h-segmented f-segmented",
    })
    // Incompatible cap on unified coerces cleanly to integrated.
    expect(frameProps({ base: "unified", header: "detached" })).toEqual({
      "data-ui-framing": "e-unified h-integrated f-integrated",
    })
    // Unknown runtime strings coerce safely without throwing (P26.5).
    expect(
      coerceFrameComposition({
        envelope: "bogus",
        header: "floating",
        footer: "sleeve",
      })
    ).toEqual({
      envelope: "unified",
      header: "integrated",
      footer: "integrated",
    })
    expect(frameProps("bogus" as never)).toEqual({
      "data-ui-framing": "e-unified h-integrated f-integrated",
    })
    expect(frameProps({ base: "bogus" as never })).toEqual({
      "data-ui-framing": "e-unified h-integrated f-integrated",
    })
  })
})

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

  it("renders plain Grid with zero wrapper, zero client directive, consistent style['--cols'] precedence, and emits data-min/--cell-min only when specified", () => {
    const plain = renderToStaticMarkup(
      <Grid className="grid-cols-2">
        <div>Cell</div>
      </Grid>
    )

    expect(plain).toContain('data-grid=""')
    expect(plain).toContain("grid grid-cols-2")
    expect(plain).not.toContain("data-cols")
    expect(plain).not.toContain("data-min")
    expect(plain).not.toContain("data-rules")
    expect(plain).not.toContain("data-edges")
    expect(plain).not.toContain("data-grid-frame")
    expect(plain).not.toContain("data-grid-clip")
    expect(plain).not.toContain("data-marks")
    expect(plain).not.toContain("data-mark-layer")
    expect(plain).not.toContain("style=")

    const fixedCols = renderToStaticMarkup(
      <Grid columns={3} style={{ "--rule-width": "2px" } as CSSProperties}>
        <div>Cell</div>
      </Grid>
    )
    expect(fixedCols).toContain('data-grid=""')
    expect(fixedCols).not.toContain("data-cols")
    expect(fixedCols).not.toContain("data-min")
    expect(fixedCols).not.toContain("data-grid-frame")
    expect(fixedCols).toContain("--rule-width:2px")
    expect(fixedCols).toContain("--_cols:3")

    // Consumer style["--cols"] overrides columns prop directly on [data-grid] whether framed or unframed
    // (because [data-grid] resets --cols: initial to isolate nested grids), and responsive [--cols:N]
    // Tailwind classes win over --_cols fallback cleanly.
    const styleOverridesColsUnframed = renderToStaticMarkup(
      <Grid columns={3} style={{ "--cols": 5 } as CSSProperties}>
        <div>Cell</div>
      </Grid>
    )
    expect(styleOverridesColsUnframed).toContain("--cols:5")
    expect(styleOverridesColsUnframed).not.toContain("--_cols:3")

    const styleOverridesColsFramed = renderToStaticMarkup(
      <Grid
        columns={3}
        rules="rows cols"
        edges="rounded"
        style={{ "--cols": 5 } as CSSProperties}
      >
        <div>Cell</div>
      </Grid>
    )
    expect(styleOverridesColsFramed).toContain(
      '<div data-grid-frame="rounded" style="--cols:5"><div data-grid-clip=""><div data-grid="" data-rules="rows cols" data-edges="rounded" class="grid" style="--cols:5">'
    )
    expect(styleOverridesColsFramed).not.toContain("--_cols:3")

    const autoFit = renderToStaticMarkup(
      <Grid min="16rem">
        <div>Cell</div>
      </Grid>
    )
    expect(autoFit).toContain('data-grid=""')
    expect(autoFit).toContain('data-min=""')
    expect(autoFit).not.toContain("data-cols")
    expect(autoFit).toContain("--cell-min:16rem")

    const sharpUnwrapped = renderToStaticMarkup(
      <Grid rules="rows cols" edges="all">
        <div>Cell</div>
      </Grid>
    )
    expect(sharpUnwrapped).toContain('data-grid=""')
    expect(sharpUnwrapped).toContain('data-rules="rows cols"')
    expect(sharpUnwrapped).toContain('data-edges="all"')
    expect(sharpUnwrapped).not.toContain("data-grid-frame")
    expect(sharpUnwrapped).not.toContain("data-grid-clip")

    const gridSource = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), "grid.tsx"),
      "utf8"
    )
    expect(gridSource).not.toMatch(/["']use client["']/)
    expect(gridSource).not.toContain("grid-vertices")
  })

  it("renders Grid frame and clip DOM shapes across rules, edges (none/all/rounded/flush), marks, and token cascading", () => {
    const inner = renderToStaticMarkup(
      <Grid rules="rows cols" className="grid-cols-2">
        <div>Cell A</div>
        <div>Cell B</div>
      </Grid>
    )
    expect(inner).toMatch(
      /^<div data-grid-frame="inner"><div data-grid-clip=""><div data-grid="" data-rules="rows cols" class="grid grid-cols-2">/
    )
    expect(inner).not.toContain("data-edges=")
    expect(inner).not.toContain("data-marks=")

    const rounded = renderToStaticMarkup(
      <Grid
        columns={3}
        rules="rows"
        edges="rounded"
        frameClassName="mt-4"
        className="custom-grid"
        style={
          {
            "--rule-width": "2px",
            "--mark-color": "red",
          } as CSSProperties
        }
      >
        <div>Cell</div>
      </Grid>
    )
    expect(rounded).toMatch(
      /^<div data-grid-frame="rounded" class="mt-4" style="--rule-width:2px;--mark-color:red"><div data-grid-clip=""><div data-grid="" data-rules="rows" data-edges="rounded" class="grid custom-grid" style="--_cols:3">/
    )

    const patternedCells = renderToStaticMarkup(
      <Grid columns={1} edges="all">
        <Cell padded={false} pattern="hatched" />
        <Cell padded={false} pattern="dotted" />
      </Grid>
    )
    expect(patternedCells).toContain('data-pattern="hatched"')
    expect(patternedCells).toContain('data-pattern="dotted"')
    expect(patternedCells).not.toContain("data-cell-padded")

    for (const finish of [
      "extend",
      "crosshair",
      "brackets",
      "crop",
      "dots",
    ] as const) {
      const sharpMarked = renderToStaticMarkup(
        <Grid rules="rows cols" edges="all" marks={finish}>
          <div>Cell A</div>
        </Grid>
      )
      expect(sharpMarked).toContain('data-grid-frame="all"')
      expect(sharpMarked).toContain(`data-marks="${finish}"`)
      expect(sharpMarked).toContain('data-rules="rows cols"')
      expect(sharpMarked).toContain('data-edges="all"')
      expect(sharpMarked).not.toContain("data-grid-clip")
      expect(sharpMarked).not.toContain("data-mark-layer")

      const gappedMarked = renderToStaticMarkup(
        <Grid marks={finish}>
          <div>Cell A</div>
        </Grid>
      )
      expect(gappedMarked).toContain('data-grid-frame="all"')
      expect(gappedMarked).toContain(`data-marks="${finish}"`)
      expect(gappedMarked).not.toContain("data-grid-clip")
      expect(gappedMarked).not.toContain("data-rules=")
      expect(gappedMarked).not.toContain("data-edges=")
    }
  })

  it("mounts opt-in GridVertices markOverlay as a sibling inside [data-grid-frame] and attaches zero observers when omitted", () => {
    const roSpy = vi.fn()
    const moSpy = vi.fn()
    vi.stubGlobal("ResizeObserver", roSpy)
    vi.stubGlobal("MutationObserver", moSpy)

    try {
      const noOverlay = renderToStaticMarkup(
        <Grid rules="rows cols" edges="all" marks="crosshair">
          <Cell>A</Cell>
        </Grid>
      )
      expect(noOverlay).not.toContain("data-mark-layer")
      expect(roSpy).not.toHaveBeenCalled()
      expect(moSpy).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }

    const unclippedOverlay = renderToStaticMarkup(
      <Grid
        rules="rows cols"
        edges="all"
        marks="crosshair"
        markOverlay={<GridVertices />}
      >
        <Cell>A</Cell>
      </Grid>
    )
    expect(unclippedOverlay).toContain('data-grid-frame="all"')
    expect(unclippedOverlay).toContain('data-marks="crosshair"')
    expect(unclippedOverlay).not.toContain("data-grid-clip")
    expect(unclippedOverlay).toMatch(
      /<\/div><div aria-hidden="true" data-mark-layer="vertices"/
    )

    const clippedOverlay = renderToStaticMarkup(
      <Grid
        rules="rows cols"
        edges="rounded"
        marks="brackets"
        markOverlay={<GridVertices />}
      >
        <Cell>A</Cell>
      </Grid>
    )
    expect(clippedOverlay).toContain('data-grid-frame="rounded"')
    expect(clippedOverlay).toContain('data-marks="brackets"')
    expect(clippedOverlay).toContain('data-grid-clip=""')
    // Overlay mounts outside [data-grid-clip] so corner marks are never clipped
    expect(clippedOverlay).toMatch(
      /<\/div><\/div><div aria-hidden="true" data-mark-layer="vertices"/
    )
  })

  it("renders Cell with data-cell, default data-cell-padded, padded={false} opt-out, min-w-0, and --span/--row-span merged with style", () => {
    const defaultCell = renderToStaticMarkup(<Cell>Body</Cell>)
    expect(defaultCell).toContain('data-cell=""')
    expect(defaultCell).toContain('data-cell-padded=""')
    expect(defaultCell).toContain('class="min-w-0"')
    expect(defaultCell).not.toContain("style=")

    const spanned = renderToStaticMarkup(
      <Cell
        span={2}
        rowSpan={3}
        padded={false}
        className="bg-card"
        style={{ opacity: 0.9 }}
      >
        Spanned
      </Cell>
    )
    expect(spanned).toContain('data-cell=""')
    expect(spanned).not.toContain("data-cell-padded")
    expect(spanned).toContain('class="min-w-0 bg-card"')
    expect(spanned).toContain("opacity:0.9")
    expect(spanned).toContain("--span:2")
    expect(spanned).toContain("--row-span:3")
  })

  it("computes exact 9-role topological vertices and open-edge exposure for complex asymmetric and orphan Grid layouts", () => {
    // 7-cell asymmetric 4-column grid:
    // Row 0-1: A (col 0..2, row 0..2), B (col 2..3, row 0..1), C (col 3..4, row 0..1)
    //          D (col 2..3, row 1..2), E (col 3..4, row 1..2)
    // Row 2:   F (col 0..1, row 2..3), G (col 1..4, row 2..3)
    const vertices = computeGridVertices([
      { left: 0, top: 0, right: 200, bottom: 200 }, // A
      { left: 200, top: 0, right: 300, bottom: 100 }, // B
      { left: 300, top: 0, right: 400, bottom: 100 }, // C
      { left: 200, top: 100, right: 300, bottom: 200 }, // D
      { left: 300, top: 100, right: 400, bottom: 200 }, // E
      { left: 0, top: 200, right: 100, bottom: 300 }, // F
      { left: 100, top: 200, right: 400, bottom: 300 }, // G
    ])
    const byKey = new Map(vertices.map((v) => [v.key, v]))

    // Outer 4 corners
    expect(byKey.get("0:0")).toMatchObject({ role: "tl", outer: "tl" })
    expect(byKey.get("400:0")).toMatchObject({ role: "tr", outer: "tr" })
    expect(byKey.get("0:300")).toMatchObject({ role: "bl", outer: "bl" })
    expect(byKey.get("400:300")).toMatchObject({ role: "br", outer: "br" })

    // Perimeter T-junctions have matching outer edge flags
    expect(byKey.get("200:0")).toMatchObject({ role: "t", outer: "t" })
    expect(byKey.get("300:0")).toMatchObject({ role: "t", outer: "t" })
    expect(byKey.get("100:300")).toMatchObject({ role: "b", outer: "b" })
    expect(byKey.get("0:200")).toMatchObject({ role: "l", outer: "l" })
    expect(byKey.get("400:100")).toMatchObject({ role: "r", outer: "r" })
    expect(byKey.get("400:200")).toMatchObject({ role: "r", outer: "r" })

    // Interior T-junctions & 4-way cross have NO outer edge flag (so extend/crop never poke into cells)
    expect(byKey.get("200:100")).toEqual({
      key: "200:100",
      x: 200,
      y: 100,
      role: "l",
      outer: undefined,
    })
    expect(byKey.get("300:100")).toEqual({
      key: "300:100",
      x: 300,
      y: 100,
      role: "x",
      outer: undefined,
    })
    expect(byKey.get("100:200")).toEqual({
      key: "100:200",
      x: 100,
      y: 200,
      role: "t",
      outer: undefined,
    })
    expect(byKey.get("200:200")).toEqual({
      key: "200:200",
      x: 200,
      y: 200,
      role: "b",
      outer: undefined,
    })
    expect(byKey.get("300:200")).toEqual({
      key: "300:200",
      x: 300,
      y: 200,
      role: "b",
      outer: undefined,
    })

    // All 9 topological roles present
    const roles = new Set(vertices.map((v) => v.role))
    expect([...roles].sort()).toEqual([
      "b",
      "bl",
      "br",
      "l",
      "r",
      "t",
      "tl",
      "tr",
      "x",
    ])

    // 5-cell 3-column orphan layout exposes Cell 3 bottom-right & Cell 5 bottom-right as outer `br`
    const orphan = computeGridVertices([
      { left: 0, top: 0, right: 100, bottom: 100 },
      { left: 100, top: 0, right: 200, bottom: 100 },
      { left: 200, top: 0, right: 300, bottom: 100 },
      { left: 0, top: 100, right: 100, bottom: 200 },
      { left: 100, top: 100, right: 200, bottom: 200 },
    ])
    const orphanByKey = new Map(orphan.map((v) => [v.key, v]))
    expect(orphanByKey.get("200:100")).toEqual({
      key: "200:100",
      x: 200,
      y: 100,
      role: "x",
      outer: undefined,
    })
    expect(orphanByKey.get("300:100")).toMatchObject({
      role: "br",
      outer: "br",
    })
    expect(orphanByKey.get("200:200")).toMatchObject({
      role: "br",
      outer: "br",
    })

    // Subpixel seams in fractional 3-column grids stay exact (no integer drift)
    const fractional = computeGridVertices([
      { left: 0, top: 0, right: 372.328125, bottom: 171 },
      { left: 372.328125, top: 0, right: 744.65625, bottom: 171 },
      { left: 744.65625, top: 0, right: 1117, bottom: 171 },
    ])
    expect(fractional.filter((v) => v.role === "b").map((v) => v.x)).toEqual([
      372.328125, 744.65625,
    ])

    // 1px jitter snaps cleanly to the cluster midpoint without duplicate vertices
    const snapped = computeGridVertices([
      { left: 0, top: 0, right: 100, bottom: 100 },
      { left: 101, top: 0, right: 200, bottom: 100 },
    ])
    expect(snapped.map((v) => `${v.key}:${v.role}`)).toEqual([
      "0:0:tl",
      "100.5:0:t",
      "200:0:tr",
      "0:100:bl",
      "100.5:100:b",
      "200:100:br",
    ])
  })

  it("observes partitioned Grid vertices with subpixel rect measurement, scale normalization, offset fallback, ResizeObserver/MutationObserver/dir updates, and nesting guard", () => {
    class FakeHTMLElement {
      readonly children: FakeHTMLElement[] = []
      readonly attrs = new Map<string, string>()
      parentElement: { closest: (sel: string) => unknown } | null = {
        closest: () => null,
      }
      offsetLeft = 0
      offsetTop = 0
      offsetWidth = 0
      offsetHeight = 0
      private rect = {
        left: 0,
        top: 0,
        right: 0,
        bottom: 0,
        width: 0,
        height: 0,
      }

      setRect(left: number, top: number, right: number, bottom: number) {
        this.rect = {
          left,
          top,
          right,
          bottom,
          width: right - left,
          height: bottom - top,
        }
      }
      getBoundingClientRect() {
        return this.rect
      }
      hasAttribute(name: string) {
        return this.attrs.has(name)
      }
    }

    const resizeCbs: Array<() => void> = []
    const roObserved: unknown[] = []
    const roUnobserved: unknown[] = []
    let roDisconnects = 0
    class FakeResizeObserver {
      constructor(cb: () => void) {
        resizeCbs.push(cb)
      }
      observe(el: unknown) {
        roObserved.push(el)
      }
      unobserve(el: unknown) {
        roUnobserved.push(el)
      }
      disconnect() {
        roDisconnects += 1
      }
    }

    const moCbs: Array<(records: unknown[]) => void> = []
    let moDisconnects = 0
    class FakeMutationObserver {
      constructor(cb: (records: unknown[]) => void) {
        moCbs.push(cb)
      }
      observe() {}
      disconnect() {
        moDisconnects += 1
      }
    }

    vi.stubGlobal("HTMLElement", FakeHTMLElement)
    vi.stubGlobal("ResizeObserver", FakeResizeObserver)
    vi.stubGlobal("MutationObserver", FakeMutationObserver)
    vi.stubGlobal("document", { documentElement: {} })
    vi.stubGlobal("getComputedStyle", () => ({
      borderLeftWidth: "1px",
      borderTopWidth: "1px",
    }))

    try {
      // 1. Nested partitioned grid short-circuits with zero observers
      const checkedSelectors: string[] = []
      const nestedGrid = new FakeHTMLElement()
      nestedGrid.parentElement = {
        closest: (sel: string) => {
          checkedSelectors.push(sel)
          return {}
        },
      }
      const nestedCb = vi.fn()
      const nestedCleanup = observeGridVertices(
        nestedGrid as unknown as HTMLDivElement,
        nestedCb
      )
      expect(nestedCb).not.toHaveBeenCalled()
      expect(checkedSelectors).toEqual([
        '[data-grid][data-rules], [data-grid-frame]:has(> [data-mark-layer="vertices"])',
      ])
      nestedCleanup()

      // 2. Subpixel 3-column grid with getBoundingClientRect + mark skip + dedupe + observers
      const grid = new FakeHTMLElement()
      grid.offsetWidth = 1118
      grid.offsetHeight = 172
      grid.setRect(10, 20, 1128, 192)

      const cellA = new FakeHTMLElement()
      cellA.setRect(11, 21, 383.328125, 192)
      const cellB = new FakeHTMLElement()
      cellB.setRect(383.328125, 21, 755.65625, 192)
      const cellC = new FakeHTMLElement()
      cellC.setRect(755.65625, 21, 1128, 192)
      const markLayerEl = new FakeHTMLElement()
      markLayerEl.attrs.set("data-mark-layer", "vertices")
      const markVertexEl = new FakeHTMLElement()
      markVertexEl.attrs.set("data-mark-vertex", "tl")
      const gridMarkEl = new FakeHTMLElement()
      gridMarkEl.attrs.set("data-grid-mark", "")
      gridMarkEl.setRect(11, 21, 22, 32)
      grid.children.push(
        cellA,
        cellB,
        cellC,
        markLayerEl,
        markVertexEl,
        gridMarkEl
      )

      const snapshots: Array<readonly { x: number; role: string }[] | null> = []
      const teardown = observeGridVertices(
        grid as unknown as HTMLDivElement,
        (next) => snapshots.push(next)
      )

      expect(snapshots).toHaveLength(1)
      expect(snapshots[0]).toHaveLength(8)
      expect(
        snapshots[0]?.filter((v) => v.role === "b").map((v) => v.x)
      ).toEqual([372.328125, 744.65625])
      // Grid + 3 real cells observed (mark layer and vertex spans excluded)
      expect(roObserved).toHaveLength(4)

      // Unchanged resize does not emit a duplicate snapshot
      resizeCbs[0]?.()
      expect(snapshots).toHaveLength(1)

      // CSS scale(2) normalization preserves local CSS coordinates
      grid.setRect(10, 20, 10 + 1118 * 2, 20 + 172 * 2)
      cellA.setRect(12, 22, 12 + 372 * 2, 22 + 171 * 2)
      cellB.setRect(12 + 372 * 2, 22, 12 + 744 * 2, 22 + 171 * 2)
      cellC.setRect(12 + 744 * 2, 22, 12 + 1117 * 2, 22 + 171 * 2)
      // Trigger via documentElement[dir] observer (moCbs[1])
      moCbs[1]?.([])
      expect(snapshots).toHaveLength(2)
      expect(
        snapshots[1]?.filter((v) => v.role === "b").map((v) => v.x)
      ).toEqual([372, 744])

      // MutationObserver handles attributes, addedNodes, and removedNodes
      const extra = new FakeHTMLElement()
      extra.setRect(12, 22 + 171 * 2, 12 + 1117 * 2, 22 + 271 * 2)
      grid.children.push(extra)
      moCbs[0]?.([
        { type: "attributes", addedNodes: [], removedNodes: [] },
        {
          type: "childList",
          addedNodes: [extra, markLayerEl, markVertexEl, gridMarkEl],
          removedNodes: [],
        },
      ])
      expect(roObserved.includes(extra)).toBe(true)
      expect(roObserved.includes(markLayerEl)).toBe(false)
      expect(roObserved.includes(markVertexEl)).toBe(false)
      expect(roObserved.includes(gridMarkEl)).toBe(false)
      expect(snapshots).toHaveLength(3)

      grid.children.pop()
      moCbs[0]?.([{ type: "childList", addedNodes: [], removedNodes: [extra] }])
      expect(roUnobserved.includes(extra)).toBe(true)
      expect(snapshots).toHaveLength(4)

      // Offset fallback when getBoundingClientRect is zero (e.g. JSDOM)
      grid.setRect(0, 0, 0, 0)
      cellA.offsetLeft = 0
      cellA.offsetTop = 0
      cellA.offsetWidth = 100
      cellA.offsetHeight = 50
      cellB.offsetLeft = 100
      cellB.offsetTop = 0
      cellB.offsetWidth = 100
      cellB.offsetHeight = 50
      cellC.offsetWidth = 0
      resizeCbs[0]?.()
      expect(snapshots).toHaveLength(5)
      expect(snapshots[4]).toHaveLength(6)

      teardown()
      expect(roDisconnects).toBe(1)
      expect(moDisconnects).toBe(2)
      expect(snapshots.at(-1)).toBeNull()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("measures vertices relative to an explicit overlayHost padding box (with scale normalization) and renders standalone opt-in GridVertices without importing grid.tsx", () => {
    class FakeHostElement {
      readonly children: FakeHostElement[] = []
      readonly attrs = new Map<string, string>()
      parentElement: { closest: (sel: string) => unknown } | null = null
      offsetLeft = 0
      offsetTop = 0
      offsetWidth = 0
      offsetHeight = 0
      borderLeft = "0px"
      borderTop = "0px"
      private rect = {
        left: 0,
        top: 0,
        right: 0,
        bottom: 0,
        width: 0,
        height: 0,
      }

      setRect(left: number, top: number, right: number, bottom: number) {
        this.rect = {
          left,
          top,
          right,
          bottom,
          width: right - left,
          height: bottom - top,
        }
      }
      getBoundingClientRect() {
        return this.rect
      }
      hasAttribute(name: string) {
        return this.attrs.has(name)
      }
    }

    const roObserved: unknown[] = []
    let roCallback: (() => void) | undefined
    class FakeResizeObserver {
      constructor(cb: () => void) {
        roCallback = cb
      }
      observe(el: unknown) {
        roObserved.push(el)
      }
      unobserve() {}
      disconnect() {}
    }

    class FakeMutationObserver {
      observe() {}
      disconnect() {}
    }

    vi.stubGlobal("HTMLElement", FakeHostElement)
    vi.stubGlobal("ResizeObserver", FakeResizeObserver)
    vi.stubGlobal("MutationObserver", FakeMutationObserver)
    vi.stubGlobal("document", { documentElement: {} })
    vi.stubGlobal("getComputedStyle", (el: FakeHostElement) => ({
      borderLeftWidth: el.borderLeft,
      borderTopWidth: el.borderTop,
    }))

    try {
      // overlayHost ([data-grid-frame]) has a 2px border; inner [data-grid] is shifted inside [data-grid-clip]
      const host = new FakeHostElement()
      host.borderLeft = "2px"
      host.borderTop = "2px"
      host.offsetWidth = 404
      host.offsetHeight = 204
      host.setRect(50, 100, 454, 304)

      const grid = new FakeHostElement()
      grid.borderLeft = "0px"
      grid.borderTop = "0px"
      grid.offsetWidth = 400
      grid.offsetHeight = 200
      // Detached parentElement (null) must NOT falsely trigger the nesting guard
      grid.parentElement = null
      grid.setRect(52, 102, 452, 302)

      const cellLeft = new FakeHostElement()
      cellLeft.setRect(52, 102, 252, 302)
      const cellRight = new FakeHostElement()
      cellRight.setRect(252, 102, 452, 302)
      grid.children.push(cellLeft, cellRight)

      const snapshots: Array<
        readonly { key: string; x: number; y: number; role: string }[] | null
      > = []
      const teardown = observeGridVertices(
        grid as unknown as HTMLDivElement,
        (next) => snapshots.push(next),
        host as unknown as HTMLElement
      )

      expect(snapshots).toHaveLength(1)
      // Origin is host padding-box (50 + 2 = 52, 100 + 2 = 102) -> cells land at exact [0..200..400, 0..200]
      expect(snapshots[0]?.map((v) => `${v.key}:${v.role}`)).toEqual([
        "0:0:tl",
        "200:0:t",
        "400:0:tr",
        "0:200:bl",
        "200:200:b",
        "400:200:br",
      ])
      // Observes grid, distinct overlayHost, and both cells
      expect(roObserved.includes(grid)).toBe(true)
      expect(roObserved.includes(host)).toBe(true)
      expect(roObserved).toHaveLength(4)

      // Under CSS scale(2), host border (2px * 2 = 4px) normalizes cleanly back to local CSS coordinates
      host.setRect(50, 100, 50 + 404 * 2, 100 + 204 * 2)
      grid.setRect(54, 104, 54 + 400 * 2, 104 + 200 * 2)
      cellLeft.setRect(54, 104, 54 + 150 * 2, 104 + 200 * 2)
      cellRight.setRect(54 + 150 * 2, 104, 54 + 400 * 2, 104 + 200 * 2)
      roCallback?.()
      expect(snapshots).toHaveLength(2)
      expect(snapshots[1]?.map((v) => `${v.key}:${v.role}`)).toEqual([
        "0:0:tl",
        "150:0:t",
        "400:0:tr",
        "0:200:bl",
        "150:200:b",
        "400:200:br",
      ])

      teardown()
      expect(snapshots.at(-1)).toBeNull()
    } finally {
      vi.unstubAllGlobals()
    }

    // Direction-change notification: toggling computed direction between LTR and RTL notifies
    // even when cell box coordinates stay symmetric so GridVertices updates dir="rtl".
    {
      let currentDir: "ltr" | "rtl" = "ltr"
      let dirMoDisconnects = 0
      const dirCbs: Array<() => void> = []
      class FakeDirElement {
        readonly children: FakeDirElement[] = []
        parentElement: { closest: (sel: string) => unknown } | null = null
        offsetLeft = 0
        offsetTop = 0
        offsetWidth = 200
        offsetHeight = 100
        private rect = {
          left: 0,
          top: 0,
          right: 200,
          bottom: 100,
          width: 200,
          height: 100,
        }
        setRect(left: number, top: number, right: number, bottom: number) {
          this.rect = {
            left,
            top,
            right,
            bottom,
            width: right - left,
            height: bottom - top,
          }
        }
        getBoundingClientRect() {
          return this.rect
        }
        hasAttribute() {
          return false
        }
      }
      class FakeDirMO {
        constructor(
          private readonly cb: (
            records: ReadonlyArray<{ type: string }>
          ) => void
        ) {}
        observe() {
          dirCbs.push(() => this.cb([{ type: "attributes" }]))
        }
        disconnect() {
          dirMoDisconnects += 1
        }
      }
      vi.stubGlobal("HTMLElement", FakeDirElement)
      vi.stubGlobal("ResizeObserver", undefined)
      vi.stubGlobal("MutationObserver", FakeDirMO)
      vi.stubGlobal("document", { documentElement: {} })
      vi.stubGlobal("getComputedStyle", () => ({
        borderLeftWidth: "0px",
        borderTopWidth: "0px",
        direction: currentDir,
      }))
      let teardownDir: (() => void) | undefined
      const rtlLog: boolean[] = []
      try {
        const grid = new FakeDirElement()
        const cellA = new FakeDirElement()
        cellA.setRect(0, 0, 100, 100)
        const cellB = new FakeDirElement()
        cellB.setRect(100, 0, 200, 100)
        grid.children.push(cellA, cellB)
        teardownDir = observeGridVertices(
          grid as unknown as HTMLDivElement,
          (_verts, isRtl) => rtlLog.push(isRtl)
        )
        expect(rtlLog).toEqual([false])
        currentDir = "rtl"
        for (const cb of dirCbs) cb()
        expect(rtlLog).toEqual([false, true])
      } finally {
        teardownDir?.()
        vi.unstubAllGlobals()
      }
      expect(rtlLog).toEqual([false, true, false])
      expect(dirMoDisconnects).toBe(2)
    }

    const ssr = renderToStaticMarkup(<GridVertices />)
    expect(ssr).toBe(
      '<div aria-hidden="true" data-mark-layer="vertices" class="pointer-events-none absolute inset-0 z-10"></div>'
    )
    expect(ssr).not.toContain("data-measured=")
    expect(ssr).not.toContain("data-mark-vertex=")

    const verticesSource = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), "grid-vertices.tsx"),
      "utf8"
    )
    expect(verticesSource).toMatch(/^["']use client["']/)
    expect(verticesSource).not.toMatch(
      /from\s+["'](?:\.\/|@\/components\/primitives\/)grid["']/
    )
    expect(verticesSource).toContain(
      "hostObserver?.observe(host, { childList: true })"
    )
    expect(verticesSource).not.toContain("Bento")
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

  it("renders Meso Panel family with ADR 0004 Namespace 4 attributes, @container/panel default, and container={false} opt-out", () => {
    const html = renderToStaticMarkup(
      <Panel framing="open" size="sm" as="article" className="custom-panel">
        <PanelSurface>
          <PanelHeader>
            <PanelTitle>Audit Panel</PanelTitle>
            <PanelDescription>Semantic framing container</PanelDescription>
            <PanelAction>
              <span>Action</span>
            </PanelAction>
          </PanelHeader>
          <PanelBody>Body content</PanelBody>
        </PanelSurface>
        <PanelFooter>Footer content</PanelFooter>
      </Panel>
    )

    expect(html).toMatch(/^<article\b/)
    expect(html).toContain('data-frame="panel"')
    expect(html).toContain('data-size="sm"')
    expect(html).toContain('data-ui-framing="e-open h-integrated f-integrated"')
    expect(html).toContain("@container/panel")
    expect(html).toContain("w-full")
    expect(html).toContain("custom-panel")
    expect(html).toContain('data-frame-part="surface"')
    expect(html).toContain('data-frame-part="header"')
    expect(html).toContain("@container/panel-header")
    expect(html).toContain('data-frame-part="title"')
    expect(html).toContain('data-frame-part="description"')
    expect(html).toContain('data-frame-part="action"')
    expect(html).toContain('data-frame-part="body"')
    expect(html).toContain('data-frame-part="footer"')

    // Panel slots rely on CSS Bridge envelope padding (no duplicate px-(--panel-spacing)),
    // and title/description pin to col-start-1 so narrow @container/panel-header stacking stays vertical.
    const headerMatch = html.match(/<div[^>]*data-frame-part="header"[^>]*>/)
    const titleMatch = html.match(/<div[^>]*data-frame-part="title"[^>]*>/)
    const descMatch = html.match(/<div[^>]*data-frame-part="description"[^>]*>/)
    const bodyMatch = html.match(/<div[^>]*data-frame-part="body"[^>]*>/)
    const footerMatch = html.match(/<div[^>]*data-frame-part="footer"[^>]*>/)
    expect(headerMatch?.[0]).not.toContain("px-(--panel-spacing)")
    expect(bodyMatch?.[0]).not.toContain("px-(--panel-spacing)")
    expect(footerMatch?.[0]).not.toContain("px-(--panel-spacing)")
    expect(titleMatch?.[0]).toContain("col-start-1")
    expect(descMatch?.[0]).toContain("col-start-1")

    // PanelSurface must always be a flex column (never display:contents or @container).
    const surfaceMatch = html.match(/<div[^>]*data-frame-part="surface"[^>]*>/)
    expect(surfaceMatch?.[0]).toContain("flex flex-col")
    expect(surfaceMatch?.[0]).not.toContain("contents")
    expect(surfaceMatch?.[0]).not.toContain("@container")

    const noContainer = renderToStaticMarkup(
      <Panel container={false} as="aside">
        <PanelBody>Intrinsic width</PanelBody>
      </Panel>
    )
    expect(noContainer).toMatch(/^<aside\b/)
    expect(noContainer).toContain('data-frame="panel"')
    expect(noContainer).toContain('data-size="default"')
    expect(noContainer).not.toContain("@container/panel")
    expect(noContainer).not.toContain("data-ui-framing")
  })

  it("renders Container and dumb Section with ADR 0004 Namespace 4 attributes and zero line-drawing or Theme data-ui-* coupling", () => {
    const html = renderToStaticMarkup(
      <Section
        id="sec-editorial"
        tone="muted"
        space="lg"
        className="custom-band"
      >
        <Container as="main" width="wide" className="custom-container">
          <p>Direct content child</p>
        </Container>
      </Section>
    )

    expect(html).toContain('data-section=""')
    expect(html).toContain('data-section-tone="muted"')
    expect(html).toContain('data-section-space="lg"')
    expect(html).toContain("group/section relative w-full")
    expect(html).toContain("custom-band")
    expect(html).toContain("<main")
    expect(html).toContain('data-container=""')
    expect(html).toContain('data-container-width="wide"')
    expect(html).toContain("group/container w-full")
    expect(html).toContain("custom-container")
    expect(html).not.toContain("data-page")
    expect(html).not.toContain("data-rails")
    expect(html).not.toContain("data-breaks")
    expect(html).not.toContain("data-bare")
    expect(html).not.toContain("data-ui-page")
    expect(html).not.toContain("data-ui-framing")

    const variants = renderToStaticMarkup(
      <>
        <Section id="sec-accent" as="article" tone="accent" space="sm">
          <Container width="full">
            <p>Accent band</p>
          </Container>
        </Section>
        <Section id="sec-inverted" as="aside" tone="inverted" space="none">
          <Container>
            <p>Inverted band</p>
          </Container>
        </Section>
      </>
    )
    expect(variants).toContain("<article")
    expect(variants).toContain('data-section-tone="accent"')
    expect(variants).toContain('data-section-space="sm"')
    expect(variants).toContain('data-container-width="full"')
    expect(variants).toContain("<aside")
    expect(variants).toContain('data-section-tone="inverted"')
    expect(variants).toContain('data-section-space="none"')
    expect(variants).toContain('data-container-width="default"')
  })

  it("emits data-section-ruled for Section ruled='top'|'bottom'|'both' and omits it for default/'none'", () => {
    const omitted = renderToStaticMarkup(
      <Section>
        <p>Default unruled</p>
      </Section>
    )
    expect(omitted).not.toContain("data-section-ruled")

    const none = renderToStaticMarkup(
      <Section ruled="none">
        <p>Explicit none</p>
      </Section>
    )
    expect(none).not.toContain("data-section-ruled")

    const top = renderToStaticMarkup(
      <Section ruled="top" space="none">
        <p>Top ruled</p>
      </Section>
    )
    expect(top).toContain('data-section-ruled="top"')
    expect(top).toContain('data-section-space="none"')

    const bottom = renderToStaticMarkup(
      <Section ruled="bottom">
        <p>Bottom ruled</p>
      </Section>
    )
    expect(bottom).toContain('data-section-ruled="bottom"')

    const both = renderToStaticMarkup(
      <Section ruled="both" tone="inverted">
        <p>Both ruled</p>
      </Section>
    )
    expect(both).toContain('data-section-ruled="top bottom"')
    expect(both).toContain('data-section-tone="inverted"')
  })

  it("renders Grid edges='inline' inside data-grid-frame='inline' > data-grid-clip across rules, marks, markOverlay, and style vars", () => {
    const inlineNoRules = renderToStaticMarkup(
      <Grid columns={3} edges="inline" frameClassName="my-band">
        <Cell>A</Cell>
      </Grid>
    )
    expect(inlineNoRules).toMatch(
      /^<div data-grid-frame="inline" class="my-band"><div data-grid-clip=""><div data-grid="" data-edges="inline" class="grid" style="--_cols:3">/
    )
    expect(inlineNoRules).not.toContain("data-rules=")
    expect(inlineNoRules).not.toContain("data-marks=")

    const inlinePartitioned = renderToStaticMarkup(
      <Grid
        columns={2}
        rules="rows cols"
        edges="inline"
        marks="crosshair"
        style={{ "--cols": 4, "--rule-width": "2px" } as CSSProperties}
        markOverlay={<GridVertices />}
      >
        <Cell>A</Cell>
      </Grid>
    )
    expect(inlinePartitioned).toContain(
      '<div data-grid-frame="inline" data-marks="crosshair" style="--cols:4;--rule-width:2px"><div data-grid-clip=""><div data-grid="" data-rules="rows cols" data-edges="inline" class="grid" style="--cols:4">'
    )
    expect(inlinePartitioned).toMatch(
      /<\/div><\/div><div aria-hidden="true" data-mark-layer="vertices"/
    )

    for (const finish of [
      "extend",
      "crosshair",
      "brackets",
      "crop",
      "dots",
    ] as const) {
      const markedInline = renderToStaticMarkup(
        <Grid rules="cols" edges="inline" marks={finish}>
          <Cell>A</Cell>
        </Grid>
      )
      expect(markedInline).toContain('data-grid-frame="inline"')
      expect(markedInline).toContain(`data-marks="${finish}"`)
      expect(markedInline).toContain('data-grid-clip=""')
      expect(markedInline).toContain('data-edges="inline"')
    }
  })

  it("renders SectionHeader and SectionFooter semantic slots as pure Server Components with zero client directive", () => {
    const html = renderToStaticMarkup(
      <Section>
        <SectionHeader align="center" className="custom-header">
          <SectionEyebrow>01 · Editorial</SectionEyebrow>
          <SectionTitle as="h3">Open by Default</SectionTitle>
          <SectionDescription>
            Macro page band without Meso Card or Panel box chrome.
          </SectionDescription>
          <SectionAction>
            <span>Explore</span>
          </SectionAction>
        </SectionHeader>
        <SectionFooter ruled className="custom-footer">
          <span>Footer note</span>
        </SectionFooter>
      </Section>
    )

    expect(html).toContain('data-section-part="header"')
    expect(html).toContain('data-section-align="center"')
    expect(html).toContain("group/section-header")
    expect(html).toContain("custom-header")
    expect(html).toContain('data-section-part="eyebrow"')
    expect(html).toContain("font-mono text-xs")
    expect(html).toContain("uppercase")
    expect(html).toContain("<h3")
    expect(html).toContain('data-section-part="title"')
    expect(html).toContain("font-heading")
    expect(html).toContain('data-section-part="description"')
    expect(html).toContain("max-w-2xl")
    expect(html).toContain('data-section-part="action"')
    expect(html).toContain("flex flex-wrap items-center gap-2")
    expect(html).toContain('data-section-part="footer"')
    expect(html).toContain('data-footer-ruled=""')
    expect(html).toContain("custom-footer")

    const defaultSlots = renderToStaticMarkup(
      <Section>
        <SectionHeader>
          <SectionTitle>Default Heading</SectionTitle>
        </SectionHeader>
        <SectionFooter>
          <span>Open footer</span>
        </SectionFooter>
      </Section>
    )
    expect(defaultSlots).toContain('data-section-align="start"')
    expect(defaultSlots).toContain("<h2")
    expect(defaultSlots).toContain('data-section-part="footer"')
    expect(defaultSlots).not.toContain("data-footer-ruled=")

    const sectionSource = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), "section.tsx"),
      "utf8"
    )
    expect(sectionSource).not.toMatch(/["']use client["']/)
    expect(sectionSource).not.toContain("SectionRail")
    expect(sectionSource).not.toContain("SectionContainer")
    expect(sectionSource).not.toContain("SectionContent")

    const gridSource = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), "grid.tsx"),
      "utf8"
    )
    expect(gridSource).not.toMatch(/["']use client["']/)

    const gridMarkHtml = renderToStaticMarkup(
      <Grid columns={3} rules="rows cols" edges="all">
        <Cell>A</Cell>
        <Cell padded={false} pattern="hatched" />
        <Cell padded={false} pattern="dotted" />
        <GridMark col={2} row={1} />
        <GridMark col={3} row={2} finish="dots" />
      </Grid>
    )
    expect(gridMarkHtml).toContain('data-grid-mark=""')
    expect(gridMarkHtml).toContain('data-pattern="hatched"')
    expect(gridMarkHtml).toContain('data-pattern="dotted"')
    expect(gridMarkHtml).toContain("--mark-col:2;--mark-row:1")
    expect(gridMarkHtml).toContain('data-grid-mark-finish="dots"')
    expect(gridMarkHtml).toContain('aria-hidden="true"')
  })

  it("renders ItemBody with data-frame-part='item-body' preserving horizontal flex-wrap inside an opted-in framed Item", () => {
    const html = renderToStaticMarkup(
      <Item size="sm" {...frameProps("segmented")}>
        <ItemHeader>Header</ItemHeader>
        <ItemBody className="custom-item-body">
          <ItemMedia variant="icon">
            <span>I</span>
          </ItemMedia>
          <ItemContent>
            <ItemTitle>Segmented Row</ItemTitle>
            <ItemDescription>Preserves horizontal alignment</ItemDescription>
          </ItemContent>
          <ItemActions>
            <span>Act</span>
          </ItemActions>
        </ItemBody>
        <ItemFooter>Footer</ItemFooter>
      </Item>
    )

    expect(html).toContain('data-ui-framing="e-split h-segmented f-segmented"')
    const bodyMatch = html.match(/<div[^>]*data-frame-part="item-body"[^>]*>/)
    expect(bodyMatch?.[0]).toContain("flex")
    expect(bodyMatch?.[0]).toContain("flex-wrap")
    expect(bodyMatch?.[0]).toContain("items-center")
    expect(bodyMatch?.[0]).toContain("custom-item-body")
    expect(bodyMatch?.[0]).not.toContain("@container")
    expect(html).toContain('data-slot="item-header"')
    expect(html).toContain('data-slot="item-footer"')
    expect(html).toContain('data-slot="item-content"')
  })

  it("resolves AppSidebar variants across auto, docked, floating, and inset", () => {
    expect(resolveAppSidebarVariant("auto", "sidebar")).toBe("sidebar")
    expect(resolveAppSidebarVariant("auto", "floating")).toBe("floating")
    expect(resolveAppSidebarVariant("auto", "inset")).toBe("inset")
    expect(resolveAppSidebarVariant("auto", undefined)).toBe("sidebar")
    expect(resolveAppSidebarVariant("docked", "floating")).toBe("sidebar")
    expect(resolveAppSidebarVariant("floating", "sidebar")).toBe("floating")
    expect(resolveAppSidebarVariant("inset", "sidebar")).toBe("inset")
  })

  it("renders AppSidebar across desktop (left/right + Push opt-in) and inline collapsible='none' paths", () => {
    const desktopAuto = renderToStaticMarkup(
      <SidebarProvider>
        <AppSidebar variant="floating" side="right" collapsible="icon">
          <span>Nav</span>
        </AppSidebar>
      </SidebarProvider>
    )
    expect(desktopAuto).toContain('data-slot="sidebar"')
    expect(desktopAuto).toContain('data-variant="floating"')
    expect(desktopAuto).toContain('data-side="right"')
    expect(desktopAuto).toContain("--themer-inset-left")
    expect(desktopAuto).toContain("--themer-inset-right")

    const desktopDockedOverride = renderToStaticMarkup(
      <SidebarProvider>
        <AppSidebar variant="inset" shell="docked" collapsible="offcanvas">
          <span>Nav</span>
        </AppSidebar>
      </SidebarProvider>
    )
    expect(desktopDockedOverride).toContain('data-variant="sidebar"')

    const inlineFloating = renderToStaticMarkup(
      <SidebarProvider>
        <AppSidebar
          collapsible="none"
          variant="sidebar"
          shell="floating"
          className="h-44 w-full"
        >
          <span>Inline Nav</span>
        </AppSidebar>
      </SidebarProvider>
    )
    expect(inlineFloating).toContain('data-slot="sidebar"')
    expect(inlineFloating).toContain('data-variant="floating"')
    expect(inlineFloating).toContain('data-app-sidebar-inline="floating"')
    expect(inlineFloating).toContain("rounded-2xl")
    expect(inlineFloating).toContain("h-44")

    const inlineInset = renderToStaticMarkup(
      <SidebarProvider>
        <AppSidebar collapsible="none" shell="inset">
          <span>Inset Nav</span>
        </AppSidebar>
      </SidebarProvider>
    )
    expect(inlineInset).toContain('data-variant="inset"')
    expect(inlineInset).toContain('data-app-sidebar-inline="inset"')

    const inlineDocked = renderToStaticMarkup(
      <SidebarProvider>
        <AppSidebar collapsible="none" shell="docked">
          <span>Docked Nav</span>
        </AppSidebar>
      </SidebarProvider>
    )
    expect(inlineDocked).toContain('data-variant="sidebar"')
    expect(inlineDocked).toContain('data-app-sidebar-inline="docked"')
    // Physical border edges so RTL docked sidebars keep their divider on the inner edge (A-F23).
    expect(inlineDocked).toContain("border-r")
    expect(inlineDocked).not.toContain("border-e")

    const inlineDockedRight = renderToStaticMarkup(
      <SidebarProvider>
        <AppSidebar collapsible="none" shell="docked" side="right">
          <span>Right Docked Nav</span>
        </AppSidebar>
      </SidebarProvider>
    )
    expect(inlineDockedRight).toContain("border-l")
    expect(inlineDockedRight).not.toContain("border-s ")
    expect(inlineDockedRight).not.toContain("border-r")

    // Inline collapsible="none" keeps identical wrapper depth across docked,
    // floating, and inset so switching App Shell never remounts children (A-F10).
    for (const [label, html] of [
      ["docked", inlineDocked],
      ["floating", inlineFloating],
      ["inset", inlineInset],
    ] as const) {
      expect(html, `inline ${label} wrapper structure`).toMatch(
        /data-app-sidebar-inline="[^"]+"[^>]*><div class="[^"]*flex min-h-0 flex-1 flex-col[^"]*"><div data-slot="sidebar"/
      )
    }

    // Mobile Sheet path strips unknown framing/depth attributes while preserving standard props.
    expect(
      stripMobileFramingProps({
        id: "mobile-nav",
        "aria-label": "Main navigation",
        "data-testid": "host-sidebar",
        "data-ui-framing": "e-nested h-nested f-nested",
        "data-frame": "section",
        "data-depth": "sunken",
      })
    ).toEqual({
      id: "mobile-nav",
      "aria-label": "Main navigation",
      "data-testid": "host-sidebar",
    })
  })

  it("observes html[data-ui-shell] with one ref-counted MutationObserver and disconnects on last unsubscribe", () => {
    let attrValue: string | null = null
    let observeCount = 0
    let disconnectCount = 0
    const observerCallbacks: Array<() => void> = []
    let observedFilter: string[] | undefined

    class FakeMutationObserver {
      constructor(cb: () => void) {
        observerCallbacks.push(cb)
      }
      observe(_target: unknown, opts?: { attributeFilter?: string[] }) {
        observeCount += 1
        observedFilter = opts?.attributeFilter
      }
      disconnect() {
        disconnectCount += 1
      }
    }

    vi.stubGlobal("document", {
      documentElement: {
        getAttribute: (name: string) =>
          name === "data-ui-shell" ? attrValue : null,
      },
    })
    vi.stubGlobal("MutationObserver", FakeMutationObserver)

    try {
      expect(getAppShellSnapshot()).toBe("auto")

      const listenerA = vi.fn()
      const listenerB = vi.fn()
      const unsubA = subscribeAppShell(listenerA)
      const unsubB = subscribeAppShell(listenerB)

      expect(observeCount).toBe(1)
      expect(observedFilter).toEqual(["data-ui-shell"])

      const triggerMutation = () => {
        for (const cb of observerCallbacks) cb()
      }

      attrValue = "floating"
      triggerMutation()
      expect(getAppShellSnapshot()).toBe("floating")
      expect(listenerA).toHaveBeenCalledTimes(1)
      expect(listenerB).toHaveBeenCalledTimes(1)

      // Unchanged mutation does not re-notify listeners.
      triggerMutation()
      expect(listenerA).toHaveBeenCalledTimes(1)

      // Unknown attribute value resolves back to "auto".
      attrValue = "unknown"
      triggerMutation()
      expect(getAppShellSnapshot()).toBe("auto")
      expect(listenerA).toHaveBeenCalledTimes(2)

      unsubA()
      expect(disconnectCount).toBe(0)
      unsubB()
      expect(disconnectCount).toBe(1)

      // Late subscriber arriving after an attribute mutation but before the
      // MutationObserver microtask flushes must not suppress notification for
      // earlier subscribers (A-F11).
      attrValue = null
      const earlyListener = vi.fn()
      const lateListener = vi.fn()
      const unsubEarly = subscribeAppShell(earlyListener)
      attrValue = "inset"
      const unsubLate = subscribeAppShell(lateListener)
      triggerMutation()
      expect(earlyListener).toHaveBeenCalledTimes(1)
      expect(lateListener).toHaveBeenCalledTimes(1)
      unsubEarly()
      unsubLate()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("renders Marks standalone wrapper as a pure Server Component across finishes, finish='none', and div/section/figure elements", () => {
    const defaultMarks = renderToStaticMarkup(
      <Marks className="custom-marks">
        <div>Framed</div>
      </Marks>
    )
    expect(defaultMarks).toMatch(/^<div\b/)
    expect(defaultMarks).toContain('data-marks-frame=""')
    expect(defaultMarks).toContain('data-marks="crosshair"')
    expect(defaultMarks).toContain('class="relative custom-marks"')

    for (const finish of [
      "extend",
      "crosshair",
      "brackets",
      "crop",
      "dots",
    ] as const) {
      const rendered = renderToStaticMarkup(
        <Marks finish={finish}>
          <span>Content</span>
        </Marks>
      )
      expect(rendered).toContain('data-marks-frame=""')
      expect(rendered).toContain(`data-marks="${finish}"`)
    }

    const noneMarks = renderToStaticMarkup(
      <Marks finish="none" as="figure" className="my-fig">
        <figcaption>Caption</figcaption>
      </Marks>
    )
    expect(noneMarks).toMatch(/^<figure\b/)
    expect(noneMarks).toContain('data-marks-frame=""')
    expect(noneMarks).not.toContain("data-marks=")
    expect(noneMarks).toContain('class="relative my-fig"')

    const sectionMarks = renderToStaticMarkup(
      <Marks as="section" finish="crop">
        <p>Cropped</p>
      </Marks>
    )
    expect(sectionMarks).toMatch(/^<section\b/)
    expect(sectionMarks).toContain('data-marks-frame=""')
    expect(sectionMarks).toContain('data-marks="crop"')

    const marksSource = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), "marks.tsx"),
      "utf8"
    )
    expect(marksSource).not.toMatch(/["']use client["']/)
  })

  it("keeps all 10 Local Primitives completely free of runtime themercn imports and removes legacy bento-grid.tsx", () => {
    const primitivesDir = dirname(fileURLToPath(import.meta.url))
    expect(existsSync(join(primitivesDir, "bento-grid.tsx"))).toBe(false)

    const files = [
      "frame-props.ts",
      "section.tsx",
      "grid.tsx",
      "grid-vertices.tsx",
      "marks.tsx",
      "panel.tsx",
      "card-surface.tsx",
      "app-sidebar.tsx",
      "item-body.tsx",
      "well.tsx",
    ] as const

    for (const file of files) {
      const source = readFileSync(join(primitivesDir, file), "utf8")
      expect(source, `${file} must not import themercn`).not.toMatch(
        /from\s+["']themercn/
      )
      expect(
        source,
        `${file} must not dynamically import themercn`
      ).not.toMatch(/import\(\s*["']themercn/)
    }

    for (const rscFile of ["section.tsx", "grid.tsx", "marks.tsx"] as const) {
      const source = readFileSync(join(primitivesDir, rscFile), "utf8")
      expect(
        source,
        `${rscFile} must stay a pure Server Component`
      ).not.toMatch(/["']use client["']/)
    }
  })
})
