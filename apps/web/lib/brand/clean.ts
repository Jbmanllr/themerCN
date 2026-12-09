// Built-in Flagship Preset `Clean` baseline for the Playground.
//
// `app/clean.css` is generated from this module (see `clean-css.test.ts`), and
// `clean-css.test.ts` pins both its tokens against `packages/themer`'s built-in
// `Clean` Flagship Preset and `app/themer-bridge.css` against the CSS Bridge.
// The Playground passes ONLY `defaultPreset={CLEAN_PRESET_ID}` (no custom Host
// `presets` array) so `PresetSelect` leads directly with the built-in `Flagship`
// group.

import type { ThemeColorTokens, ThemePreset } from "themercn"
import { formatTokenBlock, renderModeScopeCss } from "./mode-scope"

/** Built-in Flagship Preset id the Playground boots on. */
export const CLEAN_PRESET_ID = "clean"

const cleanFonts = {
  sans: "Inter, ui-sans-serif, system-ui, sans-serif",
  heading: "Inter, ui-sans-serif, system-ui, sans-serif",
  serif: '"Source Serif 4", ui-serif, Georgia, serif',
  mono: '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
} as const

const shared = {
  "font-sans": cleanFonts.sans,
  "font-heading": cleanFonts.heading,
  "font-serif": cleanFonts.serif,
  "font-mono": cleanFonts.mono,
  radius: "0.75rem",
  spacing: "0.25rem",
  "letter-spacing": "0em",
  "shadow-offset-x": "0px",
  "shadow-offset-y": "1px",
  "shadow-blur": "2px",
  "shadow-spread": "0px",
} as const

const lightColors = {
  background: "oklch(0.9851 0 0)",
  foreground: "oklch(0.2393 0 0)",
  card: "oklch(1 0 0)",
  "card-foreground": "oklch(0.2393 0 0)",
  popover: "oklch(1 0 0)",
  "popover-foreground": "oklch(0.2393 0 0)",
  primary: "oklch(0.2393 0 0)",
  "primary-foreground": "oklch(0.9911 0 0)",
  secondary: "oklch(0.967 0 0)",
  "secondary-foreground": "oklch(0.2393 0 0)",
  muted: "oklch(0.964 0 0)",
  "muted-foreground": "oklch(0.495 0 0)",
  accent: "oklch(0.955 0.016 252)",
  "accent-foreground": "oklch(0.39 0.115 254)",
  destructive: "oklch(0.5412 0.1879 34.24)",
  "destructive-foreground": "oklch(0.9911 0 0)",
  border: "oklch(0 0 0 / 0.08)",
  input: "oklch(0 0 0 / 0.11)",
  ring: "oklch(0.5512 0.1781 254.44)",
  "chart-1": "oklch(0.5512 0.1781 254.44)",
  "chart-2": "oklch(0.562 0.138 152)",
  "chart-3": "oklch(0.585 0.122 62)",
  "chart-4": "oklch(0.5412 0.1879 34.24)",
  "chart-5": "oklch(0.54 0.155 292)",
  sidebar: "oklch(0.9702 0 0)",
  "sidebar-foreground": "oklch(0.2393 0 0)",
  "sidebar-primary": "oklch(0.2393 0 0)",
  "sidebar-primary-foreground": "oklch(0.9911 0 0)",
  "sidebar-accent": "oklch(0.938 0 0)",
  "sidebar-accent-foreground": "oklch(0.205 0 0)",
  "sidebar-border": "oklch(0 0 0 / 0.07)",
  "sidebar-ring": "oklch(0.5512 0.1781 254.44)",
} satisfies ThemeColorTokens

