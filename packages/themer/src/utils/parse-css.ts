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
import {
  DEFAULT_COLOR_DOMAIN,
  DEFAULT_FINISH_DOMAIN,
  DEFAULT_FRAMING_DOMAIN,
  DEFAULT_INTERACTION_DOMAIN,
  DEFAULT_TYPOGRAPHY_DOMAIN,
  deriveDarkShadowOpacity,
} from "../config/defaults"
import type {
  ComponentFamilyId,
  HSLAdjustments,
  ModeScopedValue,
  PartialCustomShadowScale,
  PartialThemeColorDomain,
  PartialThemeColorTokens,
  PartialThemeFinishDomain,
  PartialThemeFramingDomain,
  PartialThemeInteractionDomain,
  PartialThemeTypographyDomain,
  ThemeComponentOverrides,
  ThemeFamilyOverrides,
  ThemeFontSlots,
} from "../types"
import {
  APP_SHELL_MODES,
  BORDER_STYLES,
  CONTINUOUS_OVERRIDE_BOUNDS,
  CONTAINER_FRAMINGS,
  CONTRAST_LEVELS,
  CONTROL_BEVELS,
  CONTROL_SHAPES,
  CORNER_SHAPES,
  DENSITIES,
  FIELD_FILLS,
  FINISHES,
  FOCUS_RINGS,
  FRAME_CAPS,
  FRAME_ENVELOPES,
  FRAMING_RECIPES,
  HEADING_WEIGHTS,
  ICON_STROKES,
  MATERIALS,
  MOTIONS,
  OPTICAL_TRACKINGS,
  REGION_POLARITIES,
  STATE_RESPONSES,
  SURFACE_CONTOURS,
  TYPE_SCALES,
  matchFramingRecipe,
  parseFramingAttr,
} from "../types/design-axes"
import {
  COMPONENT_FAMILY_IDS,
  COMPONENT_OVERRIDE_IDS,
  COMPONENT_OVERRIDE_REGISTRY,
  FAMILY_OVERRIDE_SCHEMA,
  type ComponentOverrideId,
  type ComponentOverrideTokenDescriptor,
  type FamilyOverrideDescriptor,
} from "../types/slot-registry"
import {
  CSS_KEY_TO_FONT_SLOT,
  THEME_COLOR_KEYS,
  THEME_FONT_KEYS,
  THEME_STYLE_KEYS,
  type ThemeFontKey,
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
  /** Recovered Color domain tokens and axes. */
  color: PartialThemeColorDomain & { hslAdjustments?: HSLAdjustments }
  /** Recovered Typography domain fonts, darkFonts, tracking, and pins. */
  typography: PartialThemeTypographyDomain
  /** Recovered Framing & Geometry domain settings and pins. */
  framing: PartialThemeFramingDomain
  /** Recovered Finish & Depth profile, fieldFill, shadows, and pins. */
  finish: PartialThemeFinishDomain
  /** Recovered Motion & Interaction tempo and pins. */
  interaction: PartialThemeInteractionDomain
  /** Recovered sparse Component Family overrides. */
  familyOverrides: ThemeFamilyOverrides
  /** Recovered sparse Tier 3 Component overrides. */
  componentOverrides: ThemeComponentOverrides
  /** Detected source format when invoked via `parseImportInput`. */
  source?: "css" | "share-code" | "registry-json"
  /** Optional Preset id recovered from a Share Code or `themercn-code` comment. */
  presetId?: string | null
  /** Share code fidelity when imported via Share Code. */
  shareCodeFidelity?: "exact" | "extended"
  /** Custom properties the editor has no control for (deduplicated, `--name`). */
  ignored: string[]
  /** Problems worth showing the user: unreadable values, skipped selectors... */
  warnings: string[]
}

type Mode = "light" | "dark"

const COLOR_KEYS = new Set<string>([...THEME_COLOR_KEYS, "shadow-color"])
const PURE_COLOR_KEYS = new Set<string>(THEME_COLOR_KEYS)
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

interface ComponentVarTarget {
  readonly component: ComponentOverrideId
  readonly prop: string
  readonly modeScoped: boolean
  readonly isColor: boolean
}

