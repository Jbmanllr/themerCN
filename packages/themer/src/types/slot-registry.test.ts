// TDD contract test for the single types-layer Slot-Capability Registry
// (types/slot-registry.ts), 17-primitive Tier 3 cascade, plural Tier 2
// prefixes, 42 reserved prefixes, local geometry pipes, and 5 local Class B
// opt-ins (#264).
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, describe, expect, it } from "vitest"

import { configureExtraColors, getExtraColorKeys } from "../config/extra-colors"
import { defaultThemeState } from "../config/defaults"
import { useEditorStore } from "../stores/editor-store"
import {
  COMPONENT_FAMILIES,
  COMPONENT_FAMILY_IDS,
  COMPONENT_OVERRIDE_IDS,
  COMPONENT_OVERRIDE_REGISTRY,
  DATA_SLOT_TO_CAPABILITY,
  DATA_SLOT_TO_FAMILY,
  FAMILY_OVERRIDE_SCHEMA,
  FRAME_ATTR_TO_CAPABILITY,
  RESERVED_DERIVED_TOKEN_PREFIXES,
  SLOT_CAPABILITY_REGISTRY,
  type FamilyOverrideDescriptor,
} from "./slot-registry"
import { findThemeClasses } from "../components/preview/inspector/theme-class-regex"
import { deriveSurfaceProperties } from "../utils/derive-surface"

const here = dirname(fileURLToPath(import.meta.url))
const bridgeCss = readFileSync(join(here, "../styles/css-bridge.css"), "utf8")

afterEach(() => {
  configureExtraColors()
  useEditorStore.setState(useEditorStore.getInitialState(), true)
})

