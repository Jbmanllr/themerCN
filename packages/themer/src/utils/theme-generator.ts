// Adapted from tweakcn (Apache-2.0, github.com/jnsahaj/tweakcn @ a3b47b37); modified for themercn.
//
// Tailwind CSS v4-only `globals.css` (Full & Minimal Diff) and Next.js
// `layout.tsx` export generators for the 3-layer Theme engine.
//
// Contract:
// - Pure (no DOM, no storage, no network, ZERO `JSON.stringify`, ZERO
//   `isDeepEqual` — safe under ADR 0002 `Store action` limits).
// - `RADIUS_SCALE` matches shadcn v4's 7 multiplicative steps (`sm..4xl`) in
//   `packages/ui/src/styles/globals.css`; extended concentric geometry tokens
//   (`--radius-outer/inner/control/textarea/segment`) are emitted alongside
//   without altering the 7 stock steps or adding an extra xs step.
// - `STOCK_SHADCN_V4_BASELINE` matches `packages/ui/src/styles/globals.css`
//   verbatim and drives alpha-preserving (`formatHex8`) Minimal Diff omission.
// - Emits `"0 0 #0000"` shadow sentinels (never `"none"`) when shadow opacity
//   is `<= 0` so Tailwind v4 `--tw-shadow` composition stays intact.
// - Never emits `!important`, `data-themer*`, or local-primitive attrs
//   (`data-depth`, `data-grid`, `data-grid-marks`) on `<html>` (ADR 0004).
// - `A11Y_MEDIA_BLOCKS` is the single source of truth shared with
//   `registry-item-generator.ts`.
//
// See: packages/themer/ARCHITECTURE.md ("Export and import").

import { TRACKING_OFFSETS } from "../config/constants"
import {
  DEFAULT_COLOR_DOMAIN,
  DEFAULT_FINISH_DOMAIN,
  DEFAULT_FONT_SLOTS,
  DEFAULT_FRAMING_DOMAIN,
  DEFAULT_INTERACTION_DOMAIN,
  DEFAULT_TYPOGRAPHY_DOMAIN,
  defaultThemeState,
} from "../config/defaults"
import type {
  ColorFormat,
  CssExportMode,
  ThemeColorDomain,
  ThemeMode,
  ThemeState,
  ThemeTypographyDomain,
} from "../types"
import type { FontInfo } from "../types/fonts"
import {
  COMPONENT_OVERRIDE_REGISTRY,
  FAMILY_OVERRIDE_SCHEMA,
  type FamilyOverrideDescriptor,
} from "../types/slot-registry"
import {
  CSS_KEY_TO_FONT_SLOT,
  THEME_COLOR_KEYS,
  THEME_FONT_KEYS,
} from "../types/theme"
import {
  colorFormatter,
  isValidColor,
  normalizeColorForCompare,
} from "./color-converter"
import {
  BRIDGE_LAYERS_PRETTY_CSS,
  BRIDGE_LAYER_ORDER_CSS,
  BRIDGE_PROPERTIES_PRETTY_CSS,
} from "./css-bridge-export"
import { isSafeCssValue } from "./css-value-safety"
import {
  KNOWN_DERIVED_GLOBAL_PROPERTIES,
  computeThemeAttributes,
  deriveSurfaceProperties,
  hasOwnShadowsForMode,
  isModeBoundProperty,
} from "./derive-surface"
import { FALLBACK_FONTS } from "./font-catalog-data"
import {
  DEFAULT_FONT_WEIGHTS,
  getThemeFonts,
  resolveModeFonts,
} from "./font-names"
import { parseLength } from "./length"
import {
  SHADOW_CSS_ALIASES,
  SHADOW_SCALE_KEYS,
  getShadowMap,
  resolveModeShadowInputs,
  shadowInputValue,
  type ShadowMap,
} from "./shadows"
import { encodeShareCode } from "./share-code"

import {
  EXTENDED_RADIUS_TOKENS,
  EXTENDED_SURFACE_COLOR_KEYS,
  RADIUS_SCALE,
} from "./theme-scale-constants"

export { EXTENDED_RADIUS_TOKENS, EXTENDED_SURFACE_COLOR_KEYS, RADIUS_SCALE }

/** Derived elevation shadow tokens mapped into `@theme inline`. */
export const EXTENDED_SHADOW_KEYS = [
  "shadow-surface",
  "shadow-floating",
] as const

/** Derived inset shadow tokens mapped into `@theme inline`. */
export const INSET_SHADOW_KEYS = [
  "inset-shadow-well",
  "inset-shadow-specular",
] as const

const SHADOW_SENTINEL = "0 0 #0000"

/**
 * Exact stock shadcn v4 Neutral `:root` and `.dark` declarations from
 * `packages/ui/src/styles/globals.css`. Minimal Diff mode diffs the active
 * Theme against this baseline using alpha-preserving comparison.
 */
export const STOCK_SHADCN_V4_BASELINE: {
  readonly light: Readonly<Record<string, string>>
  readonly dark: Readonly<Record<string, string>>
} = {
  light: {
    background: "oklch(1 0 0)",
    foreground: "oklch(0.145 0 0)",
    card: "oklch(1 0 0)",
    "card-foreground": "oklch(0.145 0 0)",
    popover: "oklch(1 0 0)",
    "popover-foreground": "oklch(0.145 0 0)",
    primary: "oklch(0.205 0 0)",
    "primary-foreground": "oklch(0.985 0 0)",
    secondary: "oklch(0.97 0 0)",
    "secondary-foreground": "oklch(0.205 0 0)",
    muted: "oklch(0.97 0 0)",
    "muted-foreground": "oklch(0.556 0 0)",
    accent: "oklch(0.97 0 0)",
    "accent-foreground": "oklch(0.205 0 0)",
    destructive: "oklch(0.577 0.245 27.325)",
    border: "oklch(0.922 0 0)",
    input: "oklch(0.922 0 0)",
    ring: "oklch(0.708 0 0)",
    "chart-1": "oklch(0.87 0 0)",
    "chart-2": "oklch(0.556 0 0)",
    "chart-3": "oklch(0.439 0 0)",
    "chart-4": "oklch(0.371 0 0)",
    "chart-5": "oklch(0.269 0 0)",
    radius: "0.625rem",
    sidebar: "oklch(0.985 0 0)",
    "sidebar-foreground": "oklch(0.145 0 0)",
    "sidebar-primary": "oklch(0.205 0 0)",
    "sidebar-primary-foreground": "oklch(0.985 0 0)",
    "sidebar-accent": "oklch(0.97 0 0)",
    "sidebar-accent-foreground": "oklch(0.205 0 0)",
    "sidebar-border": "oklch(0.922 0 0)",
    "sidebar-ring": "oklch(0.708 0 0)",
  },
  dark: {
    background: "oklch(0.145 0 0)",
    foreground: "oklch(0.985 0 0)",
    card: "oklch(0.205 0 0)",
    "card-foreground": "oklch(0.985 0 0)",
    popover: "oklch(0.205 0 0)",
    "popover-foreground": "oklch(0.985 0 0)",
    primary: "oklch(0.922 0 0)",
    "primary-foreground": "oklch(0.205 0 0)",
    secondary: "oklch(0.269 0 0)",
    "secondary-foreground": "oklch(0.985 0 0)",
    muted: "oklch(0.269 0 0)",
    "muted-foreground": "oklch(0.708 0 0)",
    accent: "oklch(0.269 0 0)",
    "accent-foreground": "oklch(0.985 0 0)",
    destructive: "oklch(0.704 0.191 22.216)",
    border: "oklch(1 0 0 / 10%)",
    input: "oklch(1 0 0 / 15%)",
    ring: "oklch(0.556 0 0)",
    "chart-1": "oklch(0.87 0 0)",
    "chart-2": "oklch(0.556 0 0)",
    "chart-3": "oklch(0.439 0 0)",
    "chart-4": "oklch(0.371 0 0)",
    "chart-5": "oklch(0.269 0 0)",
    sidebar: "oklch(0.205 0 0)",
    "sidebar-foreground": "oklch(0.985 0 0)",
    "sidebar-primary": "oklch(0.488 0.243 264.376)",
    "sidebar-primary-foreground": "oklch(0.985 0 0)",
    "sidebar-accent": "oklch(0.269 0 0)",
    "sidebar-accent-foreground": "oklch(0.985 0 0)",
    "sidebar-border": "oklch(1 0 0 / 10%)",
    "sidebar-ring": "oklch(0.556 0 0)",
  },
}

