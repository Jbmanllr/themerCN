import * as React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

const mockPathname = vi.fn<() => string>(() => "/concepts")

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname(),
}))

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

interface CapturedToggleGroup {
  readonly ariaLabel: string
  readonly value?: readonly unknown[]
  readonly onValueChange?: (value: string[]) => void
}

interface CapturedToggle {
  readonly ariaLabel?: string
  readonly pressed?: boolean
  readonly onPressedChange?: (pressed: boolean) => void
}

interface CapturedButton {
  readonly label: string
  readonly disabled?: boolean
  readonly onClick?: () => void
}

const capturedSelects: CapturedSelect[] = []
const capturedSwitches: CapturedSwitch[] = []
const capturedToggleGroups: CapturedToggleGroup[] = []
const capturedToggles: CapturedToggle[] = []
const capturedButtons: CapturedButton[] = []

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

vi.mock("@workspace/ui/components/toggle-group", async () => {
  const actual = await vi.importActual<
    typeof import("@workspace/ui/components/toggle-group")
  >("@workspace/ui/components/toggle-group")
  return {
    ...actual,
    ToggleGroup: (props: React.ComponentProps<typeof actual.ToggleGroup>) => {
      capturedToggleGroups.push({
        ariaLabel: String(props["aria-label"] ?? ""),
        value: Array.isArray(props.value) ? props.value : undefined,
        onValueChange: props.onValueChange
          ? (next: string[]) => props.onValueChange?.(next, {} as never)
          : undefined,
      })
      return actual.ToggleGroup(props)
    },
  }
})

vi.mock("@workspace/ui/components/toggle", async () => {
  const actual = await vi.importActual<
    typeof import("@workspace/ui/components/toggle")
  >("@workspace/ui/components/toggle")
  return {
    ...actual,
    Toggle: (props: React.ComponentProps<typeof actual.Toggle>) => {
      capturedToggles.push({
        ariaLabel:
          typeof props["aria-label"] === "string"
            ? props["aria-label"]
            : undefined,
        pressed: props.pressed,
        onPressedChange: props.onPressedChange
          ? (pressed: boolean) => props.onPressedChange?.(pressed, {} as never)
          : undefined,
      })
      return actual.Toggle(props)
    },
  }
})

vi.mock("@workspace/ui/components/button", async () => {
  const actual = await vi.importActual<
    typeof import("@workspace/ui/components/button")
  >("@workspace/ui/components/button")
  return {
    ...actual,
    Button: (props: React.ComponentProps<typeof actual.Button>) => {
      const label = renderToStaticMarkup(<>{props.children}</>)
        .replace(/<[^>]+>/g, "")
        .trim()
      capturedButtons.push({
        label,
        disabled: props.disabled,
        onClick: props.onClick
          ? () =>
              props.onClick?.({
                preventDefault: () => undefined,
                stopPropagation: () => undefined,
              } as never)
          : undefined,
      })
      return actual.Button(props)
    },
  }
})

import ConceptsGridPage, {
  metadata as gridMetadata,
} from "@/app/concepts/grid/page"
import ConceptsItemsFramingPage, {
  metadata as itemsFramingMetadata,
} from "@/app/concepts/items-framing/page"
import ConceptsLayout from "@/app/concepts/layout"
import ConceptsAnatomyPage, {
  metadata as anatomyMetadata,
} from "@/app/concepts/page"
import { AnatomyInspector } from "@/components/concepts/anatomy-inspector"
import {
  ConceptCodeBlock,
  PageInspectorBar,
  SpotlightOverlay,
  SpotlightTag,
  isConceptRuleWidth,
  isItemRules,
  isOverlayOpacity,
  isPatternBreakOption,
  isSectionSpace,
  isSectionTone,
  type SpotlightInspector,
  type SpotlightLayerMeta,
} from "@/components/concepts/concept-controls"
import {
  CONCEPT_NAV_ITEMS,
  ConceptShell,
} from "@/components/concepts/concept-shell"
import { GridLab } from "@/components/concepts/grid-lab"
import { ItemsFramingLab } from "@/components/concepts/items-framing-lab"

function extractCodeSnippet(html: string): string {
  const match = html.match(
    /<pre[^>]*aria-label="Best-practice JSX snippet"[^>]*><code>([\s\S]*?)<\/code><\/pre>/
  )
  expect(match, "ConceptCodeSection snippet").not.toBeNull()
  return (match?.[1] ?? "")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#x27;", "'")
    .replaceAll("&amp;", "&")
}

