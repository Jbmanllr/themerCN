// W3C Design Tokens Community Group (DTCG) 2025.10 export generator.
//
// Produces two self-contained JSON documents conforming to all three W3C DTCG
// 2025.10 specifications (Format Module, Color Module, Resolver Module):
// - `tokens.json`: resolved active Theme token document ready out-of-the-box
//   for Style Dictionary v4 (`usesDtcg: true`, `expand`, `outputReferences: true`)
//   and Figma Variables importers.
// - `themer.resolver.json`: self-contained 2025.10 Resolver manifest with
//   inline `sets`, orthogonal `modifiers` (`colorMode`, `neutralTint`, `finish`,
//   `density`, `contrast`), zero cross-modifier `$ref`s, `#/modifiers/contrast`
//   strictly last in `resolutionOrder`, and Figma Variables (`<= 4` modes per
//   collection) metadata in `$extensions["dev.themercn"].figma`.
//
// Contract: pure (no DOM, no storage, no network); zero raw `color-mix()`
// strings in `$value`; all `$type: "dimension"` units strictly `"px" | "rem"`.
//
// See: packages/themer/ARCHITECTURE.md ("Export and import").

import * as culori from "culori"
import { defaultHSLAdjustments, defaultThemeState } from "../config/defaults"
import type {
  ComponentFamilyId,
  ThemeEditorState,
  ThemeMode,
  ThemeModeStyles,
} from "../types"
import {
  CONTRAST_LEVELS,
  DENSITIES,
  FINISHES,
  NEUTRAL_TINTS,
} from "../types/design-axes"
import {
  FAMILY_OVERRIDE_SCHEMA,
  type FamilyOverrideDescriptor,
} from "../types/families"
import { applyColorTransforms } from "./color-transforms"
import {
  computeInnerRadiusPx,
  computeOuterRadiusPx,
  deriveSurfaceProperties,
} from "./derive-surface"
import { parseLength } from "./length"
import { toThemeSlug } from "./registry-item-generator"
import { SHADOW_SCALE_KEYS } from "./shadows"
import { encodeShareCode } from "./share-code"
import {
  EXTENDED_RADIUS_TOKENS,
  RADIUS_SCALE,
  exportedExtraKeys,
  getExportShadowMap,
} from "./theme-generator"

/** Structured W3C DTCG 2025.10 Color Module value (OKLCH + gamut-clamped hex). */
export interface DtcgColorValue {
  readonly colorSpace: "oklch"
  readonly components: readonly [number, number, number | "none"]
  readonly alpha?: number
  readonly hex: string
}

/** Structured W3C DTCG 2025.10 Dimension value (units strictly `"px" | "rem"`). */
export interface DtcgDimensionValue {
  readonly value: number
  readonly unit: "px" | "rem"
}

/** Structured W3C DTCG 2025.10 Duration value (units strictly `"ms" | "s"`). */
export interface DtcgDurationValue {
  readonly value: number
  readonly unit: "ms" | "s"
}

/** Structured W3C DTCG 2025.10 Shadow layer value. */
export interface DtcgShadowLayer {
  readonly color: DtcgColorValue
  readonly offsetX: DtcgDimensionValue
  readonly offsetY: DtcgDimensionValue
  readonly blur: DtcgDimensionValue
  readonly spread: DtcgDimensionValue
  readonly inset?: true
}

/** Figma Variable collection mapping metadata (strictly `<= 4` modes each). */
export interface DtcgFigmaCollection {
  readonly name: string
  readonly source: string
  readonly modes: readonly string[]
  readonly scopes: readonly string[]
}

/** Recursive DTCG token tree node. */
export interface DtcgTokenTree {
  readonly [key: string]: unknown
}

/** W3C DTCG 2025.10 Resolver set definition (inline sources). */
export interface DtcgResolverSet {
  readonly description: string
  readonly sources: readonly DtcgTokenTree[]
}

/** W3C DTCG 2025.10 Resolver modifier definition (orthogonal contexts). */
export interface DtcgResolverModifier {
  readonly description: string
  readonly default: string
  readonly contexts: Readonly<Record<string, readonly DtcgTokenTree[]>>
}

/** W3C DTCG 2025.10 Resolver document (`themer.resolver.json`). */
export interface DtcgResolverDocument {
  readonly $schema: "https://www.designtokens.org/schemas/2025.10/resolver.json"
  readonly version: "2025.10"
  readonly name: string
  readonly description: string
  readonly $extensions: {
    readonly "dev.themercn": {
      readonly shareCode: string
      readonly figma: {
        readonly collections: readonly DtcgFigmaCollection[]
      }
    }
  }
  readonly sets: {
    readonly foundation: DtcgResolverSet
    readonly semantic: DtcgResolverSet
    readonly components?: DtcgResolverSet
  }
  readonly modifiers: {
    readonly colorMode: DtcgResolverModifier
    readonly neutralTint: DtcgResolverModifier
    readonly finish: DtcgResolverModifier
    readonly density: DtcgResolverModifier
    readonly contrast: DtcgResolverModifier
  }
  readonly resolutionOrder: readonly { readonly $ref: string }[]
}

/** Options for `generateDtcgExport`. */
export interface GenerateDtcgExportOptions {
  /** Host extra colour keys (`ThemerProps.extraColors`) to include when set. */
  extraColorKeys?: readonly string[]
  /** Whether the Theme is customized away from its selected Preset. */
  isCustomized?: boolean
}

/** Result of `generateDtcgExport`. */
export interface GeneratedDtcgExport {
  readonly tokens: DtcgTokenTree
  readonly resolver: DtcgResolverDocument
  readonly tokensJson: string
  readonly resolverJson: string
}

const toOklch = culori.converter("oklch")
const ZERO_COLOR: DtcgColorValue = {
  colorSpace: "oklch",
  components: [0, 0, "none"],
  alpha: 0,
  hex: "#000000",
}
const ZERO_DIM: DtcgDimensionValue = { value: 0, unit: "px" }