const darkColors = {
  background: "oklch(0.191 0.0038 286)",
  foreground: "oklch(0.9249 0 0)",
  card: "oklch(0.2405 0.0057 286)",
  "card-foreground": "oklch(0.9249 0 0)",
  popover: "oklch(0.265 0.006 286)",
  "popover-foreground": "oklch(0.9249 0 0)",
  primary: "oklch(0.945 0 0)",
  "primary-foreground": "oklch(0.198 0.004 286)",
  secondary: "oklch(0.285 0.006 286)",
  "secondary-foreground": "oklch(0.9249 0 0)",
  muted: "oklch(0.278 0.006 286)",
  "muted-foreground": "oklch(0.725 0.006 286)",
  accent: "oklch(0.275 0.038 250)",
  "accent-foreground": "oklch(0.845 0.068 246)",
  destructive: "oklch(0.725 0.145 29)",
  "destructive-foreground": "oklch(0.175 0.025 29)",
  border: "oklch(1 0 0 / 0.12)",
  input: "oklch(1 0 0 / 0.15)",
  ring: "oklch(0.733 0.132 246)",
  "chart-1": "oklch(0.733 0.132 246)",
  "chart-2": "oklch(0.745 0.108 152)",
  "chart-3": "oklch(0.775 0.095 66)",
  "chart-4": "oklch(0.725 0.145 29)",
  "chart-5": "oklch(0.72 0.122 292)",
  sidebar: "oklch(0.1826 0.002 286)",
  "sidebar-foreground": "oklch(0.9249 0 0)",
  "sidebar-primary": "oklch(0.945 0 0)",
  "sidebar-primary-foreground": "oklch(0.198 0.004 286)",
  "sidebar-accent": "oklch(0.258 0.006 286)",
  "sidebar-accent-foreground": "oklch(0.945 0 0)",
  "sidebar-border": "oklch(1 0 0 / 0.09)",
  "sidebar-ring": "oklch(0.733 0.132 246)",
} satisfies ThemeColorTokens

const light = {
  ...shared,
  "shadow-color": "oklch(0 0 0)",
  "shadow-opacity": "0.08",
  ...lightColors,
} as const

const dark = {
  ...shared,
  "shadow-color": "oklch(0 0 0)",
  "shadow-opacity": "0.40",
  ...darkColors,
} as const

/** Mirror of the built-in `Clean` Flagship Preset for parity and mode-scope tests. */
export const cleanPreset = {
  id: CLEAN_PRESET_ID,
  label: "Clean",
  description:
    "Borderless 0.5px hairline elevation with compact geometric typography and restrained neutral surfaces",
  source: "BUILT_IN",
  color: {
    paletteId: CLEAN_PRESET_ID,
    light: lightColors,
    dark: darkColors,
    neutralTint: "neutral",
    contrastLevel: "standard",
  },
  typography: {
    pairing: "geometric",
    fonts: cleanFonts,
    opticalTracking: "normal",
    letterSpacing: "0em",
    headingWeight: "500",
  },
  framing: {
    shell: "auto",
    envelope: "unified",
    header: "integrated",
    footer: "integrated",
    controlShape: "matched",
    radius: "0.75rem",
    spacing: "0.25rem",
    density: "compact",
    framePad: "4px",
  },
  finish: {
    profile: "hairline",
    fieldFill: "outlined",
    shadows: {
      blur: "2px",
      spread: "0px",
      offsetX: "0px",
      offsetY: "1px",
      light: {
        color: "oklch(0 0 0)",
        opacity: "0.08",
      },
      dark: {
        color: "oklch(0 0 0)",
        opacity: "0.40",
      },
    },
  },
  interaction: {
    motion: "crisp",
  },
} satisfies ThemePreset

/** Exact 16 `data-ui-*` attributes stamped on `<html>` for `Clean` (ADR 0004). */
export const cleanHtmlAttributes = {
  "data-ui-framing": "e-unified h-integrated f-integrated",
  "data-ui-finish": "hairline",
  "data-ui-field-fill": "outlined",
  "data-ui-control-shape": "matched",
  "data-ui-density": "compact",
  "data-ui-contrast": "standard",
  "data-ui-tracking": "normal",
  "data-ui-motion": "crisp",
  "data-ui-corner-shape": "round",
  "data-ui-border-style": "hairline-ring",
  "data-ui-material": "opaque",
  "data-ui-contour": "flat",
  "data-ui-bevel": "none",
  "data-ui-state-response": "surface-tint",
  "data-ui-focus": "offset-ring",
  "data-ui-type-scale": "compact",
} as const

