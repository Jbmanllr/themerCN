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
import { resolvePreset } from "../config/presets"
import type {
  ThemeColorDomain,
  ThemeFinishDomain,
  ThemeFramingDomain,
  ThemeInteractionDomain,
  ThemeState,
  ThemeTypographyDomain,
} from "../types"
import { generateDtcgExport } from "./dtcg-generator"

function withState(patch: {
  presetId?: string | null
  color?: Partial<ThemeColorDomain>
  typography?: Partial<ThemeTypographyDomain>
  framing?: Partial<ThemeFramingDomain>
  finish?: Partial<ThemeFinishDomain>
  interaction?: Partial<ThemeInteractionDomain>
  familyOverrides?: ThemeState["familyOverrides"]
  light?: Partial<ThemeState["color"]["light"]>
  dark?: Partial<ThemeState["color"]["dark"]>
}): ThemeState {
  return {
    ...defaultThemeState,
    ...(patch.presetId !== undefined ? { presetId: patch.presetId } : {}),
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

    // Orthogonal modifiers: >= 2 contexts each, valid default in contexts, ZERO cross-modifier $refs
    const modifierNames = Object.keys(resolver.modifiers)
    expect(modifierNames).toEqual([
      "colorMode",
      "neutralTint",
      "finish",
      "density",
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

    // contrast MUST be strictly last in resolutionOrder; sets.components omitted when familyOverrides is empty
    expect(resolver.sets.components).toBeUndefined()
    const orderRefs = resolver.resolutionOrder.map((entry) => entry.$ref)
    expect(orderRefs[orderRefs.length - 1]).toBe("#/modifiers/contrast")
    expect(orderRefs).not.toContain("#/sets/components")

    // Figma Variables metadata on both tokens & resolver: EVERY collection <= 4 modes
    for (const doc of [tokens, resolver]) {
      const figma = (
        doc.$extensions as {
          "dev.themercn": {
            figma: { collections: { name: string; modes: string[] }[] }
          }
        }
      )["dev.themercn"].figma
      expect(figma.collections.length).toBeGreaterThanOrEqual(4)
      for (const col of figma.collections) {
        expect(
          col.modes.length,
          `Figma collection ${col.name} exceeds 4-mode cap`
        ).toBeLessThanOrEqual(4)
        expect(col.modes.length, col.name).toBeGreaterThanOrEqual(1)
      }
    }
  })

  it("includes sets.components BEFORE #/modifiers/contrast when Component Family overrides are active", () => {
    const state = withState({
      familyOverrides: {
        cards: { radius: "18px", bg: { light: "#fafafa", dark: "#17171a" } },
        buttons: { fontWeight: "700" },
      },
    })
    const { tokens, resolver } = generateDtcgExport(state)

    expect(tokens.component).toBeDefined()
    expect(resolver.sets.components).toBeDefined()
    const orderRefs = resolver.resolutionOrder.map((entry) => entry.$ref)
    const componentsIdx = orderRefs.indexOf("#/sets/components")
    const contrastIdx = orderRefs.indexOf("#/modifiers/contrast")
    expect(componentsIdx).toBeGreaterThan(-1)
    expect(contrastIdx).toBe(orderRefs.length - 1)
    expect(componentsIdx).toBeLessThan(contrastIdx)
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
    const comp = tokens.component as Record<
      string,
      Record<string, { $type: string; $value: unknown }>
    >
    expect(comp.overlays?.blur).toEqual({
      $type: "dimension",
      $value: { value: 16, unit: "px" },
    })
    expect(comp.buttons?.padX).toEqual({
      $type: "dimension",
      $value: { value: 12, unit: "px" },
    })
    expect(comp.data?.cellPadY).toEqual({
      $type: "dimension",
      $value: { value: 6, unit: "px" },
    })
  })

  it("preserves dark-mode orthogonality when resolving (colorMode=dark, contrast=high), (colorMode=dark, neutralTint=warm), and (colorMode=dark, finish=glazed)", () => {
    const deepMerge = (
      target: Record<string, unknown>,
      source: Record<string, unknown>
    ): Record<string, unknown> => {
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

    const getByPath = (
      tree: Record<string, unknown>,
      dotPath: string
    ): unknown => {
      let cur: unknown = tree
      for (const part of dotPath.split(".")) {
        if (!cur || typeof cur !== "object") return undefined
        cur = (cur as Record<string, unknown>)[part]
      }
      return cur
    }

    const resolveAliasValue = (
      tree: Record<string, unknown>,
      dotPath: string,
      depth = 0
    ): unknown => {
      if (depth > 8) throw new Error(`Alias cycle at ${dotPath}`)
      const node = getByPath(tree, dotPath) as
        { $value?: unknown; $root?: { $value?: unknown } } | undefined
      const val = node && "$value" in node ? node.$value : node?.$root?.$value
      if (typeof val === "string" && /^\{[^}]+\}$/.test(val)) {
        return resolveAliasValue(tree, val.slice(1, -1), depth + 1)
      }
      return val
    }

    const resolveWithInputs = (
      resolver: ReturnType<typeof generateDtcgExport>["resolver"],
      inputs: Partial<Record<keyof typeof resolver.modifiers, string>>
    ): Record<string, unknown> => {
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
})
