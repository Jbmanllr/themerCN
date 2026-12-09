// Contract tests for W3C DTCG 2025.10 export (`tokens.json` + `themer.resolver.json`).
// Verifies Format, Color, and Resolver 2025.10 invariants:
// - Structured OKLCH `$type: "color"` with `[L, C, H | "none"]`, gamut-clamped
//   6-digit sRGB `#hex`, optional `alpha < 1`, and zero raw `color-mix()` strings.
// - Structured `$type: "dimension"` strictly `"px" | "rem"` (converting `em` -> `rem`
//   with `$extensions["dev.themercn"].cssUnit`), `$type: "duration"` (`"ms" | "s"`),
//   `$type: "cubicBezier"`, `$type: "fontFamily"` arrays, numeric `$type: "fontWeight"`,
//   and composite `shadow` / `border` / `transition` with `{alias}` references & `$root`.
// - `themer.resolver.json` `version: "2025.10"`, orthogonal modifiers (`>= 2`
//   contexts, valid `default`), zero cross-modifier `$ref`s, zero `#/resolutionOrder`
//   refs, `#/modifiers/contrast` STRICTLY LAST, `sets.components` omitted when
//   untouched, and Figma Variables `$extensions["dev.themercn"].figma` collections
//   strictly `<= 4` modes each.
import { describe, expect, it } from "vitest"

import { defaultThemeState } from "../config/defaults"
import { configurePresets, resolvePreset } from "../config/presets"
import type {
  ThemeColorDomain,
  ThemeFinishDomain,
  ThemeFramingDomain,
  ThemeInteractionDomain,
  ThemeState,
  ThemeTypographyDomain,
} from "../types"
import { generateDtcgExport } from "./dtcg-generator"
import { parseImportInput } from "./parse-css"
import { isDtcgJsonObject, parseDtcgJson } from "./parse-dtcg"

function withState(patch: {
  presetId?: string | null
  appliedMix?: ThemeState["appliedMix"]
  color?: Partial<ThemeColorDomain>
  typography?: Partial<ThemeTypographyDomain>
  framing?: Partial<ThemeFramingDomain>
  finish?: Partial<ThemeFinishDomain>
  interaction?: Partial<ThemeInteractionDomain>
  familyOverrides?: ThemeState["familyOverrides"]
  componentOverrides?: ThemeState["componentOverrides"]
  light?: Partial<ThemeState["color"]["light"]>
  dark?: Partial<ThemeState["color"]["dark"]>
}): ThemeState {
  return {
    ...defaultThemeState,
    ...(patch.presetId !== undefined ? { presetId: patch.presetId } : {}),
    ...(patch.appliedMix !== undefined ? { appliedMix: patch.appliedMix } : {}),
    color: {
      ...defaultThemeState.color,
      ...patch.color,
      light: { ...defaultThemeState.color.light, ...patch.light },
      dark: { ...defaultThemeState.color.dark, ...patch.dark },
    },
    typography: {
      ...defaultThemeState.typography,
      ...patch.typography,
    },
    framing: {
      ...defaultThemeState.framing,
      ...patch.framing,
    },
    finish: {
      ...defaultThemeState.finish,
      ...patch.finish,
    },
    interaction: {
      ...defaultThemeState.interaction,
      ...patch.interaction,
    },
    familyOverrides: patch.familyOverrides ?? defaultThemeState.familyOverrides,
    componentOverrides:
      patch.componentOverrides ?? defaultThemeState.componentOverrides,
  }
}

/** Walk every DTCG leaf token (`$value` present) and invoke callback with path & node. */
function walkTokens(
  obj: unknown,
  visitor: (path: string[], token: Record<string, unknown>) => void,
  path: string[] = []
) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return
  const rec = obj as Record<string, unknown>
  if ("$value" in rec) {
    visitor(path, rec)
    return
  }
  for (const [key, val] of Object.entries(rec)) {
    if (key.startsWith("$") && key !== "$root") continue
    walkTokens(val, visitor, [...path, key])
  }
}

/** Collect every `$ref` string anywhere inside a JSON object. */
function collectRefs(obj: unknown, out: string[] = []): string[] {
  if (!obj || typeof obj !== "object") return out
  if (Array.isArray(obj)) {
    for (const item of obj) collectRefs(item, out)
    return out
  }
  const rec = obj as Record<string, unknown>
  if (typeof rec.$ref === "string") out.push(rec.$ref)
  for (const val of Object.values(rec)) collectRefs(val, out)
  return out
}