function assertNoRetiredLayoutArtifacts(html: string, snippet?: string) {
  for (const forbidden of [
    "data-page=",
    "data-section-break=",
    "data-bleed=",
    "data-bare=",
    'data-edges="flush"',
    'edges="flush"',
  ]) {
    expect(html, `DOM must not contain ${forbidden}`).not.toContain(forbidden)
    if (snippet !== undefined) {
      expect(
        snippet,
        `JSX snippet must not contain ${forbidden}`
      ).not.toContain(forbidden)
    }
  }
}

afterEach(() => {
  capturedSelects.length = 0
  capturedSwitches.length = 0
  capturedToggleGroups.length = 0
  capturedToggles.length = 0
  capturedButtons.length = 0
  mockPathname.mockReturnValue("/concepts")
  vi.unstubAllGlobals()
})

describe("ConceptShell navigation & chrome contracts", () => {
  it("renders exactly 3 concept nav links (Layout, Grid & Marks, Items & Cards) with accurate aria-current and excludes retired /concepts/page-sections", () => {
    expect(CONCEPT_NAV_ITEMS.map((item) => [item.href, item.label])).toEqual([
      ["/concepts", "Layout"],
      ["/concepts/grid", "Grid & Marks"],
      ["/concepts/items-framing", "Items & Cards"],
    ])

    for (const activeRoute of [
      "/concepts",
      "/concepts/grid",
      "/concepts/items-framing",
    ]) {
      mockPathname.mockReturnValue(activeRoute)
      const html = renderToStaticMarkup(
        <ConceptShell>
          <div data-testid="concept-child">Child content</div>
        </ConceptShell>
      )

      const navMatch = html.match(
        /<nav[^>]*aria-label="Concept pages"[^>]*>([\s\S]*?)<\/nav>/
      )
      expect(navMatch, `nav on ${activeRoute}`).not.toBeNull()
      const navHtml = navMatch?.[1] ?? ""

      const hrefs = Array.from(
        navHtml.matchAll(/href="([^"]+)"/g),
        (match) => match[1] ?? ""
      )
      expect(hrefs).toEqual([
        "/concepts",
        "/concepts/grid",
        "/concepts/items-framing",
      ])
      expect(navHtml).toContain("Layout")
      expect(navHtml).toContain("Grid &amp; Marks")
      expect(navHtml).toContain("Items &amp; Cards")
      expect(navHtml).not.toContain("/concepts/page-sections")

      const activeLinks = Array.from(
        navHtml.matchAll(/<a[^>]*aria-current="page"[^>]*>/g),
        (match) => match[0] ?? ""
      )
      expect(activeLinks).toHaveLength(1)
      expect(activeLinks[0]).toContain(`href="${activeRoute}"`)

      expect(html).toContain('href="/"')
      expect(html).toContain('id="main"')
      expect(html).toContain('data-testid="concept-child"')
      expect(html).toContain('aria-label="Toggle text direction"')
      expect(html).toContain("Theme Editor")
    }
  })

  it("wires RTL toggle and Theme Editor button handlers", () => {
    const dispatched: unknown[] = []
    class FakeKeyboardEvent {
      readonly key: string
      constructor(_type: string, init: Record<string, unknown>) {
        this.key = String(init.key ?? "")
      }
    }
    vi.stubGlobal("KeyboardEvent", FakeKeyboardEvent)
    vi.stubGlobal("window", {
      dispatchEvent: (event: unknown) => {
        dispatched.push(event)
        return true
      },
    })

    renderToStaticMarkup(
      <ConceptShell>
        <div>Body</div>
      </ConceptShell>
    )

    const dirToggle = capturedToggles.find(
      (t) => t.ariaLabel === "Toggle text direction"
    )
    expect(dirToggle?.pressed).toBe(false)
    dirToggle?.onPressedChange?.(true)
    dirToggle?.onPressedChange?.(false)

    capturedButtons.find((b) => b.label === "Theme Editor")?.onClick?.()
    expect(dispatched).toHaveLength(1)
  })
})

