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
//   collection) metadata in `sets.foundation.$extensions["dev.themercn"].figma`.
//
// Contract: pure (no DOM, no storage, no network); zero raw `color-mix()`
// strings in `$value`; all `$type: "dimension"` units strictly `"px" | "rem"`.
//
// See: packages/themer/ARCHITECTURE.md ("Export and import").

import * as culori from "culori"
import { defaultHSLAdjustments } from "../config/defaults"
import { isRecord } from "../config/settings"
import { TYPOGRAPHY_PAIRING_FONTS } from "../config/typography-pairings"
import type {
  ComponentFamilyId,
  ComponentOverrideId,
  ComponentOverrideTokenDescriptor,
  ThemeColorTokens,
  ThemeDomain,
  ThemeMode,
  ThemeState,
  TypeScale,
} from "../types"
import {
  CONTRAST_LEVELS,
  CONTROL_SHAPES,
  DENSITIES,
  FINISHES,
  MOTIONS,
  NEUTRAL_TINTS,
  TYPE_SCALES,
  TYPOGRAPHY_PAIRINGS,
  formatFramingAttr,
} from "../types/design-axes"
import {
  COMPONENT_OVERRIDE_REGISTRY,
  FAMILY_OVERRIDE_SCHEMA,
  type FamilyOverrideDescriptor,
} from "../types/slot-registry"
import { FONT_SLOT_KEYS } from "../types/theme"
import { applyColorTransforms } from "./color-transforms"
import {
  computeControlRadiusPx,
  computeInnerRadiusPx,
  computeOuterRadiusPx,
  deriveSurfaceProperties,
  resolveEffectivePhysics,
} from "./derive-surface"
import { resolveModeFonts } from "./font-names"
import { isIdentityHslAdjustment } from "./hsl-adjust"
import { parseLength } from "./length"
import { toThemeSlug } from "./registry-item-generator"
import { SHADOW_SCALE_KEYS } from "./shadows"
import { encodeShareCode, type ShareCodeFidelity } from "./share-code"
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
  readonly $extensions?: {
    readonly "dev.themercn"?: DtcgThemercnExtension
  }
}

/** W3C DTCG 2025.10 Resolver modifier definition (orthogonal contexts). */
export interface DtcgResolverModifier {
  readonly description: string
  readonly default: string
  readonly contexts: Readonly<Record<string, readonly DtcgTokenTree[]>>
}

/** Contract B (`$extensions["dev.themercn"]`) v2 lossless reconstruction metadata. */
export interface DtcgThemercnExtension {
  readonly schemaVersion: 2
  readonly shareCode: string
  readonly shareCodeCompact: string
  readonly shareCodeFidelity: ShareCodeFidelity
  readonly mode?: ThemeMode
  readonly presetId: string | null
  readonly paletteId: string | null
  readonly appliedMix?: Partial<Record<ThemeDomain, string>>
  readonly axes: Readonly<Record<string, string | number>>
  readonly discreteOverrides?: Readonly<Record<string, Record<string, string>>>
  readonly modeOverrides?: Readonly<Record<string, unknown>>
  readonly figma: {
    readonly collections: readonly DtcgFigmaCollection[]
  }
}

/** W3C DTCG 2025.10 Resolver document (`themer.resolver.json`). */
export interface DtcgResolverDocument {
  readonly $schema: "https://www.designtokens.org/schemas/2025.10/resolver.json"
  readonly version: "2025.10"
  readonly name: string
  readonly description: string
  readonly sets: {
    readonly foundation: DtcgResolverSet
    readonly semantic: DtcgResolverSet
    readonly families?: DtcgResolverSet
    readonly components?: DtcgResolverSet
  }
  readonly modifiers: {
    readonly colorMode: DtcgResolverModifier
    readonly neutralTint: DtcgResolverModifier
    readonly typographyPairing: DtcgResolverModifier
    readonly typeScale: DtcgResolverModifier
    readonly controlShape: DtcgResolverModifier
    readonly finish: DtcgResolverModifier
    readonly density: DtcgResolverModifier
    readonly motion: DtcgResolverModifier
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
  themeState: ThemeState,
  mode: ThemeMode
): Map<string, string> {
  const map = new Map<string, string>()
  for (const [key, val] of Object.entries(themeState.color[mode])) {
    if (typeof val === "string" && val.trim()) {
      map.set(`--${key}`, val.trim())
    }
  }
  const modeFonts = resolveModeFonts(themeState.typography, mode)
  map.set("--font-sans", modeFonts.sans)
  map.set("--font-heading", modeFonts.heading)
  map.set("--font-serif", modeFonts.serif)
  map.set("--font-mono", modeFonts.mono)
  map.set("--radius", themeState.framing.radius)
  map.set("--spacing", themeState.framing.spacing)
  map.set("--letter-spacing", themeState.typography.letterSpacing)
  const derived = deriveSurfaceProperties(themeState, mode)
  for (const [prop, val] of Object.entries(derived.properties)) {
    map.set(prop, val)
  }
  return map
}

const MAX_VAR_DEPTH = 6
const MAX_VAR_STEPS = 256
const MAX_VAR_OUTPUT_CHARS = 2048

function resolveCssVars(
  expr: string,
  varMap: ReadonlyMap<string, string>,
  depth = 0,
  visiting: ReadonlySet<string> = new Set(),
  budget: { steps: number } = { steps: 0 }
): string {
  if (expr.length > MAX_VAR_OUTPUT_CHARS) {
    return expr.slice(0, MAX_VAR_OUTPUT_CHARS).trim()
  }
  if (
    depth > MAX_VAR_DEPTH ||
    budget.steps >= MAX_VAR_STEPS ||
    !expr.includes("var(")
  ) {
    return expr.trim()
  }
  let result = ""
  let i = 0
  while (i < expr.length) {
    if (result.length >= MAX_VAR_OUTPUT_CHARS) {
      return result.slice(0, MAX_VAR_OUTPUT_CHARS).trim()
    }
    const start = expr.indexOf("var(", i)
    if (start === -1) {
      result += expr.slice(i)
      break
    }
    result += expr.slice(i, start)
    if (budget.steps >= MAX_VAR_STEPS) {
      result += expr.slice(start)
      break
    }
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
    if (paren > 0) {
      result += expr.slice(start)
      break
    }
    budget.steps += 1
    const varName = (
      comma === -1 ? expr.slice(start + 4, j - 1) : expr.slice(start + 4, comma)
    ).trim()
    const fallback = comma === -1 ? "" : expr.slice(comma + 1, j - 1).trim()
    const resolved = varMap.get(varName)
    if (resolved !== undefined && !visiting.has(varName)) {
      const nextVisiting = new Set(visiting)
      nextVisiting.add(varName)
      result += resolveCssVars(
        resolved,
        varMap,
        depth + 1,
        nextVisiting,
        budget
      )
    } else if (fallback) {
      result += resolveCssVars(fallback, varMap, depth + 1, visiting, budget)
    } else {
      result += expr.slice(start, j)
    }
    i = j
  }
  return result.length > MAX_VAR_OUTPUT_CHARS
    ? result.slice(0, MAX_VAR_OUTPUT_CHARS).trim()
    : result.trim()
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
    } else if (lengths.length < 4 && LENGTH_TOKEN_RE.test(tok)) {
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
  modeStyles: ThemeColorTokens,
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
    if (!Object.hasOwn(modeStyles, extra)) continue
    const raw = modeStyles[extra]
    if (typeof raw !== "string") continue
    const val = raw.trim()
    if (!val) continue
    const token = {
      $type: "color",
      $value: toDtcgColor(val, varMap),
    }
    if (Object.hasOwn(group, extra)) {
      const existing = group[extra]
      if (isRecord(existing) && !("$value" in existing)) {
        group[extra] = {
          $root: token,
          ...existing,
        }
      }
      continue
    }
    group[extra] = token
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
  themeState: ThemeState,
  mode: ThemeMode
): Record<(typeof EXTENDED_RADIUS_TOKENS)[number], number> {
  const { framing } = themeState
  const { physics } = deriveSurfaceProperties(themeState, mode)
  const basePx = computeOuterRadiusPx(framing.radius, framing)
  const innerPx = computeInnerRadiusPx({
    radius: framing.radius,
    physics,
    framing,
  })
  const controlPx = computeControlRadiusPx({
    controlShape: framing.controlShape,
    radiusMode: physics.radiusMode,
    outerPx: basePx,
    innerPx,
  })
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
  themeState: ThemeState,
  mode: ThemeMode
): Record<string, unknown> {
  const basePx = parseLength(themeState.framing.radius, "px", 10)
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
      ...(token === "inner"
        ? {
            $description:
              "Static concentric inner radius snapshot computed at export time from outer radius, frame padding, and border width.",
          }
        : {}),
    }
  }
  return group
}