/** Identifiers of the 6 automatic top-level A11y & input `@media` blocks. */
export type A11yMediaBlockId =
  | "reduced-motion"
  | "reduced-transparency"
  | "contrast-more"
  | "forced-colors"
  | "hover-none"
  | "pointer-coarse"

/** Structured top-level `@media` guardrail block shared by `globals.css` and `registry-item.json`. */
export interface A11yMediaBlock {
  readonly id: A11yMediaBlockId
  readonly params: string
  readonly rules: readonly {
    readonly selector: string
    readonly declarations: Readonly<Record<string, string>>
  }[]
}

/**
 * Single source of truth for top-level unlayered accessibility and input
 * capability `@media` guardrails. Every selector and value is canonical
 * single-line single-spaced double-quoted for `@shadcn/registry` idempotency.
 */
export const A11Y_MEDIA_BLOCKS: readonly A11yMediaBlock[] = [
  {
    id: "reduced-motion",
    params: "(prefers-reduced-motion: reduce)",
    rules: [
      {
        selector: "*, *::before, *::after",
        declarations: {
          "animation-duration": "0.01ms",
          "animation-iteration-count": "1",
          "transition-duration": "0.01ms",
          "scroll-behavior": "auto",
        },
      },
      {
        selector:
          ':where([data-slot="button"]:hover, [data-slot="button"]:active, [data-slot="card"][data-interactive]:hover)',
        declarations: {
          transform: "none",
        },
      },
    ],
  },
  {
    id: "reduced-transparency",
    params: "(prefers-reduced-transparency: reduce)",
    rules: [
      {
        selector: ':root, .dark, [data-ui-mode="light"], [data-ui-mode="dark"]',
        declarations: {
          "--material-blur": "0px",
          "--surface-floating": "var(--popover)",
          "--surface-tray": "var(--muted)",
        },
      },
      {
        selector:
          ':where([data-slot="card"], [data-frame="panel"], [data-slot="popover-content"], [data-slot="dialog-content"], [data-slot="sheet-content"], [data-slot="dropdown-menu-content"], [data-slot="tooltip-content"])',
        declarations: {
          "backdrop-filter": "none",
          "-webkit-backdrop-filter": "none",
          "background-color": "var(--popover)",
        },
      },
      {
        selector: ':where([data-slot="card"], [data-frame="panel"])',
        declarations: {
          "background-color": "var(--card)",
        },
      },
    ],
  },
  {
    id: "contrast-more",
    params: "(prefers-contrast: more)",
    rules: [
      {
        selector: ':root, .dark, [data-ui-mode="light"], [data-ui-mode="dark"]',
        declarations: {
          "--border-width": "max(1.5px, var(--ui-border-width-base, 1px))",
          "--border-subtle": "var(--foreground)",
          "--contrast-ring-border-width": "var(--border-width)",
          "--contrast-ring-shadow": "0 0 #0000",
        },
      },
      {
        selector:
          ':where([data-slot="button"], [data-slot="input"], [data-slot="textarea"], [data-slot="select-trigger"], [data-slot="dialog-content"], [data-slot="popover-content"])',
        declarations: {
          "border-width": "var(--border-width)",
          "border-style": "solid",
          "border-color": "var(--foreground)",
        },
      },
      {
        selector: ":where(:focus-visible)",
        declarations: {
          outline: "2px solid var(--ring)",
          "outline-offset": "2px",
          "box-shadow": "0 0 0 2px var(--background)",
        },
      },
      {
        selector:
          ':where([data-frame-part="section-break"][data-section-break="hatched"])',
        declarations: {
          "background-image": "none",
        },
      },
    ],
  },
  {
    id: "forced-colors",
    params: "(forced-colors: active)",
    rules: [
      {
        selector: ':root, .dark, [data-ui-mode="light"], [data-ui-mode="dark"]',
        declarations: {
          "--ui-stroke-transparent": "CanvasText",
        },
      },
      {
        selector:
          ':where([data-slot="card"], [data-frame="panel"], [data-slot="button"], [data-slot="input"], [data-slot="textarea"], [data-slot="select-trigger"], [data-slot="dialog-content"], [data-slot="popover-content"], [data-slot="sheet-content"], [data-slot="badge"], [data-depth="sunken"])',
        declarations: {
          border: "1px solid CanvasText",
          "box-shadow": "none",
        },
      },
      {
        selector: ":where(:focus-visible)",
        declarations: {
          outline: "2px solid Highlight",
          "outline-offset": "2px",
        },
      },
      {
        selector:
          ':where([data-frame-part="section-break"][data-section-break="hatched"])',
        declarations: {
          "background-image": "none",
        },
      },
    ],
  },
  {
    id: "hover-none",
    params: "(hover: none)",
    rules: [
      {
        selector:
          ':where([data-slot="button"]:hover, [data-slot="card"][data-interactive]:hover, [data-slot="tabs-trigger"]:hover)',
        declarations: {
          transform: "none",
        },
      },
    ],
  },
  {
    id: "pointer-coarse",
    params: "(pointer: coarse)",
    rules: [
      {
        selector:
          ':where([data-slot="button"], [data-slot="input"], [data-slot="select-trigger"], [data-slot="combobox-trigger"], [data-slot="tabs-trigger"], [data-slot="accordion-trigger"], [data-slot="dropdown-menu-item"], [data-slot="sidebar-menu-button"])',
        declarations: {
          "min-height": "44px",
        },
      },
      {
        selector: ':where([data-slot="button"][data-size^="icon"])',
        declarations: {
          "min-width": "44px",
          "min-height": "44px",
        },
      },
    ],
  },
]