describe("AnatomyInspector (/concepts) SSR, controls, and JSX snippet", () => {
  it("renders all 5 separated layout cases (flush stacked, framed spaced cards, inset flush grid, standalone loose grid, full-width rules + centered rails) with zero retired layout artifacts", () => {
    const html = renderToStaticMarkup(<AnatomyInspector />)
    const snippet = extractCodeSnippet(html)

    // 4 single-section cases + Case 5's 3 semantic <section> bands = 7 <section data-section="">;
    // Grids: Case 1 (4) + Case 2 (2) + Case 3 (2) + Case 4 (1) + Case 5 (5) = 14 Grids.
    expect(html.match(/<section[^>]*data-section=""/g)).toHaveLength(7)
    expect(html).toContain('data-section-tone="default"')
    expect(html).toContain('data-section-space="default"')
    expect(html).toContain('data-section-tone="muted"')
    expect(html).toContain('data-container=""')
    expect(html).toContain('data-container-width="default"')
    expect(html.match(/data-grid=""/g)).toHaveLength(14)
    expect(html).not.toContain("data-grid-padded")
    expect(html).toContain("Flush stacked grids")
    expect(html).toContain("Framed band with spaced cards")
    expect(html).toContain("Inset flush grid inside a padded cell")
    expect(html).toContain("Standalone unframed grid")
    expect(html).toContain("Full-width section rules")
    expect(html).toContain('data-testid="case-5-composition"')
    expect(html.match(/data-section-ruled="top bottom"/g)).toHaveLength(4)
    expect(html.match(/data-grid-frame="inline"/g)).toHaveLength(3)
    expect(html.match(/data-edges="inline"/g)).toHaveLength(3)
    expect(html).toContain('data-rules="rows cols"')
    expect(html).toContain('data-edges="all"')
    expect(html).toContain('data-marks="crosshair"')
    expect(html).toContain('data-grid-mark=""')
    expect(html).toContain("--mark-col:2;--mark-row:2")
    expect(html).toContain('data-pattern="hatched"')
    expect(html).toMatch(
      /role="list"[^>]*data-slot="item-group"[^>]*data-rules="rows"[^>]*data-edges="rounded"/
    )

    // Per-case JSX blocks + bottom Best-practice JSX cheat sheet.
    expect(html).toContain(
      'aria-label="Case 1 · Flush stacked grids JSX snippet"'
    )
    expect(html).toContain(
      'aria-label="Case 2 · Framed band with spaced cards JSX snippet"'
    )
    expect(html).toContain('aria-label="Case 3 · Inset flush grid JSX snippet"')
    expect(html).toContain('aria-label="Case 4 · Standalone grid JSX snippet"')
    expect(html).toContain(
      'aria-label="Case 5 · Full-width rules &amp; centered rails JSX snippet"'
    )
    expect(html).toContain('aria-label="Best-practice JSX"')
    expect(html).toContain("Copy JSX")
    expect(snippet).toContain("<Section>")
    expect(snippet).toContain("<Container>")
    expect(snippet).toContain(
      '<Grid columns={1} edges="all" marks="crosshair">'
    )
    expect(snippet).toContain(
      '<Grid columns={2} rules="rows cols" edges="all" marks="crosshair">'
    )
    expect(snippet).toContain("<GridMark col={2} row={2} />")
    expect(snippet).toContain('pattern="hatched"')
    expect(snippet).toContain(
      '<Grid columns={3} rules="rows cols" edges="all" marks="crosshair">'
    )
    expect(snippet).toContain(
      '<ItemGroup data-rules="rows" data-edges="rounded">'
    )
    expect(snippet).toContain('ruled="both"')
    expect(snippet).toContain('edges="inline"')
    expect(snippet).not.toContain("<Page")
    expect(snippet).not.toContain("<SectionBreak")

    assertNoRetiredLayoutArtifacts(html, snippet)
  })

  it("wires global scope switcher, all 5 case local selects, switches, spotlight chips, and Copy JSX / Reset handlers", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal("navigator", { clipboard: { writeText } })
    vi.stubGlobal("window", { setTimeout: vi.fn() })

    renderToStaticMarkup(<AnatomyInspector />)

    const scopeGroup = capturedToggleGroups.find(
      (g) => g.ariaLabel === "Layout parameter group"
    )
    expect(scopeGroup?.value).toEqual(["shell"])
    scopeGroup?.onValueChange?.(["lines"])
    scopeGroup?.onValueChange?.(["shell"])

    const rulesSelect = capturedSelects.find(
      (s) => s.ariaLabel === "Case 1 grid rules"
    )
    const edgesSelect = capturedSelects.find(
      (s) => s.ariaLabel === "Case 1 grid edges"
    )
    const c2CardSelect = capturedSelects.find(
      (s) => s.ariaLabel === "Case 2 card framing"
    )
    const c3InnerEdges = capturedSelects.find(
      (s) => s.ariaLabel === "Case 3 inner edges"
    )
    const c4ColsSelect = capturedSelects.find(
      (s) => s.ariaLabel === "Case 4 columns"
    )
    const c5RuledSelect = capturedSelects.find(
      (s) => s.ariaLabel === "Case 5 band rules"
    )
    const c5ToneSelect = capturedSelects.find(
      (s) => s.ariaLabel === "Case 5 band 1 tone"
    )
    const c5BreakSelect = capturedSelects.find(
      (s) => s.ariaLabel === "Case 5 pattern break"
    )
    const c5BreakHeightSelect = capturedSelects.find(
      (s) => s.ariaLabel === "Case 5 pattern break height"
    )
    const c5Band2RulesSelect = capturedSelects.find(
      (s) => s.ariaLabel === "Case 5 band 2 rules"
    )
    const c5RailMarksSelect = capturedSelects.find(
      (s) => s.ariaLabel === "Case 5 rail corners"
    )
    const c5FloatingSpaceSelect = capturedSelects.find(
      (s) => s.ariaLabel === "Case 5 floating space"
    )

    expect(rulesSelect?.value).toBe("rows cols")
    expect(edgesSelect?.value).toBe("all")
    expect(edgesSelect?.items?.map((i) => i.value)).toEqual([
      "all",
      "rounded",
      "none",
    ])
    expect(c2CardSelect?.value).toBe("stock")
    expect(c3InnerEdges?.value).toBe("all")
    expect(c4ColsSelect?.value).toBe("3")
    expect(c5RuledSelect?.value).toBe("both")
    expect(c5RuledSelect?.items?.map((i) => i.value)).toEqual([
      "both",
      "bottom",
      "none",
    ])
    expect(c5ToneSelect?.value).toBe("default")
    expect(c5BreakSelect?.value).toBe("hatched")
    expect(c5BreakHeightSelect?.value).toBe("default")
    expect(c5Band2RulesSelect?.value).toBe("rows cols")
    expect(c5RailMarksSelect?.value).toBe("crosshair")
    expect(c5RailMarksSelect?.items?.map((i) => i.value)).toEqual([
      "crosshair",
      "dots",
      "brackets",
      "none",
    ])
    expect(c5FloatingSpaceSelect?.value).toBe("default")

    rulesSelect?.onValueChange?.("rows")
    rulesSelect?.onValueChange?.(null)
    edgesSelect?.onValueChange?.("rounded")
    edgesSelect?.onValueChange?.(null)
    c2CardSelect?.onValueChange?.("segmented")
    c3InnerEdges?.onValueChange?.("rounded")
    c4ColsSelect?.onValueChange?.("4")
    c5RuledSelect?.onValueChange?.("bottom")
    c5RuledSelect?.onValueChange?.(null)
    c5ToneSelect?.onValueChange?.("muted")
    c5BreakSelect?.onValueChange?.("dotted")
    c5BreakHeightSelect?.onValueChange?.("lg")
    c5Band2RulesSelect?.onValueChange?.("cols")
    c5RailMarksSelect?.onValueChange?.("dots")
    c5RailMarksSelect?.onValueChange?.(null)
    c5FloatingSpaceSelect?.onValueChange?.("lg")

    // Exercise every mounted Select handler across all 5 cases (valid next option + null guard).
    for (const select of capturedSelects) {
      const next = select.items?.find((item) => item.value !== select.value)
      if (next !== undefined) select.onValueChange?.(next.value)
      select.onValueChange?.(null)
    }

    const opacitySelect = capturedSelects.find(
      (s) => s.ariaLabel === "Overlay opacity"
    )
    expect(opacitySelect?.value).toBe("100")
    expect(opacitySelect?.items?.map((i) => i.value)).toEqual([
      "25",
      "50",
      "75",
      "100",
    ])
    opacitySelect?.onValueChange?.("50")

    expect(capturedSwitches).toHaveLength(5)
    const sideGuttersSwitch = capturedSwitches.find((sw) =>
      sw.id?.endsWith("-c5-gutters")
    )
    expect(sideGuttersSwitch?.checked).toBe(false)
    sideGuttersSwitch?.onCheckedChange?.(true)
    for (const sw of capturedSwitches.filter(
      (item) => item !== sideGuttersSwitch
    )) {
      expect(sw.checked).toBe(true)
      sw.onCheckedChange?.(false)
    }

    const highlightGroup = capturedToggleGroups.find(
      (g) => g.ariaLabel === "Highlight element"
    )
    highlightGroup?.onValueChange?.(["grid"])
    highlightGroup?.onValueChange?.([])

    capturedToggles[0]?.onPressedChange?.(true)
    capturedButtons.find((b) => b.label === "Reset")?.onClick?.()
    capturedButtons.find((b) => b.label === "Copy JSX")?.onClick?.()
    await Promise.resolve()
    expect(writeText).toHaveBeenCalledTimes(1)
    expect(writeText.mock.calls[0]?.[0]).toContain('pattern="hatched"')
  })
})