function roundTo(n: number, decimals: number): number {
  const factor = 10 ** decimals
  const rounded = Math.round(n * factor) / factor
  return Object.is(rounded, -0) ? 0 : rounded
}

function buildVarMap(
  themeState: ThemeEditorState,
  mode: ThemeMode
): Map<string, string> {
  const map = new Map<string, string>()
  const modeStyles = themeState.styles[mode]
  for (const [key, val] of Object.entries(modeStyles)) {
    if (typeof val === "string" && val.trim()) {
      map.set(`--${key}`, val.trim())
    }
  }
  const derived = deriveSurfaceProperties(themeState, mode)
  for (const [prop, val] of Object.entries(derived.properties)) {
    map.set(prop, val)
  }
  return map
}

function resolveCssVars(
  expr: string,
  varMap: ReadonlyMap<string, string>,
  depth = 0
): string {
  if (depth > 6 || !expr.includes("var(")) return expr.trim()
  let result = ""
  let i = 0
  while (i < expr.length) {
    const start = expr.indexOf("var(", i)
    if (start === -1) {
      result += expr.slice(i)
      break
    }
    result += expr.slice(i, start)
    let paren = 1
    let j = start + 4
    let comma = -1
    while (j < expr.length && paren > 0) {
      const ch = expr[j]
      if (ch === "(") paren += 1
      else if (ch === ")") paren -= 1
      else if (ch === "," && paren === 1 && comma === -1) comma = j
      j += 1
    }
    const varName = (
      comma === -1 ? expr.slice(start + 4, j - 1) : expr.slice(start + 4, comma)
    ).trim()
    const fallback = comma === -1 ? "" : expr.slice(comma + 1, j - 1).trim()
    const resolved = varMap.get(varName)
    if (resolved !== undefined) {
      result += resolveCssVars(resolved, varMap, depth + 1)
    } else if (fallback) {
      result += resolveCssVars(fallback, varMap, depth + 1)
    } else {
      result += expr.slice(start, j)
    }
    i = j
  }
  return result.trim()
}

function splitTopLevelCommas(input: string): string[] {
  const parts: string[] = []
  let depth = 0
  let start = 0
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i]
    if (ch === "(") depth += 1
    else if (ch === ")") depth = Math.max(0, depth - 1)
    else if (ch === "," && depth === 0) {
      parts.push(input.slice(start, i).trim())
      start = i + 1
    }
  }
  const tail = input.slice(start).trim()
  if (tail) parts.push(tail)
  return parts
}

function splitColorAndPercent(part: string): { color: string; pct?: number } {
  const match = /^(.*?)\s+([\d.]+)%\s*$/.exec(part.trim())
  if (match) {
    return {
      color: match[1]!.trim(),
      pct: Number.parseFloat(match[2]!),
    }
  }
  return { color: part.trim() }
}

function resolveColorToCulori(
  raw: string,
  varMap: ReadonlyMap<string, string>,
  depth = 0
): culori.Color | undefined {
  if (depth > 6) return undefined
  const expr = resolveCssVars(raw, varMap, depth)
  if (!expr) return undefined
  if (expr.toLowerCase() === "transparent") {
    return { mode: "oklch", l: 0, c: 0, alpha: 0 }
  }

  const mixMatch = /^color-mix\(([\s\S]+)\)$/i.exec(expr)
  if (mixMatch) {
    const args = splitTopLevelCommas(mixMatch[1]!)
    if (args.length >= 3) {
      const first = splitColorAndPercent(args[1]!)
      const second = splitColorAndPercent(args[2]!)
      const p1 =
        first.pct !== undefined
          ? first.pct / 100
          : second.pct !== undefined
            ? 1 - second.pct / 100
            : 0.5
      const p2 = second.pct !== undefined ? second.pct / 100 : 1 - p1
      const total = p1 + p2
      const w1 = total > 0 ? p1 / total : 0.5
      const w2 = total > 0 ? p2 / total : 0.5

      const isFirstTransparent = first.color.toLowerCase() === "transparent"
      const isSecondTransparent = second.color.toLowerCase() === "transparent"

      if (isFirstTransparent && isSecondTransparent) {
        return { mode: "oklch", l: 0, c: 0, alpha: 0 }
      }
      if (isSecondTransparent) {
        const c1 = resolveColorToCulori(first.color, varMap, depth + 1)
        if (!c1) return undefined
        const o1 = toOklch(c1)
        return {
          ...o1,
          alpha: Math.max(0, Math.min(1, (o1.alpha ?? 1) * w1)),
        }
      }
      if (isFirstTransparent) {
        const c2 = resolveColorToCulori(second.color, varMap, depth + 1)
        if (!c2) return undefined
        const o2 = toOklch(c2)
        return {
          ...o2,
          alpha: Math.max(0, Math.min(1, (o2.alpha ?? 1) * w2)),
        }
      }

      const c1 = resolveColorToCulori(first.color, varMap, depth + 1)
      const c2 = resolveColorToCulori(second.color, varMap, depth + 1)
      if (!c1 || !c2) return c1 ?? c2
      const blended = culori.interpolate([c1, c2], "oklab")(w2)
      return blended
    }
  }

  return culori.parse(expr)
}