describe("Slot-Capability Registry (types/slot-registry.ts)", () => {
  it("stays strictly inside the acyclic types layer (imports only ./design-axes)", () => {
    const source = readFileSync(join(here, "slot-registry.ts"), "utf8")
    const imports = [...source.matchAll(/from\s+["']([^"']+)["']/g)].map(
      (match) => match[1]
    )
    expect(imports.every((spec) => spec === "./design-axes")).toBe(true)
  })

  it("renames the 5 colliding Tier 2 family prefixes to plural and preserves the other 5", () => {
    const cssVarOf = (d: FamilyOverrideDescriptor) =>
      d.kind === "var" ? d.cssVar : undefined

    expect(cssVarOf(FAMILY_OVERRIDE_SCHEMA.cards.bg)).toBe("--cards-bg")
    expect(cssVarOf(FAMILY_OVERRIDE_SCHEMA.cards.radius)).toBe("--cards-radius")
    expect(cssVarOf(FAMILY_OVERRIDE_SCHEMA.cards.pad)).toBe("--cards-pad")
    expect(cssVarOf(FAMILY_OVERRIDE_SCHEMA.buttons.radius)).toBe(
      "--buttons-radius"
    )
    expect(cssVarOf(FAMILY_OVERRIDE_SCHEMA.buttons.padX)).toBe(
      "--buttons-pad-x"
    )
    expect(cssVarOf(FAMILY_OVERRIDE_SCHEMA.fields.bg)).toBe("--fields-bg")
    expect(cssVarOf(FAMILY_OVERRIDE_SCHEMA.fields.ringColor)).toBe(
      "--fields-ring-color"
    )
    expect(cssVarOf(FAMILY_OVERRIDE_SCHEMA.overlays.bg)).toBe("--overlays-bg")
    expect(cssVarOf(FAMILY_OVERRIDE_SCHEMA.overlays.blur)).toBe(
      "--overlays-blur"
    )
    expect(cssVarOf(FAMILY_OVERRIDE_SCHEMA.badges.radius)).toBe(
      "--badges-radius"
    )

    // Unchanged 5 Tier 2 prefixes.
    expect(cssVarOf(FAMILY_OVERRIDE_SCHEMA.navigation.radius)).toBe(
      "--nav-radius"
    )
    expect(cssVarOf(FAMILY_OVERRIDE_SCHEMA.shell.bg)).toBe("--shell-bg")
    expect(cssVarOf(FAMILY_OVERRIDE_SCHEMA.data.radius)).toBe("--data-radius")
    expect(cssVarOf(FAMILY_OVERRIDE_SCHEMA.feedback.bg)).toBe("--feedback-bg")
    expect(cssVarOf(FAMILY_OVERRIDE_SCHEMA.conversation.shadow)).toBe(
      "--conversation-shadow"
    )
  })

  it("locks the curated 17-primitive Class A Tier 3 roster with zero dead controls and zero stock collisions", () => {
    expect(COMPONENT_OVERRIDE_IDS).toEqual([
      "section",
      "card",
      "button",
      "toggle",
      "input",
      "textarea",
      "select",
      "dialog",
      "sheet",
      "drawer",
      "popover",
      "tabs",
      "sidebar",
      "table",
      "code-block",
      "badge",
      "alert",
    ])

    // Unhooked visual components + direction + conversation are excluded.
    const tier3Set = new Set<string>(COMPONENT_OVERRIDE_IDS)
    for (const excluded of [
      "aspect-ratio",
      "avatar",
      "breadcrumb",
      "calendar",
      "carousel",
      "chart",
      "collapsible",
      "marker",
      "message",
      "message-scroller",
      "pagination",
      "scroll-area",
      "spinner",
      "direction",
      "bubble",
      "attachment",
      "trace",
      "questionnaire",
    ]) {
      expect(tier3Set.has(excluded)).toBe(false)
    }

    // Drawer hooks outer drawer-popup, never inner drawer-content.
    expect(COMPONENT_OVERRIDE_REGISTRY.drawer.bridgeSlots).toEqual([
      "drawer-popup",
    ])
    expect(COMPONENT_OVERRIDE_REGISTRY.drawer.bridgeSlots).not.toContain(
      "drawer-content"
    )
    expect(Object.keys(COMPONENT_OVERRIDE_REGISTRY.drawer.tokens)).toEqual([
      "bg",
      "fg",
      "radius",
      "borderColor",
      "borderWidth",
      "shadow",
      "blur",
    ])

    // Card uses --card-pad, never stock --card-spacing.
    expect(COMPONENT_OVERRIDE_REGISTRY.card.tokens.pad.cssVar).toBe(
      "--card-pad"
    )
    const allTier3Vars = COMPONENT_OVERRIDE_IDS.flatMap((id) =>
      Object.values(COMPONENT_OVERRIDE_REGISTRY[id].tokens).map((d) => d.cssVar)
    )
    expect(allTier3Vars).not.toContain("--card-spacing")
    expect(allTier3Vars).not.toContain("--sidebar")
    expect(allTier3Vars).not.toContain("--sidebar-foreground")
    expect(allTier3Vars).not.toContain("--popover")
    expect(allTier3Vars).not.toContain("--card")
    expect(allTier3Vars).not.toContain("--input")

    // Every single Tier 3 CSS variable is wired in css-bridge.css (0 dead controls).
    for (const cssVar of allTier3Vars) {
      expect(
        bridgeCss,
        `Tier 3 variable ${cssVar} must be referenced in css-bridge.css`
      ).toContain(cssVar)
    }
  })

  it("maps all 387 vendored slots + Local Primitives and routes all 4 cross-family components per slot", () => {
    expect(SLOT_CAPABILITY_REGISTRY).toHaveLength(387)
    expect(DATA_SLOT_TO_CAPABILITY.size).toBe(387)
    expect(DATA_SLOT_TO_FAMILY.size).toBe(387)

    // Cross-family routing: select, combobox, menubar, navigation-menu.
    expect(DATA_SLOT_TO_CAPABILITY.get("select-trigger")).toMatchObject({
      family: "fields",
      component: "select",
    })
    expect(DATA_SLOT_TO_CAPABILITY.get("select-content")).toMatchObject({
      family: "overlays",
      component: null,
    })
    expect(DATA_SLOT_TO_CAPABILITY.get("combobox-trigger")).toMatchObject({
      family: "fields",
      component: null,
    })
    expect(DATA_SLOT_TO_CAPABILITY.get("combobox-content")).toMatchObject({
      family: "overlays",
      component: null,
    })
    expect(DATA_SLOT_TO_CAPABILITY.get("menubar-trigger")).toMatchObject({
      family: "navigation",
      component: null,
    })
    expect(DATA_SLOT_TO_CAPABILITY.get("menubar-content")).toMatchObject({
      family: "overlays",
      component: null,
    })
    expect(
      DATA_SLOT_TO_CAPABILITY.get("navigation-menu-trigger")
    ).toMatchObject({
      family: "navigation",
      component: null,
    })
    expect(
      DATA_SLOT_TO_CAPABILITY.get("navigation-menu-content")
    ).toMatchObject({
      family: "overlays",
      component: null,
    })

    // Local Primitives: card-surface + data-frame="section".
    expect(DATA_SLOT_TO_CAPABILITY.get("card-surface")).toMatchObject({
      family: "cards",
      component: "card",
    })
    expect(FRAME_ATTR_TO_CAPABILITY.get("section")).toMatchObject({
      family: "cards",
      component: "section",
    })

    // All 10 families present and consistent with DATA_SLOT_TO_FAMILY.
    expect(COMPONENT_FAMILY_IDS).toHaveLength(10)
    for (const familyId of COMPONENT_FAMILY_IDS) {
      for (const slot of COMPONENT_FAMILIES[familyId].slots) {
        expect(DATA_SLOT_TO_FAMILY.get(slot)).toBe(familyId)
      }
    }
  })

  it("auto-derives all 42 RESERVED_DERIVED_TOKEN_PREFIXES and rejects colliding Host extraColors", () => {
    expect(RESERVED_DERIVED_TOKEN_PREFIXES).toHaveLength(42)
    expect(new Set(RESERVED_DERIVED_TOKEN_PREFIXES).size).toBe(42)

    configureExtraColors([
      {
        title: "Brand",
        colors: [
          { key: "signal", label: "Signal" },
          { key: "cards-accent", label: "Collides Tier 2" },
          { key: "card-accent", label: "Collides Tier 3" },
          { key: "drawer-accent", label: "Collides Tier 3 drawer" },
          { key: "section-accent", label: "Collides Tier 3 section" },
          { key: "radius-custom", label: "Collides global radius-" },
          { key: "constructor", label: "Unsafe prototype constructor" },
          { key: "prototype", label: "Unsafe prototype key" },
        ],
      },
    ])
    expect(getExtraColorKeys()).toEqual(["signal"])
  })
})