function buildShadowGroup(
  themeState: ThemeState,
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

const TYPE_SCALE_HEADING_REM: Readonly<Record<TypeScale, number>> = {
  compact: 0.9375,
  standard: 1,
  expressive: 1.125,
}

function buildFoundationTokens(
  themeState: ThemeState,
  mode: ThemeMode
): Record<string, unknown> {
  const modeFonts = resolveModeFonts(themeState.typography, mode)
  const derived = deriveSurfaceProperties(themeState, mode)
  const props = derived.properties
  const borderWidthPx = Math.max(
    0,
    parseLength(props["--border-width"] ?? "1px", "px", 1)
  )
  const segmentGapPx =
    themeState.framing.segmentedGapPx !== undefined
      ? themeState.framing.segmentedGapPx
      : Math.max(3, roundTo(borderWidthPx * 2 + 1, 4))

  return {
    font: {
      sans: {
        $type: "fontFamily",
        $value: toDtcgFontFamily(modeFonts.sans),
      },
      heading: {
        $type: "fontFamily",
        $value: toDtcgFontFamily(modeFonts.heading),
      },
      serif: {
        $type: "fontFamily",
        $value: toDtcgFontFamily(modeFonts.serif),
      },
      mono: {
        $type: "fontFamily",
        $value: toDtcgFontFamily(modeFonts.mono),
      },
      headingWeight: {
        $type: "fontWeight",
        $value: toDtcgFontWeight(props["--font-weight-heading"] ?? "600"),
      },
      headingSize: {
        $type: "dimension",
        $value: {
          value: TYPE_SCALE_HEADING_REM[derived.physics.typeScale],
          unit: "rem",
        },
      },
    },
    dimension: {
      radius: toDtcgDimensionToken(themeState.framing.radius),
      spacing: toDtcgDimensionToken(themeState.framing.spacing),
      letterSpacing: toDtcgDimensionToken(themeState.typography.letterSpacing),
      framePad: toDtcgDimensionToken(props["--frame-pad"] ?? "6px"),
      segmentGap: {
        $type: "dimension",
        $value: { value: roundTo(segmentGapPx, 4), unit: "px" },
      },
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
  themeState: ThemeState,
  mode: ThemeMode,
  extraColorKeys: readonly string[]
): Record<string, unknown> {
  const varMap = buildVarMap(themeState, mode)
  const { physics } = deriveSurfaceProperties(themeState, mode)
  const borderStyle = physics.borderStyle === "dashed" ? "dashed" : "solid"

  return {
    color: buildSemanticColorGroup(
      themeState.color[mode],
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

function formatOverrideToken(
  valueType: "color" | "dimension" | "shadow" | "fontWeight",
  val: string,
  varMap: ReadonlyMap<string, string>
): Record<string, unknown> {
  switch (valueType) {
    case "shadow":
      return toDtcgShadowToken(val, varMap)
    case "fontWeight":
      return { $type: "fontWeight", $value: toDtcgFontWeight(val) }
    case "dimension":
      return toDtcgDimensionToken(val)
    case "color":
      return { $type: "color", $value: toDtcgColor(val, varMap) }
    default: {
      const _exhaustive: never = valueType
      return _exhaustive
    }
  }
}

function fallbackAliasForOverride(
  scopeId: string,
  propKey: string,
  valueType: "color" | "dimension" | "shadow" | "fontWeight"
): Record<string, unknown> {
  switch (valueType) {
    case "color": {
      if (propKey === "bg") {
        if (
          scopeId === "cards" ||
          scopeId === "card" ||
          scopeId === "section"
        ) {
          return { $type: "color", $value: "{color.card}" }
        }
        if (
          scopeId === "overlays" ||
          scopeId === "popover" ||
          scopeId === "dialog" ||
          scopeId === "sheet"
        ) {
          return { $type: "color", $value: "{color.popover}" }
        }
        return { $type: "color", $value: "{color.background}" }
      }
      if (propKey === "fg") {
        return { $type: "color", $value: "{color.foreground}" }
      }
      return { $type: "color", $value: "{color.border}" }
    }
    case "dimension":
      if (propKey === "borderWidth") {
        return { $type: "dimension", $value: "{dimension.borderWidth}" }
      }
      if (propKey === "pad" || propKey === "padX" || propKey === "padY") {
        return { $type: "dimension", $value: "{dimension.framePad}" }
      }
      if (propKey === "blur") {
        return { $type: "dimension", $value: "{dimension.materialBlur}" }
      }
      return { $type: "dimension", $value: "{dimension.radius}" }
    case "shadow":
      return { $type: "shadow", $value: "{shadow.surface}" }
    case "fontWeight":
      return { $type: "fontWeight", $value: "{font.headingWeight}" }
    default: {
      const _exhaustive: never = valueType
      return _exhaustive
    }
  }
}

function buildFamilyTokensForMode(
  themeState: ThemeState,
  mode: ThemeMode
): Record<string, Record<string, unknown>> | null {
  const varMap = buildVarMap(themeState, mode)
  const derived = deriveSurfaceProperties(themeState, mode)
  const families: Record<string, Record<string, unknown>> = {}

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
      familyTokens[propKey] = formatOverrideToken(
        descriptor.valueType,
        val,
        varMap
      )
    }
    if (Object.keys(familyTokens).length > 0) {
      families[familyId] = familyTokens
    }
  }

  return Object.keys(families).length > 0 ? families : null
}

function buildPreFlattenedComponentTokensForMode(
  themeState: ThemeState,
  mode: ThemeMode,
  families: Record<string, Record<string, unknown>> | null
): Record<string, Record<string, unknown>> | null {
  const varMap = buildVarMap(themeState, mode)
  const derived = deriveSurfaceProperties(themeState, mode)
  const components: Record<string, Record<string, unknown>> = {}

  for (const [compId, compValues] of Object.entries(
    themeState.componentOverrides
  ) as [ComponentOverrideId, Record<string, unknown> | undefined][]) {
    if (!compValues) continue
    const spec = COMPONENT_OVERRIDE_REGISTRY[compId]
    if (!spec) continue
    const tokens = spec.tokens as Record<
      string,
      ComponentOverrideTokenDescriptor | undefined
    >
    const ownTokens: Record<string, unknown> = {}
    for (const [propKey, rawVal] of Object.entries(compValues)) {
      if (rawVal === undefined) continue
      const descriptor = tokens[propKey]
      if (!descriptor) continue
      const val = derived.properties[descriptor.cssVar]
      if (!val) continue
      ownTokens[propKey] = formatOverrideToken(
        descriptor.valueType,
        val,
        varMap
      )
    }
    const parentFamily = families?.[spec.family]
    const hasOwnOrInherited =
      Object.keys(ownTokens).length > 0 ||
      (parentFamily !== undefined &&
        Object.values(compValues).some((v) => v !== undefined))
    if (hasOwnOrInherited) {
      // Pre-flatten parent family tokens in `tokens.json` with ZERO `$extends` (Style Dictionary v4).
      components[compId] = parentFamily
        ? { ...parentFamily, ...ownTokens }
        : ownTokens
    }
  }

  return Object.keys(components).length > 0 ? components : null
}

interface ResolverOverrideLayers {
  readonly lightFamilies: Record<string, Record<string, unknown>> | null
  readonly darkFamilies: Record<string, Record<string, unknown>> | null
  readonly lightComponents: Record<string, Record<string, unknown>> | null
  readonly darkComponents: Record<string, Record<string, unknown>> | null
}

function buildResolverOverrideLayers(
  themeState: ThemeState
): ResolverOverrideLayers {
  const lightVarMap = buildVarMap(themeState, "light")
  const darkVarMap = buildVarMap(themeState, "dark")
  const lightDerived = deriveSurfaceProperties(themeState, "light")
  const darkDerived = deriveSurfaceProperties(themeState, "dark")

  const lightFamilies: Record<string, Record<string, unknown>> = {}
  const darkFamilies: Record<string, Record<string, unknown>> = {}

  for (const [familyId, familyValues] of Object.entries(
    themeState.familyOverrides
  ) as [ComponentFamilyId, Record<string, unknown> | undefined][]) {
    if (!familyValues) continue
    const schema = FAMILY_OVERRIDE_SCHEMA[familyId] as Record<
      string,
      FamilyOverrideDescriptor | undefined
    >
    const lightGroup: Record<string, unknown> = {}
    const darkGroup: Record<string, unknown> = {}
    for (const [propKey, rawVal] of Object.entries(familyValues)) {
      if (rawVal === undefined) continue
      const descriptor = schema[propKey]
      if (!descriptor || descriptor.kind !== "var") continue
      const lightVal = lightDerived.properties[descriptor.cssVar]
      const darkVal = darkDerived.properties[descriptor.cssVar]
      if (lightVal === undefined && darkVal === undefined) continue

      if (lightVal !== undefined) {
        lightGroup[propKey] = formatOverrideToken(
          descriptor.valueType,
          lightVal,
          lightVarMap
        )
      } else {
        // Dark-only override: seed light semantic fallback in sets.families so resolver stays complete.
        lightGroup[propKey] = fallbackAliasForOverride(
          familyId,
          propKey,
          descriptor.valueType
        )
      }

      if (darkVal !== undefined && darkVal !== lightVal) {
        darkGroup[propKey] = formatOverrideToken(
          descriptor.valueType,
          darkVal,
          darkVarMap
        )
      } else if (darkVal === undefined && lightVal !== undefined) {
        darkGroup[propKey] = fallbackAliasForOverride(
          familyId,
          propKey,
          descriptor.valueType
        )
      }
    }
    if (Object.keys(lightGroup).length > 0) lightFamilies[familyId] = lightGroup
    if (Object.keys(darkGroup).length > 0) darkFamilies[familyId] = darkGroup
  }

  const lightComponents: Record<string, Record<string, unknown>> = {}
  const darkComponents: Record<string, Record<string, unknown>> = {}

  for (const [compId, compValues] of Object.entries(
    themeState.componentOverrides
  ) as [ComponentOverrideId, Record<string, unknown> | undefined][]) {
    if (!compValues) continue
    const spec = COMPONENT_OVERRIDE_REGISTRY[compId]
    if (!spec) continue
    const tokens = spec.tokens as Record<
      string,
      ComponentOverrideTokenDescriptor | undefined
    >
    const lightGroup: Record<string, unknown> = {}
    const darkGroup: Record<string, unknown> = {}
    for (const [propKey, rawVal] of Object.entries(compValues)) {
      if (rawVal === undefined) continue
      const descriptor = tokens[propKey]
      if (!descriptor) continue
      const lightVal = lightDerived.properties[descriptor.cssVar]
      const darkVal = darkDerived.properties[descriptor.cssVar]
      if (lightVal === undefined && darkVal === undefined) continue

      const familyGroup = Object.hasOwn(lightFamilies, spec.family)
        ? lightFamilies[spec.family]
        : undefined
      const hasFamilyFallback =
        familyGroup !== undefined && Object.hasOwn(familyGroup, propKey)

      if (lightVal !== undefined) {
        lightGroup[propKey] = formatOverrideToken(
          descriptor.valueType,
          lightVal,
          lightVarMap
        )
      } else if (hasFamilyFallback) {
        lightGroup[propKey] = {
          $type: descriptor.valueType,
          $value: `{family.${spec.family}.${propKey}}`,
        }
      } else {
        lightGroup[propKey] = fallbackAliasForOverride(
          compId,
          propKey,
          descriptor.valueType
        )
      }

      if (darkVal !== undefined && darkVal !== lightVal) {
        darkGroup[propKey] = formatOverrideToken(
          descriptor.valueType,
          darkVal,
          darkVarMap
        )
      } else if (darkVal === undefined && lightVal !== undefined) {
        darkGroup[propKey] = hasFamilyFallback
          ? {
              $type: descriptor.valueType,
              $value: `{family.${spec.family}.${propKey}}`,
            }
          : fallbackAliasForOverride(compId, propKey, descriptor.valueType)
      }
    }
    if (Object.keys(lightGroup).length > 0) {
      // Safe $extends in themer.resolver.json ONLY when parent family exists in sets.families!
      const hasParentFamily = Object.hasOwn(lightFamilies, spec.family)
      lightComponents[compId] = hasParentFamily
        ? { $extends: `{family.${spec.family}}`, ...lightGroup }
        : lightGroup
    }
    if (Object.keys(darkGroup).length > 0) {
      darkComponents[compId] = darkGroup
    }
  }

  return {
    lightFamilies: Object.keys(lightFamilies).length > 0 ? lightFamilies : null,
    darkFamilies: Object.keys(darkFamilies).length > 0 ? darkFamilies : null,
    lightComponents:
      Object.keys(lightComponents).length > 0 ? lightComponents : null,
    darkComponents:
      Object.keys(darkComponents).length > 0 ? darkComponents : null,
  }
}

function buildContractBExtension(
  themeState: ThemeState,
  shareCode: ReturnType<typeof encodeShareCode>,
  figma: { readonly collections: readonly DtcgFigmaCollection[] },
  mode?: ThemeMode
): DtcgThemercnExtension {
  const axes: Record<string, string | number> = {
    neutralTint: themeState.color.neutralTint,
    contrastLevel: themeState.color.contrastLevel,
    accentChroma: themeState.color.accentChroma,
    regionPolarity: themeState.color.regionPolarity,
    typographyPairing: themeState.typography.pairing,
    opticalTracking: themeState.typography.opticalTracking,
    letterSpacing: themeState.typography.letterSpacing,
    ...(themeState.typography.typeScale !== undefined
      ? { typeScale: themeState.typography.typeScale }
      : {}),
    ...(themeState.typography.headingWeight !== undefined
      ? { headingWeight: themeState.typography.headingWeight }
      : {}),
    ...(themeState.typography.iconStroke !== undefined
      ? { iconStroke: themeState.typography.iconStroke }
      : {}),
    shell: themeState.framing.shell,
    framing: formatFramingAttr(themeState.framing),
    controlShape: themeState.framing.controlShape,
    density: themeState.framing.density,
    radiusMode: themeState.framing.radiusMode,
    ...(themeState.framing.cornerShape !== undefined
      ? { cornerShape: themeState.framing.cornerShape }
      : {}),
    ...(themeState.framing.framePad !== undefined
      ? { framePad: themeState.framing.framePad }
      : {}),
    ...(themeState.framing.radiusOuterPx !== undefined
      ? { radiusOuterPx: themeState.framing.radiusOuterPx }
      : {}),
    ...(themeState.framing.radiusInnerPx !== undefined
      ? { radiusInnerPx: themeState.framing.radiusInnerPx }
      : {}),
    ...(themeState.framing.segmentedGapPx !== undefined
      ? { segmentedGapPx: themeState.framing.segmentedGapPx }
      : {}),
    finish: themeState.finish.profile,
    fieldFill: themeState.finish.fieldFill,
    ...(themeState.finish.borderWidth !== undefined
      ? { borderWidth: themeState.finish.borderWidth }
      : {}),
    ...(themeState.finish.material !== undefined
      ? { material: themeState.finish.material }
      : {}),
    ...(themeState.finish.elevation !== undefined
      ? { elevation: themeState.finish.elevation }
      : {}),
    ...(themeState.finish.darkElevation !== undefined
      ? { darkElevation: themeState.finish.darkElevation }
      : {}),
    ...(themeState.finish.surfaceContour !== undefined
      ? { surfaceContour: themeState.finish.surfaceContour }
      : {}),
    ...(themeState.finish.controlBevel !== undefined
      ? { controlBevel: themeState.finish.controlBevel }
      : {}),
    ...(themeState.finish.specularRim !== undefined
      ? { specularRim: themeState.finish.specularRim }
      : {}),
    ...(themeState.finish.lightAngle !== undefined
      ? { lightAngle: themeState.finish.lightAngle }
      : {}),
    ...(themeState.finish.shadowTint !== undefined
      ? { shadowTint: themeState.finish.shadowTint }
      : {}),
    ...(themeState.finish.borderStyle !== undefined
      ? { borderStyle: themeState.finish.borderStyle }
      : {}),
    ...(themeState.finish.borderOpacityPct !== undefined
      ? { borderOpacityPct: themeState.finish.borderOpacityPct }
      : {}),
    ...(themeState.finish.elevationStrengthPct !== undefined
      ? { elevationStrengthPct: themeState.finish.elevationStrengthPct }
      : {}),
    ...(themeState.finish.elevationDepthPx !== undefined
      ? { elevationDepthPx: themeState.finish.elevationDepthPx }
      : {}),
    ...(themeState.finish.contourStrengthPct !== undefined
      ? { contourStrengthPct: themeState.finish.contourStrengthPct }
      : {}),
    ...(themeState.finish.bevelDepthPct !== undefined
      ? { bevelDepthPct: themeState.finish.bevelDepthPct }
      : {}),
    ...(themeState.finish.specularIntensityPct !== undefined
      ? { specularIntensityPct: themeState.finish.specularIntensityPct }
      : {}),
    ...(themeState.finish.glassBlurPx !== undefined
      ? { glassBlurPx: themeState.finish.glassBlurPx }
      : {}),
    ...(themeState.finish.lightAngleDeg !== undefined
      ? { lightAngleDeg: themeState.finish.lightAngleDeg }
      : {}),
    motion: themeState.interaction.motion,
    ...(themeState.interaction.stateResponse !== undefined
      ? { stateResponse: themeState.interaction.stateResponse }
      : {}),
    ...(themeState.interaction.focusRing !== undefined
      ? { focusRing: themeState.interaction.focusRing }
      : {}),
  }

  const discreteOverrides: Record<string, Record<string, string>> = {}
  if (themeState.familyOverrides.cards?.framing) {
    discreteOverrides.cards = {
      framing: themeState.familyOverrides.cards.framing,
    }
  }
  if (themeState.familyOverrides.buttons?.bevel) {
    discreteOverrides.buttons = {
      bevel: themeState.familyOverrides.buttons.bevel,
    }
  }
  if (themeState.familyOverrides.overlays?.material) {
    discreteOverrides.overlays = {
      material: themeState.familyOverrides.overlays.material,
    }
  }

  const isAxesOnly = shareCode.fidelity === "axes-only"
  const modeOverrides: Record<string, unknown> = {}
  const lightFonts = resolveModeFonts(themeState.typography, "light")
  const darkFonts = resolveModeFonts(themeState.typography, "dark")
  if (isAxesOnly || mode === "dark") {
    modeOverrides.fonts = { ...lightFonts }
  }
  const sparseDarkFonts: Record<string, string> = {}
  for (const slot of FONT_SLOT_KEYS) {
    if (darkFonts[slot].trim() !== lightFonts[slot].trim()) {
      sparseDarkFonts[slot] = darkFonts[slot]
    }
  }
  if (Object.keys(sparseDarkFonts).length > 0) {
    modeOverrides.darkFonts = sparseDarkFonts
  }
  if (themeState.finish.shadows !== undefined) {
    modeOverrides.shadows = themeState.finish.shadows
  }

  const sparseFamilyOverrides: Record<string, Record<string, unknown>> = {}
  for (const [familyId, famValues] of Object.entries(
    themeState.familyOverrides
  ) as [ComponentFamilyId, Record<string, unknown> | undefined][]) {
    if (!famValues) continue
    const schema = FAMILY_OVERRIDE_SCHEMA[familyId] as Record<
      string,
      FamilyOverrideDescriptor | undefined
    >
    const out: Record<string, unknown> = {}
    for (const [propKey, rawVal] of Object.entries(famValues)) {
      if (rawVal === undefined) continue
      const descriptor = schema[propKey]
      if (!descriptor || descriptor.kind !== "var") continue
      if (isAxesOnly || typeof rawVal === "object") {
        out[propKey] = rawVal
      }
    }
    if (Object.keys(out).length > 0) sparseFamilyOverrides[familyId] = out
  }
  if (isAxesOnly || Object.keys(sparseFamilyOverrides).length > 0) {
    modeOverrides.familyOverrides = sparseFamilyOverrides
  }

  const sparseCompOverrides: Record<string, Record<string, unknown>> = {}
  for (const [compId, compValues] of Object.entries(
    themeState.componentOverrides
  ) as [ComponentOverrideId, Record<string, unknown> | undefined][]) {
    if (!compValues) continue
    const out: Record<string, unknown> = {}
    for (const [propKey, rawVal] of Object.entries(compValues)) {
      if (rawVal === undefined) continue
      if (isAxesOnly || typeof rawVal === "object") {
        out[propKey] = rawVal
      }
    }
    if (Object.keys(out).length > 0) sparseCompOverrides[compId] = out
  }
  if (isAxesOnly || Object.keys(sparseCompOverrides).length > 0) {
    modeOverrides.componentOverrides = sparseCompOverrides
  }

  if (isAxesOnly) {
    modeOverrides.colors = {
      light: themeState.color.light,
      dark: themeState.color.dark,
    }
    if (!isIdentityHslAdjustment(themeState.color.hslAdjustments)) {
      modeOverrides.hslAdjustments = { ...themeState.color.hslAdjustments }
    }
    if (themeState.color.checkpoint) {
      modeOverrides.checkpoint = {
        light: { ...themeState.color.checkpoint.light },
        dark: { ...themeState.color.checkpoint.dark },
        baseNeutralTint: themeState.color.checkpoint.baseNeutralTint,
        baseContrastLevel: themeState.color.checkpoint.baseContrastLevel,
        baseAccentChroma: themeState.color.checkpoint.baseAccentChroma,
      }
    }
  }

  return {
    schemaVersion: 2,
    shareCode: shareCode.full ?? shareCode.compact,
    shareCodeCompact: shareCode.compact,
    shareCodeFidelity: shareCode.fidelity,
    ...(mode !== undefined ? { mode } : {}),
    presetId: themeState.presetId,
    paletteId: themeState.color.paletteId,
    ...(themeState.appliedMix && Object.keys(themeState.appliedMix).length > 0
      ? { appliedMix: themeState.appliedMix }
      : {}),
    axes,
    ...(Object.keys(discreteOverrides).length > 0 ? { discreteOverrides } : {}),
    ...(Object.keys(modeOverrides).length > 0 ? { modeOverrides } : {}),
    figma,
  }
}

function buildFigmaMetadata(themeState: ThemeState): {
  readonly collections: readonly DtcgFigmaCollection[]
} {
  const activeFinish = themeState.finish.profile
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
  styles: ThemeColorTokens,
  varMap: ReadonlyMap<string, string>
): DtcgTokenTree {
  const token = (key: string) => ({
    $type: "color",
    $value: toDtcgColor(styles[key] ?? "oklch(0 0 0)", varMap),
  })
  return {
    background: token("background"),
    foreground: token("foreground"),
    card: token("card"),
    cardForeground: token("card-foreground"),
    popover: token("popover"),
    popoverForeground: token("popover-foreground"),
    secondary: token("secondary"),
    secondaryForeground: token("secondary-foreground"),
    muted: token("muted"),
    mutedForeground: token("muted-foreground"),
    accent: token("accent"),
    accentForeground: token("accent-foreground"),
    border: token("border"),
    input: token("input"),
    sidebar: token("sidebar"),
    sidebarForeground: token("sidebar-foreground"),
    sidebarAccent: token("sidebar-accent"),
    sidebarAccentForeground: token("sidebar-accent-foreground"),
    sidebarBorder: token("sidebar-border"),
  }
}

function buildContrastColorBucket(
  styles: ThemeColorTokens,
  varMap: ReadonlyMap<string, string>
): DtcgTokenTree {
  const token = (key: string) => ({
    $type: "color",
    $value: toDtcgColor(styles[key] ?? "oklch(0 0 0)", varMap),
  })
  return {
    background: token("background"),
    foreground: token("foreground"),
    cardForeground: token("card-foreground"),
    popoverForeground: token("popover-foreground"),
    sidebarForeground: token("sidebar-foreground"),
    mutedForeground: token("muted-foreground"),
    border: token("border"),
    input: token("input"),
    sidebarBorder: token("sidebar-border"),
  }
}

function buildFinishShadowBucket(
  themeState: ThemeState,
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
  themeState: ThemeState,
  mode: ThemeMode
): DtcgTokenTree {
  const styles = themeState.color[mode]
  const varMap = buildVarMap(themeState, mode)
  return {
    color: {
      ...buildNeutralTintColorBucket(styles, varMap),
      ...buildContrastColorBucket(styles, varMap),
    },
    shadow: buildFinishShadowBucket(themeState, mode),
  }
}

function mergeRecord(
  value: unknown,
  additions: Record<string, unknown>
): Record<string, unknown> {
  return isRecord(value) ? { ...value, ...additions } : additions
}

function withModeBucketAliases(
  semantic: Record<string, unknown>,
  mode: ThemeMode
): Record<string, unknown> {
  const color = isRecord(semantic.color) ? semantic.color : {}
  const shadow = isRecord(semantic.shadow) ? semantic.shadow : {}
  const sidebar = isRecord(color.sidebar) ? color.sidebar : {}
  const sidebarAccent = isRecord(sidebar.accent) ? sidebar.accent : {}
  const alias = (bucketKey: string) => ({
    $type: "color",
    $value: `{mode.${mode}.color.${bucketKey}}`,
  })
  return {
    ...semantic,
    color: {
      ...color,
      background: alias("background"),
      foreground: alias("foreground"),
      card: mergeRecord(color.card, {
        $root: alias("card"),
        foreground: alias("cardForeground"),
      }),
      popover: mergeRecord(color.popover, {
        $root: alias("popover"),
        foreground: alias("popoverForeground"),
      }),
      secondary: mergeRecord(color.secondary, {
        $root: alias("secondary"),
        foreground: alias("secondaryForeground"),
      }),
      muted: mergeRecord(color.muted, {
        $root: alias("muted"),
        foreground: alias("mutedForeground"),
      }),
      accent: mergeRecord(color.accent, {
        $root: alias("accent"),
        foreground: alias("accentForeground"),
      }),
      border: alias("border"),
      input: alias("input"),
      sidebar: {
        ...sidebar,
        $root: alias("sidebar"),
        foreground: alias("sidebarForeground"),
        accent: {
          ...sidebarAccent,
          $root: alias("sidebarAccent"),
          foreground: alias("sidebarAccentForeground"),
        },
        border: alias("sidebarBorder"),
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
  themeState: ThemeState,
  extraColorKeys: readonly string[],
  overrideLayers: ResolverOverrideLayers
): DtcgResolverDocument["modifiers"] {
  const activePhysics = resolveEffectivePhysics(themeState)

  // 1. colorMode: light aliases in sets.semantic; dark context updates semantic,
  //    sparse darkFonts, dark mode-aware shadows, and dark-divergent/dark-only
  //    Tier 2 family & Tier 3 component overrides.
  const darkVarMap = buildVarMap(themeState, "dark")
  const lightFonts = resolveModeFonts(themeState.typography, "light")
  const darkFonts = resolveModeFonts(themeState.typography, "dark")
  const darkFontOverrides: Record<string, unknown> = {}
  for (const slot of FONT_SLOT_KEYS) {
    if (darkFonts[slot].trim() !== lightFonts[slot].trim()) {
      darkFontOverrides[slot] = {
        $type: "fontFamily",
        $value: toDtcgFontFamily(darkFonts[slot]),
      }
    }
  }
  const darkDelta: DtcgTokenTree = {
    ...withModeBucketAliases(
      {
        color: buildSemanticColorGroup(
          themeState.color.dark,
          darkVarMap,
          extraColorKeys
        ),
        surface: buildSurfaceGroup(darkVarMap),
        shadow: buildShadowGroup(themeState, "dark", darkVarMap),
      },
      "dark"
    ),
    ...(Object.keys(darkFontOverrides).length > 0
      ? { font: darkFontOverrides }
      : {}),
    ...(overrideLayers.darkFamilies
      ? { family: overrideLayers.darkFamilies }
      : {}),
    ...(overrideLayers.darkComponents
      ? { component: overrideLayers.darkComponents }
      : {}),
  }

  // 2. neutralTint: orthogonal contexts updating both light & dark mode buckets
  //    from the authored color baseline (`checkpoint` when active, avoiding drift).
  const cp = themeState.color.checkpoint
  const colorBaseline = cp
    ? {
        light: cp.light,
        dark: cp.dark,
        baseNeutralTint: cp.baseNeutralTint,
        baseAccentChroma: cp.baseAccentChroma,
        baseContrastLevel: cp.baseContrastLevel,
      }
    : {
        light: themeState.color.light,
        dark: themeState.color.dark,
        baseNeutralTint: themeState.color.neutralTint,
        baseAccentChroma: themeState.color.accentChroma,
        baseContrastLevel: themeState.color.contrastLevel,
      }
  const activeHsl = cp ? themeState.color.hslAdjustments : defaultHSLAdjustments

  const neutralTintContexts: Record<string, readonly DtcgTokenTree[]> = {}
  for (const tint of NEUTRAL_TINTS) {
    if (tint === themeState.color.neutralTint) {
      neutralTintContexts[tint] = []
      continue
    }
    const transformed = applyColorTransforms(
      { light: colorBaseline.light, dark: colorBaseline.dark },
      {
        neutralTint: tint,
        baseNeutralTint: colorBaseline.baseNeutralTint,
        accentChroma: themeState.color.accentChroma,
        baseAccentChroma: colorBaseline.baseAccentChroma,
        contrastLevel: themeState.color.contrastLevel,
        baseContrastLevel: colorBaseline.baseContrastLevel,
        hslAdjustments: activeHsl,
        extraColorKeys,
      }
    )
    const altState: ThemeState = {
      ...themeState,
      color: {
        ...themeState.color,
        light: transformed.light,
        dark: transformed.dark,
        neutralTint: tint,
      },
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

  // 3. typographyPairing: strictly single-axis font pairing contexts (preserving Explicit Pins)
  const typographyPairingContexts: Record<string, readonly DtcgTokenTree[]> = {}
  for (const pairing of TYPOGRAPHY_PAIRINGS) {
    if (pairing === themeState.typography.pairing) {
      typographyPairingContexts[pairing] = []
      continue
    }
    const stacks =
      pairing === "custom"
        ? themeState.typography.fonts
        : TYPOGRAPHY_PAIRING_FONTS[pairing]
    const altState: ThemeState = {
      ...themeState,
      typography: {
        ...themeState.typography,
        pairing,
        fonts: { ...stacks },
        darkFonts: undefined,
      },
    }
    const derived = deriveSurfaceProperties(altState, "light")
    typographyPairingContexts[pairing] = [
      {
        font: {
          sans: { $type: "fontFamily", $value: toDtcgFontFamily(stacks.sans) },
          heading: {
            $type: "fontFamily",
            $value: toDtcgFontFamily(stacks.heading),
          },
          serif: {
            $type: "fontFamily",
            $value: toDtcgFontFamily(stacks.serif),
          },
          mono: { $type: "fontFamily", $value: toDtcgFontFamily(stacks.mono) },
          headingWeight: {
            $type: "fontWeight",
            $value: toDtcgFontWeight(
              derived.properties["--font-weight-heading"] ?? "600"
            ),
          },
        },
      },
    ]
  }

  // 4. typeScale: strictly single-axis heading scale tier
  const typeScaleContexts: Record<string, readonly DtcgTokenTree[]> = {}
  for (const scale of TYPE_SCALES) {
    if (scale === activePhysics.typeScale) {
      typeScaleContexts[scale] = []
      continue
    }
    typeScaleContexts[scale] = [
      {
        font: {
          headingSize: {
            $type: "dimension",
            $value: { value: TYPE_SCALE_HEADING_REM[scale], unit: "rem" },
          },
        },
      },
    ]
  }

  // 5. controlShape: strictly single-axis matched | pill control radius
  const controlShapeContexts: Record<string, readonly DtcgTokenTree[]> = {}
  for (const shape of CONTROL_SHAPES) {
    if (shape === themeState.framing.controlShape) {
      controlShapeContexts[shape] = []
      continue
    }
    const altState: ThemeState = {
      ...themeState,
      framing: { ...themeState.framing, controlShape: shape },
    }
    const concentric = computeConcentricRadiusPx(altState, "light")
    controlShapeContexts[shape] = [
      {
        radius: {
          control: {
            $type: "dimension",
            $value: { value: concentric.control, unit: "px" },
          },
        },
      },
    ]
  }

  // 6. finish: orthogonal contexts updating mode-independent dimensions + light & dark shadow buckets
  //    (preserving Explicit Pins on framing and finish, matching non-destructive editor transitions)
  const finishContexts: Record<string, readonly DtcgTokenTree[]> = {}
  for (const finish of FINISHES) {
    if (finish === themeState.finish.profile) {
      finishContexts[finish] = []
      continue
    }
    const altState: ThemeState = {
      ...themeState,
      finish: {
        ...themeState.finish,
        profile: finish,
      },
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

  // 7. density: orthogonal contexts for compact | standard | comfortable (preserving framePad pin)
  const densityContexts: Record<string, readonly DtcgTokenTree[]> = {}
  for (const density of DENSITIES) {
    if (density === themeState.framing.density) {
      densityContexts[density] = []
      continue
    }
    const altState: ThemeState = {
      ...themeState,
      framing: { ...themeState.framing, density },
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

  // 8. motion: strictly single-axis instant | crisp | fluid | bouncy transition cadence
  const motionContexts: Record<string, readonly DtcgTokenTree[]> = {}
  for (const motion of MOTIONS) {
    if (motion === themeState.interaction.motion) {
      motionContexts[motion] = []
      continue
    }
    const altState: ThemeState = {
      ...themeState,
      interaction: { ...themeState.interaction, motion },
    }
    const props = deriveSurfaceProperties(altState, "light").properties
    motionContexts[motion] = [
      {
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
      },
    ]
  }

  // 9. contrast: orthogonal contexts updating light & dark color buckets + focus dimensions (STRICTLY LAST)
  const contrastContexts: Record<string, readonly DtcgTokenTree[]> = {}
  for (const contrastLevel of CONTRAST_LEVELS) {
    if (contrastLevel === themeState.color.contrastLevel) {
      contrastContexts[contrastLevel] = []
      continue
    }
    const transformed = applyColorTransforms(
      { light: colorBaseline.light, dark: colorBaseline.dark },
      {
        neutralTint: themeState.color.neutralTint,
        baseNeutralTint: colorBaseline.baseNeutralTint,
        accentChroma: themeState.color.accentChroma,
        baseAccentChroma: colorBaseline.baseAccentChroma,
        contrastLevel,
        baseContrastLevel: colorBaseline.baseContrastLevel,
        hslAdjustments: activeHsl,
        extraColorKeys,
      }
    )
    const altState: ThemeState = {
      ...themeState,
      color: {
        ...themeState.color,
        light: transformed.light,
        dark: transformed.dark,
        contrastLevel,
      },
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
      description:
        "Neutral ramp chromatic cast (overlap note: when combined with contrast, contrast runs strictly last and wins on color.border)",
      default: themeState.color.neutralTint,
      contexts: neutralTintContexts,
    },
    typographyPairing: {
      description: "Curated four-slot font family pairing",
      default: themeState.typography.pairing,
      contexts: typographyPairingContexts,
    },
    typeScale: {
      description: "Heading and display typography scale tier",
      default: activePhysics.typeScale,
      contexts: typeScaleContexts,
    },
    controlShape: {
      description: "Interactive control corner silhouette (matched vs pill)",
      default: themeState.framing.controlShape,
      contexts: controlShapeContexts,
    },
    finish: {
      description: "Coupled surface physics profile",
      default: themeState.finish.profile,
      contexts: finishContexts,
    },
    density: {
      description:
        "Spacing and control density (Figma Collection: 3 modes <= 4)",
      default: themeState.framing.density,
      contexts: densityContexts,
    },
    motion: {
      description: "Transition duration and easing cadence",
      default: themeState.interaction.motion,
      contexts: motionContexts,
    },
    contrast: {
      description:
        "Normative WCAG 2.2 target contrast tier (evaluated on semantic pairs; APCA Lc is advisory telemetry only per ADR 0005; runs strictly last and wins on color.border over neutralTint; does not rewrite independently pinned Tier 2/3 foregrounds; Figma Collection: 3 modes <= 4)",
      default: themeState.color.contrastLevel,
      contexts: contrastContexts,
    },
  }
}

export function generateDtcgExport(
  themeState: ThemeState,
  options: GenerateDtcgExportOptions = {}
): GeneratedDtcgExport {
  const { extraColorKeys = [], isCustomized = false } = options
  const activeExtras = exportedExtraKeys(themeState.color, extraColorKeys)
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
  const familiesActive = buildFamilyTokensForMode(themeState, activeMode)
  const componentsActive = buildPreFlattenedComponentTokensForMode(
    themeState,
    activeMode,
    familiesActive
  )

  const tokens: DtcgTokenTree = {
    $description: `W3C DTCG 2025.10 portable tokens exported from themerCN (share code: ${shareCode.compact}; normative WCAG 2.2 grading applies to evaluated semantic pairs, APCA is advisory telemetry only)`,
    $extensions: {
      "dev.themercn": buildContractBExtension(
        themeState,
        shareCode,
        figma,
        activeMode
      ),
    },
    ...foundationActive,
    ...semanticActive,
    ...(familiesActive ? { family: familiesActive } : {}),
    ...(componentsActive ? { component: componentsActive } : {}),
  }

  // Resolver sets hold light & dark mode buckets and alias semantic tokens to light by default;
  // sets.families and sets.components run strictly BEFORE modifiers.colorMode so dark-only
  // and mode-divergent overrides in colorMode=dark are never lost.
  const foundationBase = buildFoundationTokens(themeState, "light")
  const semanticBase = buildSemanticTokens(themeState, "light", activeExtras)
  const semanticResolverBase: DtcgTokenTree = {
    mode: {
      light: buildResolverModeBucket(themeState, "light"),
      dark: buildResolverModeBucket(themeState, "dark"),
    },
    ...withModeBucketAliases(semanticBase, "light"),
  }
  const overrideLayers = buildResolverOverrideLayers(themeState)

  const sets: DtcgResolverDocument["sets"] = {
    foundation: {
      description:
        "Base primitives: font families, heading weight and scale, dimensions, and motion timings",
      sources: [foundationBase],
      $extensions: {
        "dev.themercn": buildContractBExtension(themeState, shareCode, figma),
      },
    },
    semantic: {
      description:
        "32 shadcn semantic color roles, extended surfaces, static concentric radii snapshot, mode buckets, and composite shadows, borders, and transitions",
      sources: [semanticResolverBase],
    },
    ...(overrideLayers.lightFamilies
      ? {
          families: {
            description:
              "Tier 2 Component Family overrides ordered before colorMode so dark overrides apply cleanly",
            sources: [{ family: overrideLayers.lightFamilies }],
          },
        }
      : {}),
    ...(overrideLayers.lightComponents
      ? {
          components: {
            description:
              "Tier 3 curated Component overrides ordered before colorMode ($extends emitted only when parent family exists in sets.families)",
            sources: [{ component: overrideLayers.lightComponents }],
          },
        }
      : {}),
  }

  const resolutionOrder: { readonly $ref: string }[] = [
    { $ref: "#/sets/foundation" },
    { $ref: "#/sets/semantic" },
    ...(overrideLayers.lightFamilies ? [{ $ref: "#/sets/families" }] : []),
    ...(overrideLayers.lightComponents ? [{ $ref: "#/sets/components" }] : []),
    { $ref: "#/modifiers/colorMode" },
    { $ref: "#/modifiers/neutralTint" },
    { $ref: "#/modifiers/typographyPairing" },
    { $ref: "#/modifiers/typeScale" },
    { $ref: "#/modifiers/controlShape" },
    { $ref: "#/modifiers/finish" },
    { $ref: "#/modifiers/density" },
    { $ref: "#/modifiers/motion" },
    // Normative invariant: contrast MUST always be strictly last!
    { $ref: "#/modifiers/contrast" },
  ]

  const resolver: DtcgResolverDocument = {
    $schema: "https://www.designtokens.org/schemas/2025.10/resolver.json",
    version: "2025.10",
    name: slug,
    description: `W3C DTCG 2025.10 Resolver exported from themerCN (share code: ${shareCode.compact}; normative WCAG 2.2 grading applies to evaluated semantic pairs, APCA is advisory telemetry only)`,
    sets,
    modifiers: buildModifiers(themeState, activeExtras, overrideLayers),
    resolutionOrder,
  }

  return {
    tokens,
    resolver,
    tokensJson: JSON.stringify(tokens, null, 2),
    resolverJson: JSON.stringify(resolver, null, 2),
  }
}