/** Derived surface, geometry, motion, focus, and shadow tokens for `Clean` light mode. */
const cleanDerivedCommon = {
  "surface-floating": "var(--popover)",
  "surface-hairline": "color-mix(in oklab, var(--border) 75%, transparent)",
  "ui-surface-current": "var(--background)",
  "ui-stroke-transparent": "transparent",
  "radius-outer": "var(--radius)",
  "radius-inner":
    "max(\n    min(2px, var(--radius-outer)),\n    calc(\n      var(--radius-outer) -\n        min(var(--frame-pad) + var(--border-width), 3 * var(--radius-outer))\n    )\n  )",
  "radius-control":
    "min(\n    12px,\n    max(min(2px, var(--radius-outer)), var(--radius-inner))\n  )",
  "radius-textarea": "min(16px, var(--radius-inner))",
  "radius-segment":
    "max(\n    min(2px, var(--radius-outer)),\n    calc(var(--radius-inner) * 0.35)\n  )",
  "frame-pad": "4px",
  "ui-inset-factor": "1",
  "segment-gap": "max(3px, calc(2 * var(--border-width, 1px) + 1px))",
  "border-width": "0px",
  "ui-control-border-width": "1px",
  "hairline-width": "0.5px",
  "inset-shadow-specular": "0 0 #0000",
  "material-blur": "0px",
  "material-saturate": "100%",
  "default-transition-duration": "120ms",
  "default-transition-timing-function": "cubic-bezier(0.2, 0, 0, 1)",
  "duration-fast": "80ms",
  "duration-base": "120ms",
  "duration-slow": "200ms",
  "focus-ring-width": "2px",
  "focus-ring-offset": "2px",
  "ui-state-hover": "color-mix(in oklab, var(--foreground) 8%, transparent)",
  "ui-state-active": "color-mix(in oklab, var(--foreground) 10%, transparent)",
  "font-weight-heading": "500",
  "icon-stroke-width": "1.5",
} as const

const cleanDerivedLight = {
  "surface-tray":
    "color-mix(in oklab, var(--background) 93%, var(--foreground))",
  "surface-well":
    "color-mix(in oklab, var(--background) 94%, var(--foreground))",
  "shadow-surface":
    "\n    0 0 0 0.5px oklch(0 0 0 / 0.08), 0 1px 1px -1px oklch(0 0 0 / 0.1),\n    0 1px 2px 0 oklch(0 0 0 / 0.05)",
  "shadow-floating":
    "\n    0 0 0 1px var(--surface-hairline), 0 12px 30px -8px oklch(0 0 0 / 0.14)",
  "inset-shadow-well":
    "\n    inset 0 1px 2px oklch(0 0 0 / 0.06),\n    inset 0 0 0 0.5px var(--surface-hairline)",
} as const

const cleanDerivedDark = {
  "surface-tray": "color-mix(in oklab, var(--background) 82%, black)",
  "surface-well": "color-mix(in oklab, var(--background) 78%, black)",
  "shadow-surface":
    "\n    0 0 0 0.5px oklch(1 0 0 / 0.12), 0 1px 2px oklch(0 0 0 / 0.4)",
  "shadow-floating":
    "\n    0 0 0 1px oklch(1 0 0 / 0.12), 0 16px 40px -8px oklch(0 0 0 / 0.55)",
  "inset-shadow-well":
    "\n    inset 0 1px 3px oklch(0 0 0 / 0.45), inset 0 -1px 0 oklch(1 0 0 / 0.06)",
} as const

const cleanShadowsLight = {
  "shadow-2xs": "0px 1px 2px 0px hsl(0 0% 0% / 0.04)",
  "shadow-xs": "0px 1px 2px 0px hsl(0 0% 0% / 0.04)",
  "shadow-sm":
    "\n    0px 1px 2px 0px hsl(0 0% 0% / 0.08), 0px 1px 2px -1px hsl(0 0% 0% / 0.08)",
  shadow:
    "\n    0px 1px 2px 0px hsl(0 0% 0% / 0.08), 0px 1px 2px -1px hsl(0 0% 0% / 0.08)",
  "shadow-md":
    "\n    0px 1px 2px 0px hsl(0 0% 0% / 0.08), 0px 2px 4px -1px hsl(0 0% 0% / 0.08)",
  "shadow-lg":
    "\n    0px 1px 2px 0px hsl(0 0% 0% / 0.08), 0px 4px 6px -1px hsl(0 0% 0% / 0.08)",
  "shadow-xl":
    "\n    0px 1px 2px 0px hsl(0 0% 0% / 0.08), 0px 8px 10px -1px hsl(0 0% 0% / 0.08)",
  "shadow-2xl": "0px 1px 2px 0px hsl(0 0% 0% / 0.2)",
} as const

