// The Theme fonts module: font categories and their fallbacks, quoting, the
// family a font-family value names, the Google families a Theme needs per
// mode and slot (derived once per Typography domain object), and their link
// URLs' inputs (the CSS API and the default weights), which the link registry
// (font-links.ts) builds from. Pure (no DOM, no fetch, no catalogue), so the
// head script (utils/theme-script.ts) imports from it without carrying the
// rest.

import type { FontCategory } from "../types/fonts"
import {
  THEME_FONT_KEYS,
  type ThemeFontKey,
  type ThemeFontSlots,
  type ThemeMode,
  type ThemeTypographyDomain,
} from "../types/theme"

/** The editor's font slots; heading takes serif faces by default. */
export type ThemeFontRole = "sans" | "heading" | "serif" | "mono"

const FONT_CATEGORY_FALLBACKS: Record<FontCategory, string> = {
  "sans-serif": "ui-sans-serif, sans-serif, system-ui",
  serif: "ui-serif, serif",
  monospace: "ui-monospace, monospace",
  display: "ui-serif, serif",
  handwriting: "cursive",
}

const SYSTEM_FONTS = [
  "ui-sans-serif",
  "ui-serif",
  "ui-monospace",
  "system-ui",
  "sans-serif",
  "serif",
  "monospace",
  "cursive",
  "fantasy",
]

const roleToCategory: Record<ThemeFontRole, FontCategory> = {
  sans: "sans-serif",
  heading: "serif",
  serif: "serif",
  mono: "monospace",
}

function isThemeFontRole(value: string): value is ThemeFontRole {
  return Object.hasOwn(roleToCategory, value)
}

export function toFontCategory(
  category: ThemeFontRole | FontCategory
): FontCategory {
  if (isThemeFontRole(category)) return roleToCategory[category]
  return category
}

// Generic keywords and CSS-wide values: never a family to fetch.
export const GENERIC_FONT_FAMILIES = /* @__PURE__ */ new Set([
  ...SYSTEM_FONTS,
  "math",
  "emoji",
  "fangsong",
  "inherit",
  "initial",
  "unset",
])

/**
 * A family name as CSS needs it in a font-family list. Names with spaces or
 * parts that are not CSS identifiers ("Source Serif 4") are quoted; generic
 * keywords, var() references and already quoted names are kept as they are.
 */