describe("GridLab (/concepts/grid) SSR, controls, and JSX snippet", () => {
  it("renders Section + Container + 3-col Grid + GridMarks + hatched filler Cell + ConceptCodeSection with 0-JS default", () => {
    const html = renderToStaticMarkup(<GridLab />)
    const snippet = extractCodeSnippet(html)

    expect(html).toContain('data-section=""')
    expect(html).toContain('data-container=""')
    expect(html).toContain('data-container-width="default"')
    expect(html).toContain('data-grid=""')
    expect(html).toContain("--_cols:3")
    expect(html).toContain("--span:2")
    expect(html).toContain('data-rules="rows cols"')
    expect(html).toContain('data-edges="all"')
    expect(html).toContain('data-marks="crosshair"')
    expect(html).toContain('data-grid-mark=""')
    expect(html).toContain("--mark-col:2;--mark-row:2")
    expect(html).toContain("--mark-col:3;--mark-row:2")
    expect(html).toContain('data-pattern="hatched"')
    expect(html).not.toContain('data-mark-layer="vertices"')

    expect(html).toContain('aria-label="Best-practice JSX"')
    expect(snippet).toContain("<Section>")
    expect(snippet).toContain("<Container>")
    expect(snippet).toContain(
      '<Grid columns={3} rules="rows cols" edges="all" marks="crosshair">'
    )
    expect(snippet).toContain("<GridMark col={2} row={2} />")
    expect(snippet).toContain("<GridMark col={3} row={2} />")
    expect(snippet).toContain('pattern="hatched"')
    expect(snippet).not.toContain("GridVertices")

    assertNoRetiredLayoutArtifacts(html, snippet)
  })

  it("wires Grid parameter group switcher, default Grid selects (columns, rules, edges), and Reset", () => {
    renderToStaticMarkup(<GridLab />)

    const scopeGroup = capturedToggleGroups.find(
      (g) => g.ariaLabel === "Grid parameter group"
    )
    expect(scopeGroup?.value).toEqual(["grid"])
    scopeGroup?.onValueChange?.(["marks"])
    scopeGroup?.onValueChange?.(["cell"])
    scopeGroup?.onValueChange?.(["container"])

    const colsSelect = capturedSelects.find(
      (s) => s.ariaLabel === "Grid lab columns"
    )
    const rulesSelect = capturedSelects.find(
      (s) => s.ariaLabel === "Grid lab rules"
    )
    const edgesSelect = capturedSelects.find(
      (s) => s.ariaLabel === "Grid lab edges"
    )

    expect(colsSelect?.value).toBe("3")
    expect(colsSelect?.items?.map((i) => i.value)).toEqual(["2", "3", "4"])
    expect(rulesSelect?.value).toBe("rows cols")
    expect(edgesSelect?.value).toBe("all")
    expect(edgesSelect?.items?.map((i) => i.value)).toEqual([
      "all",
      "rounded",
      "none",
    ])

    colsSelect?.onValueChange?.("4")
    colsSelect?.onValueChange?.(null)
    rulesSelect?.onValueChange?.("rows")
    rulesSelect?.onValueChange?.(null)
    edgesSelect?.onValueChange?.("rounded")
    edgesSelect?.onValueChange?.(null)

    capturedButtons.find((b) => b.label === "Reset")?.onClick?.()
  })
})