const cleanShadowsDark = {
  "shadow-2xs": "0px 1px 2px 0px hsl(0 0% 0% / 0.2)",
  "shadow-xs": "0px 1px 2px 0px hsl(0 0% 0% / 0.2)",
  "shadow-sm":
    "\n    0px 1px 2px 0px hsl(0 0% 0% / 0.4), 0px 1px 2px -1px hsl(0 0% 0% / 0.4)",
  shadow:
    "\n    0px 1px 2px 0px hsl(0 0% 0% / 0.4), 0px 1px 2px -1px hsl(0 0% 0% / 0.4)",
  "shadow-md":
    "\n    0px 1px 2px 0px hsl(0 0% 0% / 0.4), 0px 2px 4px -1px hsl(0 0% 0% / 0.4)",
  "shadow-lg":
    "\n    0px 1px 2px 0px hsl(0 0% 0% / 0.4), 0px 4px 6px -1px hsl(0 0% 0% / 0.4)",
  "shadow-xl":
    "\n    0px 1px 2px 0px hsl(0 0% 0% / 0.4), 0px 8px 10px -1px hsl(0 0% 0% / 0.4)",
  "shadow-2xl": "0px 1px 2px 0px hsl(0 0% 0% / 1)",
} as const

/**
 * First-paint CSS font stacks referencing the Next.js preloaded `@font-face`
 * variables bound on `<html>` (`--font-inter`, `--font-source-serif-4`,
 * `--font-geist-mono`) with Clean's geometric stack as fallback.
 */
const cleanFontCss = {
  "font-sans": `var(--font-inter), ${shared["font-sans"]}`,
  "font-heading": `\n    var(--font-inter), ${shared["font-heading"]}`,
  "font-serif": `\n    var(--font-source-serif-4), ${shared["font-serif"]}`,
  "font-mono":
    '\n    var(--font-geist-mono), "Geist Mono", ui-monospace, SFMono-Regular, Menlo,\n    monospace',
} as const

/**
 * Generates `app/clean.css`: `:root` (light + shared + derived + shadows),
 * `.dark` (dark palette + dark shadows + dark derived), and `[data-mode]`
 * split-specimen scopes. Written via `clean-css.test.ts` snapshot.
 */
export function renderCleanCss(): string {
  const sharedKeys = new Set<string>(Object.keys(shared))
  const modeOnly = (tokens: Record<string, string>) =>
    Object.fromEntries(
      Object.entries(tokens)
        .filter(([key]) => !sharedKeys.has(key))
        .map(([key, value]) => [
          key,
          key === "shadow-opacity" ? String(Number(value)) : value,
        ])
    )
  const cleanBlock = (selector: string, tokens: Record<string, string>) =>
    formatTokenBlock(selector, tokens).replaceAll(": \n", ":\n")

  return [
    "/* Generated from lib/brand/clean.ts. Do not edit by hand:",
    "   update Clean parity, then run `pnpm --filter web test -u`. */\n",
    `${cleanBlock(":root", {
      ...modeOnly(light),
      ...shared,
      ...cleanFontCss,
      ...cleanShadowsLight,
      ...cleanDerivedCommon,
      ...cleanDerivedLight,
    })}\n`,
    `${cleanBlock(".dark", {
      ...modeOnly(dark),
      ...cleanShadowsDark,
      ...cleanDerivedDark,
    })}\n`,
    renderModeScopeCss(cleanPreset.color).trimEnd(),
    "",
    `${cleanBlock('.dark [data-mode="light"]', {
      ...cleanDerivedLight,
      "surface-hairline": cleanDerivedCommon["surface-hairline"],
      "ui-surface-current": "var(--background)",
    })}\n`,
    `${cleanBlock(':root:not(.dark) [data-mode="dark"]', {
      ...cleanDerivedDark,
      "surface-hairline": cleanDerivedCommon["surface-hairline"],
      "ui-surface-current": "var(--background)",
    })}\n`,
  ].join("\n")
}