/** Canonical Tier 2/3 CSS custom-property lists shared across CSS and registry exports. */
export const FAMILY_VAR_METADATA: {
  readonly all: readonly string[]
  readonly colorVars: ReadonlySet<string>
} = (() => {
  const all: string[] = []
  const colorVars = new Set<string>()
  for (const familySchema of Object.values(FAMILY_OVERRIDE_SCHEMA)) {
    for (const descriptor of Object.values(familySchema) as readonly (
      FamilyOverrideDescriptor | undefined
    )[]) {
      if (!descriptor || descriptor.kind !== "var") continue
      all.push(descriptor.cssVar)
      if (descriptor.valueType === "color") {
        colorVars.add(descriptor.cssVar)
      }
    }
  }
  for (const spec of Object.values(COMPONENT_OVERRIDE_REGISTRY)) {
    for (const descriptor of Object.values(spec.tokens)) {
      all.push(descriptor.cssVar)
      if (descriptor.valueType === "color") {
        colorVars.add(descriptor.cssVar)
      }
    }
  }
  return { all, colorVars }
})()

/** Options controlling Tailwind v4 `globals.css` generation. */
export interface GenerateThemeCssOptions {
  /** Colour syntax for emitted colour tokens (default `"oklch"`). */
  colorFormat?: ColorFormat
  /** `"full"` standalone stylesheet or `"minimal"` diff against stock shadcn v4 (default `"full"`). */
  mode?: CssExportMode
  /** Host extra colour keys (`ThemerProps.extraColors`) to include when set. */
  extraColorKeys?: readonly string[]
  /** Emit `/* themercn-code: ... *\/` on line 1 for lossless Import CSS round-trip (default `true`). */
  includeShareCodeComment?: boolean
}

function radiusValue(factor: string | null): string {
  return factor ? `calc(var(--radius) * ${factor})` : "var(--radius)"
}

function readExtraColorValue(
  tokens: Readonly<Record<string, string | undefined>>,
  key: string
): string | null {
  if (!Object.hasOwn(tokens, key)) return null
  const raw = tokens[key]
  if (typeof raw !== "string") return null
  const trimmed = raw.trim()
  return trimmed ? trimmed : null
}

function safeCssDecl(prop: string, value: string): string | null {
  if (!isSafeCssValue(value)) return null
  return `  ${prop}: ${value};`
}

function pushSafeCssDecl(
  target: string[],
  prop: string,
  value: string
): boolean {
  const line = safeCssDecl(prop, value)
  if (!line) return false
  target.push(line)
  return true
}

/** Host extra colour keys set in either light or dark mode. */
export function exportedExtraKeys(
  color: Pick<ThemeColorDomain, "light" | "dark">,
  extraColorKeys: readonly string[]
): string[] {
  return extraColorKeys.filter(
    (key) =>
      readExtraColorValue(color.light, key) !== null ||
      readExtraColorValue(color.dark, key) !== null
  )
}

function isZeroTracking(value: string): boolean {
  const trimmed = value.trim()
  return trimmed === "0em" || trimmed === "0" || trimmed === "normal"
}

/** Whether Typography declares a non-zero letter-spacing value. */
export function hasLetterSpacing(
  typography: Pick<ThemeTypographyDomain, "letterSpacing">
): boolean {
  return !isZeroTracking(typography.letterSpacing)
}

function isZeroShadowOpacity(themeState: ThemeState, mode: ThemeMode): boolean {
  const raw = resolveModeShadowInputs(
    themeState.finish.shadows,
    mode
  ).opacity.trim()
  if (!raw) return false
  const parsed = Number.parseFloat(raw)
  return Number.isFinite(parsed) && parsed <= 0
}

/**
 * Per-mode shadow scale for Tailwind v4 exports: emits the `"0 0 #0000"`
 * sentinel (never `"none"`) when `shadow-opacity <= 0` so Tailwind v4's
 * 5-layer `--tw-shadow` composition stays intact.
 */
export function getExportShadowMap(
  themeState: ThemeState,
  mode: ThemeMode
): ShadowMap {
  if (isZeroShadowOpacity(themeState, mode)) {
    return {
      "shadow-2xs": SHADOW_SENTINEL,
      "shadow-xs": SHADOW_SENTINEL,
      "shadow-sm": SHADOW_SENTINEL,
      shadow: SHADOW_SENTINEL,
      "shadow-md": SHADOW_SENTINEL,
      "shadow-lg": SHADOW_SENTINEL,
      "shadow-xl": SHADOW_SENTINEL,
      "shadow-2xl": SHADOW_SENTINEL,
    }
  }
  return getShadowMap(themeState, mode)
}

/** Whether the Theme activates any non-default domain axis, Explicit Pin, shell, or Tier 2/3 override. */
function hasNonDefaultBridgeState(themeState: ThemeState): boolean {
  const { color, typography, framing, finish, interaction } = themeState
  if (
    color.neutralTint !== DEFAULT_COLOR_DOMAIN.neutralTint ||
    color.contrastLevel !== DEFAULT_COLOR_DOMAIN.contrastLevel ||
    color.accentChroma !== DEFAULT_COLOR_DOMAIN.accentChroma ||
    color.regionPolarity !== DEFAULT_COLOR_DOMAIN.regionPolarity
  ) {
    return true
  }
  if (
    typography.pairing !== DEFAULT_TYPOGRAPHY_DOMAIN.pairing ||
    typography.opticalTracking !== DEFAULT_TYPOGRAPHY_DOMAIN.opticalTracking ||
    typography.typeScale !== undefined ||
    typography.headingWeight !== undefined ||
    typography.iconStroke !== undefined
  ) {
    return true
  }
  if (
    framing.shell !== DEFAULT_FRAMING_DOMAIN.shell ||
    framing.envelope !== DEFAULT_FRAMING_DOMAIN.envelope ||
    framing.header !== DEFAULT_FRAMING_DOMAIN.header ||
    framing.footer !== DEFAULT_FRAMING_DOMAIN.footer ||
    framing.controlShape !== DEFAULT_FRAMING_DOMAIN.controlShape ||
    framing.density !== DEFAULT_FRAMING_DOMAIN.density ||
    framing.radiusMode !== DEFAULT_FRAMING_DOMAIN.radiusMode ||
    framing.cornerShape !== undefined ||
    framing.framePad !== undefined ||
    framing.radiusOuterPx !== undefined ||
    framing.radiusInnerPx !== undefined ||
    framing.segmentedGapPx !== undefined
  ) {
    return true
  }
  if (
    finish.profile !== DEFAULT_FINISH_DOMAIN.profile ||
    finish.fieldFill !== DEFAULT_FINISH_DOMAIN.fieldFill
  ) {
    return true
  }
  for (const [k, v] of Object.entries(finish)) {
    if (k !== "profile" && k !== "fieldFill" && v !== undefined) {
      return true
    }
  }
  if (
    interaction.motion !== DEFAULT_INTERACTION_DOMAIN.motion ||
    interaction.stateResponse !== undefined ||
    interaction.focusRing !== undefined
  ) {
    return true
  }
  for (const family of Object.values(themeState.familyOverrides)) {
    if (!family) continue
    for (const val of Object.values(family as Record<string, unknown>)) {
      if (val !== undefined) return true
    }
  }
  return Object.keys(themeState.componentOverrides).length > 0
}