function toDtcgColor(
  raw: string,
  varMap: ReadonlyMap<string, string>
): DtcgColorValue {
  const parsed = resolveColorToCulori(raw, varMap)
  if (!parsed) return ZERO_COLOR
  const oklch = toOklch(parsed)
  if (!oklch) return ZERO_COLOR
  const l = roundTo(Math.min(1, Math.max(0, oklch.l ?? 0)), 4)
  const c = roundTo(Math.max(0, oklch.c ?? 0), 4)
  const h: number | "none" =
    c <= 1e-4 || oklch.h === undefined || Number.isNaN(oklch.h)
      ? "none"
      : roundTo(((oklch.h % 360) + 360) % 360, 2)
  const clamped = culori.clampChroma(
    { mode: "oklch", l, c, h: h === "none" ? 0 : h },
    "oklch"
  )
  const hex = culori.formatHex(clamped) ?? "#000000"
  const rawAlpha = oklch.alpha
  if (rawAlpha !== undefined && rawAlpha < 0.9999) {
    return {
      colorSpace: "oklch",
      components: [l, c, h],
      alpha: roundTo(Math.max(0, Math.min(1, rawAlpha)), 4),
      hex,
    }
  }
  return {
    colorSpace: "oklch",
    components: [l, c, h],
    hex,
  }
}

function toDtcgDimensionToken(raw: string): Record<string, unknown> {
  const trimmed = raw.trim()
  const match = /^(-?[\d.]+)(px|rem|em)?$/i.exec(trimmed)
  if (match) {
    const value = roundTo(Number.parseFloat(match[1]!), 4)
    const unit = (match[2] ?? "px").toLowerCase()
    if (unit === "em") {
      return {
        $type: "dimension",
        $value: { value, unit: "rem" },
        $extensions: { "dev.themercn": { cssUnit: "em" } },
      }
    }
    return {
      $type: "dimension",
      $value: { value, unit: unit === "rem" ? "rem" : "px" },
    }
  }
  const px = roundTo(parseLength(trimmed, "px", 0), 4)
  return { $type: "dimension", $value: { value: px, unit: "px" } }
}

function toDtcgDimensionValue(raw: string): DtcgDimensionValue {
  const trimmed = raw.trim()
  const match = /^(-?[\d.]+)(px|rem|em)?$/i.exec(trimmed)
  if (match) {
    const value = roundTo(Number.parseFloat(match[1]!), 4)
    const unit = (match[2] ?? "px").toLowerCase()
    return { value, unit: unit === "rem" || unit === "em" ? "rem" : "px" }
  }
  return { value: roundTo(parseLength(trimmed, "px", 0), 4), unit: "px" }
}

function toDtcgDurationValue(raw: string): DtcgDurationValue {
  const trimmed = raw.trim()
  const match = /^([\d.]+)(ms|s)$/i.exec(trimmed)
  if (match) {
    return {
      value: roundTo(Number.parseFloat(match[1]!), 4),
      unit: match[2]!.toLowerCase() === "s" ? "s" : "ms",
    }
  }
  return { value: 0, unit: "ms" }
}

function toDtcgCubicBezier(
  raw: string
): readonly [number, number, number, number] {
  const trimmed = raw.trim().toLowerCase()
  if (trimmed === "linear") return [0, 0, 1, 1]
  const match =
    /^cubic-bezier\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\)$/.exec(
      trimmed
    )
  if (match) {
    return [
      Number.parseFloat(match[1]!),
      Number.parseFloat(match[2]!),
      Number.parseFloat(match[3]!),
      Number.parseFloat(match[4]!),
    ]
  }
  return [0.2, 0, 0, 1]
}