describe("ItemsFramingLab (/concepts/items-framing) SSR, controls, and JSX snippet", () => {
  it("renders Section + Container + transversal ItemGroup/Table/Accordion + framed Card + ConceptCodeSection", () => {
    const html = renderToStaticMarkup(<ItemsFramingLab />)
    const snippet = extractCodeSnippet(html)

    expect(html).toContain('data-section=""')
    expect(html).toContain('data-container=""')
    expect(html).toContain('data-container-width="default"')

    expect(html).toMatch(
      /role="list"[^>]*data-slot="item-group"[^>]*data-rules="rows"[^>]*data-edges="rounded"/
    )
    expect(html).toMatch(
      /data-slot="table"[^>]*data-rules="rows cols"[^>]*data-edges="rounded"/
    )
    expect(html).toMatch(
      /data-slot="accordion"[^>]*data-rules="rows"[^>]*data-edges="rounded"/
    )
    expect(html).toContain('data-ui-framing="e-split h-segmented f-segmented"')
    expect(html).toContain('data-slot="card"')

    expect(html).toContain('aria-label="Best-practice JSX"')
    expect(snippet).toContain(
      '<ItemGroup data-rules="rows" data-edges="rounded">'
    )
    expect(snippet).toContain(
      '<Table data-rules="rows cols" data-edges="rounded">'
    )
    expect(snippet).toContain(
      '<Accordion data-rules="rows" data-edges="rounded">'
    )
    expect(snippet).toContain('{...frameProps("segmented")}')

    assertNoRetiredLayoutArtifacts(html, snippet)
  })

  it("wires all 6 inline Select controls with explicit Base UI items and Reset", () => {
    renderToStaticMarkup(<ItemsFramingLab />)

    const expected: Record<
      string,
      {
        readonly value: string
        readonly values: readonly string[]
        readonly next: string
      }
    > = {
      "Items lab rules": {
        value: "rows",
        values: ["none", "rows"],
        next: "none",
      },
      "Items lab table rules": {
        value: "rows cols",
        values: ["none", "rows", "rows cols"],
        next: "rows",
      },
      "Items lab edges": {
        value: "rounded",
        values: ["none", "all", "rounded"],
        next: "all",
      },
      "Items lab rule style": {
        value: "solid",
        values: ["solid", "dashed", "dotted"],
        next: "dashed",
      },
      "Items lab rule width": {
        value: "theme",
        values: ["theme", "0.5px", "1px", "2px"],
        next: "2px",
      },
      "Items lab card framing": {
        value: "segmented",
        values: ["stock", "segmented", "nested", "outboard", "detached"],
        next: "nested",
      },
      "Overlay opacity": {
        value: "100",
        values: ["25", "50", "75", "100"],
        next: "50",
      },
    }

    expect(capturedSelects).toHaveLength(7)
    for (const [label, spec] of Object.entries(expected)) {
      const select = capturedSelects.find((s) => s.ariaLabel === label)
      expect(select, `select ${label}`).toBeDefined()
      expect(select?.value).toBe(spec.value)
      expect(select?.items?.map((i) => i.value)).toEqual([...spec.values])
      select?.onValueChange?.(spec.next)
      select?.onValueChange?.(null)
    }

    capturedButtons.find((b) => b.label === "Reset")?.onClick?.()
  })
})

