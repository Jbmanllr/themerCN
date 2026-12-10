import * as React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

interface CapturedToggleGroup {
  readonly ariaLabel: string
  readonly onValueChange?: (value: string[]) => void
}

interface CapturedButton {
  readonly testId?: string
  readonly ariaLabel?: string
  readonly label: string
  readonly onClick?: () => void
}

interface CapturedSwitch {
  readonly id?: string
  readonly onCheckedChange?: (checked: boolean) => void
}

interface CapturedSelect {
  readonly ariaLabel?: string
  readonly value?: string
  readonly items?: readonly { readonly value: string; readonly label: string }[]
  readonly disabledValues: readonly string[]
  readonly onValueChange?: (value: string | null) => void
}

interface CapturedTabs {
  readonly value?: string
  readonly onValueChange?: (value: string) => void
}

interface CapturedToggle {
  readonly pressed?: boolean
  readonly onPressedChange?: (pressed: boolean) => void
}

interface CapturedInput {
  readonly ariaLabel: string
  readonly onChange?: (value: string) => void
}

interface CapturedSidebarButton {
  readonly label: string
  readonly onClick?: () => void
}

const capturedToggleGroups: CapturedToggleGroup[] = []
const capturedToggles: CapturedToggle[] = []
const capturedButtons: CapturedButton[] = []
const capturedSwitches: CapturedSwitch[] = []
const capturedSelects: CapturedSelect[] = []
const capturedTabs: CapturedTabs[] = []
const capturedInputs: CapturedInput[] = []
const capturedSidebarButtons: CapturedSidebarButton[] = []

