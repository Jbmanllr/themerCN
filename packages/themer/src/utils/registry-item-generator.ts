// Universal custom `registry-item.json` generator for `npx shadcn@latest add ./<slug>.json`.
//
// Contract:
// - Pure (no DOM, no storage, no network); works for EVERY Theme (Flagship
//   Presets, customized Themes, Host Presets, edited tweakcn Presets).
// - Strictly obeys `@shadcn/registry` PostCSS idempotency rules:
//   - `"type": "registry:theme"` (enables `overwriteCssVars`).
//   - `cssVars.light` & `cssVars.dark` carry ONLY standard colour values + `radius`
//     (zero `color-mix()`, zero non-colour tokens).
//   - `cssVars.theme` carries `@theme inline` tokens (never `spacing` or `tracking-normal`).
//   - `css[":root"]` & `css[".dark"]` carry fonts, spacing, tracking, per-mode
//     shadows (`0 0 #0000` sentinel when off), derived Layer 2/3 tokens, and
//     ONLY active Component Family override vars.
//   - `css` reuses `BRIDGE_REGISTRY_CSS` (flat single-line double-quoted
//     selectors) and top-level `A11Y_MEDIA_BLOCKS` verbatim so Run 1 === Run 2
//     PostCSS merging is guaranteed.
//   - Top-level `@property --_ui-*` rules are emitted in companion
//     `themer-properties.css` (`"type": "registry:file"`) imported via
//     `'@import "./themer-properties.css"': {}` (never top-level `@property`
//     in `css`, which duplicates on re-run in `update-css.ts`).
//   - Optional Local Primitive TSX files (`<CardSurface>`, `<BentoGrid>`,
//     `<Well>`) emit as `"type": "registry:component"` targeting
//     `@components/themer/<name>.tsx`, auto-enabled when framing is
//     `detached` or `sleeve`.
// - Zero `!important`, zero `data-themer*` strings (ADR 0004).
//
// See: packages/themer/ARCHITECTURE.md ("Export and import").

import { TRACKING_OFFSETS } from "../config/constants"
import type {
  ColorFormat,
  PackageManager,
  ThemeMode,
  ThemeState,
} from "../types"
import { matchFramingRecipe } from "../types/design-axes"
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
import { colorFormatter, isValidColor } from "./color-converter"
import {
  BRIDGE_PROPERTIES_PRETTY_CSS,
  BRIDGE_REGISTRY_CSS,
  type BridgeRegistryCssTree,
} from "./css-bridge-export"
import {
  KNOWN_DERIVED_GLOBAL_PROPERTIES,
  deriveSurfaceProperties,
} from "./derive-surface"
import { resolveModeFonts } from "./font-names"
import {
  SHADOW_CSS_ALIASES,
  SHADOW_SCALE_KEYS,
  resolveModeShadowInputs,
} from "./shadows"
import { encodeShareCode } from "./share-code"
import {
  A11Y_MEDIA_BLOCKS,
  EXTENDED_RADIUS_TOKENS,
  EXTENDED_SHADOW_KEYS,
  EXTENDED_SURFACE_COLOR_KEYS,
  INSET_SHADOW_KEYS,
  RADIUS_SCALE,
  exportedExtraKeys,
  getExportShadowMap,
  hasLetterSpacing,
} from "./theme-generator"

/** Target directory prefix for companion `themer-properties.css`. */
export type RegistryCssTargetDir = "app" | "" | "styles"

/** File entry inside a shadcn `registry-item.json`. */
export interface RegistryItemFile {
  readonly path: string
  readonly target: string
  readonly type: "registry:file" | "registry:component"
  readonly content: string
}

/** Validated shadcn `registry:theme` JSON payload. */
export interface ShadcnRegistryThemeItem {
  readonly $schema: "https://ui.shadcn.com/schema/registry-item.json"
  readonly name: string
  readonly type: "registry:theme"
  readonly title: string
  readonly description: string
  readonly meta: {
    readonly shareCode: string
    readonly shareCodeCompact: string
  }
  readonly cssVars: {
    readonly theme: Record<string, string>
    readonly light: Record<string, string>
    readonly dark: Record<string, string>
  }
  readonly css: Record<string, string | BridgeRegistryCssTree>
  readonly files?: readonly RegistryItemFile[]
}