describe("generateDtcgExport — Format & Color Module 2025.10 (tokens.json)", () => {
  it("encodes structured OKLCH colors with achromatic 'none' hue, gamut-clamped #hex, alpha < 1, and zero color-mix() strings", () => {
    const state = withState({
      light: {
        background: "oklch(1 0 0)",
        // Ultra-wide-gamut P3/Rec2020 OKLCH primary -> must clamp to valid 6-digit sRGB hex
        primary: "oklch(0.65 0.35 145)",
        border: "oklch(0 0 0 / 12%)",
      },
      dark: {
        border: "oklch(1 0 0 / 10%)",
      },
      finish: {
        profile: "glazed",
      },
    })

    const { tokens, tokensJson } = generateDtcgExport(state)
    expect(tokensJson).not.toContain("color-mix(")
    expect(tokensJson).not.toContain("data-themer")

    const colorTokens: { path: string; value: unknown }[] = []
    walkTokens(tokens, (p, token) => {
      if (token.$type === "color") {
        colorTokens.push({ path: p.join("."), value: token.$value })
      }
    })
    expect(colorTokens.length).toBeGreaterThanOrEqual(36)

    for (const { path, value } of colorTokens) {
      if (typeof value === "string") {
        expect(value, `${path} string color must be an alias`).toMatch(
          /^\{[^}]+\}$/
        )
        continue
      }
      const c = value as {
        colorSpace: string
        components: [number, number, number | "none"]
        hex: string
        alpha?: number
      }
      expect(c.colorSpace, path).toBe("oklch")
      expect(c.components, path).toHaveLength(3)
      expect(typeof c.components[0], path).toBe("number")
      expect(typeof c.components[1], path).toBe("number")
      expect(
        typeof c.components[2] === "number" || c.components[2] === "none",
        path
      ).toBe(true)
      expect(c.hex, path).toMatch(/^#[0-9a-f]{6}$/)
      if (c.alpha !== undefined) {
        expect(c.alpha, path).toBeGreaterThanOrEqual(0)
        expect(c.alpha, path).toBeLessThan(1)
      }
    }

    // Check specific invariants: achromatic background has hue "none" and no alpha;
    // translucent border preserves alpha ~0.12; primary uses $root alongside primary.foreground.
    const bg = (tokens.color as Record<string, Record<string, unknown>>)
      .background?.$value as {
      components: [number, number, number | "none"]
      hex: string
      alpha?: number
    }
    expect(bg.components).toEqual([1, 0, "none"])
    expect(bg.hex).toBe("#ffffff")
    expect(bg.alpha).toBeUndefined()

    const primaryGroup = (
      tokens.color as Record<string, Record<string, Record<string, unknown>>>
    ).primary!
    expect(primaryGroup.$root?.$type).toBe("color")
    expect(primaryGroup.foreground?.$type).toBe("color")
    const primaryVal = primaryGroup.$root?.$value as { hex: string }
    expect(primaryVal.hex).toMatch(/^#[0-9a-f]{6}$/)

    const border = (tokens.color as Record<string, Record<string, unknown>>)
      .border?.$value as { alpha?: number }
    expect(border.alpha).toBeCloseTo(0.12, 2)
  })

  it("enforces px|rem dimensions (converting em with cssUnit extension), ms|s durations, numeric weights, font arrays, and composite shadow/border/transition", () => {
    const state = withState({
      typography: {
        letterSpacing: "0.02em",
        fonts: {
          ...defaultThemeState.typography.fonts,
          sans: '"Plus Jakarta Sans", ui-sans-serif, sans-serif',
        },
      },
      finish: {
        profile: "soft",
      },
      interaction: {
        motion: "fluid",
      },
    })
    const { tokens } = generateDtcgExport(state)

    let dimensionCount = 0
    let durationCount = 0
    let shadowCount = 0
    let borderCount = 0
    let transitionCount = 0
    let fontFamilyCount = 0
    let fontWeightCount = 0
    let cubicBezierCount = 0

    walkTokens(tokens, (p, token) => {
      const path = p.join(".")
      const type = token.$type
      const val = token.$value

      if (type === "dimension") {
        dimensionCount += 1
        if (typeof val === "string") {
          expect(val, path).toMatch(/^\{[^}]+\}$/)
        } else {
          const d = val as { value: number; unit: string }
          expect(typeof d.value, path).toBe("number")
          expect(["px", "rem"], path).toContain(d.unit)
        }
      } else if (type === "duration") {
        durationCount += 1
        const d = val as { value: number; unit: string }
        expect(typeof d.value, path).toBe("number")
        expect(["ms", "s"], path).toContain(d.unit)
      } else if (type === "cubicBezier") {
        cubicBezierCount += 1
        expect(Array.isArray(val), path).toBe(true)
        expect((val as number[]).length, path).toBe(4)
      } else if (type === "fontFamily") {
        fontFamilyCount += 1
        expect(Array.isArray(val), path).toBe(true)
        expect((val as string[]).length, path).toBeGreaterThan(0)
      } else if (type === "fontWeight") {
        fontWeightCount += 1
        expect(typeof val, path).toBe("number")
        expect(val as number, path).toBeGreaterThanOrEqual(100)
        expect(val as number, path).toBeLessThanOrEqual(900)
      } else if (type === "shadow") {
        shadowCount += 1
        const layers = Array.isArray(val) ? val : [val]
        expect(layers.length, path).toBeGreaterThan(0)
        for (const layer of layers as Record<string, unknown>[]) {
          expect(layer.color, path).toBeTypeOf("object")
          expect((layer.offsetX as { unit: string }).unit, path).toMatch(
            /^(px|rem)$/
          )
          expect((layer.blur as { unit: string }).unit, path).toMatch(
            /^(px|rem)$/
          )
        }
      } else if (type === "border") {
        borderCount += 1
        const b = val as Record<string, unknown>
        expect(b.color).toBe("{color.border}")
        expect(b.width).toBe("{dimension.borderWidth}")
        expect(typeof b.style).toBe("string")
      } else if (type === "transition") {
        transitionCount += 1
        const t = val as Record<string, unknown>
        expect(t.duration).toBe("{motion.duration.base}")
        expect(t.timingFunction).toBe("{motion.easing.default}")
      }
    })

    expect(dimensionCount).toBeGreaterThanOrEqual(10)
    expect(durationCount).toBeGreaterThanOrEqual(3)
    expect(cubicBezierCount).toBeGreaterThanOrEqual(1)
    expect(fontFamilyCount).toBe(4)
    expect(fontWeightCount).toBeGreaterThanOrEqual(1)
    expect(shadowCount).toBeGreaterThanOrEqual(10)
    expect(borderCount).toBeGreaterThanOrEqual(1)
    expect(transitionCount).toBeGreaterThanOrEqual(1)

    // Verify `letter-spacing: 0.02em` normalized to `rem` with `dev.themercn.cssUnit: "em"`
    const letterSpacing = (
      tokens.dimension as Record<string, Record<string, unknown>>
    ).letterSpacing!
    expect(letterSpacing.$value).toEqual({ value: 0.02, unit: "rem" })
    expect(
      (
        letterSpacing.$extensions as {
          "dev.themercn": { cssUnit: string }
        }
      )["dev.themercn"].cssUnit
    ).toBe("em")
  })
})

