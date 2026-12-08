// Adapted from tweakcn (Apache-2.0, github.com/jnsahaj/tweakcn @ a3b47b37); modified for themercn.
//
// Universal 3-stage Theme importer (`parseThemeCss` + `parseImportInput`):
// reads pasted Tailwind v4/v3 stylesheets, Base62 Share Codes (`a...`), and
// custom shadcn `registry-item.json` documents into the editor's 3-layer state
// (Layer 1 per-mode tokens, Layer 2 Design Axes, Layer 3 Expert Overrides, and
// all 10 Component Families).
//
// Contract:
// - Pure (no DOM, no I/O); bad input is reported in `warnings` and `ignored`,
//   never thrown.
// - Stage 1 decodes optional `/* themercn-code: ... */` comment before comment
//   stripping; Stage 2 recovers root `data-ui-*` attributes (from `:root[data-ui-*]`,
//   `html[data-ui-*]`, or pasted `<html ...>` snippets, ignoring local overrides
//   inside `@layer components`/`@layer themer-bridge`/`@scope`); Stage 3 parses
//   `:root`/`.dark`/`@theme` declarations where explicit CSS always overrides
//   Stage 1 metadata.
// - Silently skips CSS Bridge (`@layer components`, `@layer themer-bridge`,
//   `@layer utilities`, `@scope`, `@property`) and A11y/input `@media` blocks
//   so exported `globals.css` (Full & Minimal Diff) round-trips with 0 warnings
//   and 0 ignored tokens, while keeping warnings on alternate theme classes
//   (`.theme-inverse`, `.theme-x`) and invalid base colour expressions (`color-mix`).
// - Retains Tailwind v3 bare HSL (`H S% L%`) parsing for legacy CSS migration.
//
// See: packages/themer/ARCHITECTURE.md ("Export and import").

import * as culori from "culori"
import { TRACKING_OFFSETS } from "../config/constants"
import { deriveDarkShadowOpacity } from "../config/defaults"
import type {
  ComponentFamilyId,
  HSLAdjustments,
  ModeScopedValue,
  PartialThemeStyleProps,
  ThemeDesignAxes,
  ThemeExpertOverrides,
  ThemeFamilyOverrides,
} from "../types"
import {
  BORDER_STYLES,
  CONTINUOUS_OVERRIDE_BOUNDS,
  CONTAINER_FRAMINGS,
  CONTRAST_LEVELS,
  CONTROL_BEVELS,
  CONTROL_SHAPES,
  CORNER_SHAPES,
  DEFAULT_DESIGN_AXES,
  DENSITIES,
  FIELD_FILLS,
  FINISHES,
  FOCUS_RINGS,
  HEADING_WEIGHTS,
  ICON_STROKES,
  MATERIALS,
  MOTIONS,
  OPTICAL_TRACKINGS,
  REGION_POLARITIES,
  STATE_RESPONSES,
  SURFACE_CONTOURS,
  TYPE_SCALES,
} from "../types/design-axes"
import {
  COMPONENT_FAMILY_IDS,
  FAMILY_OVERRIDE_SCHEMA,
  type FamilyOverrideDescriptor,
} from "../types/families"
import {
  COLOR_STYLE_KEYS,
  COMMON_STYLE_KEYS,
  THEME_FONT_KEYS,
  THEME_STYLE_KEYS,
  type ThemeShadowKey,
} from "../types/theme"
import {
  KNOWN_DERIVED_GLOBAL_PROPERTIES,
  resolveFinishDefaults,
} from "./derive-surface"
import { convertLength, formatCssNumber, parseLength } from "./length"
import { SHADOW_CSS_ALIASES, SHADOW_SCALE_KEYS } from "./shadows"
import { decodeShareCode, isShareCode } from "./share-code"
import {
  EXTENDED_RADIUS_TOKENS,
  EXTENDED_SURFACE_COLOR_KEYS,
  RADIUS_SCALE,
} from "./theme-scale-constants"

export interface ParseThemeCssOptions {
  /**
   * Host extra colour keys (without `--`) to import as colours, like the
   * built-in ones; `--color-<key>` in `@theme` maps to them too.
   */
  extraColorKeys?: readonly string[]
}

export interface ParsedThemeCss {
  light: PartialThemeStyleProps
  dark: PartialThemeStyleProps
  /** Recovered Layer 2 Design Axes (from metadata comment, root `[data-ui-*]`, or HTML snippet). */
  axes: Partial<ThemeDesignAxes>
  /** Recovered Layer 3 continuous/detached Expert Overrides. */
  layer3Overrides: Partial<ThemeExpertOverrides>
  /** Recovered sparse Component Family overrides (`--card-*`, `--button-*`, etc.). */
  familyOverrides: ThemeFamilyOverrides
  /** Detected source format when invoked via `parseImportInput`. */
  source?: "css" | "share-code" | "registry-json"
  /** Optional Preset id recovered from a Share Code or `themercn-code` comment. */
  preset?: string
  /** Optional non-neutral HSL adjustments recovered from a Share Code. */
  hslAdjustments?: HSLAdjustments
  /** Share code fidelity when imported via Share Code. */
  shareCodeFidelity?: "exact" | "extended"
  /** Custom properties the editor has no control for (deduplicated, `--name`). */
  ignored: string[]
  /** Problems worth showing the user: unreadable values, skipped selectors... */
  warnings: string[]
}