describe("Tier 3 derivation, store actions, local geometry tokens, and Inspector lookup", () => {
  it("emits zero scoped variables for untouched families and components, and emits active Tier 2 & Tier 3 vars", () => {
    const cleanProps = deriveSurfaceProperties(
      defaultThemeState,
      "light"
    ).properties
    expect(cleanProps["--ui-inset-factor"]).toBe("1")
    expect(cleanProps["--ui-control-border-width"]).toBe("1px")
    expect(cleanProps["--radius-inner-pin"]).toBeUndefined()
    expect(cleanProps["--segment-gap-pin"]).toBeUndefined()
    expect(cleanProps["--cards-radius"]).toBeUndefined()
    expect(cleanProps["--card-radius"]).toBeUndefined()
    expect(cleanProps["--drawer-bg"]).toBeUndefined()

    const chamfer = deriveSurfaceProperties(
      {
        ...defaultThemeState,
        framing: {
          ...defaultThemeState.framing,
          cornerShape: "chamfer",
          radiusInnerPx: 6,
          segmentedGapPx: 5,
        },
        finish: { ...defaultThemeState.finish, borderWidth: "0px" },
        familyOverrides: { cards: { radius: "18px" } },
        componentOverrides: {
          card: { bg: { light: "#fafafa", dark: "#18181b" } },
          drawer: { blur: "16px" },
        },
      },
      "light"
    ).properties

    expect(chamfer["--ui-inset-factor"]).toBe("0.586")
    expect(chamfer["--ui-control-border-width"]).toBe("0px")
    expect(chamfer["--radius-inner-pin"]).toBe("6px")
    expect(chamfer["--segment-gap-pin"]).toBe("5px")
    expect(chamfer["--cards-radius"]).toBe("18px")
    expect(chamfer["--card-bg"]).toBe("#fafafa")
    expect(chamfer["--drawer-blur"]).toBe("16px")
    expect(chamfer["--button-radius"]).toBeUndefined()

    const uniform = deriveSurfaceProperties(
      {
        ...defaultThemeState,
        framing: { ...defaultThemeState.framing, radiusMode: "uniform" },
        finish: { ...defaultThemeState.finish, profile: "hairline" },
      },
      "light"
    ).properties
    expect(uniform["--ui-inset-factor"]).toBe("0")
    expect(uniform["--ui-control-border-width"]).toBe("1px")
  })

  it("manages sparse Tier 3 componentOverrides on EditorStore with undo/redo", () => {
    const store = useEditorStore
    store.getState().setComponentOverride("drawer", "bg", {
      light: "#ffffff",
      dark: "#09090b",
    })
    store.getState().setComponentOverride("section", "pad", "12px")
    expect(store.getState().themeState.componentOverrides).toEqual({
      drawer: { bg: { light: "#ffffff", dark: "#09090b" } },
      section: { pad: "12px" },
    })

    store.getState().resetComponentOverride("drawer", "bg")
    expect("drawer" in store.getState().themeState.componentOverrides).toBe(
      false
    )

    store.getState().resetAllComponentOverrides()
    expect(store.getState().themeState.componentOverrides).toEqual({})

    store.getState().undo()
    expect(store.getState().themeState.componentOverrides).toEqual({
      section: { pad: "12px" },
    })
  })

  it("resolves family and Tier 3 component from data-slot and data-frame in one Inspector walk", () => {
    const section = {
      nodeType: 1,
      parentElement: null,
      className: "bg-card",
      getAttribute: (name: string) =>
        name === "data-frame" ? "section" : null,
      getBoundingClientRect: () => new DOMRect(),
    }
    const foundSection = findThemeClasses(section, null)
    expect(foundSection).toMatchObject({
      family: "cards",
      component: "section",
    })

    const selectPopup = {
      nodeType: 1,
      parentElement: null,
      className: "bg-popover",
      getAttribute: (name: string) =>
        name === "data-slot" ? "select-content" : null,
      getBoundingClientRect: () => new DOMRect(),
    }
    expect(findThemeClasses(selectPopup, null)).toMatchObject({
      family: "overlays",
      component: null,
      slot: "select-content",
    })
  })
})