const CSS_VAR_TO_COMPONENT = (() => {
  const map = new Map<string, ComponentVarTarget>()
  for (const component of COMPONENT_OVERRIDE_IDS) {
    const tokens = COMPONENT_OVERRIDE_REGISTRY[component].tokens as Record<
      string,
      ComponentOverrideTokenDescriptor | undefined
    >
    for (const [prop, descriptor] of Object.entries(tokens)) {
      if (!descriptor) continue
      map.set(descriptor.cssVar, {
        component,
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

interface ParsedDomains {
  color: PartialThemeColorDomain & { hslAdjustments?: HSLAdjustments }
  typography: PartialThemeTypographyDomain
  framing: PartialThemeFramingDomain
  finish: PartialThemeFinishDomain
  interaction: PartialThemeInteractionDomain
  familyOverrides: ThemeFamilyOverrides
}

function applyRootDataUiAttribute(
  attr: string,
  value: string,
  domains: ParsedDomains
): void {
  const key = attr.toLowerCase()
  const val = value.trim()
  if (!val) return

  switch (key) {
    case "data-ui-framing": {
      const parsedTuple = parseFramingAttr(val)
      if (parsedTuple) {
        domains.framing.envelope = parsedTuple.envelope
        domains.framing.header = parsedTuple.header
        domains.framing.footer = parsedTuple.footer
      } else if (isOneOf(CONTAINER_FRAMINGS, val)) {
        const recipe = FRAMING_RECIPES[val]
        domains.framing.envelope = recipe.envelope
        domains.framing.header = recipe.header
        domains.framing.footer = recipe.footer
      }
      break
    }
    case "data-ui-finish":
      if (isOneOf(FINISHES, val)) domains.finish.profile = val
      break
    case "data-ui-field-fill":
      if (isOneOf(FIELD_FILLS, val)) domains.finish.fieldFill = val
      break
    case "data-ui-control-shape":
      if (isOneOf(CONTROL_SHAPES, val)) domains.framing.controlShape = val
      break
    case "data-ui-density":
      if (isOneOf(DENSITIES, val)) domains.framing.density = val
      break
    case "data-ui-contrast":
      if (isOneOf(CONTRAST_LEVELS, val)) domains.color.contrastLevel = val
      break
    case "data-ui-tracking":
      if (isOneOf(OPTICAL_TRACKINGS, val))
        domains.typography.opticalTracking = val
      break
    case "data-ui-motion":
      if (isOneOf(MOTIONS, val)) domains.interaction.motion = val
      break
    case "data-ui-corner-shape":
      if (isOneOf(CORNER_SHAPES, val)) domains.framing.cornerShape = val
      break
    case "data-ui-border-style":
      if (isOneOf(BORDER_STYLES, val)) domains.finish.borderStyle = val
      break
    case "data-ui-material":
      if (isOneOf(MATERIALS, val)) domains.finish.material = val
      break
    case "data-ui-contour":
      if (isOneOf(SURFACE_CONTOURS, val)) domains.finish.surfaceContour = val
      break
    case "data-ui-bevel":
      if (isOneOf(CONTROL_BEVELS, val)) domains.finish.controlBevel = val
      break
    case "data-ui-state-response":
      if (isOneOf(STATE_RESPONSES, val)) {
        domains.interaction.stateResponse = val
      }
      break
    case "data-ui-focus":
      if (isOneOf(FOCUS_RINGS, val)) domains.interaction.focusRing = val
      break
    case "data-ui-type-scale":
      if (isOneOf(TYPE_SCALES, val)) domains.typography.typeScale = val
      break
    case "data-ui-region-polarity":
      if (isOneOf(REGION_POLARITIES, val)) domains.color.regionPolarity = val
      break
    case "data-ui-shell":
      if (isOneOf(APP_SHELL_MODES, val)) domains.framing.shell = val
      break
    case "data-ui-families": {
      let cardsEnv: (typeof FRAME_ENVELOPES)[number] | undefined
      let cardsHead: (typeof FRAME_CAPS)[number] | undefined
      let cardsFoot: (typeof FRAME_CAPS)[number] | undefined
      for (const token of val.split(/\s+/)) {
        if (token.startsWith("cards-e-")) {
          const v = token.slice("cards-e-".length)
          if (isOneOf(FRAME_ENVELOPES, v)) cardsEnv = v
        } else if (token.startsWith("cards-h-")) {
          const v = token.slice("cards-h-".length)
          if (isOneOf(FRAME_CAPS, v)) cardsHead = v
        } else if (token.startsWith("cards-f-")) {
          const v = token.slice("cards-f-".length)
          if (isOneOf(FRAME_CAPS, v)) cardsFoot = v
        } else if (token.startsWith("buttons-bevel-")) {
          const bevelVal = token.slice("buttons-bevel-".length)
          if (isOneOf(CONTROL_BEVELS, bevelVal)) {
            domains.familyOverrides.buttons = {
              ...domains.familyOverrides.buttons,
              bevel: bevelVal,
            }
          }
        } else if (token.startsWith("overlays-material-")) {
          const materialVal = token.slice("overlays-material-".length)
          if (isOneOf(MATERIALS, materialVal)) {
            domains.familyOverrides.overlays = {
              ...domains.familyOverrides.overlays,
              material: materialVal,
            }
          }
        }
      }
      if (cardsEnv && cardsHead && cardsFoot) {
        const recipe = matchFramingRecipe({
          envelope: cardsEnv,
          header: cardsHead,
          footer: cardsFoot,
        })
        if (recipe) {
          domains.familyOverrides.cards = {
            ...domains.familyOverrides.cards,
            framing: recipe,
          }
        }
      }
      break
    }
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

function recordComponentOverrideValue(
  componentOverrides: ThemeComponentOverrides,
  target: ComponentVarTarget,
  mode: Mode,
  value: string
): void {
  const existing = (componentOverrides[target.component] ?? {}) as Record<
    string,
    unknown
  >
  const normalized = target.isColor ? (normalizeColor(value) ?? value) : value
  let nextValue: ModeScopedValue = normalized

  if (target.modeScoped) {
    const prev = existing[target.prop] as ModeScopedValue | undefined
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

  ;(componentOverrides as Record<string, Record<string, unknown>>)[
    target.component
  ] = {
    ...existing,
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
  domains: ParsedDomains
): void {
  const defaults = resolveFinishDefaults({
    color: {
      ...DEFAULT_COLOR_DOMAIN,
      ...domains.color,
    } as typeof DEFAULT_COLOR_DOMAIN,
    typography: {
      ...DEFAULT_TYPOGRAPHY_DOMAIN,
      ...domains.typography,
      fonts: {
        ...DEFAULT_TYPOGRAPHY_DOMAIN.fonts,
        ...(domains.typography.fonts ?? {}),
      },
    },
    framing: { ...DEFAULT_FRAMING_DOMAIN, ...domains.framing },
    finish: {
      ...DEFAULT_FINISH_DOMAIN,
      profile: domains.finish.profile ?? DEFAULT_FINISH_DOMAIN.profile,
      fieldFill: domains.finish.fieldFill ?? DEFAULT_FINISH_DOMAIN.fieldFill,
    },
    interaction: { ...DEFAULT_INTERACTION_DOMAIN, ...domains.interaction },
  })

  const framePadRaw = lightMap.get("--frame-pad")
  if (framePadRaw) {
    const px = formatLengthInUnit(framePadRaw, "px")
    if (px && px !== defaults.framePad) {
      domains.framing.framePad = px
    }
  }

  const borderWidthRaw = lightMap.get("--border-width")
  if (borderWidthRaw) {
    const normalized = formatLengthInUnit(borderWidthRaw, "px")
    if (normalized && normalized !== defaults.borderWidth) {
      domains.finish.borderWidth = normalized
    }
  }

  const headingWeightRaw = lightMap.get("--font-weight-heading")?.trim()
  if (
    headingWeightRaw &&
    isOneOf(HEADING_WEIGHTS, headingWeightRaw) &&
    headingWeightRaw !== defaults.headingWeight
  ) {
    domains.typography.headingWeight = headingWeightRaw
  }

  const iconStrokeRaw = lightMap.get("--icon-stroke-width")?.trim()
  if (
    iconStrokeRaw &&
    isOneOf(ICON_STROKES, iconStrokeRaw) &&
    iconStrokeRaw !== defaults.iconStroke
  ) {
    domains.typography.iconStroke = iconStrokeRaw
  }

  const blurRaw = lightMap.get("--material-blur")?.trim()
  if (blurRaw) {
    const blurPx = convertLength(blurRaw, "px")
    const effectiveMaterial = domains.finish.material ?? defaults.material
    const defaultBlurPx =
      effectiveMaterial === "liquid-glass"
        ? 20
        : effectiveMaterial === "frosted"
          ? 12
          : 0
    if (blurPx !== null && Math.abs(blurPx - defaultBlurPx) > 1e-3) {
      domains.finish.glassBlurPx = blurPx
    }
  }

  const segGapRaw = lightMap.get("--segment-gap")?.trim()
  if (segGapRaw) {
    const segPx = convertLength(segGapRaw, "px")
    const effectiveBorderPx = parseLength(
      domains.finish.borderWidth ?? defaults.borderWidth,
      "px",
      1
    )
    const defaultSegPx = Math.max(3, 2 * effectiveBorderPx + 1)
    if (segPx !== null && Math.abs(segPx - defaultSegPx) > 1e-3) {
      domains.framing.segmentedGapPx = segPx
    }
  }

  const contourPct = parseBoundedPct(
    lightMap.get("--ui-contour-strength"),
    CONTINUOUS_OVERRIDE_BOUNDS.contourStrengthPct
  )
  if (contourPct !== undefined) {
    domains.finish.contourStrengthPct = contourPct
  }

  const bevelPct = parseBoundedPct(
    lightMap.get("--ui-bevel-depth"),
    CONTINUOUS_OVERRIDE_BOUNDS.bevelDepthPct
  )
  if (bevelPct !== undefined) {
    domains.finish.bevelDepthPct = bevelPct
  }

  const borderOpacityPct = parseBoundedPct(
    lightMap.get("--ui-border-opacity"),
    CONTINUOUS_OVERRIDE_BOUNDS.borderOpacityPct
  )
  if (borderOpacityPct !== undefined) {
    domains.finish.borderOpacityPct = borderOpacityPct
  }
}

export function parseThemeCss(
  css: string,
  options: ParseThemeCssOptions = {}
): ParsedThemeCss {
  const keys = keySetsFor(options.extraColorKeys ?? [])
  const warnings: string[] = []
  const domains: ParsedDomains = {
    color: {},
    typography: {},
    framing: {},
    finish: {},
    interaction: {},
    familyOverrides: {},
  }
  const componentOverrides: ThemeComponentOverrides = {}
  let presetId: string | null | undefined

  // Stage 1: pre-comment-strip `/* themercn-code: ... */` metadata recovery.
  const codeMatch = SHARE_CODE_COMMENT_RE.exec(css)
  if (codeMatch?.[1]) {
    const decoded = decodeShareCode(codeMatch[1])
    if (decoded.ok) {
      Object.assign(domains.color, {
        paletteId: decoded.color.paletteId,
        neutralTint: decoded.color.neutralTint,
        contrastLevel: decoded.color.contrastLevel,
        accentChroma: decoded.color.accentChroma,
        regionPolarity: decoded.color.regionPolarity,
        ...(decoded.color.hslAdjustments.hueShift !== 0 ||
        decoded.color.hslAdjustments.saturationScale !== 1 ||
        decoded.color.hslAdjustments.lightnessScale !== 1
          ? { hslAdjustments: decoded.color.hslAdjustments }
          : {}),
      })
      Object.assign(domains.typography, {
        pairing: decoded.typography.pairing,
        opticalTracking: decoded.typography.opticalTracking,
        ...(decoded.typography.typeScale !== undefined
          ? { typeScale: decoded.typography.typeScale }
          : {}),
        ...(decoded.typography.headingWeight !== undefined
          ? { headingWeight: decoded.typography.headingWeight }
          : {}),
        ...(decoded.typography.iconStroke !== undefined
          ? { iconStroke: decoded.typography.iconStroke }
          : {}),
      })
      Object.assign(domains.framing, {
        shell: decoded.framing.shell,
        envelope: decoded.framing.envelope,
        header: decoded.framing.header,
        footer: decoded.framing.footer,
        controlShape: decoded.framing.controlShape,
        density: decoded.framing.density,
        radiusMode: decoded.framing.radiusMode,
        ...(decoded.framing.cornerShape !== undefined
          ? { cornerShape: decoded.framing.cornerShape }
          : {}),
        ...(decoded.framing.framePad !== undefined
          ? { framePad: decoded.framing.framePad }
          : {}),
        ...(decoded.framing.radiusOuterPx !== undefined
          ? { radiusOuterPx: decoded.framing.radiusOuterPx }
          : {}),
        ...(decoded.framing.radiusInnerPx !== undefined
          ? { radiusInnerPx: decoded.framing.radiusInnerPx }
          : {}),
        ...(decoded.framing.segmentedGapPx !== undefined
          ? { segmentedGapPx: decoded.framing.segmentedGapPx }
          : {}),
      })
      const finishPins = { ...decoded.finish }
      delete finishPins.shadows
      Object.assign(domains.finish, finishPins)
      Object.assign(domains.interaction, decoded.interaction)
      for (const [family, values] of Object.entries(decoded.familyOverrides)) {
        if (values) {
          ;(domains.familyOverrides as Record<string, Record<string, unknown>>)[
            family
          ] = { ...values }
        }
      }
      presetId = decoded.presetId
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
    applyRootDataUiAttribute(attr, val, domains)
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

  const result: Record<Mode, Record<string, string>> = { light: {}, dark: {} }
  const ignored = new Set<string>()
  const dropped = new Set<string>()

  for (const d of declarations) {
    if (isIdentity(d.name, d.value)) continue
    if (d.theme && DERIVED_RADIUS_NAMES.has(d.name)) continue

    const familyTarget = CSS_VAR_TO_FAMILY.get(d.name)
    if (familyTarget) {
      if (!d.theme) {
        recordFamilyOverrideValue(
          domains.familyOverrides,
          familyTarget,
          d.mode,
          d.value
        )
      }
      continue
    }

    const componentTarget = CSS_VAR_TO_COMPONENT.get(d.name)
    if (componentTarget) {
      if (!d.theme) {
        recordComponentOverrideValue(
          componentOverrides,
          componentTarget,
          d.mode,
          d.value
        )
      }
      continue
    }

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

  recoverLayer3FromDerivedDecls(maps.light, domains)
  warnings.push(...dropped)

  // Partition flat CSS declarations cleanly into the 5 orthogonal domains.
  const lightColors: PartialThemeColorTokens = {}
  const darkColors: PartialThemeColorTokens = {}
  const fonts: Partial<ThemeFontSlots> = {}
  const darkFonts: Partial<ThemeFontSlots> = {}
  const shadowLight: Record<string, string> = {}
  const shadowDark: Record<string, string> = {}
  let hasShadows = false

  for (const [k, v] of Object.entries(result.light)) {
    if (FONT_KEYS.has(k)) {
      fonts[CSS_KEY_TO_FONT_SLOT[k as ThemeFontKey]] = v
    } else if (k === "radius") {
      domains.framing.radius = v
    } else if (k === "spacing") {
      domains.framing.spacing = v
    } else if (k === "letter-spacing") {
      domains.typography.letterSpacing = v
    } else if (k.startsWith("shadow-")) {
      shadowLight[k] = v
      hasShadows = true
    } else if (PURE_COLOR_KEYS.has(k) || keys.colors.has(k)) {
      lightColors[k] = v
    }
  }

  for (const [k, v] of Object.entries(result.dark)) {
    if (FONT_KEYS.has(k)) {
      const slot = CSS_KEY_TO_FONT_SLOT[k as ThemeFontKey]
      if (fonts[slot] === undefined) fonts[slot] = v
      else if (v !== fonts[slot]) darkFonts[slot] = v
    } else if (k === "radius" && domains.framing.radius === undefined) {
      domains.framing.radius = v
    } else if (k === "spacing" && domains.framing.spacing === undefined) {
      domains.framing.spacing = v
    } else if (
      k === "letter-spacing" &&
      domains.typography.letterSpacing === undefined
    ) {
      domains.typography.letterSpacing = v
    } else if (k.startsWith("shadow-")) {
      shadowDark[k] = v
      hasShadows = true
    } else if (PURE_COLOR_KEYS.has(k) || keys.colors.has(k)) {
      darkColors[k] = v
    }
  }

  if (Object.keys(lightColors).length > 0) domains.color.light = lightColors
  if (Object.keys(darkColors).length > 0) domains.color.dark = darkColors
  if (Object.keys(fonts).length > 0) domains.typography.fonts = fonts
  if (Object.keys(darkFonts).length > 0)
    domains.typography.darkFonts = darkFonts

  if (hasShadows) {
    const partialShadows: PartialCustomShadowScale = {}
    const blur = shadowLight["shadow-blur"] ?? shadowDark["shadow-blur"]
    const spread = shadowLight["shadow-spread"] ?? shadowDark["shadow-spread"]
    const offsetX =
      shadowLight["shadow-offset-x"] ?? shadowDark["shadow-offset-x"]
    const offsetY =
      shadowLight["shadow-offset-y"] ?? shadowDark["shadow-offset-y"]
    if (blur !== undefined) partialShadows.blur = blur
    if (spread !== undefined) partialShadows.spread = spread
    if (offsetX !== undefined) partialShadows.offsetX = offsetX
    if (offsetY !== undefined) partialShadows.offsetY = offsetY

    if (
      shadowLight["shadow-color"] !== undefined ||
      shadowLight["shadow-opacity"] !== undefined
    ) {
      partialShadows.light = {
        ...(shadowLight["shadow-color"] !== undefined
          ? { color: shadowLight["shadow-color"] }
          : {}),
        ...(shadowLight["shadow-opacity"] !== undefined
          ? { opacity: shadowLight["shadow-opacity"] }
          : {}),
      }
    }

    const darkOpacity =
      shadowDark["shadow-opacity"] !== undefined
        ? shadowDark["shadow-opacity"]
        : shadowLight["shadow-opacity"] !== undefined
          ? deriveDarkShadowOpacity(shadowLight["shadow-opacity"])
          : undefined
    const darkSpec: PartialCustomShadowScale["dark"] = {
      ...(shadowDark["shadow-color"] !== undefined
        ? { color: shadowDark["shadow-color"] }
        : {}),
      ...(darkOpacity !== undefined ? { opacity: darkOpacity } : {}),
      ...(shadowDark["shadow-blur"] !== undefined &&
      shadowDark["shadow-blur"] !== blur
        ? { blur: shadowDark["shadow-blur"] }
        : {}),
      ...(shadowDark["shadow-spread"] !== undefined &&
      shadowDark["shadow-spread"] !== spread
        ? { spread: shadowDark["shadow-spread"] }
        : {}),
      ...(shadowDark["shadow-offset-x"] !== undefined &&
      shadowDark["shadow-offset-x"] !== offsetX
        ? { offsetX: shadowDark["shadow-offset-x"] }
        : {}),
      ...(shadowDark["shadow-offset-y"] !== undefined &&
      shadowDark["shadow-offset-y"] !== offsetY
        ? { offsetY: shadowDark["shadow-offset-y"] }
        : {}),
    }
    if (Object.keys(darkSpec).length > 0) partialShadows.dark = darkSpec
    domains.finish.shadows = partialShadows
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
    color: domains.color,
    typography: domains.typography,
    framing: domains.framing,
    finish: domains.finish,
    interaction: domains.interaction,
    familyOverrides: domains.familyOverrides,
    componentOverrides,
    presetId,
    ignored: [...ignored],
    warnings: [...new Set(warnings)],
  }
}

function emptyParsed(warnings: string[] = []): ParsedThemeCss {
  return {
    color: {},
    typography: {},
    framing: {},
    finish: {},
    interaction: {},
    familyOverrides: {},
    componentOverrides: {},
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
      color: { ...decoded.color },
      typography: { ...decoded.typography },
      framing: { ...decoded.framing },
      finish: { ...decoded.finish },
      interaction: { ...decoded.interaction },
      familyOverrides: decoded.familyOverrides,
      componentOverrides: decoded.componentOverrides,
      presetId: decoded.presetId,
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