/** Whether `a` and `b` represent the same colour (alpha-preserving). */
function colorsMatchStock(actual: string, stock: string | undefined): boolean {
  if (stock === undefined) return false
  return normalizeColorForCompare(actual) === normalizeColorForCompare(stock)
}

function formatFamilyVarValue(
  cssVar: string,
  value: string,
  formatColor: (color: string) => string
): string {
  if (FAMILY_VAR_METADATA.colorVars.has(cssVar) && isValidColor(value)) {
    return formatColor(value)
  }
  return value
}

/** Format selected `A11Y_MEDIA_BLOCKS` into clean top-level unlayered CSS. */
function formatA11yMediaBlocks(ids: readonly A11yMediaBlockId[]): string {
  const idSet = new Set<A11yMediaBlockId>(ids)
  const blocks: string[] = []
  for (const block of A11Y_MEDIA_BLOCKS) {
    if (!idSet.has(block.id)) continue
    const inner = block.rules
      .map((rule) => {
        const decls = Object.entries(rule.declarations)
          .map(([prop, val]) => `    ${prop}: ${val};`)
          .join("\n")
        return `  ${rule.selector} {\n${decls}\n  }`
      })
      .join("\n")
    blocks.push(`@media ${block.params} {\n${inner}\n}`)
  }
  return blocks.join("\n\n")
}

/** Choose which A11y `@media` blocks apply in Minimal Diff mode. */
function selectMinimalA11yBlocks(
  themeState: ThemeState,
  includeBridge: boolean
): A11yMediaBlockId[] {
  const { physics } = deriveSurfaceProperties(themeState, "light")
  const selected: A11yMediaBlockId[] = []
  const hasTransforms =
    physics.stateResponse === "lift" ||
    physics.stateResponse === "press-depress"

  if (
    includeBridge &&
    (themeState.interaction.motion !== "instant" || hasTransforms)
  ) {
    selected.push("reduced-motion")
  }
  if (physics.material !== "opaque") {
    selected.push("reduced-transparency")
  }
  if (includeBridge) {
    selected.push("contrast-more")
    selected.push("forced-colors")
  }
  if (hasTransforms) {
    selected.push("hover-none")
  }
  if (includeBridge) {
    selected.push("pointer-coarse")
  }
  return selected
}

const CUSTOM_VARIANT_DARK_CSS = `@custom-variant dark {
  @scope (.dark, [data-ui-mode="dark"]) to ([data-ui-mode="light"]) {
    & {
      @slot;
    }
  }
}`
const LIGHT_MODE_SELECTOR = ':root, [data-ui-mode="light"]'
const DARK_MODE_SELECTOR = '.dark, [data-ui-mode="dark"]'
const ISLAND_COLOR_SCHEME_CSS = `[data-ui-mode="light"] {\n  color-scheme: light;\n}\n\n[data-ui-mode="dark"] {\n  color-scheme: dark;\n}`

function formatModeBlock(
  selector: typeof LIGHT_MODE_SELECTOR | typeof DARK_MODE_SELECTOR,
  decls: readonly string[]
): string {
  if (decls.length === 0) return ""
  return `${selector} {\n${decls.join("\n")}\n}`
}

function collectFamilyEntries(
  derivedProps: Readonly<Record<string, string>>,
  otherDerivedProps: Readonly<Record<string, string>>,
  mode: ThemeMode,
  formatColor: (color: string) => string,
  themeState: Pick<ThemeState, "color">
): string[] {
  const lines: string[] = []
  for (const cssVar of FAMILY_VAR_METADATA.all) {
    const value = derivedProps[cssVar]
    const otherValue = otherDerivedProps[cssVar]
    if (value !== undefined) {
      if (
        mode === "dark" &&
        otherValue === value &&
        !isModeBoundProperty(cssVar, value, themeState)
      ) {
        continue
      }
      pushSafeCssDecl(
        lines,
        cssVar,
        formatFamilyVarValue(cssVar, value, formatColor)
      )
    } else if (otherValue !== undefined) {
      lines.push(`  ${cssVar}: initial;`)
    }
  }
  return lines
}