/** Options for `generateRegistryItem`. */
export interface GenerateRegistryItemOptions {
  /** Colour format for emitted colour tokens (default `"oklch"`). */
  colorFormat?: ColorFormat
  /** Host extra colour keys (`ThemerProps.extraColors`) to include when set. */
  extraColorKeys?: readonly string[]
  /** Whether the Theme has been modified away from its selected Preset. */
  isCustomized?: boolean
  /** Optional display title override for the Theme. */
  title?: string
  /** Target directory prefix for `themer-properties.css` (default `"app"`). */
  cssTargetDir?: RegistryCssTargetDir
  /** Bundle `<CardSurface>`, `<BentoGrid>`, and `<Well>` TSX files (default: auto for `detached`/`sleeve`). */
  includePrimitives?: boolean
}

/** Result of `generateRegistryItem`. */
export interface GeneratedRegistryItem {
  readonly item: ShadcnRegistryThemeItem
  readonly json: string
  readonly filename: string
  readonly needsPropertiesFile: boolean
  readonly command: (packageManager: PackageManager) => string
}

const FAMILY_VAR_METADATA = (() => {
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

const CARD_SURFACE_TSX = `import * as React from "react"
import { cn } from "@/lib/utils"

export type CardSurfaceProps = React.ComponentProps<"div">

export function CardSurface({ className, ...props }: CardSurfaceProps) {
  return (
    <div
      data-slot="card-surface"
      className={cn(
        "group/card-surface flex flex-col gap-(--card-spacing) has-[>img:first-child]:pt-0",
        className
      )}
      {...props}
    />
  )
}
`

const BENTO_GRID_TSX = `import * as React from "react"
import { cn } from "@/lib/utils"

export type BentoGridVariant = "gapped" | "seamless"

export interface BentoGridProps extends React.ComponentProps<"div"> {
  variant?: BentoGridVariant
  marks?: boolean
}

const MARK_POSITIONS = ["tl", "tr", "bl", "br"] as const

export function BentoGrid({
  variant = "gapped",
  marks = false,
  className,
  children,
  ...props
}: BentoGridProps) {
  const showMarks = variant === "seamless" && marks
  return (
    <div
      data-grid={variant}
      data-grid-marks={showMarks ? "true" : undefined}
      className={cn("grid", className)}
      {...props}
    >
      {children}
      {showMarks &&
        MARK_POSITIONS.map((pos) => (
          <span
            key={pos}
            aria-hidden="true"
            data-grid-mark={pos}
            className="pointer-events-none absolute z-10 size-2.5"
          />
        ))}
    </div>
  )
}
`

const WELL_TSX = `import * as React from "react"
import { cn } from "@/lib/utils"

export interface WellProps extends React.ComponentProps<"div"> {
  size?: "sm" | "default"
}

export function Well({ size = "default", className, ...props }: WellProps) {
  return (
    <div
      data-depth="sunken"
      data-size={size}
      className={cn(
        "relative rounded-(--radius-inner) p-4 data-[size=sm]:p-2.5",
        className
      )}
      {...props}
    />
  )
}
`

const LOCAL_PRIMITIVE_FILES: readonly RegistryItemFile[] = [
  {
    path: "components/themer/card-surface.tsx",
    target: "@components/themer/card-surface.tsx",
    type: "registry:component",
    content: CARD_SURFACE_TSX,
  },
  {
    path: "components/themer/bento-grid.tsx",
    target: "@components/themer/bento-grid.tsx",
    type: "registry:component",
    content: BENTO_GRID_TSX,
  },
  {
    path: "components/themer/well.tsx",
    target: "@components/themer/well.tsx",
    type: "registry:component",
    content: WELL_TSX,
  },
]

const CLI_PREFIX_BY_PACKAGE_MANAGER: Readonly<Record<PackageManager, string>> =
  {
    npm: "npx",
    pnpm: "pnpm dlx",
    yarn: "yarn dlx",
    bun: "bunx",
  }

/**
 * Whether `<CardSurface>`, `<BentoGrid>`, and `<Well>` should be bundled by
 * default (`true` when `framing` or `familyOverrides.cards.framing` is
 * `"detached"` or `"sleeve"`).
 */
export function shouldDefaultIncludePrimitives(
  themeState: ThemeState
): boolean {
  const effectiveFraming =
    themeState.familyOverrides.cards?.framing ??
    matchFramingRecipe(themeState.framing)
  return effectiveFraming === "detached" || effectiveFraming === "sleeve"
}

export function toThemeSlug(
  themeState: ThemeState,
  isCustomized = false
): string {
  const rawBase = themeState.presetId || "default"
  const cleanBase = rawBase
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
  const base = cleanBase || "theme"
  const suffix = isCustomized ? "-custom" : ""
  return `themer-${base}${suffix}`
}

/** Formats the universal shadcn CLI install command for a local registry JSON file. */
export function getRegistryInstallCommand(
  packageManager: PackageManager,
  filename: string
): string {
  return `${CLI_PREFIX_BY_PACKAGE_MANAGER[packageManager]} shadcn@latest add ./${filename}`
}

function toDisplayTitle(
  presetId: string | null | undefined,
  isCustomized: boolean
): string {
  const base = (presetId || "default")
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ")
  return isCustomized ? `${base} (Custom)` : base
}

function shadowInputValue(
  inputs: ReturnType<typeof resolveModeShadowInputs>,
  key: (typeof SHADOW_CSS_ALIASES)[number][1]
): string {
  switch (key) {
    case "shadow-offset-x":
      return inputs.offsetX
    case "shadow-offset-y":
      return inputs.offsetY
    case "shadow-blur":
      return inputs.blur
    case "shadow-spread":
      return inputs.spread
    case "shadow-opacity":
      return inputs.opacity
    case "shadow-color":
      return inputs.color
  }
}

function buildCssModeDeclarations(
  themeState: ThemeState,
  mode: ThemeMode,
  formatColor: (color: string) => string
): Record<string, string> {
  const modeFonts = resolveModeFonts(themeState.typography, mode)
  const lightFonts = resolveModeFonts(themeState.typography, "light")
  const derived = deriveSurfaceProperties(themeState, mode)
  const lightDerived =
    mode === "dark" ? deriveSurfaceProperties(themeState, "light") : null
  const out: Record<string, string> = {}

  // 1. Fonts (always in `:root`; in `.dark` only when divergent from light)
  for (const key of THEME_FONT_KEYS) {
    const slot = CSS_KEY_TO_FONT_SLOT[key]
    const val = modeFonts[slot]
    if (mode === "dark" && val === lightFonts[slot]) continue
    out[`--${key}`] = val
  }

  // 2. Spacing & tracking
  if (mode === "light") {
    out["--spacing"] = themeState.framing.spacing
    out["--tracking-normal"] = themeState.typography.letterSpacing
  }

  // 3. Per-mode raw shadow params + Tailwind v4 shadow scale (with `0 0 #0000` sentinel)
  const shadowInputs = resolveModeShadowInputs(themeState.finish.shadows, mode)
  for (const [alias, key] of SHADOW_CSS_ALIASES) {
    const raw = shadowInputValue(shadowInputs, key)
    out[`--shadow-${alias}`] = key === "shadow-color" ? formatColor(raw) : raw
  }
  const shadowMap = getExportShadowMap(themeState, mode)
  for (const key of SHADOW_SCALE_KEYS) {
    out[`--${key}`] = shadowMap[key]
  }

  // 4. Derived Layer 2/3 tokens (all in `:root`; dark-divergent only in `.dark`)
  for (const prop of KNOWN_DERIVED_GLOBAL_PROPERTIES) {
    const val = derived.properties[prop]
    if (val === undefined) continue
    if (lightDerived && lightDerived.properties[prop] === val) continue
    out[prop] = val
  }

  // 5. Active Component Family override vars (only overridden families)
  for (const cssVar of FAMILY_VAR_METADATA.all) {
    const val = derived.properties[cssVar]
    if (val === undefined) continue
    if (lightDerived && lightDerived.properties[cssVar] === val) continue
    out[cssVar] =
      FAMILY_VAR_METADATA.colorVars.has(cssVar) && isValidColor(val)
        ? formatColor(val)
        : val
  }

  return out
}

function buildA11yRegistryCss(): Record<string, BridgeRegistryCssTree> {
  const out: Record<string, BridgeRegistryCssTree> = {}
  for (const block of A11Y_MEDIA_BLOCKS) {
    const rulesObj: Record<string, Record<string, string>> = {}
    for (const rule of block.rules) {
      rulesObj[rule.selector] = { ...rule.declarations }
    }
    out[`@media ${block.params}`] = rulesObj
  }
  return out
}

/**
 * Generates a schema-valid, 100% PostCSS-idempotent shadcn `registry-item.json`
 * (`"type": "registry:theme"`) for ANY Theme.
 */
export function generateRegistryItem(
  themeState: ThemeState,
  options: GenerateRegistryItemOptions = {}
): GeneratedRegistryItem {
  const {
    colorFormat = "oklch",
    extraColorKeys = [],
    isCustomized = false,
    title,
    cssTargetDir = "app",
    includePrimitives = shouldDefaultIncludePrimitives(themeState),
  } = options

  const formatColor = (color: string) => colorFormatter(color, colorFormat)
  const shareCode = encodeShareCode(themeState)
  const slug = toThemeSlug(themeState, isCustomized)
  const filename = `${slug}.json`

  const lightDerived = deriveSurfaceProperties(themeState, "light")
  const darkDerived = deriveSurfaceProperties(themeState, "dark")

  // 1. cssVars.light & cssVars.dark: ONLY standard colors + radius
  const lightVars: Record<string, string> = {}
  const darkVars: Record<string, string> = {}
  for (const key of THEME_COLOR_KEYS) {
    const lightRaw =
      lightDerived.properties[`--${key}`] !== undefined
        ? lightDerived.properties[`--${key}`]!
        : themeState.color.light[key]
    const darkRaw =
      darkDerived.properties[`--${key}`] !== undefined
        ? darkDerived.properties[`--${key}`]!
        : themeState.color.dark[key]
    lightVars[key] = formatColor(lightRaw)
    darkVars[key] = formatColor(darkRaw)
  }
  for (const key of extraColorKeys) {
    const lightExtra = themeState.color.light[key]?.trim()
    const darkExtra = themeState.color.dark[key]?.trim()
    if (lightExtra) lightVars[key] = formatColor(lightExtra)
    if (darkExtra) darkVars[key] = formatColor(darkExtra)
  }
  lightVars.radius = themeState.framing.radius

  // 2. cssVars.theme: `@theme inline` mappings (never spacing or tracking-normal)
  const themeVars: Record<string, string> = {}
  for (const key of THEME_FONT_KEYS) {
    themeVars[key] = `var(--${key})`
  }
  for (const key of exportedExtraKeys(themeState.color, extraColorKeys)) {
    themeVars[`color-${key}`] = `var(--${key})`
  }
  for (const key of EXTENDED_SURFACE_COLOR_KEYS) {
    themeVars[`color-${key}`] = `var(--${key})`
  }
  for (const [size, factor] of RADIUS_SCALE) {
    const fallback =
      factor === null ? "var(--radius)" : `calc(var(--radius) * ${factor})`
    themeVars[`radius-${size}`] = `var(--_ui-r-${size}, ${fallback})`
  }
  for (const token of EXTENDED_RADIUS_TOKENS) {
    themeVars[`radius-${token}`] = `var(--radius-${token})`
  }
  for (const key of [
    ...SHADOW_SCALE_KEYS,
    ...EXTENDED_SHADOW_KEYS,
    ...INSET_SHADOW_KEYS,
  ]) {
    themeVars[key] = `var(--${key})`
  }
  if (hasLetterSpacing(themeState.typography)) {
    for (const [name, offset] of TRACKING_OFFSETS) {
      if (offset) {
        themeVars[`tracking-${name}`] = `calc(var(--tracking-normal) ${offset})`
      }
    }
  }

  // 3. css: companion `@import`, `:root`/`.dark` non-color/derived/family vars,
  //    normalized `BRIDGE_REGISTRY_CSS`, and top-level A11y `@media` blocks.
  const rootCss = {
    "--themer-tier-a-radii": "1",
    ...buildCssModeDeclarations(themeState, "light", formatColor),
  }
  const darkCss = buildCssModeDeclarations(themeState, "dark", formatColor)

  const css: Record<string, string | BridgeRegistryCssTree> = {
    '@import "./themer-properties.css"': {},
    ":root": rootCss,
    ".dark": darkCss,
    ...BRIDGE_REGISTRY_CSS,
    ...buildA11yRegistryCss(),
  }

  // 4. files: companion `themer-properties.css` + optional Local Primitive TSX components
  const propertiesTarget = cssTargetDir
    ? `${cssTargetDir}/themer-properties.css`
    : "themer-properties.css"
  const files: RegistryItemFile[] = [
    {
      path: "themer-properties.css",
      target: propertiesTarget,
      type: "registry:file",
      content: `${BRIDGE_PROPERTIES_PRETTY_CSS}\n`,
    },
    ...(includePrimitives ? LOCAL_PRIMITIVE_FILES : []),
  ]

  const item: ShadcnRegistryThemeItem = {
    $schema: "https://ui.shadcn.com/schema/registry-item.json",
    name: slug,
    type: "registry:theme",
    title: title ?? toDisplayTitle(themeState.presetId, isCustomized),
    description: `Exported from themerCN · share code: ${shareCode.compact}`,
    meta: {
      shareCode: shareCode.full ?? shareCode.compact,
      shareCodeCompact: shareCode.compact,
    },
    cssVars: {
      theme: themeVars,
      light: lightVars,
      dark: darkVars,
    },
    css,
    files,
  }

  return {
    item,
    json: JSON.stringify(item, null, 2),
    filename,
    needsPropertiesFile: true,
    command: (pm) => getRegistryInstallCommand(pm, filename),
  }
}