type Mode = "light" | "dark"

const COLOR_KEYS = new Set<string>(COLOR_STYLE_KEYS)
const FONT_KEYS = new Set<string>(THEME_FONT_KEYS)
const SHADOW_LENGTH_KEYS = new Set<string>([
  "shadow-blur",
  "shadow-spread",
  "shadow-offset-x",
  "shadow-offset-y",
] satisfies ThemeShadowKey[])
const EDITOR_KEYS = new Set<string>(THEME_STYLE_KEYS)

const SHADOW_ALIASES: Record<string, string> = {
  ...Object.fromEntries(SHADOW_CSS_ALIASES),
  "offset-x": "shadow-offset-x",
  "offset-y": "shadow-offset-y",
}

const DERIVED_RADIUS_NAMES = new Set<string>([
  ...["xs", ...RADIUS_SCALE.map(([size]) => size)].map(
    (size) => `--radius-${size}`
  ),
  ...EXTENDED_RADIUS_TOKENS.map((token) => `--radius-${token}`),
])

const KNOWN_DERIVED_TOKEN_SET = new Set<string>([
  "--themer-tier-a-radii",
  ...KNOWN_DERIVED_GLOBAL_PROPERTIES,
  ...DERIVED_RADIUS_NAMES,
  ...SHADOW_SCALE_KEYS.map((key) => `--${key}`),
  ...EXTENDED_SURFACE_COLOR_KEYS.map((key) => `--color-${key}`),
  ...TRACKING_OFFSETS.flatMap(([name, offset]) =>
    offset ? [`--tracking-${name}`] : []
  ),
])

interface FamilyVarTarget {
  readonly family: ComponentFamilyId
  readonly prop: string
  readonly modeScoped: boolean
  readonly isColor: boolean
}

const CSS_VAR_TO_FAMILY = (() => {
  const map = new Map<string, FamilyVarTarget>()
  for (const family of COMPONENT_FAMILY_IDS) {
    const schema = FAMILY_OVERRIDE_SCHEMA[family] as Record<
      string,
      FamilyOverrideDescriptor | undefined
    >
    for (const [prop, descriptor] of Object.entries(schema)) {
      if (!descriptor || descriptor.kind !== "var") continue
      map.set(descriptor.cssVar, {
        family,
        prop,
        modeScoped: descriptor.modeScoped,
        isColor: descriptor.valueType === "color",
      })
    }
  }
  return map
})()

interface KeySets {
  colors: ReadonlySet<string>
  editor: ReadonlySet<string>
}

const BUILT_IN_KEY_SETS: KeySets = { colors: COLOR_KEYS, editor: EDITOR_KEYS }

function keySetsFor(extraColorKeys: readonly string[]): KeySets {
  const extras = extraColorKeys.filter((key) => !EDITOR_KEYS.has(key))
  if (extras.length === 0) return BUILT_IN_KEY_SETS
  return {
    colors: new Set([...COLOR_KEYS, ...extras]),
    editor: new Set([...EDITOR_KEYS, ...extras]),
  }
}

function toEditorKey(name: string, keys: KeySets): string | null {
  const bare = name.slice(2)
  if (bare === "tracking-normal") return "letter-spacing"
  if (bare.startsWith("shadow-")) {
    const alias = SHADOW_ALIASES[bare.slice(7)]
    if (alias) return alias
  }
  if (keys.editor.has(bare)) return bare
  if (bare.startsWith("color-") && keys.colors.has(bare.slice(6))) {
    return bare.slice(6)
  }
  return null
}

function isOneOf<const T extends readonly string[]>(
  allowed: T,
  value: string
): value is T[number] {
  return (allowed as readonly string[]).includes(value)
}