function buildFullModeBlock(
  themeState: ThemeState,
  mode: ThemeMode,
  formatColor: (color: string) => string,
  extraColorKeys: readonly string[]
): string {
  const modeColors = themeState.color[mode]
  const lightFonts = resolveModeFonts(themeState.typography, "light")
  const modeFonts = resolveModeFonts(themeState.typography, mode)
  const derived = deriveSurfaceProperties(themeState, mode)
  const otherDerived = deriveSurfaceProperties(
    themeState,
    mode === "dark" ? "light" : "dark"
  )
  const decls: string[] = []
  if (mode === "light") {
    decls.push("  --themer-tier-a-radii: 1;")
  }

  // 1. 32 shadcn colour tokens (applying region polarity overrides in place so no key duplicates)
  for (const key of THEME_COLOR_KEYS) {
    const raw =
      derived.properties[`--${key}`] !== undefined
        ? derived.properties[`--${key}`]!
        : modeColors[key]
    pushSafeCssDecl(decls, `--${key}`, formatColor(raw))
  }

  // 2. Host extra colours set in either mode (with opposing-mode `initial` reset)
  for (const key of exportedExtraKeys(themeState.color, extraColorKeys)) {
    const val = readExtraColorValue(modeColors, key)
    if (val !== null) {
      pushSafeCssDecl(decls, `--${key}`, formatColor(val))
    } else {
      decls.push(`  --${key}: initial;`)
    }
  }

  // 3. 4 font stacks (all 4 in light; sparse darkFonts overrides in dark)
  for (const key of THEME_FONT_KEYS) {
    const slot = CSS_KEY_TO_FONT_SLOT[key]
    if (mode === "dark" && modeFonts[slot].trim() === lightFonts[slot].trim()) {
      continue
    }
    pushSafeCssDecl(decls, `--${key}`, modeFonts[slot])
  }

  // 4. Radius, optional custom shadow params/scale, tracking, spacing
  if (mode === "light") {
    pushSafeCssDecl(decls, "--radius", themeState.framing.radius)
  }
  if (themeState.finish.shadows !== undefined) {
    const shadowInputs = resolveModeShadowInputs(
      themeState.finish.shadows,
      mode
    )
    for (const [alias, key] of SHADOW_CSS_ALIASES) {
      const raw = shadowInputValue(shadowInputs, key)
      const value = key === "shadow-color" ? formatColor(raw) : raw
      pushSafeCssDecl(decls, `--shadow-${alias}`, value)
    }
    const shadowMap = getExportShadowMap(themeState, mode)
    for (const key of SHADOW_SCALE_KEYS) {
      pushSafeCssDecl(decls, `--${key}`, shadowMap[key])
    }
  }
  if (mode === "light") {
    pushSafeCssDecl(
      decls,
      "--tracking-normal",
      themeState.typography.letterSpacing
    )
    pushSafeCssDecl(decls, "--spacing", themeState.framing.spacing)
  }

  // 5. Derived semantic tokens (all in light; dark-divergent, mode-bound, + opposing-mode `initial` resets)
  for (const prop of KNOWN_DERIVED_GLOBAL_PROPERTIES) {
    const value = derived.properties[prop]
    const otherValue = otherDerived.properties[prop]
    if (value !== undefined) {
      if (
        mode === "dark" &&
        otherValue === value &&
        !isModeBoundProperty(prop, value, themeState)
      ) {
        continue
      }
      pushSafeCssDecl(decls, prop, value)
    } else if (otherValue !== undefined) {
      decls.push(`  ${prop}: initial;`)
    }
  }

  // 6. Active Component Family & Tier 3 Component override vars (omitted when untouched)
  const familyLines = collectFamilyEntries(
    derived.properties,
    otherDerived.properties,
    mode,
    formatColor,
    themeState
  )
  if (familyLines.length > 0) {
    decls.push("")
    decls.push("  /* Component Family overrides */")
    decls.push(...familyLines)
  }

  return formatModeBlock(
    mode === "dark" ? DARK_MODE_SELECTOR : LIGHT_MODE_SELECTOR,
    decls
  )
}

function buildFullThemeInline(
  themeState: ThemeState,
  extraColorKeys: readonly string[]
): string {
  const colorLines = [
    ...THEME_COLOR_KEYS.map((key) => `  --color-${key}: var(--${key});`),
    ...exportedExtraKeys(themeState.color, extraColorKeys).map(
      (key) => `  --color-${key}: var(--${key});`
    ),
    ...EXTENDED_SURFACE_COLOR_KEYS.map(
      (key) => `  --color-${key}: var(--${key});`
    ),
  ]
  const fontLines = THEME_FONT_KEYS.map((key) => `  --${key}: var(--${key});`)
  const radiusLines = [
    ...RADIUS_SCALE.map(
      ([size, factor]) =>
        `  --radius-${size}: var(--_ui-r-${size}, ${radiusValue(factor)});`
    ),
    ...EXTENDED_RADIUS_TOKENS.map((token) =>
      token === "outer"
        ? `  --radius-outer: var(--radius-outer);`
        : `  --radius-${token}: var(--radius-${token});`
    ),
  ]
  const shadowLines = [
    ...(themeState.finish.shadows !== undefined
      ? SHADOW_SCALE_KEYS.map((key) => `  --${key}: var(--${key});`)
      : []),
    ...EXTENDED_SHADOW_KEYS.map((key) => `  --${key}: var(--${key});`),
    ...INSET_SHADOW_KEYS.map((key) => `  --${key}: var(--${key});`),
  ]
  const sections = [
    colorLines.join("\n"),
    fontLines.join("\n"),
    radiusLines.join("\n"),
    shadowLines.join("\n"),
  ]
  if (hasLetterSpacing(themeState.typography)) {
    const trackingLines = TRACKING_OFFSETS.flatMap(([name, offset]) =>
      offset
        ? [`  --tracking-${name}: calc(var(--tracking-normal) ${offset});`]
        : []
    )
    sections.push(trackingLines.join("\n"))
  }

  return `@theme inline {\n${sections.join("\n\n")}\n}`
}

