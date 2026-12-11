// Pins the inspector's class matching: which utilities count as editor colour
// tokens (`matchThemeClasses`: whole classes only; variants, opacity and
// important markers allowed; shadow-color and unknown tokens ignored), the
// ancestor walk over duck-typed nodes (`findThemeClasses`, SVG `baseVal`),
// how a class splits for display (`segmentClassName`, e.g. `ring-offset` +
// `background`), and that registered Host extra colours become inspectable.
import { afterEach, describe, expect, it, vi } from "vitest"
import { configureExtraColors } from "../../../config/extra-colors"
import { segmentClassName } from "./segment-classname"
import {
  createThemeClassRegex,
  findThemeClasses,
  matchThemeClasses,
  prepareThemeClassRegex,
} from "./theme-class-regex"

describe("theme class regex", () => {
  it("is built from the editor's colour keys, without shadow-color", () => {
    expect(matchThemeClasses("bg-sidebar-primary-foreground")).toEqual([
      "bg-sidebar-primary-foreground",
    ])
    expect(matchThemeClasses("bg-shadow-color")).toEqual([])
    const regex = createThemeClassRegex(["brand"])
    expect(regex.test("bg-brand")).toBe(true)
    expect(regex.test("bg-primary")).toBe(false)
  })

  it.each([
    "bg-primary",
    "text-muted-foreground",
    "border-input",
    "ring-ring",
    "fill-chart-1",
    "stroke-chart-5",
    "outline-ring",
    "decoration-primary",
    "caret-primary",
    "divide-border",
    "from-primary",
    "via-accent",
    "to-secondary",
    "ring-offset-background",
    "bg-primary/90",
    "bg-card/[0.35]",
    "hover:bg-accent",
    "data-[state=open]:bg-accent/50",
    "dark:hover:text-sidebar-accent-foreground",
    "[&_svg]:text-muted-foreground",
    "!bg-primary",
    "bg-primary!",
  ])("matches %s", (className) => {
    expect(matchThemeClasses(className)).toEqual([className])
  })

  it.each([
    "bg-blue-500",
    "text-sm",
    "border",
    "border-2",
    "shadow-sm",
    "bg-primary-500",
    "font-sans",
    "rounded-lg",
    "xbg-primary",
    "bg-primary/1000",
  ])("ignores %s", (className) => {
    expect(matchThemeClasses(className)).toEqual([])
  })

  it("keeps source order and drops duplicates", () => {
    expect(
      matchThemeClasses("p-4 text-foreground bg-card text-foreground border")
    ).toEqual(["text-foreground", "bg-card"])
  })

  it("tests duplicate non-matching classes at most once per call and across ancestor walks (A-F16)", () => {
    const regex = createThemeClassRegex()
    const testSpy = vi.spyOn(regex, "test")

    expect(
      matchThemeClasses("flex flex p-2 p-2 bg-primary bg-primary", regex)
    ).toEqual(["bg-primary"])
    const flexCalls = testSpy.mock.calls.filter(([arg]) => arg === "flex")
    expect(flexCalls).toHaveLength(1)
    testSpy.mockRestore()
  })

  it("pre-warms the extra-color regex via prepareThemeClassRegex so matching compiles nothing", () => {
    configureExtraColors([
      {
        title: "Brand",
        colors: [{ key: "signal", label: "Signal" }],
      },
    ])
    prepareThemeClassRegex()
    const originalRegExp = globalThis.RegExp
    let compiles = 0
    const CountingRegExp = new Proxy(originalRegExp, {
      construct(target, args, newTarget) {
        compiles++
        return Reflect.construct(target, args, newTarget)
      },
    })
    globalThis.RegExp = CountingRegExp
    try {
      expect(matchThemeClasses("flex bg-signal")).toEqual(["bg-signal"])
      expect(compiles).toBe(0)
    } finally {
      globalThis.RegExp = originalRegExp
      configureExtraColors()
    }
  })
})