vi.mock("@workspace/ui/components/toggle-group", async () => {
  const actual = await vi.importActual<
    typeof import("@workspace/ui/components/toggle-group")
  >("@workspace/ui/components/toggle-group")
  return {
    ...actual,
    ToggleGroup: (props: React.ComponentProps<typeof actual.ToggleGroup>) => {
      capturedToggleGroups.push({
        ariaLabel: String(props["aria-label"] ?? ""),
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
      const testId =
        "data-testid" in props && typeof props["data-testid"] === "string"
          ? props["data-testid"]
          : undefined
      const ariaLabel =
        "aria-label" in props && typeof props["aria-label"] === "string"
          ? props["aria-label"]
          : undefined
      const label = renderToStaticMarkup(<>{props.children}</>).replace(
        /<[^>]+>/g,
        ""
      )
      capturedButtons.push({
        testId,
        ariaLabel,
        label: label.trim(),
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

vi.mock("@workspace/ui/components/switch", async () => {
  const actual = await vi.importActual<
    typeof import("@workspace/ui/components/switch")
  >("@workspace/ui/components/switch")
  return {
    ...actual,
    Switch: (props: React.ComponentProps<typeof actual.Switch>) => {
      capturedSwitches.push({
        id: props.id,
        onCheckedChange: props.onCheckedChange
          ? (checked: boolean) => props.onCheckedChange?.(checked, {} as never)
          : undefined,
      })
      return actual.Switch(props)
    },
  }
})

function inspectSelectChildren(node: React.ReactNode): {
  ariaLabel?: string
  disabledValues: string[]
} {
  let ariaLabel: string | undefined
  const disabledValues: string[] = []
  const visit = (child: React.ReactNode) => {
    React.Children.forEach(child, (el) => {
      if (!React.isValidElement(el)) return
      const props = el.props as Record<string, unknown>
      if (ariaLabel === undefined && typeof props["aria-label"] === "string") {
        ariaLabel = props["aria-label"]
      }
      if (props.disabled === true && typeof props.value === "string") {
        disabledValues.push(props.value)
      }
      if (props.children !== undefined) {
        visit(props.children as React.ReactNode)
      }
    })
  }
  visit(node)
  return { ariaLabel, disabledValues }
}

vi.mock("@workspace/ui/components/select", async () => {
  const actual = await vi.importActual<
    typeof import("@workspace/ui/components/select")
  >("@workspace/ui/components/select")
  return {
    ...actual,
    Select: (props: React.ComponentProps<typeof actual.Select>) => {
      const inspected = inspectSelectChildren(props.children)
      capturedSelects.push({
        ariaLabel: inspected.ariaLabel,
        value: typeof props.value === "string" ? props.value : undefined,
        items: Array.isArray(props.items)
          ? (props.items as readonly {
              readonly value: string
              readonly label: string
            }[])
          : undefined,
        disabledValues: inspected.disabledValues,
        onValueChange: props.onValueChange
          ? (value: string | null) => props.onValueChange?.(value, {} as never)
          : undefined,
      })
      return actual.Select(props)
    },
  }
})

vi.mock("@workspace/ui/components/input-group", async () => {
  const actual = await vi.importActual<
    typeof import("@workspace/ui/components/input-group")
  >("@workspace/ui/components/input-group")
  return {
    ...actual,
    InputGroupInput: (
      props: React.ComponentProps<typeof actual.InputGroupInput>
    ) => {
      capturedInputs.push({
        ariaLabel: String(props["aria-label"] ?? ""),
        onChange: props.onChange
          ? (value: string) =>
              props.onChange?.({
                target: { value },
              } as React.ChangeEvent<HTMLInputElement>)
          : undefined,
      })
      return actual.InputGroupInput(props)
    },
  }
})

vi.mock("@workspace/ui/components/sidebar", async () => {
  const actual = await vi.importActual<
    typeof import("@workspace/ui/components/sidebar")
  >("@workspace/ui/components/sidebar")
  return {
    ...actual,
    SidebarMenuButton: (
      props: React.ComponentProps<typeof actual.SidebarMenuButton>
    ) => {
      capturedSidebarButtons.push({
        label: typeof props.tooltip === "string" ? props.tooltip : "",
        onClick: props.onClick
          ? () =>
              props.onClick?.({
                preventDefault: () => undefined,
              } as unknown as React.MouseEvent<HTMLButtonElement>)
          : undefined,
      })
      return <actual.SidebarMenuButton {...props} />
    },
  }
})

vi.mock("@workspace/ui/components/tabs", async () => {
  const actual = await vi.importActual<
    typeof import("@workspace/ui/components/tabs")
  >("@workspace/ui/components/tabs")
  return {
    ...actual,
    Tabs: (props: React.ComponentProps<typeof actual.Tabs>) => {
      capturedTabs.push({
        value: typeof props.value === "string" ? props.value : undefined,
        onValueChange: props.onValueChange
          ? (value: string) => props.onValueChange?.(value, {} as never)
          : undefined,
      })
      return actual.Tabs(props)
    },
    TabsContent: (props: React.ComponentProps<typeof actual.TabsContent>) =>
      actual.TabsContent({ ...props, keepMounted: true }),
  }
})

import {
  CanvasLayoutProvider,
  useCanvasLayout,
  type CanvasLayoutContextValue,
} from "@/components/playground/canvas-layout-context"
import { CanvasStudioBar } from "@/components/playground/canvas-studio-bar"
import { FramingComposer } from "@/components/playground/framing-composer"
import { FramingTupleControls } from "@/components/playground/framing-tuple-controls"
import {
  PanelFramingSelect,
  PlaygroundSection,
} from "@/components/playground/playground-section"
import { CuratedPlayground } from "@/components/playground/playground-shell"
import { SectionActions } from "@/components/playground/section-actions"
import { SectionData } from "@/components/playground/section-data"
import { SectionFraming } from "@/components/playground/section-framing"
import { SectionHero } from "@/components/playground/section-hero"
import { SectionLayers } from "@/components/playground/section-layers"
import { SectionFeedback } from "@/components/playground/section-media-feedback"
import { SectionOverlays } from "@/components/playground/section-overlays"
import { SectionScopes } from "@/components/playground/section-scopes"
import { SurfaceOpticsLab } from "@/components/playground/surface-optics-lab"
import { FRAMING_PRESET_RECIPES } from "@/components/primitives/frame-props"
import { DEFAULT_CANVAS_LAYOUT, applyPanelOverride } from "@/lib/canvas-layout"
import { filterPlaygroundCatalog } from "@/lib/design-system"

function clearCaptures() {
  capturedToggleGroups.length = 0
  capturedToggles.length = 0
  capturedButtons.length = 0
  capturedSwitches.length = 0
  capturedSelects.length = 0
  capturedTabs.length = 0
  capturedInputs.length = 0
  capturedSidebarButtons.length = 0
}

afterEach(() => {
  clearCaptures()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("Playground interactive controls & state transitions", () => {
  it("applies and clears per-panel overrides cleanly via applyPanelOverride and CanvasLayoutProvider", () => {
    const empty = DEFAULT_CANVAS_LAYOUT.panelOverrides
    expect(applyPanelOverride(empty, "sec-data", "follow")).toBe(empty)

    const withNested = applyPanelOverride(empty, "sec-data", "nested")
    expect(withNested).toEqual({ "sec-data": "nested" })

    const withGlobal = applyPanelOverride(withNested, "sec-data", "global")
    expect(withGlobal).toEqual({ "sec-data": "global" })

    const cleared = applyPanelOverride(withGlobal, "sec-data", "follow")
    expect(cleared).toEqual({})

    let ctx: CanvasLayoutContextValue | null = null
    function ContextProbe() {
      ctx = useCanvasLayout()
      return <div />
    }
    renderToStaticMarkup(
      <CanvasLayoutProvider>
        <ContextProbe />
      </CanvasLayoutProvider>
    )
    expect(ctx).not.toBeNull()
    const captured = ctx as unknown as CanvasLayoutContextValue
    captured.setRailGuide("grid")
    captured.setRailMarks("extend")
    captured.setRailWidth("wide")
    captured.setSectionRhythm("lg")
    captured.setPanelFraming(FRAMING_PRESET_RECIPES.segmented)
    captured.setPanelOverride("sec-data", "nested")
    captured.setPanelSize("sm")
    captured.setGridRules("rows")
    captured.setGridEdges("rounded")
    captured.setGridMarks("brackets")
    captured.setGridExactVertices(true)
    captured.setGridGap("wide")
    captured.setGridCols("3")
    captured.resetCanvasLayout()
  })

  it("coerces cross-envelope cap selections cleanly inside FramingTupleControls", () => {
    const changes: Array<{ envelope: string; header: string; footer: string }> =
      []
    renderToStaticMarkup(
      <FramingTupleControls
        composition={{
          envelope: "split",
          header: "outboard",
          footer: "detached",
        }}
        onCompositionChange={(next) => changes.push(next)}
        ariaLabels={{
          envelope: "Test Envelope",
          header: "Test Header",
          footer: "Test Footer",
        }}
        detailed
      />
    )

    const envelopeSelect = capturedSelects.find(
      (s) => s.ariaLabel === "Test Envelope"
    )
    const headerSelect = capturedSelects.find(
      (s) => s.ariaLabel === "Test Header"
    )
    const footerSelect = capturedSelects.find(
      (s) => s.ariaLabel === "Test Footer"
    )
    expect(envelopeSelect?.items?.map((i) => i.label)).toEqual([
      "Unified",
      "Nested",
      "Split",
      "Immersive",
      "Open",
    ])
    // Under `split` envelope, `nested` and `immersive` caps are disabled on both cap selects.
    expect(headerSelect?.disabledValues).toEqual(["nested", "immersive"])
    expect(footerSelect?.disabledValues).toEqual(["nested", "immersive"])

    envelopeSelect?.onValueChange?.("nested")
    headerSelect?.onValueChange?.("segmented")
    footerSelect?.onValueChange?.("sleeve")
    // Null payloads from Base UI Select are safely ignored.
    envelopeSelect?.onValueChange?.(null)

    expect(changes).toEqual([
      { envelope: "nested", header: "nested", footer: "nested" },
      { envelope: "split", header: "segmented", footer: "detached" },
      { envelope: "split", header: "outboard", footer: "sleeve" },
    ])
  })

  it("handles recipe picks, width previews, Apply to Panels, and Copy JSX in FramingComposer", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal("navigator", { clipboard: { writeText } })

    const picked: Array<{ envelope: string; header: string; footer: string }> =
      []
    renderToStaticMarkup(
      <CanvasLayoutProvider>
        <FramingComposer
          composition={FRAMING_PRESET_RECIPES.sleeve}
          onCompositionChange={(next) => picked.push(next)}
        />
      </CanvasLayoutProvider>
    )

    const recipeSelect = capturedSelects.find(
      (s) => s.ariaLabel === "Named Recipe"
    )
    expect(recipeSelect?.items?.map((i) => i.label)).toEqual([
      "Unified",
      "Nested",
      "Segmented",
      "Outboard",
      "Detached",
      "Open",
      "Sleeve",
      "Immersive",
    ])
    recipeSelect?.onValueChange?.("detached")
    expect(picked).toEqual([FRAMING_PRESET_RECIPES.detached])

    const widthSelect = capturedSelects.find(
      (s) => s.ariaLabel === "Preview Width"
    )
    expect(widthSelect?.items?.map((i) => i.label)).toEqual([
      "Full",
      "Compact 320px",
      "Narrow 260px",
    ])
    widthSelect?.onValueChange?.("compact")
    widthSelect?.onValueChange?.("narrow")

    capturedButtons
      .find((b) => b.testId === "composer-apply-to-panels")
      ?.onClick?.()
    capturedButtons.find((b) => b.label.includes("Copy JSX"))?.onClick?.()
    await Promise.resolve()
    expect(writeText).toHaveBeenCalledWith('{...frameProps("sleeve")}')
  })

  it("wires every CanvasStudioBar select, switch, custom drawer toggle, and reset action", () => {
    renderToStaticMarkup(
      <CanvasLayoutProvider>
        <CanvasStudioBar />
      </CanvasLayoutProvider>
    )

    const expectedOptions: Record<
      string,
      { readonly labels: readonly string[]; readonly sample: string }
    > = {
      "Playground section rail guide": {
        labels: ["Open", "Ruled", "Rails", "Grid"],
        sample: "grid",
      },
      "Page corner marks": {
        labels: ["None", "Extend", "Crosshair", "Brackets", "Crop", "Dots"],
        sample: "extend",
      },
      "Page rail width": {
        labels: ["1200px", "1440px", "Full"],
        sample: "wide",
      },
      "Page section rhythm": {
        labels: ["Compact", "Default", "Airy"],
        sample: "lg",
      },
      "Playground panel framing": {
        labels: [
          "Global",
          "Unified",
          "Nested",
          "Segmented",
          "Outboard",
          "Detached",
          "Open",
          "Sleeve",
          "Immersive",
        ],
        sample: "nested",
      },
      "Panel spacing density": {
        labels: ["Default", "Compact"],
        sample: "sm",
      },
      "Page grid rules": {
        labels: ["Grid (rows + cols)", "Rows only", "Cols only", "Gapped"],
        sample: "rows",
      },
      "Page grid edges": {
        labels: ["Flush", "All edges", "Rounded", "Inner only"],
        sample: "rounded",
      },
      "Page grid spacing": {
        labels: [
          "Tight (8px)",
          "Normal (16px)",
          "Relaxed (24px)",
          "Wide (32px)",
          "Airy (48px)",
        ],
        sample: "wide",
      },
      "Page grid columns": {
        labels: ["Auto", "2 Cols", "3 Cols", "4 Cols"],
        sample: "3",
      },
      "Studio grid marks": {
        labels: ["None", "Extend", "Crosshair", "Brackets", "Crop", "Dots"],
        sample: "brackets",
      },
    }
    for (const [label, spec] of Object.entries(expectedOptions)) {
      const select = capturedSelects.find((s) => s.ariaLabel === label)
      expect(select, `select ${label}`).toBeDefined()
      expect(
        select?.items?.map((i) => i.label),
        `items ${label}`
      ).toEqual(spec.labels)
      select?.onValueChange?.(spec.sample)
      select?.onValueChange?.(null)
    }
    capturedSelects
      .find((s) => s.ariaLabel === "Playground panel framing")
      ?.onValueChange?.("global")
    capturedSelects
      .find((s) => s.ariaLabel === "Playground section rail guide")
      ?.onValueChange?.("none")

    capturedSwitches
      .find((s) => s.id === "studio-grid-exact-vertices")
      ?.onCheckedChange?.(true)
    capturedButtons
      .find((b) => b.testId === "canvas-studio-custom-toggle")
      ?.onClick?.()
    capturedButtons.find((b) => b.testId === "canvas-studio-reset")?.onClick?.()
  })

  it("exercises SurfaceOpticsLab controls, SectionFraming loaders, SectionLayers, SectionScopes, SectionHero, and SectionFramingSelect", () => {
    const dispatched: unknown[] = []
    class FakeKeyboardEvent {
      readonly key: string
      constructor(_type: string, init: Record<string, unknown>) {
        this.key = String(init.key ?? "")
      }
    }
    vi.stubGlobal("document", {
      cookie: "",
      documentElement: {
        dir: "ltr",
        getAttribute: () => null,
        classList: { contains: () => false },
      },
      getElementById: () => null,
    })
    vi.stubGlobal("KeyboardEvent", FakeKeyboardEvent)
    vi.stubGlobal("window", {
      location: { href: "http://localhost/" },
      dispatchEvent: (event: unknown) => {
        dispatched.push(event)
        return true
      },
    })

    // SurfaceOpticsLab: all 5 local optics Select controls + reset
    const opticsHtml = renderToStaticMarkup(<SurfaceOpticsLab />)
    const opticsActiveValues = Array.from(
      opticsHtml.matchAll(/data-slot="select-value"[^>]*>([^<]+)</g),
      (match) => match[1] ?? ""
    )
    expect(opticsActiveValues).toEqual([
      "Frosted",
      "Flat",
      "Subtle",
      "Round",
      "Outlined",
    ])
    for (const [label, expectedLabels, next] of [
      [
        "Specimen material",
        ["Opaque", "Frosted", "Liquid Glass"],
        "liquid-glass",
      ],
      ["Specimen surface contour", ["Flat", "Pillow"], "pillow"],
      [
        "Specimen control bevel",
        ["None", "Subtle", "Machined", "Press"],
        "machined",
      ],
      ["Specimen corner shape", ["Round", "Squircle", "Chamfer"], "squircle"],
      [
        "Specimen field fill",
        ["Outlined", "Filled", "Underlined", "Ghost"],
        "filled",
      ],
    ] as const) {
      const select = capturedSelects.find((s) => s.ariaLabel === label)
      expect(select, `optics ${label}`).toBeDefined()
      expect(select?.items?.map((i) => i.label)).toEqual([...expectedLabels])
      select?.onValueChange?.(next)
      select?.onValueChange?.(null)
    }
    capturedButtons
      .find((b) => b.label.includes("Reset local optics"))
      ?.onClick?.()

    clearCaptures()

    // SectionFraming: Load button + Partition Grid rules/edges/marks selects & switches
    renderToStaticMarkup(
      <CanvasLayoutProvider>
        <SectionFraming filter={filterPlaygroundCatalog("")} />
      </CanvasLayoutProvider>
    )
    capturedButtons.find((b) => b.label === "Load")?.onClick?.()
    for (const [label, sample] of [
      ["Grid partition rules", "rows"],
      ["Grid outer edges", "rounded"],
      ["Grid corner marks", "crop"],
      ["Grid cell spacing", "wide"],
      ["Grid columns", "3"],
      ["This section marks override", "brackets"],
      ["Padded grid partition rules", "cols"],
      ["Padded grid outer edges", "flush"],
      ["Padded grid corner marks", "extend"],
      ["Padded section marks override", "dots"],
    ] as const) {
      const select = capturedSelects.find((s) => s.ariaLabel === label)
      expect(select, `section-framing select ${label}`).toBeDefined()
      select?.onValueChange?.(sample)
    }
    capturedSwitches
      .find((s) => s.id === "bento-exact-vertices")
      ?.onCheckedChange?.(true)
    capturedSwitches
      .find((s) => s.id === "bento-section-bare")
      ?.onCheckedChange?.(true)
    capturedSwitches
      .find((s) => s.id === "bento-padded-exact-vertices")
      ?.onCheckedChange?.(true)

    clearCaptures()

    // SectionLayers: tabs, domain Select, axis domain filter Select, Edit Live
    const layersHtml = renderToStaticMarkup(<SectionLayers />)
    expect(
      Array.from(
        layersHtml.matchAll(/data-slot="select-value"[^>]*>([^<]+)</g),
        (match) => match[1] ?? ""
      )
    ).toContain("Color")
    for (const tab of capturedTabs) {
      tab.onValueChange?.("axes")
      tab.onValueChange?.("cascade")
    }
    const domainSelect = capturedSelects.find(
      (s) => s.ariaLabel === "Inspect Theme domain"
    )
    expect(domainSelect).toBeDefined()
    expect(domainSelect?.items?.map((i) => i.label)).toEqual([
      "Color",
      "Typography",
      "Framing & Geometry",
      "Finish & Depth",
      "Motion & Interaction",
    ])
    domainSelect?.onValueChange?.("framing")
    domainSelect?.onValueChange?.(null)

    const axisFilterSelect = capturedSelects.find(
      (s) => s.ariaLabel === "Filter by domain"
    )
    expect(axisFilterSelect).toBeDefined()
    expect(axisFilterSelect?.items?.map((i) => i.label)).toEqual([
      "All domains",
      "Color",
      "Typography",
      "Framing & Geometry",
      "Finish & Depth",
      "Motion & Interaction",
    ])
    axisFilterSelect?.onValueChange?.("finish")
    axisFilterSelect?.onValueChange?.(null)
    capturedButtons.find((b) => b.label.includes("Edit Live"))?.onClick?.()

    clearCaptures()

    // SectionScopes: scope cascade Select + self-scoped sidebar framing Select
    const scopesHtml = renderToStaticMarkup(<SectionScopes />)
    const scopesActiveValues = Array.from(
      scopesHtml.matchAll(/data-slot="select-value"[^>]*>([^<]+)</g),
      (match) => match[1] ?? ""
    )
    expect(scopesActiveValues.slice(0, 2)).toEqual(["Card", "Nested"])

    const scopeSelect = capturedSelects.find(
      (s) => s.ariaLabel === "Inspect component scope cascade"
    )
    expect(scopeSelect).toBeDefined()
    expect(scopeSelect?.items?.map((i) => i.label)).toEqual([
      "Card",
      "Panel",
      "Button",
      "Badge",
      "Input",
      "Alert",
      "Dialog",
    ])
    scopeSelect?.onValueChange?.("button")
    scopeSelect?.onValueChange?.(null)

    const sidebarScopeSelect = capturedSelects.find(
      (s) => s.ariaLabel === "Self-scoped sidebar framing"
    )
    expect(sidebarScopeSelect).toBeDefined()
    expect(sidebarScopeSelect?.items?.map((i) => i.label)).toEqual([
      "Nested",
      "Open",
    ])
    sidebarScopeSelect?.onValueChange?.("open")
    sidebarScopeSelect?.onValueChange?.(null)

    clearCaptures()

    // SectionHero: Open Theme Editor button
    const onNavigate = vi.fn()
    renderToStaticMarkup(
      <SectionHero
        direction="ltr"
        sidebarVariant="inset"
        onNavigate={onNavigate}
      />
    )
    capturedButtons.find((b) => b.testId === "hero-open-themer")?.onClick?.()
    expect(dispatched).toHaveLength(2)

    clearCaptures()

    // PlaygroundSection + PanelFramingSelect: Studio follow label + per-panel override callback
    renderToStaticMarkup(
      <CanvasLayoutProvider>
        <PlaygroundSection
          id="sec-demo"
          title="Demo Band"
          description="Exercises PanelFramingSelect"
          showFooter
          footerNote="Demo footer"
        >
          <PanelFramingSelect panelId="sec-demo" label="Demo Panel" />
        </PlaygroundSection>
      </CanvasLayoutProvider>
    )
    expect(capturedSelects.length).toBeGreaterThanOrEqual(1)
    expect(capturedSelects[0]?.items?.[0]).toEqual({
      value: "follow",
      label: "Inherit global",
    })
    expect(capturedSelects[0]?.items?.[1]).toEqual({
      value: "global",
      label: "Global (<html>)",
    })
    capturedSelects[0]?.onValueChange?.("segmented")
    capturedSelects[0]?.onValueChange?.("global")
    capturedSelects[0]?.onValueChange?.("follow")
  })

  it("exercises CuratedPlayground topbar Sidebar variant, LTR/RTL direction toggle, Theme Editor button, and SectionNavigation App Shell controls", () => {
    const dispatched: unknown[] = []
    class FakeKeyboardEvent {
      readonly key: string
      constructor(_type: string, init: Record<string, unknown>) {
        this.key = String(init.key ?? "")
      }
    }
    vi.stubGlobal("document", {
      cookie: "",
      documentElement: {
        dir: "ltr",
        getAttribute: () => null,
        classList: { contains: () => false },
      },
      getElementById: () => null,
    })
    vi.stubGlobal("KeyboardEvent", FakeKeyboardEvent)
    vi.stubGlobal("window", {
      location: { href: "http://localhost/" },
      dispatchEvent: (event: unknown) => {
        dispatched.push(event)
        return true
      },
    })

    renderToStaticMarkup(<CuratedPlayground />)

    capturedToggleGroups
      .find((g) => g.ariaLabel === "Sidebar variant")
      ?.onValueChange?.(["inset"])
    capturedToggleGroups
      .find((g) => g.ariaLabel === "Sidebar variant")
      ?.onValueChange?.(["floating"])

    for (const toggle of capturedToggles) {
      toggle.onPressedChange?.(true)
      toggle.onPressedChange?.(false)
    }

    capturedButtons.find((b) => b.testId === "topbar-open-themer")?.onClick?.()
    capturedButtons
      .find((b) => b.testId === "section-nav-toggle-app-shell")
      ?.onClick?.()

    // Topbar & sidebar component filter inputs
    for (const input of capturedInputs) {
      if (input.ariaLabel.startsWith("Filter components")) {
        input.onChange?.("button")
        input.onChange?.("")
      }
    }

    // Sidebar navigation & footer items
    for (const btn of capturedSidebarButtons) {
      btn.onClick?.()
    }

    // SectionNavigation shell variant & collapse mode Selects
    const shellVariantSelect = capturedSelects.find(
      (s) => s.ariaLabel === "Host shell variant"
    )
    expect(shellVariantSelect?.items?.map((i) => i.label)).toEqual([
      "Sidebar",
      "Floating",
      "Inset",
    ])
    shellVariantSelect?.onValueChange?.("inset")
    shellVariantSelect?.onValueChange?.(null)

    const shellCollapseSelect = capturedSelects.find(
      (s) => s.ariaLabel === "Collapse mode (⌘B)"
    )
    expect(shellCollapseSelect?.items?.map((i) => i.label)).toEqual([
      "Icon rail",
      "Offcanvas",
    ])
    shellCollapseSelect?.onValueChange?.("icon")
    shellCollapseSelect?.onValueChange?.(null)

    expect(dispatched.length).toBeGreaterThanOrEqual(2)
  })

  it("exercises interactive buttons in SectionActions, SectionData, SectionOverlays, and SectionFeedback", () => {
    const emptyFilter = filterPlaygroundCatalog("")
    renderToStaticMarkup(<SectionActions filter={emptyFilter} />)
    renderToStaticMarkup(<SectionData filter={emptyFilter} />)
    renderToStaticMarkup(
      <SectionOverlays filter={emptyFilter} onNavigate={vi.fn()} />
    )
    renderToStaticMarkup(<SectionFeedback filter={emptyFilter} />)

    let clicked = 0
    for (const btn of capturedButtons) {
      const isPlaygroundAction =
        btn.ariaLabel === "Decrease steps" ||
        btn.ariaLabel === "Increase steps" ||
        btn.label.includes("WCAG Ratio") ||
        btn.label.includes("toast") ||
        btn.label.includes("Toast") ||
        btn.label.includes("Step +") ||
        btn.label.includes("Command")
      if (isPlaygroundAction && btn.onClick) {
        btn.onClick()
        clicked += 1
      }
    }
    expect(clicked).toBeGreaterThanOrEqual(4)
  })
})