function buildMinimalDiffCss(
  themeState: ThemeState,
  formatColor: (color: string) => string,
  extraColorKeys: readonly string[],
  headerComment: string | null
): string {
  const includeBridge = hasNonDefaultBridgeState(themeState)
  const lightDerived = deriveSurfaceProperties(themeState, "light")
  const darkDerived = deriveSurfaceProperties(themeState, "dark")
  const defaultLightDerived = deriveSurfaceProperties(
    defaultThemeState,
    "light"
  )
  const defaultDarkDerived = deriveSurfaceProperties(defaultThemeState, "dark")

  const lightDecls: string[] = []
  const darkDecls: string[] = []
  const addedThemeInline: string[] = []
  const emittedFonts = new Set<string>()
  const emittedDerived = new Set<string>()
  let emittedShadowScale = false

  // 1. Colours diffed against STOCK_SHADCN_V4_BASELINE (alpha-preserving)
  for (const key of THEME_COLOR_KEYS) {
    const lightRaw =
      lightDerived.properties[`--${key}`] !== undefined
        ? lightDerived.properties[`--${key}`]!
        : themeState.color.light[key]
    if (!colorsMatchStock(lightRaw, STOCK_SHADCN_V4_BASELINE.light[key])) {
      pushSafeCssDecl(lightDecls, `--${key}`, formatColor(lightRaw))
    }
    const darkRaw =
      darkDerived.properties[`--${key}`] !== undefined
        ? darkDerived.properties[`--${key}`]!
        : themeState.color.dark[key]
    if (!colorsMatchStock(darkRaw, STOCK_SHADCN_V4_BASELINE.dark[key])) {
      pushSafeCssDecl(darkDecls, `--${key}`, formatColor(darkRaw))
    }
  }

  // 2. Host extra colours (with opposing-mode `initial` reset for one-mode extras)
  const activeExtras = exportedExtraKeys(themeState.color, extraColorKeys)
  for (const key of activeExtras) {
    const lightExtra = readExtraColorValue(themeState.color.light, key)
    const darkExtra = readExtraColorValue(themeState.color.dark, key)
    if (lightExtra !== null) {
      pushSafeCssDecl(lightDecls, `--${key}`, formatColor(lightExtra))
    } else {
      lightDecls.push(`  --${key}: initial;`)
    }
    if (darkExtra !== null) {
      pushSafeCssDecl(darkDecls, `--${key}`, formatColor(darkExtra))
    } else {
      darkDecls.push(`  --${key}: initial;`)
    }
    addedThemeInline.push(`  --color-${key}: var(--${key});`)
  }

  // 3. Fonts (omit untouched system stacks; always emit light anchor when dark diverges)
  const lightFonts = resolveModeFonts(themeState.typography, "light")
  const darkFonts = resolveModeFonts(themeState.typography, "dark")
  for (const key of THEME_FONT_KEYS) {
    const slot = CSS_KEY_TO_FONT_SLOT[key]
    const lightVal = lightFonts[slot]
    const darkVal = darkFonts[slot]
    const defaultVal = DEFAULT_FONT_SLOTS[slot]
    const lightChanged = lightVal.trim() !== defaultVal.trim()
    const darkDiverges = darkVal.trim() !== lightVal.trim()
    if (lightChanged || darkDiverges) {
      if (pushSafeCssDecl(lightDecls, `--${key}`, lightVal)) {
        emittedFonts.add(key)
      }
    }
    if (darkDiverges) {
      if (pushSafeCssDecl(darkDecls, `--${key}`, darkVal)) {
        emittedFonts.add(key)
      }
    }
  }
  for (const key of THEME_FONT_KEYS) {
    if (key !== "font-sans" && emittedFonts.has(key)) {
      addedThemeInline.push(`  --${key}: var(--${key});`)
    }
  }

  // 4. Geometry (radius, spacing, tracking)
  const stockRadiusPx = parseLength(
    STOCK_SHADCN_V4_BASELINE.light.radius!,
    "px",
    10
  )
  const radiusPx = parseLength(themeState.framing.radius, "px", stockRadiusPx)
  if (Math.abs(radiusPx - stockRadiusPx) > 1e-4) {
    pushSafeCssDecl(lightDecls, "--radius", themeState.framing.radius)
  }

  const stockSpacingPx = parseLength(DEFAULT_FRAMING_DOMAIN.spacing, "px", 4)
  const spacingPx = parseLength(
    themeState.framing.spacing,
    "px",
    stockSpacingPx
  )
  if (Math.abs(spacingPx - stockSpacingPx) > 1e-4) {
    pushSafeCssDecl(lightDecls, "--spacing", themeState.framing.spacing)
  }

  if (!isZeroTracking(themeState.typography.letterSpacing)) {
    pushSafeCssDecl(
      lightDecls,
      "--tracking-normal",
      themeState.typography.letterSpacing
    )
  }

  // 5. Shadows (emit per mode only when that mode diverges from stock defaults)
  for (const mode of ["light", "dark"] as const) {
    if (!hasOwnShadowsForMode(themeState.finish.shadows, mode)) continue
    const target = mode === "light" ? lightDecls : darkDecls
    const shadowInputs = resolveModeShadowInputs(
      themeState.finish.shadows,
      mode
    )
    for (const [alias, key] of SHADOW_CSS_ALIASES) {
      const raw = shadowInputValue(shadowInputs, key)
      const value = key === "shadow-color" ? formatColor(raw) : raw
      pushSafeCssDecl(target, `--shadow-${alias}`, value)
    }
    const shadowMap = getExportShadowMap(themeState, mode)
    for (const key of SHADOW_SCALE_KEYS) {
      pushSafeCssDecl(target, `--${key}`, shadowMap[key])
    }
    emittedShadowScale = true
  }

  // 6. Derived Layer 2/3 tokens (all emitted when bridge is active; otherwise only non-default ones like yellow-ink link)
  for (const prop of KNOWN_DERIVED_GLOBAL_PROPERTIES) {
    const lightVal = lightDerived.properties[prop]
    const darkVal = darkDerived.properties[prop]
    const lightChanged = lightVal !== defaultLightDerived.properties[prop]
    const darkChanged = darkVal !== defaultDarkDerived.properties[prop]
    if (lightVal !== undefined && (includeBridge || lightChanged)) {
      if (pushSafeCssDecl(lightDecls, prop, lightVal)) {
        emittedDerived.add(prop)
      }
    } else if (
      lightVal === undefined &&
      darkVal !== undefined &&
      (includeBridge || darkChanged)
    ) {
      lightDecls.push(`  ${prop}: initial;`)
    }
    if (
      darkVal !== undefined &&
      ((darkVal !== lightVal && (includeBridge || darkChanged)) ||
        (isModeBoundProperty(prop, darkVal, themeState) &&
          (includeBridge || lightChanged || darkChanged)))
    ) {
      if (pushSafeCssDecl(darkDecls, prop, darkVal)) {
        emittedDerived.add(prop)
      }
    } else if (
      darkVal === undefined &&
      lightVal !== undefined &&
      (includeBridge || lightChanged)
    ) {
      darkDecls.push(`  ${prop}: initial;`)
    }
  }

  // 7. Scoped Component Family & Tier 3 Component override vars
  const lightFamilyLines = collectFamilyEntries(
    lightDerived.properties,
    darkDerived.properties,
    "light",
    formatColor,
    themeState
  )
  const darkFamilyLines = collectFamilyEntries(
    darkDerived.properties,
    lightDerived.properties,
    "dark",
    formatColor,
    themeState
  )
  if (lightFamilyLines.length > 0) {
    lightDecls.push("")
    lightDecls.push("  /* Component Family overrides */")
    lightDecls.push(...lightFamilyLines)
  }
  if (darkFamilyLines.length > 0) {
    darkDecls.push("")
    darkDecls.push("  /* Component Family overrides */")
    darkDecls.push(...darkFamilyLines)
  }

  // 8. Added `@theme inline` mappings (omit stock 32 colors; emit Tier A radii when bridge active)
  for (const key of EXTENDED_SURFACE_COLOR_KEYS) {
    if (emittedDerived.has(`--${key}`)) {
      addedThemeInline.push(`  --color-${key}: var(--${key});`)
    }
  }
  if (includeBridge) {
    lightDecls.push("  --themer-tier-a-radii: 1;")
    for (const [size, factor] of RADIUS_SCALE) {
      addedThemeInline.push(
        `  --radius-${size}: var(--_ui-r-${size}, ${radiusValue(factor)});`
      )
    }
  }
  for (const token of EXTENDED_RADIUS_TOKENS) {
    if (emittedDerived.has(`--radius-${token}`)) {
      addedThemeInline.push(`  --radius-${token}: var(--radius-${token});`)
    }
  }
  if (emittedShadowScale) {
    for (const key of SHADOW_SCALE_KEYS) {
      addedThemeInline.push(`  --${key}: var(--${key});`)
    }
  }
  for (const key of [...EXTENDED_SHADOW_KEYS, ...INSET_SHADOW_KEYS]) {
    if (emittedDerived.has(`--${key}`)) {
      addedThemeInline.push(`  --${key}: var(--${key});`)
    }
  }
  if (hasLetterSpacing(themeState.typography)) {
    for (const [name, offset] of TRACKING_OFFSETS) {
      if (offset) {
        addedThemeInline.push(
          `  --tracking-${name}: calc(var(--tracking-normal) ${offset});`
        )
      }
    }
  }

  const sections: string[] = []
  if (headerComment) sections.push(headerComment)
  const lightBlock = formatModeBlock(LIGHT_MODE_SELECTOR, lightDecls)
  const darkBlock = formatModeBlock(DARK_MODE_SELECTOR, darkDecls)
  if (darkBlock || includeBridge) {
    sections.push(CUSTOM_VARIANT_DARK_CSS)
  }
  if (includeBridge) {
    sections.push(BRIDGE_LAYER_ORDER_CSS)
    sections.push(BRIDGE_PROPERTIES_PRETTY_CSS)
  }
  if (lightBlock) sections.push(lightBlock)
  if (darkBlock) sections.push(darkBlock)
  if (lightBlock || darkBlock) {
    sections.push(ISLAND_COLOR_SCHEME_CSS)
  }
  if (addedThemeInline.length > 0) {
    sections.push(`@theme inline {\n${addedThemeInline.join("\n")}\n}`)
  }
  if (includeBridge) {
    sections.push(BRIDGE_LAYERS_PRETTY_CSS)
  }
  const a11yIds = selectMinimalA11yBlocks(themeState, includeBridge)
  if (a11yIds.length > 0) {
    sections.push(formatA11yMediaBlocks(a11yIds))
  }

  return sections.join("\n\n")
}