export function quoteFontFamily(family: string): string {
  const name = family.trim()
  if (!name) return name
  if (/^(["']).*\1$/u.test(name) || name.startsWith("var(")) return name
  if (GENERIC_FONT_FAMILIES.has(name.toLowerCase())) return name
  if (/^-?[A-Za-z_][\w-]*$/u.test(name)) return name
  return `"${name.replace(/["\\]/gu, (char) => `\\${char}`)}"`
}

export function buildFontFamily(
  fontFamily: string,
  category: FontCategory
): string {
  return `${quoteFontFamily(fontFamily)}, ${FONT_CATEGORY_FALLBACKS[category]}`
}

/**
 * The Google family a font-family value starts with, or null when it starts
 * with a system/generic family or a var() reference.
 */
export function extractFontFamily(
  fontFamilyValue: string | undefined | null
): string | null {
  if (!fontFamilyValue) return null

  const firstFont = fontFamilyValue.split(",")[0]?.trim() ?? ""
  if (firstFont.startsWith("var(")) return null
  const cleanFont = firstFont.replace(/['"]/g, "").trim()

  if (!cleanFont || GENERIC_FONT_FAMILIES.has(cleanFont.toLowerCase())) {
    return null
  }

  return cleanFont
}

// Families every desktop OS ships, which Google Fonts does not serve.
export const LOCAL_FONT_FAMILY_NAMES = [
  "arial",
  "cambria",
  "consolas",
  "courier",
  "courier new",
  "georgia",
  "helvetica",
  "helvetica neue",
  "menlo",
  "monaco",
  "segoe ui",
  "sfmono-regular",
  "tahoma",
  "times",
  "times new roman",
  "verdana",
] as const

const LOCAL_FONT_FAMILIES = /* @__PURE__ */ new Set<string>(
  LOCAL_FONT_FAMILY_NAMES
)

export function isLocalFontFamily(family: string): boolean {
  return LOCAL_FONT_FAMILIES.has(family.toLowerCase())
}

/** What a theme font value names, for the picker's label. */
export type FontValueDescription =
  /** A named first family. Whether Google serves it is the catalog's call. */
  | { kind: "family"; family: string }
  /** A `var(--x)` the host defines (e.g. next/font), resolved when it can be. */
  | { kind: "variable"; variable: string; family: string | null }
  /** Only generic or system names, e.g. `ui-sans-serif, system-ui`. */
  | { kind: "system"; generic: string }
  | { kind: "empty" }

/**
 * Describe a font-family value. `resolveVariable` reads a custom property
 * (normally from the document root's computed style); a value naming another
 * variable is followed a few levels deep.
 */
export function describeFontValue(
  value: string | undefined | null,
  resolveVariable?: (name: string) => string
): FontValueDescription {
  const first = value?.split(",")[0]?.trim() ?? ""
  if (!first) return { kind: "empty" }

  const variable = /^var\(\s*(--[\w-]+)/u.exec(first)?.[1]
  if (variable) {
    let resolved: string | null = null
    let current = variable
    for (let depth = 0; depth < 4 && resolveVariable; depth += 1) {
      const next = resolveVariable(current).trim()
      const nested = /^var\(\s*(--[\w-]+)/u.exec(next)?.[1]
      if (!nested) {
        resolved = extractFontFamily(next)
        break
      }
      current = nested
    }
    return { kind: "variable", variable, family: resolved }
  }

  const family = extractFontFamily(value)
  if (family) return { kind: "family", family }
  return { kind: "system", generic: first.replace(/['"]/g, "") }
}

// The Google Fonts CSS API every Theme font link asks.
export const GOOGLE_FONTS_CSS_URL = "https://fonts.googleapis.com/css2"

// Weights requested by the head script and font link registry alike; a family
// lacking one is retried at its default weight.
export const DEFAULT_FONT_WEIGHTS = ["400", "500", "600", "700"] as const

/**
 * The Google family a font-family value names, or null for a host stack
 * (`var(...)`), a generic keyword or a family every OS ships.
 */
export function getGoogleFontFamily(
  fontFamilyValue: string | undefined | null
): string | null {
  const family = extractFontFamily(fontFamilyValue)
  return family && !isLocalFontFamily(family) ? family : null
}

/** Resolve all four concrete font stacks for `mode` (merging sparse `darkFonts` over `fonts`). */
export function resolveModeFonts(
  typography: Pick<ThemeTypographyDomain, "fonts" | "darkFonts">,
  mode: ThemeMode
): ThemeFontSlots {
  if (mode === "light" || !typography.darkFonts) {
    return typography.fonts
  }
  return {
    sans: typography.darkFonts.sans ?? typography.fonts.sans,
    heading: typography.darkFonts.heading ?? typography.fonts.heading,
    serif: typography.darkFonts.serif ?? typography.fonts.serif,
    mono: typography.darkFonts.mono ?? typography.fonts.mono,
  }
}

type ThemeGoogleFontSlots = Readonly<Record<ThemeFontKey, string | null>>

type ThemeFonts = {
  readonly light: ThemeGoogleFontSlots
  readonly dark: ThemeGoogleFontSlots
  /** Unique Google families needed by light mode (<= 4). */
  readonly lightFamilies: readonly string[]
  /** Unique Google families needed by dark mode (<= 4). */
  readonly darkFamilies: readonly string[]
  /** Both modes' families, light first, in slot order, without duplicates. */
  readonly families: readonly string[]
}

type ThemeFontInput = Pick<ThemeTypographyDomain, "fonts" | "darkFonts">

function slotsOf(fonts: ThemeFontSlots): ThemeGoogleFontSlots {
  return {
    "font-sans": getGoogleFontFamily(fonts.sans),
    "font-heading": getGoogleFontFamily(fonts.heading),
    "font-serif": getGoogleFontFamily(fonts.serif),
    "font-mono": getGoogleFontFamily(fonts.mono),
  }
}

function uniqueFamilies(slots: ThemeGoogleFontSlots): readonly string[] {
  const seen = new Set<string>()
  for (const key of THEME_FONT_KEYS) {
    const family = slots[key]
    if (family) seen.add(family)
  }
  return [...seen]
}

const themeFontsByTypography = new WeakMap<ThemeFontInput, ThemeFonts>()

/**
 * The Google families a Theme names, per mode and slot and deduplicated per
 * mode and combined. Memoized per Typography domain reference.
 */
export function getThemeFonts(typography: ThemeFontInput): ThemeFonts {
  const cached = themeFontsByTypography.get(typography)
  if (cached) return cached

  const light = slotsOf(resolveModeFonts(typography, "light"))
  const dark = slotsOf(resolveModeFonts(typography, "dark"))
  const lightFamilies = uniqueFamilies(light)
  const darkFamilies = uniqueFamilies(dark)
  const combined = new Set<string>([...lightFamilies, ...darkFamilies])

  const fonts: ThemeFonts = {
    light,
    dark,
    lightFamilies,
    darkFamilies,
    families: [...combined],
  }
  themeFontsByTypography.set(typography, fonts)
  return fonts
}
