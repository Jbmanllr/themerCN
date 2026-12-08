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
import { defaultLightStyles, defaultThemeState } from "../config/defaults"
import type {
  ColorFormat,
  CssExportMode,
  ThemeEditorState,
  ThemeMode,
  ThemeStyles,
} from "../types"
import type { FontInfo } from "../types/fonts"
import { DEFAULT_DESIGN_AXES, DESIGN_AXIS_KEYS } from "../types/design-axes"
import {
  FAMILY_OVERRIDE_SCHEMA,
  type FamilyOverrideDescriptor,
} from "../types/families"
import { THEME_COLOR_KEYS, THEME_FONT_KEYS } from "../types/theme"
import {
  colorFormatter,
  isValidColor,
  normalizeColorForCompare,
} from "./color-converter"
import {
  BRIDGE_LAYERS_PRETTY_CSS,
  BRIDGE_LAYER_ORDER_CSS,
  BRIDGE_PROPERTIES_PRETTY_CSS,
} from "./css-bridge"
import {
  KNOWN_DERIVED_GLOBAL_PROPERTIES,
  computeThemeAttributes,
  deriveSurfaceProperties,
  hasOwnShadowsForMode,
} from "./derive-surface"
import { FALLBACK_FONTS } from "./font-catalog-data"
import { DEFAULT_FONT_WEIGHTS, getThemeFonts } from "./font-names"
import { parseLength } from "./length"
import {
  SHADOW_CSS_ALIASES,
  SHADOW_SCALE_KEYS,
  getShadowMap,
  type ShadowMap,
} from "./shadows"
import { encodeShareCode } from "./share-code"

/**
 * shadcn v4's multiplicative radius scale, as the previewed host and the
 * Themer's own CSS declare it (`packages/ui/src/styles/globals.css`,
 * `styles/themer.css`), so an export rounds like the preview; `null` is
 * `var(--radius)` itself.
 */
export const RADIUS_SCALE = [
  ["sm", "0.6"],
  ["md", "0.8"],
  ["lg", null],
  ["xl", "1.4"],
  ["2xl", "1.8"],
  ["3xl", "2.2"],
  ["4xl", "2.6"],
] as const

/** Extended concentric geometry radius tokens exported alongside `RADIUS_SCALE`. */
export const EXTENDED_RADIUS_TOKENS = [
  "outer",
  "inner",
  "control",
  "textarea",
  "segment",
] as const