/**
 * Generates a Tailwind CSS v4 `globals.css` stylesheet in either `"full"`
 * (standalone) or `"minimal"` (diff against stock shadcn v4) mode.
 */
export function generateThemeCss(
  themeState: ThemeState,
  options: GenerateThemeCssOptions = {}
): string {
  const {
    colorFormat = "oklch",
    mode = "full",
    extraColorKeys = [],
    includeShareCodeComment = true,
  } = options

  const formatColor = (color: string) => colorFormatter(color, colorFormat)
  const shareCode = includeShareCodeComment ? encodeShareCode(themeState) : null
  const headerComment = shareCode
    ? `/* themercn-code: ${shareCode.full ?? shareCode.compact} */`
    : null

  if (mode === "minimal") {
    return buildMinimalDiffCss(
      themeState,
      formatColor,
      extraColorKeys,
      headerComment
    )
  }

  const lightBlock = buildFullModeBlock(
    themeState,
    "light",
    formatColor,
    extraColorKeys
  )
  const darkBlock = buildFullModeBlock(
    themeState,
    "dark",
    formatColor,
    extraColorKeys
  )
  const themeInline = buildFullThemeInline(themeState, extraColorKeys)
  const bodyLetterSpacing = hasLetterSpacing(themeState.typography)
    ? "\n    letter-spacing: var(--tracking-normal);"
    : ""
  const baseLayer = `@layer base {
  * {
    @apply border-border outline-ring/50;
  }
  body {
    @apply bg-background text-foreground;${bodyLetterSpacing}
  }
  ::selection {
    background-color: color-mix(in oklab, var(--primary) 20%, transparent);
    color: var(--foreground);
  }
  table, [data-slot="table"], [data-tabular] {
    font-variant-numeric: tabular-nums;
  }
}`

  const allA11yIds = A11Y_MEDIA_BLOCKS.map((entry) => entry.id)
  const sections: string[] = []
  const preamble = `@import "tailwindcss";\n@import "tw-animate-css";\n@import "shadcn/tailwind.css";`
  if (headerComment) {
    sections.push(`${headerComment}\n${preamble}`)
  } else {
    sections.push(preamble)
  }
  sections.push(CUSTOM_VARIANT_DARK_CSS)
  sections.push(BRIDGE_LAYER_ORDER_CSS)
  sections.push(BRIDGE_PROPERTIES_PRETTY_CSS)
  sections.push(lightBlock)
  sections.push(darkBlock)
  sections.push(ISLAND_COLOR_SCHEME_CSS)
  sections.push(themeInline)
  sections.push(baseLayer)
  sections.push(BRIDGE_LAYERS_PRETTY_CSS)
  sections.push(formatA11yMediaBlocks(allA11yIds))

  return sections.join("\n\n")
}

// Strict Google Font identifier validation: all valid `next/font/google`
// exports are ASCII alphanumeric + spaces converting cleanly to a JS identifier.
const SAFE_GOOGLE_FONT_FAMILY_RE = /^[A-Za-z][A-Za-z0-9 ]*$/
const SAFE_JS_IDENTIFIER_RE = /^[A-Za-z][A-Za-z0-9_]*$/
const JS_RESERVED_IDENTIFIERS = new Set([
  "await",
  "break",
  "case",
  "catch",
  "class",
  "const",
  "continue",
  "debugger",
  "default",
  "delete",
  "do",
  "else",
  "enum",
  "export",
  "extends",
  "false",
  "finally",
  "for",
  "function",
  "if",
  "implements",
  "import",
  "in",
  "instanceof",
  "interface",
  "let",
  "new",
  "null",
  "package",
  "private",
  "protected",
  "public",
  "return",
  "static",
  "super",
  "switch",
  "this",
  "throw",
  "true",
  "try",
  "typeof",
  "var",
  "void",
  "while",
  "with",
  "yield",
])

function toSafeGoogleFontImportName(family: string): string | null {
  const trimmed = family.trim()
  if (!SAFE_GOOGLE_FONT_FAMILY_RE.test(trimmed)) return null
  const importName = trimmed.replace(/ +/g, "_")
  if (
    !SAFE_JS_IDENTIFIER_RE.test(importName) ||
    JS_RESERVED_IDENTIFIERS.has(importName.toLowerCase())
  ) {
    return null
  }
  return importName
}

// Lazy-built case-insensitive index of bundled Google Font metadata for
// non-variable `weight` emission in `generateLayoutCode`.
let fallbackFontIndex: Map<string, FontInfo> | null = null

function lookupFontMetadata(
  family: string,
  catalog?: readonly FontInfo[]
): FontInfo | undefined {
  const lower = family.toLowerCase()
  if (catalog) {
    const fromCatalog = catalog.find(
      (font) => font.family.toLowerCase() === lower
    )
    if (fromCatalog) return fromCatalog
  }
  if (!fallbackFontIndex) {
    fallbackFontIndex = new Map()
    for (const font of FALLBACK_FONTS) {
      fallbackFontIndex.set(font.family.toLowerCase(), font)
    }
  }
  return fallbackFontIndex.get(lower)
}

function buildFontWeightLine(
  family: string,
  catalog?: readonly FontInfo[]
): string {
  const info = lookupFontMetadata(family, catalog)
  if (!info) {
    // Non-bundled Google Font: emit safe `"400"` fallback so static fonts
    // always compile under `next/font/google`'s required `weight` option.
    return '\n  weight: "400",'
  }
  if (info.variable) return ""
  const preferred = DEFAULT_FONT_WEIGHTS.filter((weight) =>
    info.variants.includes(weight)
  )
  const weights = preferred.length > 0 ? preferred : [info.variants[0] ?? "400"]
  if (weights.length === 1) {
    return `\n  weight: "${weights[0]}",`
  }
  return `\n  weight: [${weights.map((weight) => `"${weight}"`).join(", ")}],`
}