describe("generateDtcgExport — Resolver Module 2025.10 (themer.resolver.json)", () => {
  it("conforms to 2025.10 resolver schema: orthogonal modifiers, zero cross-modifier refs, contrast strictly last, and Figma <= 4 modes", () => {
    const state: ThemeState = {
      currentMode: "light",
      presetId: "luminous",
      ...resolvePreset("luminous"),
    }

    const { tokens, resolver, resolverJson } = generateDtcgExport(state)
    expect(resolverJson).not.toContain("color-mix(")
    expect(resolver.$schema).toBe(
      "https://www.designtokens.org/schemas/2025.10/resolver.json"
    )
    expect(resolver.version).toBe("2025.10")

    // Orthogonal modifiers: 9 strictly single-axis modifiers, >= 2 contexts each, valid default, ZERO cross-modifier $refs
    const modifierNames = Object.keys(resolver.modifiers)
    expect(modifierNames).toEqual([
      "colorMode",
      "neutralTint",
      "typographyPairing",
      "typeScale",
      "controlShape",
      "finish",
      "density",
      "motion",
      "contrast",
    ])
    for (const [modName, mod] of Object.entries(resolver.modifiers)) {
      const ctxNames = Object.keys(mod.contexts)
      expect(ctxNames.length, modName).toBeGreaterThanOrEqual(2)
      expect(ctxNames, `${modName}.default must exist in contexts`).toContain(
        mod.default
      )
      const refsInMod = collectRefs(mod)
      expect(
        refsInMod.filter((r) => r.startsWith("#/modifiers/")),
        `${modName} must have zero cross-modifier refs`
      ).toEqual([])
      expect(
        refsInMod.filter((r) => r.startsWith("#/resolutionOrder")),
        `${modName} must not ref resolutionOrder`
      ).toEqual([])
    }

    // Zero cross-modifier or resolutionOrder refs inside sets
    const refsInSets = collectRefs(resolver.sets)
    expect(refsInSets.filter((r) => r.startsWith("#/modifiers/"))).toEqual([])
    expect(refsInSets.filter((r) => r.startsWith("#/resolutionOrder"))).toEqual(
      []
    )

    // contrast MUST be strictly last in resolutionOrder; sets.families & sets.components omitted when untouched
    expect(resolver.sets.families).toBeUndefined()
    expect(resolver.sets.components).toBeUndefined()
    const orderRefs = resolver.resolutionOrder.map((entry) => entry.$ref)
    expect(orderRefs[orderRefs.length - 1]).toBe("#/modifiers/contrast")
    expect(orderRefs).not.toContain("#/sets/families")
    expect(orderRefs).not.toContain("#/sets/components")

    // Honest Contract A $description disclosures & zero WCAG 3 claims (ADR 0005)
    expect(resolverJson).not.toMatch(/WCAG\s*3/i)
    expect(resolver.modifiers.neutralTint.description).toMatch(/border/i)
    expect(resolver.modifiers.contrast.description).toMatch(/WCAG 2\.2/i)
    expect(resolver.modifiers.contrast.description).toMatch(/advisory/i)
    const innerRadiusNode = (
      tokens.radius as Record<string, Record<string, unknown>>
    ).inner
    expect(String(innerRadiusNode?.$description ?? "")).toMatch(/static/i)

    // Figma Variables metadata + Contract B schemaVersion: 2 on both tokens & resolver: EVERY collection <= 4 modes
    for (const doc of [tokens, resolver]) {
      const ext = (
        doc.$extensions as {
          "dev.themercn": {
            schemaVersion: number
            shareCode: string
            shareCodeCompact: string
            shareCodeFidelity: string
            figma: { collections: { name: string; modes: string[] }[] }
          }
        }
      )["dev.themercn"]
      expect(ext.schemaVersion).toBe(2)
      expect(ext.shareCode.startsWith("b")).toBe(true)
      expect(ext.shareCodeCompact.startsWith("b")).toBe(true)
      expect(ext.shareCodeFidelity).toBe("exact")
      expect(ext.figma.collections.length).toBeGreaterThanOrEqual(4)
      for (const col of ext.figma.collections) {
        expect(
          col.modes.length,
          `Figma collection ${col.name} exceeds 4-mode cap`
        ).toBeLessThanOrEqual(4)
        expect(col.modes.length, col.name).toBeGreaterThanOrEqual(1)
      }
    }
  })

  it("orders sets.families and sets.components strictly BEFORE #/modifiers/colorMode, preserves dark-only overrides, guards $extends in resolver, and pre-flattens tokens.json with zero $extends", () => {
    const state = withState({
      familyOverrides: {
        cards: { radius: "18px", bg: { dark: "#17171a" } },
        buttons: { fontWeight: "700" },
      },
      componentOverrides: {
        card: { bg: { dark: "#121216" } },
        input: { radius: "6px" },
      },
    })
    const { tokens, tokensJson, resolver } = generateDtcgExport(state)

    // Pre-flattened tokens.json MUST have zero $extends keys (Style Dictionary v4 compatibility)
    expect(tokensJson).not.toContain('"$extends"')
    expect(tokens.family).toBeDefined()
    expect(tokens.component).toBeDefined()
    // Pre-flattened component.card inherits cards.radius from family.cards!
    const tokenComponents = tokens.component as Record<
      string,
      Record<string, unknown>
    >
    expect(tokenComponents.card?.radius).toEqual({
      $type: "dimension",
      $value: { value: 18, unit: "px" },
    })

    // Resolver orders sets.families -> sets.components STRICTLY BEFORE modifiers.colorMode, and contrast LAST
    expect(resolver.sets.families).toBeDefined()
    expect(resolver.sets.components).toBeDefined()
    const orderRefs = resolver.resolutionOrder.map((entry) => entry.$ref)
    const familiesIdx = orderRefs.indexOf("#/sets/families")
    const componentsIdx = orderRefs.indexOf("#/sets/components")
    const colorModeIdx = orderRefs.indexOf("#/modifiers/colorMode")
    const contrastIdx = orderRefs.indexOf("#/modifiers/contrast")
    expect(familiesIdx).toBeGreaterThan(-1)
    expect(componentsIdx).toBeGreaterThan(familiesIdx)
    expect(componentsIdx).toBeLessThan(colorModeIdx)
    expect(contrastIdx).toBe(orderRefs.length - 1)

    // Safe $extends in resolver sets.components ONLY when parent family exists in sets.families:
    // card -> parent `cards` exists in sets.families -> has $extends: "{family.cards}"
    // input -> parent `fields` does NOT exist in sets.families -> MUST NOT have $extends!
    const resolverCompSource = resolver.sets.components?.sources[0] as {
      component: Record<string, Record<string, unknown>>
    }
    expect(resolverCompSource.component.card?.$extends).toBe("{family.cards}")
    expect(resolverCompSource.component.input?.$extends).toBeUndefined()

    // Dark-only overrides survive in modifiers.colorMode.contexts.dark (never dropped!)
    const darkDelta = resolver.modifiers.colorMode.contexts.dark?.[0] as {
      family?: Record<string, Record<string, { $value: { hex: string } }>>
      component?: Record<string, Record<string, { $value: { hex: string } }>>
    }
    expect(darkDelta.family?.cards?.bg?.$value.hex).toBe("#17171a")
    expect(darkDelta.component?.card?.bg?.$value.hex).toBe("#121216")
  })

  it("preserves sparse darkFonts and doom-64 mode-aware shadow blur in dark colorMode context", () => {
    const doomState: ThemeState = {
      currentMode: "light",
      presetId: "doom-64",
      ...resolvePreset("doom-64"),
      typography: {
        ...resolvePreset("doom-64").typography,
        darkFonts: { mono: '"Fira Code", monospace' },
      },
    }
    const { resolver } = generateDtcgExport(doomState)
    const darkDelta = resolver.modifiers.colorMode.contexts.dark?.[0] as {
      font?: Record<string, { $type: string; $value: string[] }>
      shadow?: Record<
        string,
        {
          $value: { blur: { value: number } } | { blur: { value: number } }[]
        }
      >
    }
    expect(darkDelta.font?.mono?.$value[0]).toBe("Fira Code")
    expect(darkDelta.font?.sans).toBeUndefined()
    // doom-64 has 4px light blur vs 5px dark blur
    const lightSemantic = resolver.sets.semantic.sources[0] as {
      shadow: Record<
        string,
        {
          $value: { blur: { value: number } } | { blur: { value: number } }[]
        }
      >
    }
    const firstLayer = (
      v: { blur: { value: number } } | { blur: { value: number } }[] | undefined
    ) => (Array.isArray(v) ? v[0] : v)
    expect(firstLayer(lightSemantic.shadow.base?.$value)?.blur.value).toBe(4)
    expect(firstLayer(darkDelta.shadow?.base?.$value)?.blur.value).toBe(5)
  })

  it("round-trips Contract B metadata (appliedMix, discreteOverrides, darkFonts, mode-aware shadows, opposing-mode overrides, and axes-only overflow) losslessly through parseImportInput", () => {
    const richState = withState({
      presetId: "luminous",
      appliedMix: { color: "amethyst-haze", framing: "luminous" },
      framing: {
        envelope: "split",
        header: "outboard",
        footer: "detached",
        shell: "floating",
      },
      typography: {
        darkFonts: { sans: '"Space Grotesk", sans-serif' },
      },
      finish: {
        profile: "glazed",
        shadows: resolvePreset("doom-64").finish.shadows,
      },
      familyOverrides: {
        cards: { framing: "sleeve", bg: { dark: "#17171a" } },
        buttons: { bevel: "machined" },
        overlays: { material: "liquid-glass" },
      },
      componentOverrides: {
        section: { pad: "24px" },
        card: { bg: { dark: "#121216" } },
      },
    })

    const { tokensJson, resolverJson } = generateDtcgExport(richState, {
      isCustomized: true,
    })

    for (const json of [tokensJson, resolverJson]) {
      const imported = parseImportInput(json)
      expect(imported.source).toBe("dtcg-json")
      expect(imported.warnings).toEqual([])
      expect(imported.presetId).toBe("luminous")
      expect(imported.appliedMix).toEqual({
        color: "amethyst-haze",
        framing: "luminous",
      })
      expect(imported.framing.shell).toBe("floating")
      expect(imported.framing.envelope).toBe("split")
      expect(imported.framing.header).toBe("outboard")
      expect(imported.framing.footer).toBe("detached")
      expect(imported.typography.darkFonts?.sans).toBe(
        '"Space Grotesk", sans-serif'
      )
      expect(imported.finish.shadows?.dark?.blur).toBe("5px")
      expect(imported.familyOverrides.cards?.framing).toBe("sleeve")
      expect(imported.familyOverrides.cards?.bg).toEqual({ dark: "#17171a" })
      expect(imported.familyOverrides.buttons?.bevel).toBe("machined")
      expect(imported.familyOverrides.overlays?.material).toBe("liquid-glass")
      expect(imported.componentOverrides.section?.pad).toBe("24px")
      expect(imported.componentOverrides.card?.bg).toEqual({ dark: "#121216" })
    }
  })

  it("classifies overlays.blur, buttons.padX, and data.cellPadY as dimension tokens in tokens.json", () => {
    const state = withState({
      familyOverrides: {
        overlays: { blur: "16px" },
        buttons: { padX: "12px" },
        data: { cellPadY: "6px" },
      },
    })
    const { tokens } = generateDtcgExport(state)
    const fam = tokens.family as Record<
      string,
      Record<string, { $type: string; $value: unknown }>
    >
    expect(fam.overlays?.blur).toEqual({
      $type: "dimension",
      $value: { value: 16, unit: "px" },
    })
    expect(fam.buttons?.padX).toEqual({
      $type: "dimension",
      $value: { value: 12, unit: "px" },
    })
    expect(fam.data?.cellPadY).toEqual({
      $type: "dimension",
      $value: { value: 6, unit: "px" },
    })
  })

  function deepMerge(
    target: Record<string, unknown>,
    source: Record<string, unknown>
  ): Record<string, unknown> {
    const out: Record<string, unknown> = { ...target }
    for (const [key, val] of Object.entries(source)) {
      if (
        val &&
        typeof val === "object" &&
        !Array.isArray(val) &&
        !("$value" in val) &&
        out[key] &&
        typeof out[key] === "object" &&
        !Array.isArray(out[key]) &&
        !("$value" in (out[key] as Record<string, unknown>))
      ) {
        out[key] = deepMerge(
          out[key] as Record<string, unknown>,
          val as Record<string, unknown>
        )
      } else {
        out[key] = val
      }
    }
    return out
  }

  function getByPath(tree: Record<string, unknown>, dotPath: string): unknown {
    let cur: unknown = tree
    for (const part of dotPath.split(".")) {
      if (!cur || typeof cur !== "object") return undefined
      cur = (cur as Record<string, unknown>)[part]
    }
    return cur
  }

  function resolveAliasValue(
    tree: Record<string, unknown>,
    dotPath: string,
    depth = 0
  ): unknown {
    if (depth > 8) throw new Error(`Alias cycle at ${dotPath}`)
    const node = getByPath(tree, dotPath) as
      { $value?: unknown; $root?: { $value?: unknown } } | undefined
    const val = node && "$value" in node ? node.$value : node?.$root?.$value
    if (typeof val === "string" && /^\{[^}]+\}$/.test(val)) {
      return resolveAliasValue(tree, val.slice(1, -1), depth + 1)
    }
    return val
  }

  function resolveWithInputs(
    resolver: ReturnType<typeof generateDtcgExport>["resolver"],
    inputs: Partial<Record<keyof typeof resolver.modifiers, string>>
  ): Record<string, unknown> {
    let merged: Record<string, unknown> = {}
    for (const entry of resolver.resolutionOrder) {
      if (entry.$ref.startsWith("#/sets/")) {
        const setName = entry.$ref.slice(
          "#/sets/".length
        ) as keyof typeof resolver.sets
        const set = resolver.sets[setName]
        if (set) {
          for (const src of set.sources) {
            merged = deepMerge(merged, src)
          }
        }
      } else if (entry.$ref.startsWith("#/modifiers/")) {
        const modName = entry.$ref.slice(
          "#/modifiers/".length
        ) as keyof typeof resolver.modifiers
        const mod = resolver.modifiers[modName]
        const ctxName = inputs[modName] ?? mod.default
        const sources = mod.contexts[ctxName] ?? []
        for (const src of sources) {
          merged = deepMerge(merged, src)
        }
      }
    }
    return merged
  }

  it("preserves dark-mode orthogonality when resolving (colorMode=dark, contrast=high), (colorMode=dark, neutralTint=warm), and (colorMode=dark, finish=glazed)", () => {
    const { resolver, resolverJson } = generateDtcgExport(defaultThemeState)
    expect(resolverJson).not.toContain("color-mix(")

    // 1. (colorMode=dark, contrast=high) MUST preserve bright dark-mode foreground/mutedForeground
    //    and dark background instead of overwriting them with light-mode dark ink!
    const darkHigh = resolveWithInputs(resolver, {
      colorMode: "dark",
      contrast: "high",
    })
    const lightHigh = resolveWithInputs(resolver, {
      colorMode: "light",
      contrast: "high",
    })
    const darkHighBg = resolveAliasValue(darkHigh, "color.background") as {
      components: [number, number, number | "none"]
      hex: string
    }
    const darkHighFg = resolveAliasValue(darkHigh, "color.foreground") as {
      components: [number, number, number | "none"]
      hex: string
    }
    const darkHighMutedFg = resolveAliasValue(
      darkHigh,
      "color.muted.foreground"
    ) as {
      components: [number, number, number | "none"]
      hex: string
    }
    const lightHighFg = resolveAliasValue(lightHigh, "color.foreground") as {
      components: [number, number, number | "none"]
      hex: string
    }
    expect(darkHighBg.components[0]).toBeLessThan(0.25)
    expect(darkHighFg.components[0]).toBeGreaterThan(0.85)
    expect(darkHighMutedFg.components[0]).toBeGreaterThan(0.6)
    expect(lightHighFg.components[0]).toBeLessThan(0.25)
    expect(darkHighFg.hex).not.toBe(lightHighFg.hex)

    // 2. (colorMode=dark, neutralTint=warm) MUST preserve dark background/card/muted/border
    //    instead of overwriting them with light-mode warm neutrals!
    const darkWarm = resolveWithInputs(resolver, {
      colorMode: "dark",
      neutralTint: "warm",
    })
    const lightWarm = resolveWithInputs(resolver, {
      colorMode: "light",
      neutralTint: "warm",
    })
    const darkWarmBg = resolveAliasValue(darkWarm, "color.background") as {
      components: [number, number, number | "none"]
      hex: string
    }
    const darkWarmCard = resolveAliasValue(darkWarm, "color.card.$root") as {
      components: [number, number, number | "none"]
      hex: string
    }
    const darkWarmMuted = resolveAliasValue(darkWarm, "color.muted.$root") as {
      components: [number, number, number | "none"]
      hex: string
    }
    const lightWarmBg = resolveAliasValue(lightWarm, "color.background") as {
      components: [number, number, number | "none"]
      hex: string
    }
    expect(darkWarmBg.components[0]).toBeLessThan(0.25)
    expect(darkWarmCard.components[0]).toBeLessThan(0.3)
    expect(darkWarmMuted.components[0]).toBeLessThan(0.35)
    expect(lightWarmBg.components[0]).toBeGreaterThan(0.9)
    expect(darkWarmBg.hex).not.toBe(lightWarmBg.hex)

    // 3. (colorMode=dark, finish=glazed) MUST preserve dark-mode glazed shadows
    //    rather than overwriting them with light-mode shadows!
    const darkGlazed = resolveWithInputs(resolver, {
      colorMode: "dark",
      finish: "glazed",
    })
    const lightGlazed = resolveWithInputs(resolver, {
      colorMode: "light",
      finish: "glazed",
    })
    expect(resolveAliasValue(darkGlazed, "shadow.surface")).not.toEqual(
      resolveAliasValue(lightGlazed, "shadow.surface")
    )
    expect(resolveAliasValue(darkGlazed, "shadow.insetSpecular")).not.toEqual(
      resolveAliasValue(lightGlazed, "shadow.insetSpecular")
    )
  })

  it("emits dark-mode fallback resets for light-only Tier 2 and Tier 3 overrides (P15)", () => {
    const state = withState({
      familyOverrides: {
        cards: { bg: { light: "#fef3c7" } },
      },
      componentOverrides: {
        card: { bg: { light: "#dbeafe" } },
      },
    })
    const { resolver } = generateDtcgExport(state)
    const darkResolved = resolveWithInputs(resolver, { colorMode: "dark" })
    const lightResolved = resolveWithInputs(resolver, { colorMode: "light" })

    const lightCardFamily = resolveAliasValue(
      lightResolved,
      "family.cards.bg"
    ) as { hex: string }
    const darkCardFamily = resolveAliasValue(
      darkResolved,
      "family.cards.bg"
    ) as { hex: string }
    const darkSemanticCard = resolveAliasValue(
      darkResolved,
      "color.card.$root"
    ) as { hex: string }
    const lightCardComp = resolveAliasValue(
      lightResolved,
      "component.card.bg"
    ) as { hex: string }
    const darkCardComp = resolveAliasValue(
      darkResolved,
      "component.card.bg"
    ) as { hex: string }

    expect(lightCardFamily.hex).toBe("#fef3c7")
    expect(darkCardFamily.hex).toBe(darkSemanticCard.hex)
    expect(lightCardComp.hex).toBe("#dbeafe")
    expect(darkCardComp.hex).toBe(darkSemanticCard.hex)
  })

  it("round-trips resolver documents without mode.dark clobbering mode.light or circular alias warnings (P14)", () => {
    const state = withState({
      light: {
        background: "#f8fafc",
        "muted-foreground": "#475569",
      },
      dark: {
        background: "#020617",
        "muted-foreground": "#cbd5e1",
      },
    })
    const { resolver } = generateDtcgExport(state)
    // Strip shareCode so parseDtcgJson resolves directly through the resolver alias graph.
    const stripped = structuredClone(resolver) as unknown as Record<
      string,
      unknown
    >
    delete stripped.$extensions

    const parsed = parseImportInput(JSON.stringify(stripped))
    expect(parsed.warnings).toEqual([])
    expect(parsed.color.light?.background).not.toBe(
      parsed.color.dark?.background
    )
    expect(parsed.color.light?.["muted-foreground"]).not.toBe(
      parsed.color.dark?.["muted-foreground"]
    )
    // Light muted-foreground stays dark slate (~0.45 L), not dark-mode light slate (~0.87 L).
    const lightL = Number(
      parsed.color.light?.["muted-foreground"]?.match(/oklch\(([\d.]+)/)?.[1]
    )
    const darkL = Number(
      parsed.color.dark?.["muted-foreground"]?.match(/oklch\(([\d.]+)/)?.[1]
    )
    expect(lightL).toBeLessThan(0.55)
    expect(darkL).toBeGreaterThan(0.75)
  })

  it("preserves precision pins, dark-mode light fonts, and cleared preset overrides in axes-only Contract B DTCG round-trip (P5)", () => {
    configurePresets({
      presets: [
        {
          id: "luminous",
          label: "Luminous Host",
          familyOverrides: { cards: { radius: "20px", framing: "nested" } },
          componentOverrides: { badge: { radius: "18px" } },
        },
      ],
    })
    try {
      const base: ThemeState = {
        ...resolvePreset("luminous"),
        presetId: "luminous",
        currentMode: "dark",
      }
      const longOverrides: Record<string, string> = {}
      for (let i = 0; i < 32; i++) {
        const key = Object.keys(base.color.light)[i]
        if (key) {
          longOverrides[key] =
            `oklch(${(0.3 + i * 0.015).toFixed(4)} 0.14 ${(i * 11) % 360})`
        }
      }
      const darkOverrides: Record<string, string> = {}
      for (let i = 0; i < 32; i++) {
        const key = Object.keys(base.color.dark)[i]
        if (key) {
          darkOverrides[key] =
            `oklch(${(0.2 + i * 0.015).toFixed(4)} 0.12 ${(i * 13) % 360})`
        }
      }
      const massive: ThemeState = {
        ...base,
        currentMode: "dark",
        color: {
          ...base.color,
          light: { ...base.color.light, ...longOverrides },
          dark: { ...base.color.dark, ...darkOverrides },
        },
        typography: {
          ...base.typography,
          letterSpacing: "0.025em",
          fonts: {
            sans: '"Plus Jakarta Sans", sans-serif',
            heading: '"Fraunces", serif',
            serif: '"Newsreader", serif',
            mono: '"JetBrains Mono", monospace',
          },
          darkFonts: {
            mono: '"Fira Code", monospace',
          },
        },
        framing: {
          ...base.framing,
          framePad: "20px",
          radiusOuterPx: 14,
          radiusInnerPx: 6,
          segmentedGapPx: 4,
        },
        finish: {
          ...base.finish,
          borderWidth: "2px",
          borderOpacityPct: 65,
          elevationStrengthPct: 120,
          elevationDepthPx: 10,
          contourStrengthPct: 75,
          bevelDepthPct: 80,
          specularIntensityPct: 90,
          glassBlurPx: 18,
          lightAngleDeg: 35,
        },
        // Clear preset familyOverrides and add >2KB of componentOverrides to guarantee axes-only overflow.
        familyOverrides: {},
        componentOverrides: {
          card: {
            bg: { light: "#111111", dark: "#222222" },
            fg: { light: "#333333", dark: "#444444" },
            borderColor: { light: "#555555", dark: "#666666" },
            radius: "18px",
            shadow: "0 4px 12px rgba(0,0,0,0.25)",
          },
          button: {
            radius: "99px",
            borderWidth: "2px",
            height: "44px",
            padX: "20px",
            shadow: "0 2px 6px rgba(0,0,0,0.2)",
          },
          input: {
            bg: { light: "#131313", dark: "#242424" },
            borderColor: { light: "#575757", dark: "#686868" },
            radius: "10px",
            shadow: "inset 0 1px 2px rgba(0,0,0,0.2)",
          },
          dialog: {
            bg: { light: "#141414", dark: "#252525" },
            fg: { light: "#363636", dark: "#474747" },
            borderColor: { light: "#585858", dark: "#696969" },
            radius: "20px",
            shadow: "0 12px 32px rgba(0,0,0,0.4)",
          },
          popover: {
            bg: { light: "#151515", dark: "#262626" },
            fg: { light: "#373737", dark: "#484848" },
            borderColor: { light: "#595959", dark: "#6a6a6a" },
            radius: "12px",
            shadow: "0 8px 24px rgba(0,0,0,0.3)",
          },
          sheet: {
            bg: { light: "#161616", dark: "#272727" },
            fg: { light: "#383838", dark: "#494949" },
            borderColor: { light: "#5a5a5a", dark: "#6b6b6b" },
            radius: "0px",
            shadow: "0 10px 28px rgba(0,0,0,0.35)",
          },
          tabs: {
            indicatorBg: { light: "#181818", dark: "#292929" },
            indicatorFg: { light: "#3a3a3a", dark: "#4b4b4b" },
            trackBg: { light: "#5c5c5c", dark: "#6d6d6d" },
            radius: "9px",
          },
          table: {
            headerBg: { light: "#191919", dark: "#2a2a2a" },
            rowHoverBg: { light: "#3b3b3b", dark: "#4c4c4c" },
            borderColor: { light: "#5d5d5d", dark: "#6e6e6e" },
            radius: "11px",
          },
        },
      }

      const exported = generateDtcgExport(massive)
      const extMap = exported.tokens.$extensions as Record<string, unknown>
      const ext = extMap["dev.themercn"] as { shareCodeFidelity: string }
      expect(ext.shareCodeFidelity).toBe("axes-only")

      const parsed = parseImportInput(JSON.stringify(exported.tokens))
      expect(parsed.typography.letterSpacing).toBe("0.025em")
      expect(parsed.typography.fonts?.sans).toBe(
        '"Plus Jakarta Sans", sans-serif'
      )
      expect(parsed.typography.fonts?.heading).toBe('"Fraunces", serif')
      expect(parsed.typography.darkFonts?.mono).toBe('"Fira Code", monospace')
      expect(parsed.framing.framePad).toBe("20px")
      expect(parsed.framing.radiusOuterPx).toBe(14)
      expect(parsed.framing.radiusInnerPx).toBe(6)
      expect(parsed.framing.segmentedGapPx).toBe(4)
      expect(parsed.finish.borderWidth).toBe("2px")
      expect(parsed.finish.borderOpacityPct).toBe(65)
      expect(parsed.finish.elevationStrengthPct).toBe(120)
      expect(parsed.finish.elevationDepthPx).toBe(10)
      expect(parsed.finish.contourStrengthPct).toBe(75)
      expect(parsed.finish.bevelDepthPct).toBe(80)
      expect(parsed.finish.specularIntensityPct).toBe(90)
      expect(parsed.finish.glassBlurPx).toBe(18)
      expect(parsed.finish.lightAngleDeg).toBe(35)
      // Cleared preset familyOverrides & badge componentOverride MUST remain cleared!
      expect(parsed.familyOverrides).toEqual({})
      expect(parsed.componentOverrides.badge).toBeUndefined()
    } finally {
      configurePresets({})
    }
  })

  it("detects W3C DTCG token and resolver objects accurately via isDtcgJsonObject", () => {
    expect(
      isDtcgJsonObject({
        $schema: "https://www.designtokens.org/schemas/2025.10/format.json",
      })
    ).toBe(true)
    expect(isDtcgJsonObject({ sets: {}, modifiers: {} })).toBe(true)
    expect(
      isDtcgJsonObject({
        color: { primary: { $type: "color", $value: "#2563eb" } },
      })
    ).toBe(true)
    expect(isDtcgJsonObject({ name: "not-dtcg", nested: { a: 1 } })).toBe(false)
    // Deep non-token objects (> 8 levels) return false cleanly.
    let deep: Record<string, unknown> = { leaf: "value" }
    for (let i = 0; i < 10; i++) deep = { next: deep }
    expect(isDtcgJsonObject(deep)).toBe(false)
  })

  it("parses third-party DTCG sRGB/hex colors, string fonts, darkFonts diffs, string dimensions, top-level light/dark buckets, and warns on invalid colors or alias cycles", () => {
    const thirdParty: Record<string, unknown> = {
      light: {
        color: {
          $type: "color",
          primary: {
            $value: { colorSpace: "srgb", components: [0.15, 0.39, 0.92] },
          },
          accent: {
            $value: {
              colorSpace: "srgb",
              components: [0.15, 0.39, 0.92],
              alpha: 0.5,
            },
          },
          secondary: {
            $value: { colorSpace: "display-p3", hex: "#e11d48" },
          },
          muted: {
            $value: { colorSpace: "display-p3", hex: "#0f172a", alpha: 0.4 },
          },
          border: {
            $value: { colorSpace: "unknown-space", components: ["bad"] },
          },
          "cycle-a": { $value: "{light.color.cycle-b}" },
          "cycle-b": { $value: "{light.color.cycle-a}" },
          // Concrete leaf followed by alias ref at same normalized key must not overwrite concrete value.
          ring: { $value: "#1d4ed8" },
        },
        typography: {
          $type: "fontFamily",
          "font-sans": { $value: '"Inter", sans-serif' },
          "font-mono": { $value: ["JetBrains Mono", "monospace"] },
          unknownSlot: { $value: "Georgia" },
          badFont: { $value: 42 },
        },
        dimension: {
          $type: "dimension",
          radius: { $value: "12px" },
          spacing: { $value: { value: 4, unit: "px" } },
          badDim: { $value: "not-a-length" },
        },
      },
      dark: {
        color: {
          $type: "color",
          primary: { $value: "#60a5fa" },
        },
        typography: {
          $type: "fontFamily",
          "font-sans": { $value: '"Inter", sans-serif' },
          "font-mono": { $value: '"Fira Code", monospace' },
        },
      },
    }

    const parsed = parseDtcgJson(thirdParty)
    expect(parsed.color.light?.primary).toBe("#2663eb")
    expect(parsed.color.light?.accent).toMatch(/^#2663eb[0-9a-f]{2}$/)
    expect(parsed.color.light?.secondary).toBe("#e11d48")
    expect(parsed.color.light?.muted).toMatch(/^#0f172a[0-9a-f]{2}$/)
    expect(parsed.color.dark?.primary).toBe("#60a5fa")
    expect(parsed.typography.fonts?.sans).toBe('"Inter", sans-serif')
    expect(parsed.typography.fonts?.mono).toBe('"JetBrains Mono", monospace')
    // Dark font matching light font is omitted; divergent dark mono is preserved.
    expect(parsed.typography.darkFonts).toEqual({
      mono: '"Fira Code", monospace',
    })
    expect(parsed.framing.radius).toBe("0.75rem")
    expect(parsed.framing.spacing).toBe("0.25rem")
    expect(
      parsed.warnings.some((w) => w.includes("Could not parse DTCG"))
    ).toBe(true)
    expect(
      parsed.warnings.some((w) => w.includes("could not be resolved"))
    ).toBe(true)
    expect(parsed.ignored.length).toBeGreaterThanOrEqual(3)
  })

  it("handles legacy v'a' or malformed Contract B shareCodes gracefully and applies all discrete axes and tuple cards.framing overrides", () => {
    const legacyDoc: Record<string, unknown> = {
      $extensions: {
        "dev.themercn": {
          shareCode: "a0legacy",
          axes: {
            typeScale: "expressive",
            headingWeight: "700",
            iconStroke: "2",
            framing: "nested",
            cornerShape: "squircle",
            material: "frosted",
            elevation: "diffused",
            darkElevation: "border-rim",
            surfaceContour: "pillow",
            controlBevel: "press",
            specularRim: "crisp",
            lightAngle: "top-left",
            shadowTint: "surface-tinted",
            borderStyle: "hairline-ring",
            stateResponse: "lift",
            focusRing: "high-contrast",
          },
          discreteOverrides: {
            cards: {
              framing: {
                envelope: "nested",
                header: "nested",
                footer: "nested",
              },
            },
            unknownFamily: { radius: "4px" },
          },
          modeOverrides: {
            componentOverrides: {
              unknownComp: { radius: "4px" },
            },
          },
        },
      },
      color: {
        primary: { $type: "color", $value: "#0ea5e9" },
      },
    }

    const parsedLegacy = parseDtcgJson(legacyDoc)
    expect(
      parsedLegacy.warnings.some((w) => w.includes('Legacy Share Code v"a"'))
    ).toBe(true)
    expect(parsedLegacy.color.light?.primary).toBe("#0ea5e9")
    expect(parsedLegacy.typography.typeScale).toBe("expressive")
    expect(parsedLegacy.typography.headingWeight).toBe("700")
    expect(parsedLegacy.typography.iconStroke).toBe("2")
    expect(parsedLegacy.framing.envelope).toBe("nested")
    expect(parsedLegacy.framing.cornerShape).toBe("squircle")
    expect(parsedLegacy.finish.material).toBe("frosted")
    expect(parsedLegacy.finish.elevation).toBe("diffused")
    expect(parsedLegacy.finish.darkElevation).toBe("border-rim")
    expect(parsedLegacy.finish.surfaceContour).toBe("pillow")
    expect(parsedLegacy.finish.controlBevel).toBe("press")
    expect(parsedLegacy.finish.specularRim).toBe("crisp")
    expect(parsedLegacy.finish.lightAngle).toBe("top-left")
    expect(parsedLegacy.finish.shadowTint).toBe("surface-tinted")
    expect(parsedLegacy.finish.borderStyle).toBe("hairline-ring")
    expect(parsedLegacy.interaction.stateResponse).toBe("lift")
    expect(parsedLegacy.interaction.focusRing).toBe("high-contrast")
    expect(parsedLegacy.familyOverrides.cards?.framing).toBe("nested")

    // Malformed v"b" shareCode warns and falls back cleanly without throwing.
    const badCode = parseDtcgJson({
      $extensions: {
        "dev.themercn": {
          shareCode: "b!!!invalid",
        },
      },
      color: {
        primary: { $type: "color", $value: "#10b981" },
      },
    })
    expect(
      badCode.warnings.some((w) =>
        w.includes("Could not decode DTCG shareCode")
      )
    ).toBe(true)
    expect(badCode.color.light?.primary).toBe("#10b981")
  })
})
