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
//   - Optional Local Primitive files (10 files: `frame-props.ts`,
//     `<Container>`/`<Section>`, `<Panel>`, `<CardSurface>`, `<AppSidebar>`,
//     `<ItemBody>`, `<Grid>`/`<Cell>`/`<GridMark>`, `<GridVertices>`, `<Marks>`,
//     `<Well>`) emit under `@components/themer/` when asymmetric framing,
//     non-`"auto"` Macro App Shell, or Tier 3 `panel` overrides are active
//     (or toggled on).
// - Zero `!important`, zero `data-themer*` strings (ADR 0004).
//
// See: packages/themer/ARCHITECTURE.md ("Export and import").

import { TRACKING_OFFSETS } from "../config/constants"
import type {
  ColorFormat,
  FrameComposition,
  PackageManager,
  ThemeMode,
  ThemeState,
} from "../types"
import { FRAMING_RECIPES } from "../types/design-axes"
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
import { isSafeCssValue } from "./css-value-safety"
import {
  KNOWN_DERIVED_GLOBAL_PROPERTIES,
  deriveSurfaceProperties,
  isModeBoundProperty,
} from "./derive-surface"
import { resolveModeFonts } from "./font-names"
import { LOCAL_PRIMITIVE_FILES } from "./local-primitives-export"
import {
  SHADOW_CSS_ALIASES,
  SHADOW_SCALE_KEYS,
  resolveModeShadowInputs,
  shadowInputValue,
} from "./shadows"
import { encodeShareCode, type ShareCodeFidelity } from "./share-code"
import {
  A11Y_MEDIA_BLOCKS,
  EXTENDED_RADIUS_TOKENS,
  EXTENDED_SHADOW_KEYS,
  EXTENDED_SURFACE_COLOR_KEYS,
  FAMILY_VAR_METADATA,
  INSET_SHADOW_KEYS,
  RADIUS_SCALE,
  buildCanonicalV2HtmlAttributes,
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
  readonly type: "registry:file" | "registry:component" | "registry:lib"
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
    readonly shareCodeFidelity: ShareCodeFidelity
    readonly htmlAttributes: Readonly<Record<string, string>>
  }
  readonly cssVars: {
    readonly theme: Record<string, string>
    readonly light: Record<string, string>
    readonly dark: Record<string, string>
  }
  readonly css: Record<string, string | BridgeRegistryCssTree>
  readonly registryDependencies?: readonly string[]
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
  /** Bundle the 10 opt-in Local Primitives (default: auto when shared plane, shell, page sections, or panel overrides are active). */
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

const CLI_PREFIX_BY_PACKAGE_MANAGER: Readonly<Record<PackageManager, string>> =
  {
    npm: "npx",
    pnpm: "pnpm dlx",
    yarn: "yarn dlx",
    bun: "bunx",
  }

function framingNeedsSharedSurface(
  composition: Readonly<FrameComposition>
): boolean {
  if (composition.envelope === "split") {
    return (
      (composition.header === "integrated") !==
      (composition.footer === "integrated")
    )
  }
  if (composition.envelope === "nested") {
    return (
      (composition.header === "integrated" &&
        composition.footer === "nested") ||
      (composition.header === "nested" && composition.footer === "integrated")
    )
  }
  return false
}

/**
 * Whether the 10 opt-in Local Primitives (`frame-props.ts`, `<Container>`/`<Section>`,
 * `<Panel>`, `<CardSurface>`, `<AppSidebar>`, `<ItemBody>`, `<Grid>`/`<Cell>`/`<GridMark>`,
 * `<GridVertices>`, `<Marks>`, `<Well>`) should be bundled by default: `true`
 * when global or `cards` framing requires a shared surface (asymmetric `split`
 * or asymmetric `nested`), Macro App Shell is non-`"auto"`, or Tier 3 `panel`
 * overrides are active.
 */