/**
 * Build the complete canonical v2 ADR 0004 `<html>` `data-ui-*` attribute map
 * (`16` always-emitted including 3-token `data-ui-framing="e-* h-* f-*"` + up
 * to `3` conditional attributes: `data-ui-region-polarity`, `data-ui-shell`
 * omitted on `"auto"`, and canonically sorted `data-ui-families`).
 */
export function buildCanonicalV2HtmlAttributes(
  themeState: ThemeState
): Readonly<Record<string, string>> {
  return computeThemeAttributes(themeState)
}

export interface GenerateLayoutCodeOptions {
  /** Optional live Google Fonts catalog metadata for accurate static/variable weight emission. */
  fontCatalog?: readonly FontInfo[]
}

export function generateLayoutCode(
  themeState: ThemeState,
  options: GenerateLayoutCodeOptions = {}
): string {
  const googleFonts: {
    family: string
    importName: string
    varName: string
    cssVar: string
  }[] = []
  const divergentCssMappings: {
    cssVar: string
    lightVar: string | null
    darkVar: string | null
  }[] = []
  let hasSkippedCustomFonts = false

  const themeFonts = getThemeFonts(themeState.typography)
  const lightStacks = resolveModeFonts(themeState.typography, "light")
  const darkStacks = resolveModeFonts(themeState.typography, "dark")

  for (const key of THEME_FONT_KEYS) {
    const slot = CSS_KEY_TO_FONT_SLOT[key]
    const baseVarName = key.replace(/-(\w)/g, (_, char: string) =>
      char.toUpperCase()
    )
    const lightFamily = themeFonts.light[key]
    const darkFamily = themeFonts.dark[key]
    const lightImport = lightFamily
      ? toSafeGoogleFontImportName(lightFamily)
      : null
    const darkImport = darkFamily
      ? toSafeGoogleFontImportName(darkFamily)
      : null
    if ((lightFamily && !lightImport) || (darkFamily && !darkImport)) {
      hasSkippedCustomFonts = true
    }
    const slotDiverges = lightStacks[slot].trim() !== darkStacks[slot].trim()

    if (!slotDiverges) {
      if (!lightFamily || !lightImport) continue
      googleFonts.push({
        family: lightFamily,
        importName: lightImport,
        varName: baseVarName,
        cssVar: `--${key}`,
      })
      continue
    }

    // Mode-divergent slot: bind split `--font-*-light` / `--font-*-dark` variables
    // on `<html>` so `:root` and `.dark` in `globals.css` can reference them cleanly.
    let lightVar: string | null = null
    let darkVar: string | null = null
    if (lightFamily && lightImport) {
      lightVar = `--${key}-light`
      googleFonts.push({
        family: lightFamily,
        importName: lightImport,
        varName: `${baseVarName}Light`,
        cssVar: lightVar,
      })
    }
    if (darkFamily && darkImport) {
      darkVar = `--${key}-dark`
      googleFonts.push({
        family: darkFamily,
        importName: darkImport,
        varName: `${baseVarName}Dark`,
        cssVar: darkVar,
      })
    }
    if (lightVar || darkVar) {
      divergentCssMappings.push({ cssVar: `--${key}`, lightVar, darkVar })
    }
  }

  const htmlDataAttrs = hasNonDefaultBridgeState(themeState)
    ? Object.entries(buildCanonicalV2HtmlAttributes(themeState))
    : []

  const commentLines =
    htmlDataAttrs.length > 0
      ? [
          "// Static first-paint CSS Bridge parity: keep the root `data-ui-*` attributes",
          "// on `<html>` in sync with your exported `globals.css` (or mount",
          "// `<ThemerHeadScript />` alongside `<Themer>` for live runtime switching).",
          "// For adding custom fonts with other frameworks, see:",
          "// https://tailwindcss.com/docs/font-family",
        ]
      : [
          "// Static first-paint parity: the neutral baseline needs no root theme",
          "// attributes on `<html>` (mount `<ThemerHeadScript />` alongside `<Themer>`",
          "// when editing live). For custom fonts with other frameworks, see:",
          "// https://tailwindcss.com/docs/font-family",
        ]
  if (hasSkippedCustomFonts) {
    commentLines.push(
      "// Non-Google or custom font families remain in `globals.css` — load them via",
      "// `next/font/local` or `@font-face` if self-hosted."
    )
  }
  if (divergentCssMappings.length > 0) {
    commentLines.push(
      "// Mode-divergent font slots use split `--font-*-light` / `--font-*-dark`",
      "// variables on `<html>` so `:root` and `.dark` overrides in `globals.css` resolve cleanly:"
    )
    for (const mapping of divergentCssMappings) {
      if (mapping.lightVar) {
        commentLines.push(
          `//   :root { ${mapping.cssVar}: var(${mapping.lightVar}); }`
        )
      }
      if (mapping.darkVar) {
        commentLines.push(
          `//   .dark { ${mapping.cssVar}: var(${mapping.darkVar}); }`
        )
      }
    }
  }
  const comment = commentLines.join("\n")
  const hasFonts = googleFonts.length > 0

  const fontImportLine = hasFonts
    ? `\nimport { ${[...new Set(googleFonts.map((font) => font.importName))].join(", ")} } from "next/font/google";`
    : ""
  const fontConfigs = hasFonts
    ? `\n${googleFonts
        .map(
          (font) => `
const ${font.varName} = ${font.importName}({
  subsets: ["latin"],${buildFontWeightLine(font.family, options.fontCatalog)}
  variable: "${font.cssVar}",
});`
        )
        .join("\n")}\n`
    : "\n"
  const htmlFontClassAttr = hasFonts
    ? `className={\`${googleFonts.map((font) => `\${${font.varName}.variable}`).join(" ")}\`}`
    : null

  const htmlOpeningTag =
    htmlDataAttrs.length === 0
      ? htmlFontClassAttr
        ? `    <html lang="en" ${htmlFontClassAttr} suppressHydrationWarning>`
        : `    <html lang="en" suppressHydrationWarning>`
      : [
          `    <html`,
          `      lang="en"`,
          ...(htmlFontClassAttr ? [`      ${htmlFontClassAttr}`] : []),
          `      suppressHydrationWarning`,
          ...htmlDataAttrs.map(([attr, val]) => `      ${attr}="${val}"`),
          `    >`,
        ].join("\n")

  return `${comment}
import type { Metadata } from "next";${fontImportLine}
import "./globals.css";
${fontConfigs}export const metadata: Metadata = {
  title: "Create Next App",
  description: "Generated by create next app",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
${htmlOpeningTag}
      <body className="font-sans antialiased">
        {children}
      </body>
    </html>
  );
}`
}