describe("findThemeClasses", () => {
  type Node = {
    nodeType: number
    parentElement: Node | null
    className: unknown
    getAttribute?: (name: string) => string | null
    getBoundingClientRect: () => DOMRect
  }
  const node = (
    className: unknown,
    parentElement: Node | null,
    slot?: string,
    frame?: string,
    attrs?: Readonly<Record<string, string>>
  ): Node => ({
    nodeType: 1,
    parentElement,
    className,
    getAttribute: (name: string) =>
      name === "data-slot"
        ? (slot ?? null)
        : name === "data-frame"
          ? (frame ?? null)
          : (attrs?.[name] ?? null),
    getBoundingClientRect: () => ({}) as DOMRect,
  })

  it("walks up to the nearest ancestor with token classes and resolves Component Family in the same walk", () => {
    const root = node("bg-background", null)
    const card = node("bg-card text-card-foreground", root, "card")
    const label = node("text-sm", card)
    expect(findThemeClasses(label, root)).toEqual({
      element: card,
      familyElement: card,
      matches: ["bg-card", "text-card-foreground"],
      family: "cards",
      component: "card",
      slot: "card",
    })
  })

  it("resolves ancestor data-slot when the matched colour element lacks data-slot, and maps cross-family popup slots to overlays", () => {
    const root = node("bg-background", null)
    const selectPopup = node("p-1", root, "select-content")
    const item = node("bg-accent text-accent-foreground", selectPopup)
    expect(findThemeClasses(item, root)).toEqual({
      element: item,
      familyElement: selectPopup,
      matches: ["bg-accent", "text-accent-foreground"],
      family: "overlays",
      component: null,
      slot: "select-content",
    })

    // Inline select-trigger maps to fields -> curated Tier 3 `select`.
    const selectTrigger = node("bg-input", root, "select-trigger")
    expect(findThemeClasses(selectTrigger, root)).toEqual({
      element: selectTrigger,
      familyElement: selectTrigger,
      matches: ["bg-input"],
      family: "fields",
      component: "select",
      slot: "select-trigger",
    })

    // Element carrying data-slot without colour classes still resolves its Component Family.
    const plainCard = node("p-4", root, "card")
    expect(findThemeClasses(plainCard, root)).toEqual({
      element: plainCard,
      familyElement: plainCard,
      matches: [],
      family: "cards",
      component: "card",
      slot: "card",
    })

    // Local Primitive <Panel data-frame="panel"> resolves cards -> panel even alongside unmapped data-slot.
    const panel = node("p-6", root, "custom-wrapper", "panel")
    const panelChild = node("text-sm", panel)
    expect(findThemeClasses(panelChild, root)).toEqual({
      element: panel,
      familyElement: panel,
      matches: [],
      family: "cards",
      component: "panel",
      slot: "panel",
    })

    // Layout primitives <Container data-container="">, <Section data-section="">, <Grid data-grid="">, and <Cell data-cell=""> are layout/partition containers, not Meso Card/Panel containers.
    const container = node("w-full", root, undefined, undefined, {
      "data-container": "",
      "data-container-width": "default",
    })
    const section = node("py-12", container, undefined, undefined, {
      "data-section": "",
      "data-section-tone": "muted",
    })
    const sectionChild = node("text-sm", section)
    expect(findThemeClasses(sectionChild, root)).toBeNull()
    const grid = node("grid", section, undefined, undefined, {
      "data-grid": "",
      "data-rules": "rows cols",
    })
    const cell = node("min-w-0", grid, undefined, undefined, {
      "data-cell": "",
      "data-pattern": "hatched",
    })
    expect(findThemeClasses(cell, root)).toBeNull()
  })

  it("stops at the boundary and ignores non-elements", () => {
    const root = node("bg-background", null)
    const child = node("p-2", root)
    expect(findThemeClasses(child, root)).toBeNull()
    expect(findThemeClasses({ nodeType: 3 }, null)).toBeNull()
    expect(findThemeClasses(null, null)).toBeNull()
  })

  it("reads SVG class names from baseVal", () => {
    const svg = node({ baseVal: "fill-primary" }, null)
    expect(findThemeClasses(svg, null)?.matches).toEqual(["fill-primary"])
  })
})

describe("segmentClassName", () => {
  it("splits variants, prefix, value and opacity", () => {
    expect(segmentClassName("hover:bg-primary/90")).toEqual({
      selector: "hover",
      prefix: "bg",
      value: "primary",
      opacity: "90",
    })
  })

  it("keeps multi-word tokens and bracketed variants whole", () => {
    expect(
      segmentClassName("data-[state=open]:text-sidebar-accent-foreground")
    ).toEqual({
      selector: "data-[state=open]",
      prefix: "text",
      value: "sidebar-accent-foreground",
      opacity: null,
    })
  })

  it("uses the two-word ring-offset prefix", () => {
    expect(segmentClassName("ring-offset-background")).toMatchObject({
      prefix: "ring-offset",
      value: "background",
    })
  })

  it("drops important markers and keeps arbitrary opacity", () => {
    expect(segmentClassName("!bg-card/[0.35]")).toEqual({
      selector: null,
      prefix: "bg",
      value: "card",
      opacity: "[0.35]",
    })
  })
})

describe("host extra colours", () => {
  afterEach(() => configureExtraColors())

  it("matches classes of registered extra colours", () => {
    expect(matchThemeClasses("bg-signal text-signal-foreground")).toEqual([])
    configureExtraColors([
      {
        title: "Brand",
        colors: [
          { key: "signal", label: "Signal" },
          { key: "signal-foreground", label: "Signal Foreground" },
        ],
      },
    ])
    expect(
      matchThemeClasses("bg-signal hover:text-signal-foreground/80 p-2")
    ).toEqual(["bg-signal", "hover:text-signal-foreground/80"])
  })
})