function applyRootDataUiAttribute(
  attr: string,
  value: string,
  axes: Partial<ThemeDesignAxes>,
  layer3Overrides: Partial<ThemeExpertOverrides>,
  familyOverrides: ThemeFamilyOverrides
): void {
  const key = attr.toLowerCase()
  const val = value.trim()
  if (!val) return

  switch (key) {
    case "data-ui-framing":
      if (isOneOf(CONTAINER_FRAMINGS, val)) axes.framing = val
      break
    case "data-ui-finish":
      if (isOneOf(FINISHES, val)) axes.finish = val
      break
    case "data-ui-field-fill":
      if (isOneOf(FIELD_FILLS, val)) axes.fieldFill = val
      break
    case "data-ui-control-shape":
      if (isOneOf(CONTROL_SHAPES, val)) axes.controlShape = val
      break
    case "data-ui-density":
      if (isOneOf(DENSITIES, val)) axes.density = val
      break
    case "data-ui-contrast":
      if (isOneOf(CONTRAST_LEVELS, val)) axes.contrastLevel = val
      break
    case "data-ui-tracking":
      if (isOneOf(OPTICAL_TRACKINGS, val)) axes.opticalTracking = val
      break
    case "data-ui-motion":
      if (isOneOf(MOTIONS, val)) axes.motion = val
      break
    case "data-ui-corner-shape":
      if (isOneOf(CORNER_SHAPES, val)) layer3Overrides.cornerShape = val
      break
    case "data-ui-border-style":
      if (isOneOf(BORDER_STYLES, val)) layer3Overrides.borderStyle = val
      break
    case "data-ui-material":
      if (isOneOf(MATERIALS, val)) layer3Overrides.material = val
      break
    case "data-ui-contour":
      if (isOneOf(SURFACE_CONTOURS, val)) layer3Overrides.surfaceContour = val
      break
    case "data-ui-bevel":
      if (isOneOf(CONTROL_BEVELS, val)) layer3Overrides.controlBevel = val
      break
    case "data-ui-state-response":
      if (isOneOf(STATE_RESPONSES, val)) layer3Overrides.stateResponse = val
      break
    case "data-ui-focus":
      if (isOneOf(FOCUS_RINGS, val)) layer3Overrides.focusRing = val
      break
    case "data-ui-type-scale":
      if (isOneOf(TYPE_SCALES, val)) layer3Overrides.typeScale = val
      break
    case "data-ui-region-polarity":
      if (isOneOf(REGION_POLARITIES, val)) layer3Overrides.regionPolarity = val
      break
    case "data-ui-card-framing":
      if (isOneOf(CONTAINER_FRAMINGS, val)) {
        familyOverrides.cards = { ...familyOverrides.cards, framing: val }
      }
      break
    case "data-ui-button-bevel":
      if (isOneOf(CONTROL_BEVELS, val)) {
        familyOverrides.buttons = { ...familyOverrides.buttons, bevel: val }
      }
      break
    case "data-ui-overlay-material":
      if (isOneOf(MATERIALS, val)) {
        familyOverrides.overlays = {
          ...familyOverrides.overlays,
          material: val,
        }
      }
      break
    default:
      break
  }
}

type Item =
  | { kind: "statement"; text: string }
  | { kind: "block"; prelude: string; body: string }

function skipString(text: string, start: number): number {
  const quote = text[start]
  let i = start + 1
  while (i < text.length) {
    const c = text[i]
    if (c === "\\") i += 2
    else if (c === quote) return i + 1
    else if (c === "\n") return i
    else i++
  }
  return text.length
}

function stripComments(css: string): string {
  let out = ""
  let i = 0
  while (i < css.length) {
    const c = css[i]
    if (c === '"' || c === "'") {
      const end = skipString(css, i)
      out += css.slice(i, end)
      i = end
    } else if (c === "/" && css[i + 1] === "*") {
      const end = css.indexOf("*/", i + 2)
      out += " "
      i = end < 0 ? css.length : end + 2
    } else {
      out += c
      i++
    }
  }
  return out
}

function findClosingBrace(text: string, open: number): number {
  let depth = 0
  let i = open
  while (i < text.length) {
    const c = text[i]
    if (c === '"' || c === "'") {
      i = skipString(text, i)
      continue
    }
    if (c === "\\") {
      i += 2
      continue
    }
    if (c === "{") depth++
    else if (c === "}" && --depth === 0) return i
    i++
  }
  return -1
}

function scan(text: string, warnings: string[]): Item[] {
  const items: Item[] = []
  let start = 0
  let paren = 0
  let i = 0
  while (i < text.length) {
    const c = text[i]
    if (c === '"' || c === "'") {
      i = skipString(text, i)
      continue
    }
    if (c === "\\") {
      i += 2
      continue
    }
    if (c === "(") paren++
    else if (c === ")") paren = Math.max(0, paren - 1)
    else if (c === ";" && paren === 0) {
      const stmt = text.slice(start, i).trim()
      if (stmt) items.push({ kind: "statement", text: stmt })
      start = i + 1
    } else if (c === "{" && paren === 0) {
      const end = findClosingBrace(text, i)
      if (end < 0) {
        warnings.push("Unbalanced braces: a block is never closed.")
      }
      items.push({
        kind: "block",
        prelude: text.slice(start, i).trim(),
        body: text.slice(i + 1, end < 0 ? text.length : end),
      })
      i = end < 0 ? text.length : end + 1
      start = i
      continue
    } else if (c === "}" && paren === 0) {
      warnings.push("Unbalanced braces: a closing brace has no opening one.")
      start = i + 1
    }
    i++
  }
  const tail = text.slice(start).trim()
  if (tail) items.push({ kind: "statement", text: tail })
  return items
}

function splitTopLevel(text: string): string[] {
  const parts: string[] = []
  let depth = 0
  let start = 0
  let i = 0
  while (i < text.length) {
    const c = text[i]
    if (c === '"' || c === "'") {
      i = skipString(text, i)
      continue
    }
    if (c === "\\") {
      i += 2
      continue
    }
    if (c === "(" || c === "[") depth++
    else if (c === ")" || c === "]") depth = Math.max(0, depth - 1)
    else if (c === "," && depth === 0) {
      parts.push(text.slice(start, i))
      start = i + 1
    }
    i++
  }
  parts.push(text.slice(start))
  return parts.map((part) => part.trim()).filter(Boolean)
}

function normalizeSelector(selector: string): string {
  return selector
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/\s*=\s*/g, "=")
    .replace(/'/g, '"')
}

const LIGHT_ROOT =
  /^(?:(?::root|html|:host)(?:\.light|\[data-theme="?light"?\])?|\.light|\[data-theme="?light"?\])$/
const DARK_ROOT =
  /^(?:(?::root|html|:host)?(?:\.dark|\[data-theme="?dark"?\]))$/
