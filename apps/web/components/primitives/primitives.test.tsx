import { readFileSync } from "node:fs"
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
import {
  BentoGrid,
  computeBentoVertices,
  observeBentoGridVertices,
} from "./bento-grid"
import { CardSurface } from "./card-surface"
import {
  ENVELOPE_COMPATIBLE_CAPS,
  FRAME_CAPS,
  FRAME_ENVELOPES,
  FRAMING_PRESET_RECIPES,
  coerceFrameComposition,
  frameProps,
} from "./frame-props"
import { ItemBody } from "./item-body"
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
  Section,
  SectionAction,
  SectionBreak,
  SectionContainer,
  SectionContent,
  SectionDescription,
  SectionEyebrow,
  SectionFooter,
  SectionHeader,
  SectionRail,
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

  it("renders BentoGrid as gapped by default and omits corner marks unless seamless", () => {
    const gapped = renderToStaticMarkup(
      <BentoGrid marks="crosshair">
        <div>Cell</div>
      </BentoGrid>
    )

    expect(gapped).toContain('data-grid="gapped"')
    expect(gapped).not.toContain("data-grid-marks")
    expect(gapped).not.toContain("data-grid-mark=")
  })

  it("renders BentoGrid seamless with 4 out-of-flow corner marks for every finish and omits the rounded frame wrapper", () => {
    for (const finish of [
      "extend",
      "crosshair",
      "brackets",
      "crop",
      "dots",
    ] as const) {
      const seamless = renderToStaticMarkup(
        <BentoGrid variant="seamless" marks={finish} className="grid-cols-2">
          <div>Cell A</div>
          <div>Cell B</div>
        </BentoGrid>
      )

      expect(seamless).toContain('data-grid="seamless"')
      expect(seamless).toContain(`data-grid-marks="${finish}"`)
      expect(seamless).not.toContain('data-grid-frame="rounded"')
      for (const corner of ["tl", "tr", "bl", "br"]) {
        expect(seamless).toContain(`data-grid-mark="${corner}"`)
      }
      expect(seamless.match(/aria-hidden="true"/g)).toHaveLength(4)
      expect(seamless).not.toContain("size-2.5")
      expect(seamless).toContain("grid-cols-2")
    }
  })

  it("computes exact 9-role topological vertices and open-edge exposure for complex asymmetric and orphan BentoGrid layouts", () => {
    // 7-cell asymmetric 4-column bento grid:
    // Row 0-1: A (col 0..2, row 0..2), B (col 2..3, row 0..1), C (col 3..4, row 0..1)
    //          D (col 2..3, row 1..2), E (col 3..4, row 1..2)
    // Row 2:   F (col 0..1, row 2..3), G (col 1..4, row 2..3)
    const vertices = computeBentoVertices([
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
    const orphan = computeBentoVertices([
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
    const fractional = computeBentoVertices([
      { left: 0, top: 0, right: 372.328125, bottom: 171 },
      { left: 372.328125, top: 0, right: 744.65625, bottom: 171 },
      { left: 744.65625, top: 0, right: 1117, bottom: 171 },
    ])
    expect(fractional.filter((v) => v.role === "b").map((v) => v.x)).toEqual([
      372.328125, 744.65625,
    ])

    // 1px jitter snaps cleanly to the cluster midpoint without duplicate vertices
    const snapped = computeBentoVertices([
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

  it("observes seamless BentoGrid vertices with subpixel rect measurement, scale normalization, offset fallback, ResizeObserver/MutationObserver/dir updates, and nesting guard", () => {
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
      // 1. Nested seamless grid short-circuits with zero observers
      const nestedGrid = new FakeHTMLElement()
      nestedGrid.parentElement = { closest: () => ({}) }
      const nestedCb = vi.fn()
      const nestedCleanup = observeBentoGridVertices(
        nestedGrid as unknown as HTMLDivElement,
        nestedCb
      )
      expect(nestedCb).not.toHaveBeenCalled()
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
      const markEl = new FakeHTMLElement()
      markEl.attrs.set("data-grid-mark", "tl")
      grid.children.push(cellA, cellB, cellC, markEl)

      const snapshots: Array<readonly { x: number; role: string }[] | null> = []
      const teardown = observeBentoGridVertices(
        grid as unknown as HTMLDivElement,
        (next) => snapshots.push(next)
      )

      expect(snapshots).toHaveLength(1)
      expect(snapshots[0]).toHaveLength(8)
      expect(
        snapshots[0]?.filter((v) => v.role === "b").map((v) => v.x)
      ).toEqual([372.328125, 744.65625])
      // Grid + 3 real cells observed (mark span excluded)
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
        { type: "childList", addedNodes: [extra, markEl], removedNodes: [] },
      ])
      expect(roObserved.includes(extra)).toBe(true)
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

  it("wraps standalone rounded seamless BentoGrid in data-grid-frame='rounded' (forwarding style & frameClassName) and supports flush edge-to-edge mode without wrapper", () => {
    const seamless = renderToStaticMarkup(
      <BentoGrid
        variant="seamless"
        frameClassName="mt-4"
        className="grid-cols-3"
        style={{ "--grid-border-width": "2px" } as CSSProperties}
      >
        <div>Cell</div>
      </BentoGrid>
    )

    expect(seamless).toContain('data-grid-frame="rounded"')
    expect(seamless).toMatch(
      /data-grid-frame="rounded" class="mt-4" style="--grid-border-width:2px"/
    )
    expect(seamless).toContain('data-grid="seamless"')
    expect(seamless).not.toContain("data-grid-framed")
    expect(seamless).toContain("grid-cols-3")
    expect(seamless).not.toContain("data-grid-marks")
    expect(seamless).not.toContain("data-grid-mark=")
    expect(seamless).not.toContain("data-grid-flush")

    const flushSeamless = renderToStaticMarkup(
      <BentoGrid variant="seamless" flush>
        <div>Cell A</div>
        <div>Cell B</div>
      </BentoGrid>
    )
    expect(flushSeamless).toContain('data-grid="seamless"')
    expect(flushSeamless).toContain('data-grid-flush="true"')
    expect(flushSeamless).not.toContain('data-grid-frame="rounded"')

    const flushGapped = renderToStaticMarkup(
      <BentoGrid variant="gapped" flush>
        <div>Cell</div>
      </BentoGrid>
    )
    expect(flushGapped).toContain('data-grid="gapped"')
    expect(flushGapped).not.toContain("data-grid-flush")
    expect(flushGapped).not.toContain('data-grid-frame="rounded"')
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

  it("renders style-agnostic SectionRail and Section compound family with orthogonal 2x2 guide, corner marks, flush content, and zero Theme data-ui-* coupling", () => {
    const html = renderToStaticMarkup(
      <SectionRail guide="grid" marks="extend" width="wide">
        <Section
          id="sec-editorial"
          tone="muted"
          layout="contained"
          rhythm="lg"
          guide="rails"
          marks="none"
          className="custom-band"
        >
          <SectionContainer size="narrow">
            <SectionHeader align="center">
              <SectionEyebrow>01 · Editorial</SectionEyebrow>
              <SectionTitle as="h2">Open by Default</SectionTitle>
              <SectionDescription>
                Macro page band without Meso Card or Panel box chrome.
              </SectionDescription>
              <SectionAction>
                <span>Explore</span>
              </SectionAction>
            </SectionHeader>
            <SectionContent frame="flush">
              <BentoGrid variant="seamless" flush>
                <div>Cell</div>
              </BentoGrid>
            </SectionContent>
            <SectionFooter frame="ruled">
              <span>Footer note</span>
            </SectionFooter>
          </SectionContainer>
        </Section>
        <Section id="sec-forced-marks" marks="brackets">
          <SectionContainer>
            <SectionContent frame="ruled">
              <p>Forced marks</p>
            </SectionContent>
          </SectionContainer>
        </Section>
      </SectionRail>
    )

    expect(html).toContain('data-frame="rail"')
    expect(html).toContain('data-rail-width="wide"')
    expect(html).toContain('data-rail-guide="grid"')
    expect(html).toContain('data-rail-marks="extend"')
    expect(html).not.toContain("data-ui-page")
    expect(html).not.toContain("data-ui-framing")
    expect(html).toContain('data-frame="section"')
    expect(html).toContain('data-section-tone="muted"')
    expect(html).toContain('data-section-layout="contained"')
    expect(html).toContain('data-section-rhythm="lg"')
    expect(html).toContain('data-section-guide="rails"')
    expect(html).toContain('data-section-marks="none"')
    expect(html).toContain('data-section-marks="brackets"')
    expect(html).toContain("custom-band")
    expect(html).toContain('data-frame-part="section-container"')
    expect(html).toContain('data-container-size="narrow"')
    expect(html).toContain("@container/section")
    expect(html).toContain('data-frame-part="section-header"')
    expect(html).toContain('data-section-align="center"')
    expect(html).toContain('data-frame-part="section-eyebrow"')
    expect(html).toContain('data-frame-part="section-title"')
    expect(html).toContain('data-frame-part="section-description"')
    expect(html).toContain('data-frame-part="section-action"')
    expect(html).toContain('data-frame-part="section-content"')
    expect(html).toContain('data-content-frame="flush"')
    expect(html).toContain('data-content-frame="ruled"')
    expect(html).toContain('data-grid-flush="true"')
    expect(html).toContain('data-frame-part="section-footer"')
    expect(html).toContain('data-footer-frame="ruled"')

    const defaults = renderToStaticMarkup(
      <SectionRail>
        <Section as="div">
          <SectionContainer container={false}>
            <SectionContent>Plain</SectionContent>
          </SectionContainer>
        </Section>
      </SectionRail>
    )
    expect(defaults).not.toContain("data-rail-guide=")
    expect(defaults).not.toContain("data-rail-marks=")
    expect(defaults).not.toContain("data-section-guide=")
    expect(defaults).not.toContain("data-section-marks=")
    expect(defaults).not.toContain("data-ui-page=")
    expect(defaults).not.toContain("@container/section")
  })

  it("renders strictly void SectionBreak with ADR 0004 attributes, decorative/separator semantics, sizes, and variants (zero <hr> or inline style)", () => {
    const defaultGap = renderToStaticMarkup(<SectionBreak />)
    expect(defaultGap).toMatch(/^<div\b[^>]*><\/div>$/)
    expect(defaultGap).not.toContain("<hr")
    expect(defaultGap).not.toContain("style=")
    expect(defaultGap).toContain('data-frame-part="section-break"')
    expect(defaultGap).toContain('data-section-break="gap"')
    expect(defaultGap).not.toContain("data-section-break-size=")
    expect(defaultGap).toContain('aria-hidden="true"')
    expect(defaultGap).not.toContain("role=")
    expect(defaultGap).not.toContain("aria-orientation=")
    expect(defaultGap).toContain("group/section-break")
    expect(defaultGap).toContain("relative block w-full shrink-0")

    const railsSm = renderToStaticMarkup(
      <SectionBreak
        variant="rails"
        size="sm"
        className="h-16"
        data-testid="break-rails"
      />
    )
    expect(railsSm).toContain('data-frame-part="section-break"')
    expect(railsSm).toContain('data-section-break="rails"')
    expect(railsSm).toContain('data-section-break-size="sm"')
    expect(railsSm).toContain('aria-hidden="true"')
    expect(railsSm).toContain('data-testid="break-rails"')
    expect(railsSm).toContain("h-16")

    const hatchedLgSeparator = renderToStaticMarkup(
      <SectionBreak
        variant="hatched"
        size="lg"
        decorative={false}
        id="chapter-break"
      />
    )
    expect(hatchedLgSeparator).toMatch(/^<div\b[^>]*><\/div>$/)
    expect(hatchedLgSeparator).toContain('data-frame-part="section-break"')
    expect(hatchedLgSeparator).toContain('data-section-break="hatched"')
    expect(hatchedLgSeparator).toContain('data-section-break-size="lg"')
    expect(hatchedLgSeparator).not.toContain("aria-hidden=")
    expect(hatchedLgSeparator).toContain('role="separator"')
    expect(hatchedLgSeparator).toContain('aria-orientation="horizontal"')
    expect(hatchedLgSeparator).toContain('id="chapter-break"')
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

  it("keeps all 8 Local Primitives completely free of runtime themercn imports", () => {
    const primitivesDir = dirname(fileURLToPath(import.meta.url))
    const files = [
      "frame-props.ts",
      "section.tsx",
      "panel.tsx",
      "card-surface.tsx",
      "app-sidebar.tsx",
      "item-body.tsx",
      "bento-grid.tsx",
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
  })
})