describe("Concept route modules & shared inspector controls", () => {
  it("renders all 4 /concepts Next.js route wrappers with accurate page metadata", () => {
    expect(anatomyMetadata.title).toBe("Layout")
    expect(gridMetadata.title).toBe("2D Grid & Marks")
    expect(itemsFramingMetadata.title).toBe("Items & Card Framing")

    const layoutHtml = renderToStaticMarkup(
      <ConceptsLayout>
        <ConceptsAnatomyPage />
      </ConceptsLayout>
    )
    expect(layoutHtml).toContain('aria-label="Concept pages"')
    expect(layoutHtml).toContain("One line engine: Grid")

    const gridPageHtml = renderToStaticMarkup(<ConceptsGridPage />)
    expect(gridPageHtml).toContain("2D Grid &amp; Marks")

    const itemsPageHtml = renderToStaticMarkup(<ConceptsItemsFramingPage />)
    expect(itemsPageHtml).toContain("Items, Table, Accordion &amp; Card")
  })

  it("renders SpotlightOverlay, SpotlightTag, ConceptCodeBlock, type guards, and all 4 PageInspectorBar status strip modes", async () => {
    expect(isConceptRuleWidth("1px")).toBe(true)
    expect(isConceptRuleWidth("3px")).toBe(false)
    expect(isSectionTone("inverted")).toBe(true)
    expect(isSectionTone("other")).toBe(false)
    expect(isSectionSpace("lg")).toBe(true)
    expect(isSectionSpace("xl")).toBe(false)
    expect(isPatternBreakOption("dotted")).toBe(true)
    expect(isPatternBreakOption("striped")).toBe(false)
    expect(isItemRules("rows")).toBe(true)
    expect(isItemRules("cols")).toBe(false)
    expect(isOverlayOpacity("75")).toBe(true)
    expect(isOverlayOpacity("99")).toBe(false)

    expect(
      renderToStaticMarkup(
        <SpotlightOverlay visible={false} overlayClass="ring-1" />
      )
    ).toBe("")
    expect(
      renderToStaticMarkup(
        <SpotlightOverlay visible overlayClass="ring-1" opacity="50" />
      )
    ).toContain("opacity-50")
    expect(
      renderToStaticMarkup(
        <SpotlightTag
          visible={false}
          label="<Grid>"
          badgeClass="border"
          positionClass="top-1"
        />
      )
    ).toBe("")
    expect(
      renderToStaticMarkup(
        <SpotlightTag
          visible
          label="<Grid>"
          badgeClass="border"
          positionClass="top-1"
          opacity="75"
        />
      )
    ).toContain("&lt;Grid&gt;")

    const layers: readonly SpotlightLayerMeta<"grid" | "cell">[] = [
      {
        id: "grid",
        tag: "<Grid>",
        summary: "Draws lines.",
        tokens: "rules · edges",
        dotClass: "bg-violet-500",
        overlayClass: "ring-1",
        badgeClass: "border",
      },
      {
        id: "cell",
        tag: "<Cell>",
        summary: "Owns padding.",
        tokens: "padded · span",
        dotClass: "bg-rose-500",
        overlayClass: "ring-1",
        badgeClass: "border",
      },
    ]

    const makeInspector = (
      overrides: Partial<SpotlightInspector<"grid" | "cell">>
    ): SpotlightInspector<"grid" | "cell"> => ({
      activeId: null,
      pinnedId: null,
      inspectAll: false,
      hoverInspect: true,
      overlayOpacity: "100",
      isLit: () => false,
      setHovered: vi.fn(),
      togglePin: vi.fn(),
      toggleInspectAll: vi.fn(),
      setHoverInspect: vi.fn(),
      setOverlayOpacity: vi.fn(),
      clear: vi.fn(),
      reset: vi.fn(),
      hoverProps: () => ({
        onMouseOver: vi.fn(),
        onMouseOut: vi.fn(),
        onClick: vi.fn(),
      }),
      ...overrides,
    })

    const allHtml = renderToStaticMarkup(
      <PageInspectorBar
        layers={layers}
        inspector={makeInspector({ inspectAll: true })}
        onReset={vi.fn()}
        idleHint="Idle hint"
        controls={<span>Controls</span>}
      />
    )
    expect(allHtml).toContain("All elements outlined on the live page below.")

    const activeHtml = renderToStaticMarkup(
      <PageInspectorBar
        layers={layers}
        inspector={makeInspector({ activeId: "grid", pinnedId: "grid" })}
        onReset={vi.fn()}
        idleHint="Idle hint"
        controls={<span>Controls</span>}
      />
    )
    expect(activeHtml).toContain("Draws lines.")
    expect(activeHtml).toContain("rules · edges")

    const hoverOffHtml = renderToStaticMarkup(
      <PageInspectorBar
        layers={layers}
        inspector={makeInspector({ hoverInspect: false })}
        onReset={vi.fn()}
        idleHint="Idle hint"
        controls={<span>Controls</span>}
      />
    )
    expect(hoverOffHtml).toContain("Hover overlay is off.")

    const timers: Array<() => void> = []
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal("navigator", { clipboard: { writeText } })
    vi.stubGlobal("window", {
      setTimeout: (cb: () => void) => {
        timers.push(cb)
        return 1
      },
    })
    capturedButtons.length = 0
    renderToStaticMarkup(
      <ConceptCodeBlock
        title="Snippet"
        note="Copyable note"
        code="<Grid edges='inline' />"
      />
    )
    capturedButtons.find((b) => b.label === "Copy JSX")?.onClick?.()
    await Promise.resolve()
    expect(writeText).toHaveBeenCalledWith("<Grid edges='inline' />")
    timers.forEach((cb) => cb())
  })
})