const DATA_UI_QUALIFIER_RE = /\[(data-ui-[a-z-]+)="([^"]+)"\]/g

function classifySelectorAndExtractRootAttrs(selector: string): {
  mode: Mode | null
  rootAttrs: [string, string][]
} {
  const normalized = normalizeSelector(selector)
  const rootAttrs: [string, string][] = []
  const stripped = normalized.replace(
    DATA_UI_QUALIFIER_RE,
    (_, attr: string, val: string) => {
      rootAttrs.push([attr, val])
      return ""
    }
  )
  if (DARK_ROOT.test(stripped)) return { mode: "dark", rootAttrs }
  if (LIGHT_ROOT.test(stripped)) return { mode: "light", rootAttrs }
  return { mode: null, rootAttrs: [] }
}

const SILENT_NON_ROOT_SELECTOR_RE =
  /^(?:\*|body|table|::selection|:focus-visible|:where\(|\[data-slot=|\[data-tabular\]|\[data-depth=|\[data-grid|\[data-ui-)/

function isSilentNonRootSelector(normalized: string): boolean {
  return SILENT_NON_ROOT_SELECTOR_RE.test(normalized)
}

interface Declaration {
  mode: Mode
  /** Declared inside `@theme`: names are Tailwind theme variables. */
  theme: boolean
  name: string
  value: string
}

interface WalkContext {
  /** Forced by `@media (prefers-color-scheme: ...)`; null = by selector. */
  mode: Mode | null
}

const SKIPPED_AT_RULES = new Set([
  "keyframes",
  "font-face",
  "property",
  "scope",
  "utility",
  "custom-variant",
  "variant",
  "import",
  "source",
  "plugin",
  "config",
  "starting-style",
  "page",
  "counter-style",
  "font-feature-values",
])

const SKIPPED_LAYERS = new Set(["components", "themer-bridge", "utilities"])

const A11Y_OR_INPUT_MEDIA_RE =
  /prefers-reduced-motion|prefers-reduced-transparency|prefers-contrast|forced-colors|\bhover\s*:|\bpointer\s*:/i

const MAX_SKIPPED_SELECTORS = 6

function parseDeclaration(
  text: string
): { name: string; value: string } | null {
  const colon = text.indexOf(":")
  if (colon < 0) return null
  const name = text.slice(0, colon).trim()
  if (!name.startsWith("--") || name.length < 3) return null
  const value = text
    .slice(colon + 1)
    .replace(/\s*!important\s*$/i, "")
    .trim()
  return value ? { name, value } : null
}

function walk(
  items: Item[],
  context: WalkContext,
  out: Declaration[],
  rootAttrMatches: [string, string][],
  warnings: string[],
  skippedSelectors: Set<string>
): void {
  for (const item of items) {
    if (item.kind === "statement") continue
    const prelude = item.prelude
    if (prelude.startsWith("@")) {
      const match = /^@([\w-]+)\s*(.*)$/s.exec(prelude)
      const name = match?.[1]?.toLowerCase() ?? ""
      const params = match?.[2]?.trim() ?? ""
      if (SKIPPED_AT_RULES.has(name)) continue
      if (name === "layer" && SKIPPED_LAYERS.has(params.toLowerCase())) continue
      if (name === "media" && A11Y_OR_INPUT_MEDIA_RE.test(params)) continue

      const body = scan(item.body, warnings)
      if (name === "theme") {
        for (const inner of body) {
          if (inner.kind !== "statement") continue
          const decl = parseDeclaration(inner.text)
          if (decl) {
            out.push({ mode: context.mode ?? "light", theme: true, ...decl })
          }
        }
      } else if (name === "layer" || name === "supports") {
        walk(body, context, out, rootAttrMatches, warnings, skippedSelectors)
      } else if (name === "media") {
        let mode = context.mode
        if (/prefers-color-scheme\s*:\s*dark/i.test(params)) mode = "dark"
        else if (/prefers-color-scheme\s*:\s*light/i.test(params))
          mode = "light"
        walk(
          body,
          { ...context, mode },
          out,
          rootAttrMatches,
          warnings,
          skippedSelectors
        )
      }
      continue
    }

    const selectors = splitTopLevel(prelude)
    const modes = new Set<Mode>()
    for (const selector of selectors) {
      const { mode, rootAttrs } = classifySelectorAndExtractRootAttrs(selector)
      if (mode) {
        modes.add(context.mode ?? mode)
        for (const pair of rootAttrs) rootAttrMatches.push(pair)
      } else {
        const normalized = normalizeSelector(selector)
        if (!isSilentNonRootSelector(normalized)) {
          skippedSelectors.add(normalized)
        }
      }
    }
    if (modes.size === 0) continue
    for (const inner of scan(item.body, warnings)) {
      if (inner.kind !== "statement") continue
      const decl = parseDeclaration(inner.text)
      if (!decl) continue
      for (const mode of modes) {
        out.push({ mode, theme: false, ...decl })
      }
    }
  }
}

function resolveVars(
  value: string,
  lookup: (name: string) => string | undefined,
  unresolved: Set<string>,
  depth = 0
): string {
  let out = ""
  let i = 0
  while (i < value.length) {
    const at = value.indexOf("var(", i)
    if (at < 0 || (at > 0 && /[\w-]/.test(value[at - 1]!))) {
      if (at < 0) {
        out += value.slice(i)
        break
      }
      out += value.slice(i, at + 4)
      i = at + 4
      continue
    }
    out += value.slice(i, at)
    let level = 0
    let end = -1
    for (let k = at + 3; k < value.length; k++) {
      if (value[k] === "(") level++
      else if (value[k] === ")" && --level === 0) {
        end = k
        break
      }
    }
    if (end < 0) {
      out += value.slice(at)
      break
    }
    const inner = value.slice(at + 4, end)
    const [ref = "", ...rest] = splitTopLevel(inner)
    const fallback = rest.length ? rest.join(",") : undefined
    const name = ref.trim()
    const found = depth < 10 ? lookup(name) : undefined
    if (found !== undefined) {
      out += resolveVars(found, lookup, unresolved, depth + 1)
    } else if (fallback !== undefined && depth < 10) {
      out += resolveVars(fallback, lookup, unresolved, depth + 1)
    } else {
      unresolved.add(name)
      out += `var(${name})`
    }
    i = end + 1
  }
  return out
}

function formatLengthInUnit(
  value: string,
  unit: "rem" | "em" | "px",
  options: { allowNormal?: boolean; requireUnitForNonZero?: boolean } = {}
): string | null {
  const converted = convertLength(value, unit, options)
  return converted === null ? null : `${formatCssNumber(converted)}${unit}`
}

const BARE_HSL =
  /^(-?[\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%(?:\s*\/\s*([\d.]+%?))?$/

/** Colour kept verbatim when culori reads it; Tailwind v3 `H S% L%` gets `hsl()`. */
function normalizeColor(value: string): string | null {
  const trimmed = value.trim()
  if (culori.parse(trimmed)) return trimmed
  const bare = BARE_HSL.exec(trimmed)
  if (bare) {
    const candidate = `hsl(${bare[1]} ${bare[2]}% ${bare[3]}%${bare[4] ? ` / ${bare[4]}` : ""})`
    if (culori.parse(candidate)) return candidate
  }
  return null
}

function normalizeOpacity(value: string): string | null {
  const m = /^(-?(?:\d+\.?\d*|\.\d+))(%?)$/.exec(value.trim())
  if (!m) return null
  const n = Number(m[1])
  return formatCssNumber(m[2] ? n / 100 : n)
}

function normalizeValue(
  key: string,
  value: string,
  keys: KeySets
): string | null {
  if (keys.colors.has(key)) return normalizeColor(value)
  if (key === "radius" || key === "spacing")
    return formatLengthInUnit(value, "rem", { requireUnitForNonZero: true })
  if (key === "letter-spacing")
    return formatLengthInUnit(value, "em", {
      allowNormal: true,
      requireUnitForNonZero: true,
    })
  if (SHADOW_LENGTH_KEYS.has(key)) return formatLengthInUnit(value, "px")
  if (key === "shadow-opacity") return normalizeOpacity(value)
  return value.trim() || null
}

function isIdentity(name: string, value: string): boolean {
  const m = /^var\(\s*(--[\w-]+)\s*\)$/.exec(value.trim())
  if (!m) return false
  const base = (n: string) => n.replace(/^--(?:color-)?/, "")
  return base(name) === base(m[1]!)
}

const SHARE_CODE_COMMENT_RE = /\/\*\s*themercn-code:\s*([A-Za-z0-9._-]+)\s*\*\//
const HTML_TAG_RE = /<html\b([^>]*)>|<\/html>/gi
const HTML_DATA_UI_ATTR_RE = /(data-ui-[a-z-]+)\s*=\s*["']([^"']+)["']/gi

function extractHtmlSnippetAttrs(css: string): {
  cleanedCss: string
  attrs: [string, string][]
} {
  const attrs: [string, string][] = []
  const cleanedCss = css.replace(HTML_TAG_RE, (_full, body?: string) => {
    if (body) {
      let match: RegExpExecArray | null
      HTML_DATA_UI_ATTR_RE.lastIndex = 0
      while ((match = HTML_DATA_UI_ATTR_RE.exec(body)) !== null) {
        attrs.push([match[1]!, match[2]!])
      }
    }
    return " "
  })
  return { cleanedCss, attrs }
}

function recordFamilyOverrideValue(
  familyOverrides: ThemeFamilyOverrides,
  target: FamilyVarTarget,
  mode: Mode,
  value: string
): void {
  const existingFamily = (familyOverrides[target.family] ?? {}) as Record<
    string,
    unknown
  >
  const normalized = target.isColor ? (normalizeColor(value) ?? value) : value
  let nextValue: ModeScopedValue = normalized

  if (target.modeScoped) {
    const prev = existingFamily[target.prop] as ModeScopedValue | undefined
    if (mode === "light") {
      if (prev && typeof prev === "object" && prev.dark !== undefined) {
        nextValue =
          prev.dark === normalized
            ? normalized
            : { light: normalized, dark: prev.dark }
      } else {
        nextValue = normalized
      }
    } else {
      const prevLight =
        typeof prev === "string"
          ? prev
          : prev && typeof prev === "object"
            ? prev.light
            : undefined
      if (prevLight !== undefined && prevLight !== normalized) {
        nextValue = { light: prevLight, dark: normalized }
      } else if (prevLight === undefined) {
        nextValue = { dark: normalized }
      } else {
        nextValue = prevLight
      }
    }
  }

  ;(familyOverrides as Record<string, Record<string, unknown>>)[target.family] =
    {
      ...existingFamily,
      [target.prop]: nextValue,
    }
}

function parseBoundedPct(
  raw: string | undefined,
  bounds: readonly [min: number, max: number]
): number | undefined {
  const trimmed = raw?.trim()
  if (!trimmed) return undefined
  const match = /^(\d+(?:\.\d+)?)%$/.exec(trimmed)
  if (!match?.[1]) return undefined
  const value = Number.parseFloat(match[1])
  const [min, max] = bounds
  return Number.isFinite(value) && value >= min && value <= max
    ? value
    : undefined
}

function recoverLayer3FromDerivedDecls(
  lightMap: ReadonlyMap<string, string>,
  axes: Partial<ThemeDesignAxes>,
  layer3Overrides: Partial<ThemeExpertOverrides>
): void {
  const effectiveAxes: ThemeDesignAxes = { ...DEFAULT_DESIGN_AXES, ...axes }
  const defaults = resolveFinishDefaults(effectiveAxes)

  const framePadRaw = lightMap.get("--frame-pad")
  if (framePadRaw) {
    const px = formatLengthInUnit(framePadRaw, "px")
    if (px && px !== defaults.framePad) {
      layer3Overrides.framePad = px
    }
  }

  const borderWidthRaw = lightMap.get("--border-width")
  if (borderWidthRaw) {
    const normalized = formatLengthInUnit(borderWidthRaw, "px")
    if (normalized && normalized !== defaults.borderWidth) {
      layer3Overrides.borderWidth = normalized
    }
  }

  const headingWeightRaw = lightMap.get("--font-weight-heading")?.trim()
  if (
    headingWeightRaw &&
    isOneOf(HEADING_WEIGHTS, headingWeightRaw) &&
    headingWeightRaw !== defaults.headingWeight
  ) {
    layer3Overrides.headingWeight = headingWeightRaw
  }

  const iconStrokeRaw = lightMap.get("--icon-stroke-width")?.trim()
  if (
    iconStrokeRaw &&
    isOneOf(ICON_STROKES, iconStrokeRaw) &&
    iconStrokeRaw !== defaults.iconStroke
  ) {
    layer3Overrides.iconStroke = iconStrokeRaw
  }

  const blurRaw = lightMap.get("--material-blur")?.trim()
  if (blurRaw) {
    const blurPx = convertLength(blurRaw, "px")
    const effectiveMaterial = layer3Overrides.material ?? defaults.material
    const defaultBlurPx =
      effectiveMaterial === "liquid-glass"
        ? 20
        : effectiveMaterial === "frosted"
          ? 12
          : 0
    if (blurPx !== null && Math.abs(blurPx - defaultBlurPx) > 1e-3) {
      layer3Overrides.glassBlurPx = blurPx
    }
  }

  const segGapRaw = lightMap.get("--segment-gap")?.trim()
  if (segGapRaw) {
    const segPx = convertLength(segGapRaw, "px")
    const effectiveBorderPx = parseLength(
      layer3Overrides.borderWidth ?? defaults.borderWidth,
      "px",
      1
    )
    const defaultSegPx = Math.max(3, 2 * effectiveBorderPx + 1)
    if (segPx !== null && Math.abs(segPx - defaultSegPx) > 1e-3) {
      layer3Overrides.segmentedGapPx = segPx
    }
  }

  const contourPct = parseBoundedPct(
    lightMap.get("--ui-contour-strength"),
    CONTINUOUS_OVERRIDE_BOUNDS.contourStrengthPct
  )
  if (contourPct !== undefined) {
    layer3Overrides.contourStrengthPct = contourPct
  }

  const bevelPct = parseBoundedPct(
    lightMap.get("--ui-bevel-depth"),
    CONTINUOUS_OVERRIDE_BOUNDS.bevelDepthPct
  )
  if (bevelPct !== undefined) {
    layer3Overrides.bevelDepthPct = bevelPct
  }

  const borderOpacityPct = parseBoundedPct(
    lightMap.get("--ui-border-opacity"),
    CONTINUOUS_OVERRIDE_BOUNDS.borderOpacityPct
  )
  if (borderOpacityPct !== undefined) {
    layer3Overrides.borderOpacityPct = borderOpacityPct
  }
}

/**
 * Parses stylesheet text into Layer 1 per-mode styles, Layer 2 Design Axes,
 * Layer 3 Expert Overrides, and sparse Component Family overrides.
 */
export function parseThemeCss(
  css: string,
  options: ParseThemeCssOptions = {}
): ParsedThemeCss {
  const keys = keySetsFor(options.extraColorKeys ?? [])
  const warnings: string[] = []
  const axes: Partial<ThemeDesignAxes> = {}
  const layer3Overrides: Partial<ThemeExpertOverrides> = {}
  const familyOverrides: ThemeFamilyOverrides = {}
  let preset: string | undefined
  let hslAdjustments: HSLAdjustments | undefined

  // Stage 1: pre-comment-strip `/* themercn-code: ... */` metadata recovery.
  const codeMatch = SHARE_CODE_COMMENT_RE.exec(css)
  if (codeMatch?.[1]) {
    const decoded = decodeShareCode(codeMatch[1])
    if (decoded.ok) {
      Object.assign(axes, decoded.axes)
      Object.assign(layer3Overrides, decoded.overrides)
      for (const [family, values] of Object.entries(decoded.familyOverrides)) {
        if (values) {
          ;(familyOverrides as Record<string, Record<string, unknown>>)[
            family
          ] = { ...values }
        }
      }
      preset = decoded.preset
      if (
        decoded.hslAdjustments.hueShift !== 0 ||
        decoded.hslAdjustments.saturationScale !== 1 ||
        decoded.hslAdjustments.lightnessScale !== 1
      ) {
        hslAdjustments = decoded.hslAdjustments
      }
    }
  }

  // Stage 2a: `<html ... data-ui-*="...">` snippet recovery.
  const { cleanedCss, attrs: htmlSnippetAttrs } = extractHtmlSnippetAttrs(css)

  const skippedSelectors = new Set<string>()
  const declarations: Declaration[] = []
  const rootSelectorAttrs: [string, string][] = []
  walk(
    scan(stripComments(cleanedCss), warnings),
    { mode: null },
    declarations,
    rootSelectorAttrs,
    warnings,
    skippedSelectors
  )

  // Stage 2b: Apply root `data-ui-*` attributes (explicit HTML/CSS overrides Stage 1 comment).
  for (const [attr, val] of [...htmlSnippetAttrs, ...rootSelectorAttrs]) {
    applyRootDataUiAttribute(attr, val, axes, layer3Overrides, familyOverrides)
  }

  const maps: Record<Mode, Map<string, string>> = {
    light: new Map(),
    dark: new Map(),
  }
  const themeMap = new Map<string, string>()
  for (const d of declarations) {
    if (d.theme) themeMap.set(d.name, d.value)
    else maps[d.mode].set(d.name, d.value)
  }

  // Stage 3: Layer 1 styles, derived tokens, Layer 3 overrides, & 10 Component Families.
  const result: Record<Mode, Record<string, string>> = { light: {}, dark: {} }
  const ignored = new Set<string>()
  const dropped = new Set<string>()

  for (const d of declarations) {
    if (isIdentity(d.name, d.value)) continue
    if (d.theme && DERIVED_RADIUS_NAMES.has(d.name)) continue

    // Check Component Family scoped vars (`--card-*`, `--button-*`, ...).
    const familyTarget = CSS_VAR_TO_FAMILY.get(d.name)
    if (familyTarget) {
      if (!d.theme) {
        recordFamilyOverrideValue(
          familyOverrides,
          familyTarget,
          d.mode,
          d.value
        )
      }
      continue
    }

    // Known derived / shadow-scale / `@theme` tokens never spam `ignored`.
    if (KNOWN_DERIVED_TOKEN_SET.has(d.name)) {
      continue
    }

    const key = toEditorKey(d.name, keys)
    if (!key) {
      ignored.add(d.name)
      continue
    }

    const unresolved = new Set<string>()
    const lookup = (n: string) =>
      maps[d.mode].get(n) ?? maps.light.get(n) ?? themeMap.get(n)
    let value = resolveVars(d.value, lookup, unresolved)

    if (unresolved.size > 0) {
      if (FONT_KEYS.has(key)) {
        const isRuntimeFont = (n: string) => n.startsWith("--font-")
        const foreign = [...unresolved].filter((n) => !isRuntimeFont(n))
        if (foreign.length > 0) {
          const kept = splitTopLevel(value).filter(
            (m) =>
              !m.includes("var(") ||
              /^\s*var\(\s*--font-[\w-]+\s*\)\s*$/u.test(m)
          )
          const list = foreign.map((n) => `var(${n})`).join(", ")
          if (kept.length === 0) {
            ignored.add(d.name)
            dropped.add(
              `${d.name} points at ${list}, which is not defined in this CSS.`
            )
            continue
          }
          dropped.add(`${d.name}: dropped ${list} (not defined in this CSS).`)
          value = kept.map((m) => m.trim()).join(", ")
        }
      } else {
        ignored.add(d.name)
        dropped.add(
          `${d.name} uses ${[...unresolved].map((n) => `var(${n})`).join(", ")}, which is not defined in this CSS.`
        )
        continue
      }
    }

    const normalized = normalizeValue(key, value, keys)
    if (normalized === null) {
      warnings.push(`Could not read the value of ${d.name}: ${value}`)
      continue
    }
    result[d.mode][key] = normalized
  }

  recoverLayer3FromDerivedDecls(maps.light, axes, layer3Overrides)

  warnings.push(...dropped)

  // Mirror light-only shared keys into dark; derive dark shadow-opacity via Law 4 if omitted.
  for (const key of COMMON_STYLE_KEYS) {
    if (result.light[key] !== undefined && result.dark[key] === undefined) {
      result.dark[key] = result.light[key]
    }
  }
  if (
    result.light["shadow-opacity"] !== undefined &&
    result.dark["shadow-opacity"] === undefined
  ) {
    result.dark["shadow-opacity"] = deriveDarkShadowOpacity(
      result.light["shadow-opacity"]
    )
  }

  if (skippedSelectors.size > 0) {
    const list = [...skippedSelectors]
    const shown = list.slice(0, MAX_SKIPPED_SELECTORS).map((s) => `\`${s}\``)
    const more =
      list.length > shown.length
        ? ` and ${list.length - shown.length} more`
        : ""
    warnings.push(
      `Skipped ${shown.join(", ")}${more}: only :root, html, .dark and equivalent root selectors are imported.`
    )
  }

  return {
    light: result.light as PartialThemeStyleProps,
    dark: result.dark as PartialThemeStyleProps,
    axes,
    layer3Overrides,
    familyOverrides,
    preset,
    hslAdjustments,
    ignored: [...ignored],
    warnings: [...new Set(warnings)],
  }
}

function emptyParsed(warnings: string[] = []): ParsedThemeCss {
  return {
    light: {},
    dark: {},
    axes: {},
    layer3Overrides: {},
    familyOverrides: {},
    ignored: [],
    warnings,
  }
}

function isStringRecord(value: unknown): value is Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false
  return Object.values(value).every((v) => typeof v === "string")
}

function parseRegistryJsonToCss(raw: string): {
  css?: string
  error?: string
} {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return {
      error:
        "Could not parse JSON: expected a shadcn registry-item.json with cssVars or css.",
    }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return {
      error:
        "Could not parse JSON: expected a shadcn registry-item.json object.",
    }
  }
  const obj = parsed as Record<string, unknown>
  const cssVars =
    obj.cssVars && typeof obj.cssVars === "object"
      ? (obj.cssVars as Record<string, unknown>)
      : null
  const cssMap =
    obj.css && typeof obj.css === "object"
      ? (obj.css as Record<string, unknown>)
      : null

  if (!cssVars && !cssMap) {
    return {
      error:
        "JSON object has no `cssVars` or `css` fields: expected a shadcn registry-item.json.",
    }
  }

  const chunks: string[] = []
  const meta =
    obj.meta && typeof obj.meta === "object"
      ? (obj.meta as Record<string, unknown>)
      : null
  const metaCode =
    typeof meta?.shareCode === "string"
      ? meta.shareCode
      : typeof obj.description === "string"
        ? /share code:\s*([A-Za-z0-9._-]+)/i.exec(obj.description)?.[1]
        : undefined
  if (metaCode) {
    chunks.push(`/* themercn-code: ${metaCode} */`)
  }

  const rootDecls: string[] = []
  const darkDecls: string[] = []
  const themeDecls: string[] = []

  if (cssVars) {
    if (isStringRecord(cssVars.light)) {
      for (const [k, v] of Object.entries(cssVars.light)) {
        rootDecls.push(`  ${k.startsWith("--") ? k : `--${k}`}: ${v};`)
      }
    }
    if (isStringRecord(cssVars.dark)) {
      for (const [k, v] of Object.entries(cssVars.dark)) {
        darkDecls.push(`  ${k.startsWith("--") ? k : `--${k}`}: ${v};`)
      }
    }
    if (isStringRecord(cssVars.theme)) {
      for (const [k, v] of Object.entries(cssVars.theme)) {
        themeDecls.push(`  ${k.startsWith("--") ? k : `--${k}`}: ${v};`)
      }
    }
  }

  if (cssMap) {
    if (isStringRecord(cssMap[":root"])) {
      for (const [k, v] of Object.entries(cssMap[":root"])) {
        if (k.startsWith("--")) rootDecls.push(`  ${k}: ${v};`)
      }
    }
    if (isStringRecord(cssMap[".dark"])) {
      for (const [k, v] of Object.entries(cssMap[".dark"])) {
        if (k.startsWith("--")) darkDecls.push(`  ${k}: ${v};`)
      }
    }
  }

  if (rootDecls.length > 0) chunks.push(`:root {\n${rootDecls.join("\n")}\n}`)
  if (darkDecls.length > 0) chunks.push(`.dark {\n${darkDecls.join("\n")}\n}`)
  if (themeDecls.length > 0) {
    chunks.push(`@theme inline {\n${themeDecls.join("\n")}\n}`)
  }

  return { css: chunks.join("\n\n") }
}

/**
 * Universal import parser accepting Tailwind v4/v3 `globals.css`, Base62 Share
 * Codes (`a...` / `a....<delta>`), or custom shadcn `registry-item.json`.
 */
export function parseImportInput(
  raw: string,
  options: ParseThemeCssOptions = {}
): ParsedThemeCss {
  const trimmed = raw.trim()
  if (!trimmed) return emptyParsed()

  if (isShareCode(trimmed)) {
    const decoded = decodeShareCode(trimmed)
    if (!decoded.ok) return emptyParsed([decoded.reason])
    return {
      source: "share-code",
      light: { ...decoded.styles.light },
      dark: { ...decoded.styles.dark },
      axes: { ...decoded.axes },
      layer3Overrides: { ...decoded.overrides },
      familyOverrides: decoded.familyOverrides,
      preset: decoded.preset,
      hslAdjustments: decoded.hslAdjustments,
      shareCodeFidelity: decoded.fidelity,
      ignored: [],
      warnings: [...decoded.warnings],
    }
  }

  if (trimmed.startsWith("{")) {
    const converted = parseRegistryJsonToCss(trimmed)
    if (converted.error) return emptyParsed([converted.error])
    const parsed = parseThemeCss(converted.css ?? "", options)
    return { ...parsed, source: "registry-json" }
  }

  const parsed = parseThemeCss(raw, options)
  return { ...parsed, source: "css" }
}