/** Derived surface colour tokens mapped into `@theme inline` (`--color-surface-*`). */
export const EXTENDED_SURFACE_COLOR_KEYS = [
  "surface-tray",
  "surface-well",
  "surface-floating",
  "surface-hairline",
] as const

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
        selector: ":where(*, *::before, *::after)",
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
        selector: ":root, .dark",
        declarations: {
          "--material-blur": "0px",
          "--surface-floating": "var(--popover)",
          "--surface-tray": "var(--muted)",
        },
      },
      {
        selector:
          ':where([data-slot="card"], [data-slot="popover-content"], [data-slot="dialog-content"], [data-slot="sheet-content"], [data-slot="dropdown-menu-content"], [data-slot="tooltip-content"])',
        declarations: {
          "backdrop-filter": "none",
          "-webkit-backdrop-filter": "none",
          "background-color": "var(--popover)",
        },
      },
      {
        selector: ':where([data-slot="card"])',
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
        selector: ":root, .dark",
        declarations: {
          "--border-width": "max(1.5px, var(--border-width, 1px))",
        },
      },
      {
        selector:
          ':where([data-slot="card"], [data-slot="button"], [data-slot="input"], [data-slot="textarea"], [data-slot="select-trigger"], [data-slot="dialog-content"], [data-slot="popover-content"])',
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
    ],
  },
  {
    id: "forced-colors",
    params: "(forced-colors: active)",
    rules: [
      {
        selector: ":root, .dark",
        declarations: {
          "--ui-stroke-transparent": "CanvasText",
        },
      },
      {
        selector:
          ':where([data-slot="card"], [data-slot="button"], [data-slot="input"], [data-slot="textarea"], [data-slot="select-trigger"], [data-slot="dialog-content"], [data-slot="popover-content"], [data-slot="sheet-content"], [data-slot="badge"], [data-depth="sunken"])',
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

const FAMILY_COLOR_VAR_SET = (() => {
  const vars = new Set<string>()
  for (const familySchema of Object.values(FAMILY_OVERRIDE_SCHEMA)) {
    for (const descriptor of Object.values(familySchema) as readonly (
      FamilyOverrideDescriptor | undefined
    )[]) {
      if (!descriptor || descriptor.kind !== "var") continue
      if (
        !/(?:shadow|radius|width|height|pad|weight|spacing|gap)$/i.test(
          descriptor.cssVar
        )
      ) {
        vars.add(descriptor.cssVar)
      }
    }
  }
  return vars
})()

const FAMILY_ALL_VAR_LIST = (() => {
  const vars: string[] = []
  for (const familySchema of Object.values(FAMILY_OVERRIDE_SCHEMA)) {
    for (const descriptor of Object.values(familySchema) as readonly (
      FamilyOverrideDescriptor | undefined
    )[]) {
      if (descriptor?.kind === "var") vars.push(descriptor.cssVar)
    }
  }
  return vars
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

function setExtraKeys(
  styles: ThemeStyles,
  mode: ThemeMode,
  extraColorKeys: readonly string[]
): string[] {
  return extraColorKeys.filter((key) => Boolean(styles[mode][key]?.trim()))
}

/** Host extra colour keys set in either light or dark mode. */
export function exportedExtraKeys(
  styles: ThemeStyles,
  extraColorKeys: readonly string[]
): string[] {
  return extraColorKeys.filter(
    (key) =>
      Boolean(styles.light[key]?.trim()) || Boolean(styles.dark[key]?.trim())
  )
}

function modeLetterSpacing(styles: ThemeStyles, mode: ThemeMode): string {
  return (
    styles[mode]["letter-spacing"] ??
    defaultThemeState.styles[mode]["letter-spacing"]
  )
}

function isZeroTracking(value: string): boolean {
  const trimmed = value.trim()
  return trimmed === "0em" || trimmed === "0" || trimmed === "normal"
}

/** Whether either mode declares a non-zero letter-spacing value. */
export function hasLetterSpacing(styles: ThemeStyles): boolean {
  return (["light", "dark"] as const).some(
    (mode) => !isZeroTracking(modeLetterSpacing(styles, mode))
  )
}

function isZeroShadowOpacity(styles: ThemeStyles, mode: ThemeMode): boolean {
  const raw = styles[mode]["shadow-opacity"]?.trim()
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
  themeState: ThemeEditorState,
  mode: ThemeMode
): ShadowMap {
  if (isZeroShadowOpacity(themeState.styles, mode)) {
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

/** Whether the Theme activates any non-default Layer 2 axis, Layer 3 override, or Component Family override. */
export function hasNonDefaultBridgeState(
  themeState: ThemeEditorState
): boolean {
  for (const key of DESIGN_AXIS_KEYS) {
    if (themeState.axes[key] !== DEFAULT_DESIGN_AXES[key]) return true
  }
  for (const val of Object.values(themeState.overrides)) {
    if (val !== undefined) return true
  }
  for (const family of Object.values(themeState.familyOverrides)) {
    if (!family) continue
    for (const val of Object.values(family as Record<string, unknown>)) {
      if (val !== undefined) return true
    }
  }
  return false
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
  if (FAMILY_COLOR_VAR_SET.has(cssVar) && isValidColor(value)) {
    return formatColor(value)
  }
  return value
}

/** Format selected `A11Y_MEDIA_BLOCKS` into clean top-level unlayered CSS. */
export function formatA11yMediaBlocks(
  ids: readonly A11yMediaBlockId[]
): string {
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
export function selectMinimalA11yBlocks(
  themeState: ThemeEditorState,
  includeBridge: boolean
): A11yMediaBlockId[] {
  const { physics } = deriveSurfaceProperties(themeState, "light")
  const selected: A11yMediaBlockId[] = []
  const hasTransforms =
    physics.stateResponse === "lift" ||
    physics.stateResponse === "press-depress"

  if (
    includeBridge &&
    (themeState.axes.motion !== "instant" || hasTransforms)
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

function formatModeBlock(
  selector: ":root" | ".dark",
  decls: readonly string[]
): string {
  if (decls.length === 0) return ""
  return `${selector} {\n${decls.join("\n")}\n}`
}

function collectFamilyEntries(
  derivedProps: Readonly<Record<string, string>>,
  otherDerivedProps: Readonly<Record<string, string>> | null,
  formatColor: (color: string) => string
): string[] {
  const lines: string[] = []
  for (const cssVar of FAMILY_ALL_VAR_LIST) {
    const value = derivedProps[cssVar]
    if (value === undefined) continue
    if (otherDerivedProps && otherDerivedProps[cssVar] === value) continue
    lines.push(
      `  ${cssVar}: ${formatFamilyVarValue(cssVar, value, formatColor)};`
    )
  }
  return lines
}

function buildFullModeBlock(
  themeState: ThemeEditorState,
  mode: ThemeMode,
  formatColor: (color: string) => string,
  extraColorKeys: readonly string[]
): string {
  const { styles } = themeState
  const modeStyles = styles[mode]
  const derived = deriveSurfaceProperties(themeState, mode)
  const lightDerived =
    mode === "dark" ? deriveSurfaceProperties(themeState, "light") : null
  const decls: string[] = []

  // 1. 32 shadcn colour tokens (applying light-mode region polarity overrides in place so no key duplicates)
  for (const key of THEME_COLOR_KEYS) {
    const raw =
      mode === "light" && derived.properties[`--${key}`] !== undefined
        ? derived.properties[`--${key}`]!
        : modeStyles[key]
    decls.push(`  --${key}: ${formatColor(raw)};`)
  }

  // 2. Host extra colours set in this mode
  for (const key of setExtraKeys(styles, mode, extraColorKeys)) {
    decls.push(`  --${key}: ${formatColor(modeStyles[key]!.trim())};`)
  }

  // 3. 4 font stacks
  for (const key of THEME_FONT_KEYS) {
    const value =
      key === "font-heading"
        ? (modeStyles["font-heading"] ?? modeStyles["font-serif"])
        : modeStyles[key]
    decls.push(`  --${key}: ${value};`)
  }

  // 4. Radius, raw shadow params, shadow scale, tracking, spacing
  decls.push(`  --radius: ${modeStyles.radius};`)
  for (const [alias, key] of SHADOW_CSS_ALIASES) {
    const value =
      key === "shadow-color" ? formatColor(modeStyles[key]) : modeStyles[key]
    decls.push(`  --shadow-${alias}: ${value};`)
  }
  const shadowMap = getExportShadowMap(themeState, mode)
  for (const key of SHADOW_SCALE_KEYS) {
    decls.push(`  --${key}: ${shadowMap[key]};`)
  }
  decls.push(`  --tracking-normal: ${modeLetterSpacing(styles, mode)};`)
  decls.push(
    `  --spacing: ${modeStyles.spacing ?? defaultThemeState.styles[mode].spacing};`
  )

  // 5. Derived Layer 2/3 semantic tokens (all in `:root`; dark-divergent only in `.dark`)
  for (const prop of KNOWN_DERIVED_GLOBAL_PROPERTIES) {
    const value = derived.properties[prop]
    if (value === undefined) continue
    if (lightDerived && lightDerived.properties[prop] === value) continue
    decls.push(`  ${prop}: ${value};`)
  }

  // 6. Active Component Family override vars (omitted completely when untouched)
  const familyLines = collectFamilyEntries(
    derived.properties,
    lightDerived ? lightDerived.properties : null,
    formatColor
  )
  if (familyLines.length > 0) {
    decls.push("")
    decls.push("  /* Component Family overrides */")
    decls.push(...familyLines)
  }

  return formatModeBlock(mode === "dark" ? ".dark" : ":root", decls)
}

function buildFullThemeInline(
  styles: ThemeStyles,
  extraColorKeys: readonly string[]
): string {
  const colorLines = [
    ...THEME_COLOR_KEYS.map((key) => `  --color-${key}: var(--${key});`),
    ...exportedExtraKeys(styles, extraColorKeys).map(
      (key) => `  --color-${key}: var(--${key});`
    ),
    ...EXTENDED_SURFACE_COLOR_KEYS.map(
      (key) => `  --color-${key}: var(--${key});`
    ),
  ]
  const fontLines = THEME_FONT_KEYS.map((key) => `  --${key}: var(--${key});`)
  const radiusLines = [
    ...RADIUS_SCALE.map(
      ([size, factor]) => `  --radius-${size}: ${radiusValue(factor)};`
    ),
    ...EXTENDED_RADIUS_TOKENS.map((token) =>
      token === "outer"
        ? `  --radius-outer: var(--radius-outer);`
        : `  --radius-${token}: var(--radius-${token});`
    ),
  ]
  const shadowLines = [
    ...SHADOW_SCALE_KEYS.map((key) => `  --${key}: var(--${key});`),
    ...EXTENDED_SHADOW_KEYS.map((key) => `  --${key}: var(--${key});`),
    ...INSET_SHADOW_KEYS.map((key) => `  --${key}: var(--${key});`),
  ]
  const sections = [
    colorLines.join("\n"),
    fontLines.join("\n"),
    radiusLines.join("\n"),
    shadowLines.join("\n"),
  ]
  if (hasLetterSpacing(styles)) {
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
  themeState: ThemeEditorState,
  formatColor: (color: string) => string,
  extraColorKeys: readonly string[],
  headerComment: string | null
): string {
  const { styles } = themeState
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
        : styles.light[key]
    if (!colorsMatchStock(lightRaw, STOCK_SHADCN_V4_BASELINE.light[key])) {
      lightDecls.push(`  --${key}: ${formatColor(lightRaw)};`)
    }
    const darkRaw = styles.dark[key]
    if (!colorsMatchStock(darkRaw, STOCK_SHADCN_V4_BASELINE.dark[key])) {
      darkDecls.push(`  --${key}: ${formatColor(darkRaw)};`)
    }
  }

  // 2. Host extra colours
  for (const key of setExtraKeys(styles, "light", extraColorKeys)) {
    lightDecls.push(`  --${key}: ${formatColor(styles.light[key]!.trim())};`)
  }
  for (const key of setExtraKeys(styles, "dark", extraColorKeys)) {
    darkDecls.push(`  --${key}: ${formatColor(styles.dark[key]!.trim())};`)
  }
  for (const key of exportedExtraKeys(styles, extraColorKeys)) {
    addedThemeInline.push(`  --color-${key}: var(--${key});`)
  }

  // 3. Fonts (omit untouched system stacks; omit dark when equal to light)
  for (const key of THEME_FONT_KEYS) {
    const lightVal =
      key === "font-heading"
        ? (styles.light["font-heading"] ?? styles.light["font-serif"])
        : styles.light[key]
    const darkVal =
      key === "font-heading"
        ? (styles.dark["font-heading"] ?? styles.dark["font-serif"])
        : styles.dark[key]
    const defaultVal = defaultLightStyles[key]
    if (lightVal.trim() !== defaultVal.trim()) {
      lightDecls.push(`  --${key}: ${lightVal};`)
      emittedFonts.add(key)
    }
    if (darkVal.trim() !== lightVal.trim()) {
      darkDecls.push(`  --${key}: ${darkVal};`)
      emittedFonts.add(key)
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
  const lightRadiusPx = parseLength(styles.light.radius, "px", stockRadiusPx)
  const darkRadiusPx = parseLength(styles.dark.radius, "px", lightRadiusPx)
  if (Math.abs(lightRadiusPx - stockRadiusPx) > 1e-4) {
    lightDecls.push(`  --radius: ${styles.light.radius};`)
  }
  if (Math.abs(darkRadiusPx - lightRadiusPx) > 1e-4) {
    darkDecls.push(`  --radius: ${styles.dark.radius};`)
  }

  const stockSpacingPx = parseLength(defaultLightStyles.spacing, "px", 4)
  const lightSpacing = styles.light.spacing ?? defaultLightStyles.spacing
  const darkSpacing =
    styles.dark.spacing ?? defaultThemeState.styles.dark.spacing
  const lightSpacingPx = parseLength(lightSpacing, "px", stockSpacingPx)
  const darkSpacingPx = parseLength(darkSpacing, "px", lightSpacingPx)
  if (Math.abs(lightSpacingPx - stockSpacingPx) > 1e-4) {
    lightDecls.push(`  --spacing: ${lightSpacing};`)
  }
  if (Math.abs(darkSpacingPx - lightSpacingPx) > 1e-4) {
    darkDecls.push(`  --spacing: ${darkSpacing};`)
  }

  const lightTracking = modeLetterSpacing(styles, "light")
  const darkTracking = modeLetterSpacing(styles, "dark")
  if (!isZeroTracking(lightTracking)) {
    lightDecls.push(`  --tracking-normal: ${lightTracking};`)
  }
  if (darkTracking.trim() !== lightTracking.trim()) {
    darkDecls.push(`  --tracking-normal: ${darkTracking};`)
  }

  // 5. Shadows (emit per mode only when that mode diverges from stock defaults)
  for (const mode of ["light", "dark"] as const) {
    if (!hasOwnShadowsForMode(styles[mode], mode)) continue
    const target = mode === "light" ? lightDecls : darkDecls
    for (const [alias, key] of SHADOW_CSS_ALIASES) {
      const value =
        key === "shadow-color"
          ? formatColor(styles[mode][key])
          : styles[mode][key]
      target.push(`  --shadow-${alias}: ${value};`)
    }
    const shadowMap = getExportShadowMap(themeState, mode)
    for (const key of SHADOW_SCALE_KEYS) {
      target.push(`  --${key}: ${shadowMap[key]};`)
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
      lightDecls.push(`  ${prop}: ${lightVal};`)
      emittedDerived.add(prop)
    }
    if (
      darkVal !== undefined &&
      darkVal !== lightVal &&
      (includeBridge || darkChanged)
    ) {
      darkDecls.push(`  ${prop}: ${darkVal};`)
      emittedDerived.add(prop)
    }
  }

  // 7. Scoped Component Family override vars
  const lightFamilyLines = collectFamilyEntries(
    lightDerived.properties,
    null,
    formatColor
  )
  const darkFamilyLines = collectFamilyEntries(
    darkDerived.properties,
    lightDerived.properties,
    formatColor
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

  // 8. Added `@theme inline` mappings (omit stock 32 colors & 7 stock radii)
  for (const key of EXTENDED_SURFACE_COLOR_KEYS) {
    if (emittedDerived.has(`--${key}`)) {
      addedThemeInline.push(`  --color-${key}: var(--${key});`)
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
  if (hasLetterSpacing(styles)) {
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
  if (includeBridge) {
    sections.push(BRIDGE_LAYER_ORDER_CSS)
    sections.push(BRIDGE_PROPERTIES_PRETTY_CSS)
  }
  const lightBlock = formatModeBlock(":root", lightDecls)
  if (lightBlock) sections.push(lightBlock)
  const darkBlock = formatModeBlock(".dark", darkDecls)
  if (darkBlock) sections.push(darkBlock)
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
  themeState: ThemeEditorState,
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
  const themeInline = buildFullThemeInline(themeState.styles, extraColorKeys)
  const bodyLetterSpacing = hasLetterSpacing(themeState.styles)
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
  sections.push("@custom-variant dark (&:is(.dark *));")
  sections.push(BRIDGE_LAYER_ORDER_CSS)
  sections.push(BRIDGE_PROPERTIES_PRETTY_CSS)
  sections.push(lightBlock)
  sections.push(darkBlock)
  sections.push(themeInline)
  sections.push(baseLayer)
  sections.push(BRIDGE_LAYERS_PRETTY_CSS)
  sections.push(formatA11yMediaBlocks(allA11yIds))

  return sections.join("\n\n")
}

// Lazy-built case-insensitive index of bundled Google Font metadata for
// non-variable `weight` emission in `generateLayoutCode`.
let fallbackFontIndex: Map<string, FontInfo> | null = null

function lookupFontMetadata(family: string): FontInfo | undefined {
  if (!fallbackFontIndex) {
    fallbackFontIndex = new Map()
    for (const font of FALLBACK_FONTS) {
      fallbackFontIndex.set(font.family.toLowerCase(), font)
    }
  }
  return fallbackFontIndex.get(family.toLowerCase())
}

function buildFontWeightLine(family: string): string {
  const info = lookupFontMetadata(family)
  if (!info || info.variable) return ""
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
 * Returns ONLY non-default `data-ui-*` attributes for `<html>` (diffed
 * against `defaultThemeState`, strictly obeying ADR 0004).
 */
export function getNonDefaultHtmlAttributes(
  themeState: ThemeEditorState
): readonly (readonly [string, string])[] {
  const active = computeThemeAttributes(themeState)
  const defaults = computeThemeAttributes(defaultThemeState)
  const result: [string, string][] = []
  for (const [key, value] of Object.entries(active)) {
    if (!key.startsWith("data-ui-")) continue
    if (defaults[key] !== value) {
      result.push([key, value])
    }
  }
  return result
}

/**
 * Generates a Next.js App Router root `layout.tsx` that imports each Google
 * family named by light mode's font slots (auto-emitting `weight` for
 * non-variable families), binds `${font*.variable} font-sans antialiased` on
 * `<body>`, and stamps `suppressHydrationWarning` plus non-default `data-ui-*`
 * attributes on `<html>`.
 */
export function generateLayoutCode(themeState: ThemeEditorState): string {
  const googleFonts: {
    family: string
    importName: string
    varName: string
    cssVar: string
  }[] = []

  const lightFonts = getThemeFonts(themeState.styles).light
  for (const key of THEME_FONT_KEYS) {
    const fontFamily = lightFonts[key]
    if (!fontFamily) continue

    googleFonts.push({
      family: fontFamily,
      importName: fontFamily.replace(/ /g, "_"),
      varName: key.replace(/-(\w)/g, (_, char: string) => char.toUpperCase()),
      cssVar: `--${key}`,
    })
  }

  const comment = `// For adding custom fonts with other frameworks, see:\n// https://tailwindcss.com/docs/font-family`
  const hasFonts = googleFonts.length > 0

  const fontImportLine = hasFonts
    ? `\nimport { ${[...new Set(googleFonts.map((font) => font.importName))].join(", ")} } from "next/font/google";`
    : ""
  const fontConfigs = hasFonts
    ? `\n${googleFonts
        .map(
          (font) => `
const ${font.varName} = ${font.importName}({
  subsets: ["latin"],${buildFontWeightLine(font.family)}
  variable: "${font.cssVar}",
});`
        )
        .join("\n")}\n`
    : "\n"
  const bodyClassName = hasFonts
    ? `{\`${googleFonts.map((font) => `\${${font.varName}.variable}`).join(" ")} font-sans antialiased\`}`
    : `"font-sans antialiased"`

  const htmlDataAttrs = getNonDefaultHtmlAttributes(themeState)
  const htmlOpeningTag =
    htmlDataAttrs.length === 0
      ? `    <html lang="en" suppressHydrationWarning>`
      : [
          `    <html`,
          `      lang="en"`,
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
      <body className=${bodyClassName}>
        {children}
      </body>
    </html>
  );
}`
}
