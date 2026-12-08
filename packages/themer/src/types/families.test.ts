// Verifies the 3-layer Design Axis constants and the 10 Component Families
// against the real vendored UI components on disk (62 visual + 1 non-visual
// context provider, zero duplicates, zero gaps) and checks cross-family
// floating popup slot routing.
import { readdirSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import {
  CONTINUOUS_OVERRIDE_KEYS,
  DEFAULT_DESIGN_AXES,
  DESIGN_AXIS_KEYS,
  DISCRETE_OVERRIDE_KEYS,
  EXPERT_OVERRIDE_DEPS,
  FINISHES,
  KNOWN_DATA_UI_ATTRIBUTES,
} from "./design-axes"
import {
  COMPONENT_FAMILIES,
  COMPONENT_FAMILY_IDS,
  DATA_SLOT_TO_FAMILY,
  FAMILY_OVERRIDE_SCHEMA,
  NON_VISUAL_UI_COMPONENTS,
} from "./families"

const uiComponentsDir = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../../ui/src/components"
)

describe("Design Axis and Layer 3 contracts", () => {
  it("defines all 10 orthogonal Layer 2 Design Axes with flat as finish index 0", () => {
    expect(DESIGN_AXIS_KEYS).toHaveLength(10)
    expect(Object.keys(DEFAULT_DESIGN_AXES)).toEqual([...DESIGN_AXIS_KEYS])
    expect(FINISHES[0]).toBe("flat")
    expect(DEFAULT_DESIGN_AXES).toEqual({
      neutralTint: "neutral",
      contrastLevel: "standard",
      framing: "unified",
      controlShape: "matched",
      density: "standard",
      finish: "flat",
      fieldFill: "outlined",
      typographyPairing: "system",
      opticalTracking: "normal",
      motion: "crisp",
    })
  })

  it("defines 20 discrete and 11 continuous Layer 3 override keys with parent dependencies", () => {
    expect(DISCRETE_OVERRIDE_KEYS).toHaveLength(20)
    expect(CONTINUOUS_OVERRIDE_KEYS).toEqual([
      "borderOpacityPct",
      "elevationStrengthPct",
      "elevationDepthPx",
      "contourStrengthPct",
      "bevelDepthPct",
      "specularIntensityPct",
      "glassBlurPx",
      "lightAngleDeg",
      "radiusOuterPx",
      "radiusInnerPx",
      "segmentedGapPx",
    ])
    expect(EXPERT_OVERRIDE_DEPS.finish).toContain("material")
    expect(EXPERT_OVERRIDE_DEPS.finish).toContain("elevation")
    expect(EXPERT_OVERRIDE_DEPS.finish).toContain("glassBlurPx")
    expect(EXPERT_OVERRIDE_DEPS.finish).not.toContain("regionPolarity")
    expect(EXPERT_OVERRIDE_DEPS.finish).not.toContain("focusRing")
    expect(EXPERT_OVERRIDE_DEPS.contrastLevel).toContain("focusRing")
    expect(EXPERT_OVERRIDE_DEPS.density).toContain("framePad")
  })

  it("declares all 20 ADR 0004 data-ui-* attributes (16 always + 4 conditional)", () => {
    expect(KNOWN_DATA_UI_ATTRIBUTES).toHaveLength(20)
    for (const attr of KNOWN_DATA_UI_ATTRIBUTES) {
      expect(attr).toMatch(/^data-ui-[a-z0-9-]+$/)
    }
    expect(new Set(KNOWN_DATA_UI_ATTRIBUTES).size).toBe(20)
  })
})