export function shouldDefaultIncludePrimitives(
  themeState: ThemeState
): boolean {
  if (framingNeedsSharedSurface(themeState.framing)) return true
  const cardsRecipe = themeState.familyOverrides.cards?.framing
  if (cardsRecipe && framingNeedsSharedSurface(FRAMING_RECIPES[cardsRecipe])) {
    return true
  }
  if (themeState.framing.shell !== "auto") return true
  const panelOverrides = themeState.componentOverrides.panel
  if (
    panelOverrides &&
    Object.values(panelOverrides).some((val) => val !== undefined)
  ) {
    return true
  }
  return false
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

function readOwnString(
  tokens: Readonly<Record<string, string | undefined>>,
  key: string
): string | null {
  if (!Object.hasOwn(tokens, key)) return null
  const raw = tokens[key]
  if (typeof raw !== "string") return null
  const trimmed = raw.trim()
  return trimmed ? trimmed : null
}

function setSafeProp(
  out: Record<string, string>,
  prop: string,
  val: string
): void {
  if (isSafeCssValue(val)) {
    out[prop] = val
  }
}

function buildCssModeDeclarations(
  themeState: ThemeState,
  mode: ThemeMode,
  formatColor: (color: string) => string,
  extraColorKeys: readonly string[]
): Record<string, string> {
  const modeFonts = resolveModeFonts(themeState.typography, mode)
  const lightFonts = resolveModeFonts(themeState.typography, "light")
  const derived = deriveSurfaceProperties(themeState, mode)
  const otherDerived = deriveSurfaceProperties(
    themeState,
    mode === "dark" ? "light" : "dark"
  )
  const out: Record<string, string> = {}

  // 0. Opposing-mode `initial` resets for one-mode Host extra colors
  for (const key of exportedExtraKeys(themeState.color, extraColorKeys)) {
    if (readOwnString(themeState.color[mode], key) === null) {
      out[`--${key}`] = "initial"
    }
  }

  // 1. Fonts (always in `:root`; in `.dark` only when divergent from light)
  for (const key of THEME_FONT_KEYS) {
    const slot = CSS_KEY_TO_FONT_SLOT[key]
    const val = modeFonts[slot]
    if (mode === "dark" && val.trim() === lightFonts[slot].trim()) continue
    setSafeProp(out, `--${key}`, val)
  }

  // 2. Spacing & tracking
  if (mode === "light") {
    setSafeProp(out, "--spacing", themeState.framing.spacing)
    setSafeProp(out, "--tracking-normal", themeState.typography.letterSpacing)
  }

  // 3. Optional per-mode raw shadow params + Tailwind v4 shadow scale (with `0 0 #0000` sentinel)
  if (themeState.finish.shadows !== undefined) {
    const shadowInputs = resolveModeShadowInputs(
      themeState.finish.shadows,
      mode
    )
    for (const [alias, key] of SHADOW_CSS_ALIASES) {
      const raw = shadowInputValue(shadowInputs, key)
      setSafeProp(
        out,
        `--shadow-${alias}`,
        key === "shadow-color" ? formatColor(raw) : raw
      )
    }
    const shadowMap = getExportShadowMap(themeState, mode)
    for (const key of SHADOW_SCALE_KEYS) {
      setSafeProp(out, `--${key}`, shadowMap[key])
    }
  }

  // 4. Derived Layer 2/3 tokens (all in `:root`; dark-divergent, mode-bound, + opposing-mode `initial`)
  for (const prop of KNOWN_DERIVED_GLOBAL_PROPERTIES) {
    const val = derived.properties[prop]
    const otherVal = otherDerived.properties[prop]
    if (val !== undefined) {
      if (
        mode === "dark" &&
        otherVal === val &&
        !isModeBoundProperty(prop, val, themeState)
      ) {
        continue
      }
      setSafeProp(out, prop, val)
    } else if (otherVal !== undefined) {
      out[prop] = "initial"
    }
  }

  // 5. Active Component Family & Tier 3 Component override vars (with mode-bound + opposing-mode `initial`)
  for (const cssVar of FAMILY_VAR_METADATA.all) {
    const val = derived.properties[cssVar]
    const otherVal = otherDerived.properties[cssVar]
    if (val !== undefined) {
      if (
        mode === "dark" &&
        otherVal === val &&
        !isModeBoundProperty(cssVar, val, themeState)
      ) {
        continue
      }
      setSafeProp(
        out,
        cssVar,
        FAMILY_VAR_METADATA.colorVars.has(cssVar) && isValidColor(val)
          ? formatColor(val)
          : val
      )
    } else if (otherVal !== undefined) {
      out[cssVar] = "initial"
    }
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
    setSafeProp(lightVars, key, formatColor(lightRaw))
    setSafeProp(darkVars, key, formatColor(darkRaw))
  }
  for (const key of extraColorKeys) {
    const lightExtra = readOwnString(themeState.color.light, key)
    const darkExtra = readOwnString(themeState.color.dark, key)
    if (lightExtra) setSafeProp(lightVars, key, formatColor(lightExtra))
    if (darkExtra) setSafeProp(darkVars, key, formatColor(darkExtra))
  }
  setSafeProp(lightVars, "radius", themeState.framing.radius)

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
    ...(themeState.finish.shadows !== undefined ? SHADOW_SCALE_KEYS : []),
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

  // 3. css: companion `@import`, `[data-ui-mode]`-aware dark variant, `:root`/`.dark`
  //    non-color/derived/family vars, localized `[data-ui-mode]` islands,
  //    normalized `BRIDGE_REGISTRY_CSS`, and top-level A11y `@media` blocks.
  const rootCss = {
    "--themer-tier-a-radii": "1",
    ...buildCssModeDeclarations(
      themeState,
      "light",
      formatColor,
      extraColorKeys
    ),
  }
  const darkCss = buildCssModeDeclarations(
    themeState,
    "dark",
    formatColor,
    extraColorKeys
  )

  const lightIslandCss: Record<string, string> = { "color-scheme": "light" }
  for (const [key, val] of Object.entries(lightVars)) {
    lightIslandCss[`--${key}`] = val
  }
  for (const [prop, val] of Object.entries(rootCss)) {
    if (prop !== "--themer-tier-a-radii") {
      lightIslandCss[prop] = val
    }
  }

  const darkIslandCss: Record<string, string> = { "color-scheme": "dark" }
  for (const [key, val] of Object.entries(darkVars)) {
    darkIslandCss[`--${key}`] = val
  }
  for (const [prop, val] of Object.entries(darkCss)) {
    darkIslandCss[prop] = val
  }

  const css: Record<string, string | BridgeRegistryCssTree> = {
    '@import "./themer-properties.css"': {},
    "@custom-variant dark": {
      '@scope (.dark, [data-ui-mode="dark"]) to ([data-ui-mode="light"])': {
        "&": {
          "@slot": {},
        },
      },
    },
    ":root": rootCss,
    ".dark": darkCss,
    '[data-ui-mode="light"]': lightIslandCss,
    '[data-ui-mode="dark"]': darkIslandCss,
    ...BRIDGE_REGISTRY_CSS,
    ...buildA11yRegistryCss(),
  }

  // 4. files: companion `themer-properties.css` + optional 10 Local Primitives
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
      shareCodeFidelity: shareCode.fidelity,
      htmlAttributes: buildCanonicalV2HtmlAttributes(themeState),
    },
    cssVars: {
      theme: themeVars,
      light: lightVars,
      dark: darkVars,
    },
    css,
    ...(includePrimitives ? { registryDependencies: ["sidebar"] } : {}),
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