function toDtcgFontFamily(raw: string): readonly string[] {
  return raw
    .split(",")
    .map((part) => part.trim().replace(/^['"]|['"]$/g, ""))
    .filter(Boolean)
}

function toDtcgFontWeight(raw: string): number {
  const parsed = Number.parseInt(raw.trim(), 10)
  if (Number.isFinite(parsed) && parsed >= 100 && parsed <= 900) return parsed
  return 400
}

function tokenizeShadowLayer(layer: string): string[] {
  const tokens: string[] = []
  let depth = 0
  let current = ""
  for (let i = 0; i < layer.length; i += 1) {
    const ch = layer[i]!
    if (ch === "(") {
      depth += 1
      current += ch
    } else if (ch === ")") {
      depth = Math.max(0, depth - 1)
      current += ch
    } else if (/\s/.test(ch) && depth === 0) {
      if (current) {
        tokens.push(current)
        current = ""
      }
    } else {
      current += ch
    }
  }
  if (current) tokens.push(current)
  return tokens
}

const LENGTH_TOKEN_RE = /^-?[\d.]+(?:px|rem|em)?$/i

function parseSingleShadowLayer(
  layer: string,
  varMap: ReadonlyMap<string, string>
): DtcgShadowLayer {
  const trimmed = layer.trim()
  if (!trimmed || trimmed === "none" || trimmed === "0 0 #0000") {
    return {
      color: ZERO_COLOR,
      offsetX: ZERO_DIM,
      offsetY: ZERO_DIM,
      blur: ZERO_DIM,
      spread: ZERO_DIM,
    }
  }
  const tokens = tokenizeShadowLayer(trimmed)
  let inset = false
  const lengths: string[] = []
  const colorParts: string[] = []
  for (const tok of tokens) {
    if (tok.toLowerCase() === "inset") {
      inset = true
    } else if (LENGTH_TOKEN_RE.test(tok) && colorParts.length === 0) {
      lengths.push(tok)
    } else {
      colorParts.push(tok)
    }
  }
  const colorStr = colorParts.join(" ").trim()
  const color = colorStr ? toDtcgColor(colorStr, varMap) : ZERO_COLOR
  const out: DtcgShadowLayer = {
    color,
    offsetX: toDtcgDimensionValue(lengths[0] ?? "0px"),
    offsetY: toDtcgDimensionValue(lengths[1] ?? "0px"),
    blur: toDtcgDimensionValue(lengths[2] ?? "0px"),
    spread: toDtcgDimensionValue(lengths[3] ?? "0px"),
    ...(inset ? { inset: true as const } : {}),
  }
  return out
}

function toDtcgShadowToken(
  raw: string,
  varMap: ReadonlyMap<string, string>
): Record<string, unknown> {
  const resolved = resolveCssVars(raw, varMap)
  const layerStrings = splitTopLevelCommas(resolved)
  const layers = layerStrings.map((layer) =>
    parseSingleShadowLayer(layer, varMap)
  )
  return {
    $type: "shadow",
    $value: layers.length === 1 ? layers[0]! : layers,
  }
}

function buildSemanticColorGroup(
  modeStyles: ThemeModeStyles,
  varMap: ReadonlyMap<string, string>,
  extraColorKeys: readonly string[]
): Record<string, unknown> {
  const colorToken = (key: string) => ({
    $type: "color",
    $value: toDtcgColor(
      varMap.get(`--${key}`) ?? modeStyles[key] ?? "oklch(0 0 0)",
      varMap
    ),
  })

  const group: Record<string, unknown> = {
    background: colorToken("background"),
    foreground: colorToken("foreground"),
    card: {
      $root: colorToken("card"),
      foreground: colorToken("card-foreground"),
    },
    popover: {
      $root: colorToken("popover"),
      foreground: colorToken("popover-foreground"),
    },
    primary: {
      $root: colorToken("primary"),
      foreground: colorToken("primary-foreground"),
    },
    secondary: {
      $root: colorToken("secondary"),
      foreground: colorToken("secondary-foreground"),
    },
    muted: {
      $root: colorToken("muted"),
      foreground: colorToken("muted-foreground"),
    },
    accent: {
      $root: colorToken("accent"),
      foreground: colorToken("accent-foreground"),
    },
    destructive: {
      $root: colorToken("destructive"),
      foreground: colorToken("destructive-foreground"),
    },
    border: colorToken("border"),
    input: colorToken("input"),
    ring: colorToken("ring"),
    chart: {
      "1": colorToken("chart-1"),
      "2": colorToken("chart-2"),
      "3": colorToken("chart-3"),
      "4": colorToken("chart-4"),
      "5": colorToken("chart-5"),
    },
    sidebar: {
      $root: colorToken("sidebar"),
      foreground: colorToken("sidebar-foreground"),
      primary: {
        $root: colorToken("sidebar-primary"),
        foreground: colorToken("sidebar-primary-foreground"),
      },
      accent: {
        $root: colorToken("sidebar-accent"),
        foreground: colorToken("sidebar-accent-foreground"),
      },
      border: colorToken("sidebar-border"),
      ring: colorToken("sidebar-ring"),
    },
  }

  for (const extra of extraColorKeys) {
    const val = modeStyles[extra]?.trim()
    if (val) {
      group[extra] = {
        $type: "color",
        $value: toDtcgColor(val, varMap),
      }
    }
  }

  return group
}

function buildSurfaceGroup(
  varMap: ReadonlyMap<string, string>
): Record<string, unknown> {
  return {
    tray: {
      $type: "color",
      $value: toDtcgColor(
        varMap.get("--surface-tray") ?? "var(--muted)",
        varMap
      ),
    },
    well: {
      $type: "color",
      $value: toDtcgColor(
        varMap.get("--surface-well") ?? "var(--muted)",
        varMap
      ),
    },
    floating: {
      $type: "color",
      $value: toDtcgColor(
        varMap.get("--surface-floating") ?? "var(--popover)",
        varMap
      ),
    },
    hairline: {
      $type: "color",
      $value: toDtcgColor(
        varMap.get("--surface-hairline") ?? "var(--border)",
        varMap
      ),
    },
    stateHover: {
      $type: "color",
      $value: toDtcgColor(
        varMap.get("--ui-state-hover") ??
          "color-mix(in oklab, var(--foreground) 8%, transparent)",
        varMap
      ),
    },
    stateActive: {
      $type: "color",
      $value: toDtcgColor(
        varMap.get("--ui-state-active") ??
          "color-mix(in oklab, var(--foreground) 10%, transparent)",
        varMap
      ),
    },
  }
}

function computeConcentricRadiusPx(
  themeState: ThemeEditorState,
  mode: ThemeMode
): Record<(typeof EXTENDED_RADIUS_TOKENS)[number], number> {
  const { axes, overrides, styles } = themeState
  const { physics } = deriveSurfaceProperties(themeState, mode)
  const basePx = computeOuterRadiusPx(styles[mode].radius, overrides)
  const innerPx = computeInnerRadiusPx({
    radius: styles[mode].radius,
    physics,
    overrides,
  })
  const controlPx =
    axes.controlShape === "pill"
      ? 9999
      : physics.radiusMode === "uniform"
        ? basePx
        : Math.min(12, Math.max(Math.min(2, basePx), innerPx))
  const textareaPx = Math.min(16, innerPx)
  const segmentPx = Math.max(Math.min(2, basePx), innerPx * 0.35)

  return {
    outer: roundTo(basePx, 2),
    inner: roundTo(innerPx, 2),
    control: roundTo(controlPx, 2),
    textarea: roundTo(textareaPx, 2),
    segment: roundTo(segmentPx, 2),
  }
}

function buildRadiusGroup(
  themeState: ThemeEditorState,
  mode: ThemeMode
): Record<string, unknown> {
  const basePx = parseLength(themeState.styles[mode].radius, "px", 10)
  const concentric = computeConcentricRadiusPx(themeState, mode)
  const group: Record<string, unknown> = {}
  for (const [step, factor] of RADIUS_SCALE) {
    const px = factor ? roundTo(basePx * Number.parseFloat(factor), 2) : basePx
    group[step] = { $type: "dimension", $value: { value: px, unit: "px" } }
  }
  for (const token of EXTENDED_RADIUS_TOKENS) {
    group[token] = {
      $type: "dimension",
      $value: { value: concentric[token], unit: "px" },
    }
  }
  return group
}

function buildShadowGroup(
  themeState: ThemeEditorState,
  mode: ThemeMode,
  varMap: ReadonlyMap<string, string>
): Record<string, unknown> {
  const shadowMap = getExportShadowMap(themeState, mode)
  const group: Record<string, unknown> = {}
  for (const key of SHADOW_SCALE_KEYS) {
    const shortKey = key === "shadow" ? "base" : key.slice("shadow-".length)
    group[shortKey] = toDtcgShadowToken(shadowMap[key], varMap)
  }
  group.surface = toDtcgShadowToken(
    varMap.get("--shadow-surface") ?? "0 0 #0000",
    varMap
  )
  group.floating = toDtcgShadowToken(
    varMap.get("--shadow-floating") ?? "0 0 #0000",
    varMap
  )
  group.insetSpecular = toDtcgShadowToken(
    varMap.get("--inset-shadow-specular") ?? "0 0 #0000",
    varMap
  )
  group.insetWell = toDtcgShadowToken(
    varMap.get("--inset-shadow-well") ?? "0 0 #0000",
    varMap
  )
  return group
}

function buildFoundationTokens(
  themeState: ThemeEditorState,
  mode: ThemeMode
): Record<string, unknown> {
  const modeStyles = themeState.styles[mode]
  const derived = deriveSurfaceProperties(themeState, mode)
  const props = derived.properties
  const headingFont = modeStyles["font-heading"] ?? modeStyles["font-serif"]

  return {
    font: {
      sans: {
        $type: "fontFamily",
        $value: toDtcgFontFamily(modeStyles["font-sans"]),
      },
      heading: {
        $type: "fontFamily",
        $value: toDtcgFontFamily(headingFont),
      },
      serif: {
        $type: "fontFamily",
        $value: toDtcgFontFamily(modeStyles["font-serif"]),
      },
      mono: {
        $type: "fontFamily",
        $value: toDtcgFontFamily(modeStyles["font-mono"]),
      },
      headingWeight: {
        $type: "fontWeight",
        $value: toDtcgFontWeight(props["--font-weight-heading"] ?? "600"),
      },
    },
    dimension: {
      radius: toDtcgDimensionToken(modeStyles.radius),
      spacing: toDtcgDimensionToken(
        modeStyles.spacing ??
          defaultThemeState.styles[mode].spacing ??
          "0.25rem"
      ),
      letterSpacing: toDtcgDimensionToken(
        modeStyles["letter-spacing"] ??
          defaultThemeState.styles[mode]["letter-spacing"] ??
          "0em"
      ),
      framePad: toDtcgDimensionToken(props["--frame-pad"] ?? "6px"),
      segmentGap: toDtcgDimensionToken(props["--segment-gap"] ?? "3px"),
      borderWidth: toDtcgDimensionToken(props["--border-width"] ?? "1px"),
      hairlineWidth: toDtcgDimensionToken(props["--hairline-width"] ?? "1px"),
      focusRingWidth: toDtcgDimensionToken(
        props["--focus-ring-width"] ?? "2px"
      ),
      focusRingOffset: toDtcgDimensionToken(
        props["--focus-ring-offset"] ?? "2px"
      ),
      materialBlur: toDtcgDimensionToken(props["--material-blur"] ?? "0px"),
      iconStrokeWidth: {
        $type: "number",
        $value: Number.parseFloat(props["--icon-stroke-width"] ?? "1.75"),
      },
    },
    motion: {
      duration: {
        fast: {
          $type: "duration",
          $value: toDtcgDurationValue(props["--duration-fast"] ?? "80ms"),
        },
        base: {
          $type: "duration",
          $value: toDtcgDurationValue(props["--duration-base"] ?? "120ms"),
        },
        slow: {
          $type: "duration",
          $value: toDtcgDurationValue(props["--duration-slow"] ?? "200ms"),
        },
      },
      easing: {
        default: {
          $type: "cubicBezier",
          $value: toDtcgCubicBezier(
            props["--default-transition-timing-function"] ??
              "cubic-bezier(0.2, 0, 0, 1)"
          ),
        },
      },
    },
  }
}

function buildSemanticTokens(
  themeState: ThemeEditorState,
  mode: ThemeMode,
  extraColorKeys: readonly string[]
): Record<string, unknown> {
  const varMap = buildVarMap(themeState, mode)
  const { physics } = deriveSurfaceProperties(themeState, mode)
  const borderStyle = physics.borderStyle === "dashed" ? "dashed" : "solid"

  return {
    color: buildSemanticColorGroup(
      themeState.styles[mode],
      varMap,
      extraColorKeys
    ),
    surface: buildSurfaceGroup(varMap),
    radius: buildRadiusGroup(themeState, mode),
    shadow: buildShadowGroup(themeState, mode, varMap),
    border: {
      default: {
        $type: "border",
        $value: {
          color: "{color.border}",
          width: "{dimension.borderWidth}",
          style: borderStyle,
        },
        ...(physics.borderStyle === "hairline-ring"
          ? {
              $extensions: {
                "dev.themercn": { borderStyle: "hairline-ring" },
              },
            }
          : {}),
      },
    },
    transition: {
      default: {
        $type: "transition",
        $value: {
          duration: "{motion.duration.base}",
          delay: { value: 0, unit: "ms" },
          timingFunction: "{motion.easing.default}",
        },
      },
    },
  }
}

function buildComponentTokens(
  themeState: ThemeEditorState,
  mode: ThemeMode
): Record<string, unknown> | null {
  const varMap = buildVarMap(themeState, mode)
  const derived = deriveSurfaceProperties(themeState, mode)
  const components: Record<string, Record<string, unknown>> = {}

  for (const [familyId, familyValues] of Object.entries(
    themeState.familyOverrides
  ) as [ComponentFamilyId, Record<string, unknown> | undefined][]) {
    if (!familyValues) continue
    const schema = FAMILY_OVERRIDE_SCHEMA[familyId] as Record<
      string,
      FamilyOverrideDescriptor | undefined
    >
    const familyTokens: Record<string, unknown> = {}
    for (const [propKey, rawVal] of Object.entries(familyValues)) {
      if (rawVal === undefined) continue
      const descriptor = schema[propKey]
      if (!descriptor || descriptor.kind !== "var") continue
      const val = derived.properties[descriptor.cssVar]
      if (!val) continue
      switch (descriptor.valueType) {
        case "shadow":
          familyTokens[propKey] = toDtcgShadowToken(val, varMap)
          break
        case "fontWeight":
          familyTokens[propKey] = {
            $type: "fontWeight",
            $value: toDtcgFontWeight(val),
          }
          break
        case "dimension":
          familyTokens[propKey] = toDtcgDimensionToken(val)
          break
        case "color":
          familyTokens[propKey] = {
            $type: "color",
            $value: toDtcgColor(val, varMap),
          }
          break
        default: {
          const _exhaustive: never = descriptor.valueType
          return _exhaustive
        }
      }
    }
    if (Object.keys(familyTokens).length > 0) {
      components[familyId] = familyTokens
    }
  }

  return Object.keys(components).length > 0 ? components : null
}

function diffDarkComponentTokens(
  light: Record<string, unknown> | null,
  dark: Record<string, unknown> | null
): Record<string, Record<string, unknown>> | null {
  if (!dark) return null
  const diff: Record<string, Record<string, unknown>> = {}
  for (const [familyId, darkFamily] of Object.entries(dark)) {
    const darkGroup = darkFamily as Record<string, unknown>
    const lightGroup = (light?.[familyId] ?? {}) as Record<string, unknown>
    const familyDiff: Record<string, unknown> = {}
    for (const [propKey, darkToken] of Object.entries(darkGroup)) {
      if (JSON.stringify(darkToken) !== JSON.stringify(lightGroup[propKey])) {
        familyDiff[propKey] = darkToken
      }
    }
    if (Object.keys(familyDiff).length > 0) {
      diff[familyId] = familyDiff
    }
  }
  return Object.keys(diff).length > 0 ? diff : null
}

function buildFigmaMetadata(themeState: ThemeEditorState): {
  readonly collections: readonly DtcgFigmaCollection[]
} {
  const activeFinish = themeState.axes.finish
  return {
    collections: [
      {
        name: "_Primitives",
        source: "#/sets/foundation",
        modes: ["Default"],
        scopes: [],
      },
      {
        name: "Color Mode",
        source: "#/modifiers/colorMode",
        modes: ["Light", "Dark"],
        scopes: ["ALL_FILLS", "STROKE_COLOR", "TEXT_FILL"],
      },
      {
        name: "Contrast",
        source: "#/modifiers/contrast",
        modes: ["Soft", "Standard", "High"],
        scopes: ["TEXT_FILL", "STROKE_COLOR"],
      },
      {
        name: "Density",
        source: "#/modifiers/density",
        modes: ["Compact", "Standard", "Comfortable"],
        scopes: ["GAP", "WIDTH_HEIGHT"],
      },
      {
        name: "Shape & Surface",
        source: "#/modifiers/finish",
        modes: [activeFinish.charAt(0).toUpperCase() + activeFinish.slice(1)],
        scopes: ["CORNER_RADIUS", "STROKE_FLOAT", "EFFECT_FLOAT"],
      },
    ],
  }
}

function buildNeutralTintColorBucket(
  styles: ThemeModeStyles,
  varMap: ReadonlyMap<string, string>
): DtcgTokenTree {
  return {
    background: {
      $type: "color",
      $value: toDtcgColor(styles.background, varMap),
    },
    card: {
      $type: "color",
      $value: toDtcgColor(styles.card, varMap),
    },
    muted: {
      $type: "color",
      $value: toDtcgColor(styles.muted, varMap),
    },
    border: {
      $type: "color",
      $value: toDtcgColor(styles.border, varMap),
    },
  }
}

function buildContrastColorBucket(
  styles: ThemeModeStyles,
  varMap: ReadonlyMap<string, string>
): DtcgTokenTree {
  return {
    foreground: {
      $type: "color",
      $value: toDtcgColor(styles.foreground, varMap),
    },
    mutedForeground: {
      $type: "color",
      $value: toDtcgColor(styles["muted-foreground"], varMap),
    },
    border: {
      $type: "color",
      $value: toDtcgColor(styles.border, varMap),
    },
  }
}

function buildFinishShadowBucket(
  themeState: ThemeEditorState,
  mode: ThemeMode
): DtcgTokenTree {
  const derived = deriveSurfaceProperties(themeState, mode)
  const varMap = buildVarMap(themeState, mode)
  return {
    surface: toDtcgShadowToken(
      derived.properties["--shadow-surface"] ?? "0 0 #0000",
      varMap
    ),
    insetSpecular: toDtcgShadowToken(
      derived.properties["--inset-shadow-specular"] ?? "0 0 #0000",
      varMap
    ),
  }
}

function buildResolverModeBucket(
  themeState: ThemeEditorState,
  mode: ThemeMode
): DtcgTokenTree {
  const styles = themeState.styles[mode]
  const varMap = buildVarMap(themeState, mode)
  return {
    color: {
      ...buildNeutralTintColorBucket(styles, varMap),
      ...buildContrastColorBucket(styles, varMap),
    },
    shadow: buildFinishShadowBucket(themeState, mode),
  }
}

function withModeBucketAliases(
  semantic: Record<string, unknown>,
  mode: ThemeMode
): Record<string, unknown> {
  const color = semantic.color as Record<string, Record<string, unknown>>
  const shadow = semantic.shadow as Record<string, unknown>
  return {
    ...semantic,
    color: {
      ...color,
      background: {
        $type: "color",
        $value: `{mode.${mode}.color.background}`,
      },
      foreground: {
        $type: "color",
        $value: `{mode.${mode}.color.foreground}`,
      },
      card: {
        ...color.card,
        $root: {
          $type: "color",
          $value: `{mode.${mode}.color.card}`,
        },
      },
      muted: {
        ...color.muted,
        $root: {
          $type: "color",
          $value: `{mode.${mode}.color.muted}`,
        },
        foreground: {
          $type: "color",
          $value: `{mode.${mode}.color.mutedForeground}`,
        },
      },
      border: {
        $type: "color",
        $value: `{mode.${mode}.color.border}`,
      },
    },
    shadow: {
      ...shadow,
      surface: {
        $type: "shadow",
        $value: `{mode.${mode}.shadow.surface}`,
      },
      insetSpecular: {
        $type: "shadow",
        $value: `{mode.${mode}.shadow.insetSpecular}`,
      },
    },
  }
}

function buildModifiers(
  themeState: ThemeEditorState,
  extraColorKeys: readonly string[]
): DtcgResolverDocument["modifiers"] {
  // 1. colorMode: light aliases in sets.semantic, dark aliases + dark-only roles & dark component overrides in dark context
  const darkVarMap = buildVarMap(themeState, "dark")
  const componentsLight = buildComponentTokens(themeState, "light")
  const componentsDark = buildComponentTokens(themeState, "dark")
  const darkComponentDelta = diffDarkComponentTokens(
    componentsLight,
    componentsDark
  )
  const darkDelta: DtcgTokenTree = {
    ...withModeBucketAliases(
      {
        color: buildSemanticColorGroup(
          themeState.styles.dark,
          darkVarMap,
          extraColorKeys
        ),
        surface: buildSurfaceGroup(darkVarMap),
        shadow: buildShadowGroup(themeState, "dark", darkVarMap),
      },
      "dark"
    ),
    ...(darkComponentDelta ? { component: darkComponentDelta } : {}),
  }

  // 2. neutralTint: orthogonal contexts updating both light & dark mode buckets
  const neutralTintContexts: Record<string, readonly DtcgTokenTree[]> = {}
  for (const tint of NEUTRAL_TINTS) {
    if (tint === themeState.axes.neutralTint) {
      neutralTintContexts[tint] = []
      continue
    }
    const transformed = applyColorTransforms(themeState.styles, {
      neutralTint: tint,
      baseNeutralTint: themeState.axes.neutralTint,
      accentChroma: themeState.overrides.accentChroma ?? "balanced",
      baseAccentChroma: themeState.overrides.accentChroma ?? "balanced",
      contrastLevel: themeState.axes.contrastLevel,
      baseContrastLevel: themeState.axes.contrastLevel,
      hslAdjustments: defaultHSLAdjustments,
      extraColorKeys,
    })
    const altState: ThemeEditorState = {
      ...themeState,
      styles: transformed,
      axes: { ...themeState.axes, neutralTint: tint },
    }
    const lightMap = buildVarMap(altState, "light")
    const darkMap = buildVarMap(altState, "dark")
    neutralTintContexts[tint] = [
      {
        mode: {
          light: {
            color: buildNeutralTintColorBucket(transformed.light, lightMap),
          },
          dark: {
            color: buildNeutralTintColorBucket(transformed.dark, darkMap),
          },
        },
      },
    ]
  }

  // 3. finish: orthogonal contexts updating mode-independent dimensions + light & dark shadow buckets
  const finishContexts: Record<string, readonly DtcgTokenTree[]> = {}
  for (const finish of FINISHES) {
    if (finish === themeState.axes.finish) {
      finishContexts[finish] = []
      continue
    }
    const altState: ThemeEditorState = {
      ...themeState,
      axes: { ...themeState.axes, finish },
      overrides: {},
    }
    const derived = deriveSurfaceProperties(altState, "light")
    finishContexts[finish] = [
      {
        dimension: {
          borderWidth: toDtcgDimensionToken(
            derived.properties["--border-width"] ?? "1px"
          ),
          hairlineWidth: toDtcgDimensionToken(
            derived.properties["--hairline-width"] ?? "1px"
          ),
          framePad: toDtcgDimensionToken(
            derived.properties["--frame-pad"] ?? "6px"
          ),
          materialBlur: toDtcgDimensionToken(
            derived.properties["--material-blur"] ?? "0px"
          ),
        },
        mode: {
          light: {
            shadow: buildFinishShadowBucket(altState, "light"),
          },
          dark: {
            shadow: buildFinishShadowBucket(altState, "dark"),
          },
        },
      },
    ]
  }

  // 4. density: orthogonal contexts for compact | standard | comfortable
  const densityContexts: Record<string, readonly DtcgTokenTree[]> = {}
  for (const density of DENSITIES) {
    if (density === themeState.axes.density) {
      densityContexts[density] = []
      continue
    }
    const altState: ThemeEditorState = {
      ...themeState,
      axes: { ...themeState.axes, density },
    }
    const derived = deriveSurfaceProperties(altState, "light")
    densityContexts[density] = [
      {
        dimension: {
          framePad: toDtcgDimensionToken(
            derived.properties["--frame-pad"] ?? "6px"
          ),
        },
      },
    ]
  }

  // 5. contrast: orthogonal contexts updating light & dark color buckets + focus dimensions (STRICTLY LAST)
  const contrastContexts: Record<string, readonly DtcgTokenTree[]> = {}
  for (const contrastLevel of CONTRAST_LEVELS) {
    if (contrastLevel === themeState.axes.contrastLevel) {
      contrastContexts[contrastLevel] = []
      continue
    }
    const transformed = applyColorTransforms(themeState.styles, {
      neutralTint: themeState.axes.neutralTint,
      baseNeutralTint: themeState.axes.neutralTint,
      accentChroma: themeState.overrides.accentChroma ?? "balanced",
      baseAccentChroma: themeState.overrides.accentChroma ?? "balanced",
      contrastLevel,
      baseContrastLevel: themeState.axes.contrastLevel,
      hslAdjustments: defaultHSLAdjustments,
      extraColorKeys,
    })
    const altState: ThemeEditorState = {
      ...themeState,
      styles: transformed,
      axes: { ...themeState.axes, contrastLevel },
    }
    const derived = deriveSurfaceProperties(altState, "light")
    const lightMap = buildVarMap(altState, "light")
    const darkMap = buildVarMap(altState, "dark")
    contrastContexts[contrastLevel] = [
      {
        mode: {
          light: {
            color: buildContrastColorBucket(transformed.light, lightMap),
          },
          dark: {
            color: buildContrastColorBucket(transformed.dark, darkMap),
          },
        },
        dimension: {
          focusRingWidth: toDtcgDimensionToken(
            derived.properties["--focus-ring-width"] ?? "2px"
          ),
          focusRingOffset: toDtcgDimensionToken(
            derived.properties["--focus-ring-offset"] ?? "2px"
          ),
        },
      },
    ]
  }

  return {
    colorMode: {
      description:
        "Light and dark Color modes (Figma Collection: 2 modes <= 4)",
      default: themeState.currentMode,
      contexts: {
        light: [],
        dark: [darkDelta],
      },
    },
    neutralTint: {
      description: "Neutral ramp chromatic cast",
      default: themeState.axes.neutralTint,
      contexts: neutralTintContexts,
    },
    finish: {
      description: "Coupled CMF surface physics profile",
      default: themeState.axes.finish,
      contexts: finishContexts,
    },
    density: {
      description:
        "Spacing and control density (Figma Collection: 3 modes <= 4)",
      default: themeState.axes.density,
      contexts: densityContexts,
    },
    contrast: {
      description:
        "WCAG/APCA target contrast tier — strictly last in resolutionOrder (Figma Collection: 3 modes <= 4)",
      default: themeState.axes.contrastLevel,
      contexts: contrastContexts,
    },
  }
}

/**
 * Generates W3C DTCG 2025.10 `tokens.json` and `themer.resolver.json` exports
 * for the given `ThemeEditorState`.
 */
export function generateDtcgExport(
  themeState: ThemeEditorState,
  options: GenerateDtcgExportOptions = {}
): GeneratedDtcgExport {
  const { extraColorKeys = [], isCustomized = false } = options
  const activeExtras = exportedExtraKeys(themeState.styles, extraColorKeys)
  const shareCode = encodeShareCode(themeState)
  const slug = toThemeSlug(themeState, isCustomized)
  const figma = buildFigmaMetadata(themeState)

  const activeMode = themeState.currentMode
  const foundationActive = buildFoundationTokens(themeState, activeMode)
  const semanticActive = buildSemanticTokens(
    themeState,
    activeMode,
    activeExtras
  )
  const componentsActive = buildComponentTokens(themeState, activeMode)

  const tokens: DtcgTokenTree = {
    $description: `W3C DTCG 2025.10 tokens exported from themerCN (share code: ${shareCode.compact})`,
    $extensions: {
      "dev.themercn": {
        shareCode: shareCode.full ?? shareCode.compact,
        mode: activeMode,
        figma,
      },
    },
    ...foundationActive,
    ...semanticActive,
    ...(componentsActive ? { component: componentsActive } : {}),
  }

  // Resolver sets hold light & dark mode buckets and alias semantic tokens to light by default;
  // colorMode=dark re-aliases to the dark bucket while neutralTint/finish/contrast update both buckets.
  const foundationBase = buildFoundationTokens(themeState, "light")
  const semanticBase = buildSemanticTokens(themeState, "light", activeExtras)
  const semanticResolverBase: DtcgTokenTree = {
    mode: {
      light: buildResolverModeBucket(themeState, "light"),
      dark: buildResolverModeBucket(themeState, "dark"),
    },
    ...withModeBucketAliases(semanticBase, "light"),
  }
  const componentsBase = buildComponentTokens(themeState, "light")
  const componentsDarkCheck = buildComponentTokens(themeState, "dark")
  const hasAnyComponents =
    componentsBase !== null || componentsDarkCheck !== null

  const sets: DtcgResolverDocument["sets"] = {
    foundation: {
      description:
        "Base primitives: font families, heading weight, dimensions, and motion timings",
      sources: [foundationBase],
    },
    semantic: {
      description:
        "32 shadcn semantic color roles, extended surfaces, concentric radii, mode buckets, and composite shadows, borders, and transitions",
      sources: [semanticResolverBase],
    },
    ...(componentsBase
      ? {
          components: {
            description:
              "Scoped Component Family overrides (light/shared baseline; dark-mode and dark-only overrides live in modifiers.colorMode.contexts.dark)",
            sources: [{ component: componentsBase }],
          },
        }
      : {}),
  }

  const resolutionOrder: { readonly $ref: string }[] = [
    { $ref: "#/sets/foundation" },
    { $ref: "#/sets/semantic" },
    ...(componentsBase ? [{ $ref: "#/sets/components" }] : []),
    { $ref: "#/modifiers/colorMode" },
    { $ref: "#/modifiers/neutralTint" },
    { $ref: "#/modifiers/finish" },
    { $ref: "#/modifiers/density" },
    // Normative invariant: contrast MUST always be strictly last!
    { $ref: "#/modifiers/contrast" },
  ]
  void hasAnyComponents

  const resolver: DtcgResolverDocument = {
    $schema: "https://www.designtokens.org/schemas/2025.10/resolver.json",
    version: "2025.10",
    name: slug,
    description: `W3C DTCG 2025.10 Resolver exported from themerCN (share code: ${shareCode.compact})`,
    $extensions: {
      "dev.themercn": {
        shareCode: shareCode.full ?? shareCode.compact,
        figma,
      },
    },
    sets,
    modifiers: buildModifiers(themeState, activeExtras),
    resolutionOrder,
  }

  return {
    tokens,
    resolver,
    tokensJson: JSON.stringify(tokens, null, 2),
    resolverJson: JSON.stringify(resolver, null, 2),
  }
}