describe("10 Component Families coverage of packages/ui", () => {
  it("maps every visual vendored component in packages/ui/src/components with zero duplicates or gaps", () => {
    const diskComponents = readdirSync(uiComponentsDir)
      .filter((name) => name.endsWith(".tsx"))
      .map((name) => name.slice(0, -4))
      .sort()

    expect(COMPONENT_FAMILY_IDS).toEqual([
      "cards",
      "buttons",
      "fields",
      "overlays",
      "navigation",
      "shell",
      "data",
      "badges",
      "feedback",
      "conversation",
    ])

    const seen = new Set<string>()
    const duplicates: string[] = []
    for (const id of COMPONENT_FAMILY_IDS) {
      for (const component of COMPONENT_FAMILIES[id].components) {
        if (seen.has(component)) duplicates.push(component)
        seen.add(component)
      }
    }
    for (const nonVisual of NON_VISUAL_UI_COMPONENTS) {
      if (seen.has(nonVisual)) duplicates.push(nonVisual)
      seen.add(nonVisual)
    }

    expect(duplicates).toEqual([])
    expect(NON_VISUAL_UI_COMPONENTS).toEqual(["direction"])
    expect(seen.size - NON_VISUAL_UI_COMPONENTS.length).toBe(62)
    expect([...seen].sort()).toEqual(diskComponents)
  })

  it("maps cross-family floating popup slots to overlays while keeping triggers in their inline families", () => {
    expect(DATA_SLOT_TO_FAMILY.get("card")).toBe("cards")
    expect(DATA_SLOT_TO_FAMILY.get("button")).toBe("buttons")
    expect(DATA_SLOT_TO_FAMILY.get("input")).toBe("fields")
    expect(DATA_SLOT_TO_FAMILY.get("select-trigger")).toBe("fields")
    expect(DATA_SLOT_TO_FAMILY.get("select-content")).toBe("overlays")
    expect(DATA_SLOT_TO_FAMILY.get("combobox-trigger")).toBe("fields")
    expect(DATA_SLOT_TO_FAMILY.get("combobox-content")).toBe("overlays")
    expect(DATA_SLOT_TO_FAMILY.get("menubar")).toBe("navigation")
    expect(DATA_SLOT_TO_FAMILY.get("menubar-content")).toBe("overlays")
    expect(DATA_SLOT_TO_FAMILY.get("navigation-menu")).toBe("navigation")
    expect(DATA_SLOT_TO_FAMILY.get("navigation-menu-content")).toBe("overlays")
    expect(DATA_SLOT_TO_FAMILY.get("dialog-content")).toBe("overlays")
    expect(DATA_SLOT_TO_FAMILY.get("sidebar")).toBe("shell")
    expect(DATA_SLOT_TO_FAMILY.get("table")).toBe("data")
    expect(DATA_SLOT_TO_FAMILY.get("badge")).toBe("badges")
    expect(DATA_SLOT_TO_FAMILY.get("alert")).toBe("feedback")
    expect(DATA_SLOT_TO_FAMILY.get("bubble")).toBe("conversation")
  })

  it("maps every data-slot and useRender state.slot across packages/ui/src/components with zero duplicates or gaps", () => {
    const seenSlots = new Set<string>()
    const duplicateSlots: string[] = []
    for (const id of COMPONENT_FAMILY_IDS) {
      for (const slot of COMPONENT_FAMILIES[id].slots) {
        if (seenSlots.has(slot)) duplicateSlots.push(slot)
        seenSlots.add(slot)
      }
    }
    expect(duplicateSlots).toEqual([])
    expect(DATA_SLOT_TO_FAMILY.size).toBe(seenSlots.size)

    const missingSlots: string[] = []
    const files = readdirSync(uiComponentsDir)
      .filter((name) => name.endsWith(".tsx"))
      .sort()
    for (const file of files) {
      const source = readFileSync(join(uiComponentsDir, file), "utf8")
      for (const match of source.matchAll(/data-slot=["']([a-z0-9-]+)["']/g)) {
        const slot = match[1]!
        if (!DATA_SLOT_TO_FAMILY.has(slot)) missingSlots.push(`${file}:${slot}`)
      }
      for (const match of source.matchAll(/\bslot:\s*["']([a-z0-9-]+)["']/g)) {
        const slot = match[1]!
        if (!DATA_SLOT_TO_FAMILY.has(slot)) missingSlots.push(`${file}:${slot}`)
      }
    }
    expect(missingSlots).toEqual([])
  })

  it("defines scoped CSS variable or data-ui-* attribute descriptors for every family override", () => {
    expect(Object.keys(FAMILY_OVERRIDE_SCHEMA)).toEqual([
      ...COMPONENT_FAMILY_IDS,
    ])
    expect(FAMILY_OVERRIDE_SCHEMA.cards.radius).toEqual({
      kind: "var",
      cssVar: "--card-radius",
      modeScoped: false,
      valueType: "dimension",
    })
    expect(FAMILY_OVERRIDE_SCHEMA.cards.bg).toEqual({
      kind: "var",
      cssVar: "--card-bg",
      modeScoped: true,
      valueType: "color",
    })
    expect(FAMILY_OVERRIDE_SCHEMA.overlays.blur).toEqual({
      kind: "var",
      cssVar: "--overlay-blur",
      modeScoped: false,
      valueType: "dimension",
    })
    expect(FAMILY_OVERRIDE_SCHEMA.buttons.padX).toEqual({
      kind: "var",
      cssVar: "--button-pad-x",
      modeScoped: false,
      valueType: "dimension",
    })
    expect(FAMILY_OVERRIDE_SCHEMA.data.cellPadY).toEqual({
      kind: "var",
      cssVar: "--data-cell-pad-y",
      modeScoped: false,
      valueType: "dimension",
    })
    expect(FAMILY_OVERRIDE_SCHEMA.buttons.fontWeight).toEqual({
      kind: "var",
      cssVar: "--button-font-weight",
      modeScoped: false,
      valueType: "fontWeight",
    })
    expect(FAMILY_OVERRIDE_SCHEMA.cards.shadow).toEqual({
      kind: "var",
      cssVar: "--card-shadow",
      modeScoped: true,
      valueType: "shadow",
    })
    expect(FAMILY_OVERRIDE_SCHEMA.cards.framing).toEqual({
      kind: "attr",
      attr: "data-ui-card-framing",
    })
    expect(FAMILY_OVERRIDE_SCHEMA.buttons.bevel).toEqual({
      kind: "attr",
      attr: "data-ui-button-bevel",
    })
    expect(FAMILY_OVERRIDE_SCHEMA.overlays.material).toEqual({
      kind: "attr",
      attr: "data-ui-overlay-material",
    })
  })
})