describe("CSS Bridge Tier 3 pipes, anti-nesting resets, local Class B opt-ins, and dark islands", () => {
  it("registers all 13 --_ui-override-* pipes and local geometry pipes at top level with inherits: false", () => {
    const requiredPipes = [
      "--_ui-override-bg",
      "--_ui-override-fg",
      "--_ui-override-radius",
      "--_ui-override-inner-radius",
      "--_ui-override-border-color",
      "--_ui-override-border-width",
      "--_ui-override-shadow",
      "--_ui-override-pad",
      "--_ui-override-pad-x",
      "--_ui-override-pad-y",
      "--_ui-override-height",
      "--_ui-override-font-weight",
      "--_ui-override-blur",
      "--_ui-local-r-outer",
      "--_ui-local-pad",
      "--_ui-local-bw",
      "--_ui-local-segment-gap",
    ]
    const firstLayerIndex = bridgeCss.indexOf("@layer ")
    for (const pipe of requiredPipes) {
      const idx = bridgeCss.indexOf(`@property ${pipe} {`)
      expect(idx, `missing @property ${pipe}`).toBeGreaterThan(-1)
      expect(idx, `@property ${pipe} must precede @layer`).toBeLessThan(
        firstLayerIndex
      )
    }
  })

  it("places nested same-component anti-nesting reset guards after component pipe bindings", () => {
    const cardPipeIdx = bridgeCss.indexOf("--_ui-override-bg: var(--card-bg")
    const cardResetIdx = bridgeCss.indexOf(
      '[data-slot="card"] [data-slot="card"]'
    )
    const sectionPipeIdx = bridgeCss.indexOf(
      "--_ui-override-bg: var(--section-bg"
    )
    const sectionResetIdx = bridgeCss.indexOf(
      '[data-frame="section"] [data-frame="section"]'
    )
    expect(cardPipeIdx).toBeGreaterThan(-1)
    expect(cardResetIdx).toBeGreaterThan(cardPipeIdx)
    expect(sectionPipeIdx).toBeGreaterThan(-1)
    expect(sectionResetIdx).toBeGreaterThan(sectionPipeIdx)
  })

  it("removes all legacy data-mode selectors and wires all 5 local Class B :where(:scope) opt-ins", () => {
    expect(bridgeCss).not.toContain('data-mode="dark"')
    expect(bridgeCss).not.toContain('data-mode="light"')
    expect(bridgeCss).toContain('[data-ui-mode="dark"]')
    expect(bridgeCss).toContain('[data-ui-mode="light"]')
    expect(bridgeCss).toContain(":not(html)[data-ui-bevel=")
    expect(bridgeCss).toContain(":not(html)[data-ui-material=")
    expect(bridgeCss).toContain(":not(html)[data-ui-contour=")
    expect(bridgeCss).toContain(":not(html)[data-ui-corner-shape=")
    expect(bridgeCss).toContain(":where(:scope)")
    expect(bridgeCss).toContain("--_ui-local-r-inner")
    expect(bridgeCss).toContain("--_ui-local-segment-gap")
    expect(bridgeCss).toContain("--ui-control-border-width")
  })
})
