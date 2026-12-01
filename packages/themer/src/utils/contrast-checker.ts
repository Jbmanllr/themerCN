// WCAG 2 contrast maths for the editor's contrast dialog: the ratio between
// two colours, the AAA / AA / AA Large level it earns, and the theme token
// pairs the dialog rates (standardColorPairs).
//
// Contract: the thresholds come from WCAG_CONTRAST (config/constants.ts).
// Every pair is rated for normal text: AAA ≥ 7, AA ≥ 4.5, and AA Large ≥ 3
// (which still fails normal text).
//
// See: packages/themer/ARCHITECTURE.md ("Contrast Checker")
import * as culori from "culori"
import { WCAG_CONTRAST } from "../config/constants"
import type { ThemeStyleProps } from "../types"
import { isProduction } from "./is-production"

/** WCAG relative luminance (0 to 1); an unparseable colour counts as black. */
function getLuminance(color: string): number {
  try {
    const parsed = culori.parse(color)
    if (!parsed) {
      // Any CSS colour is a valid token value; one culori cannot read is
      // rated as black, which the developer is told.
      if (!isProduction()) console.warn(`[themercn] Invalid color: ${color}`)
      return 0
    }

    return culori.wcagLuminance(parsed)
  } catch (error) {
    console.error(`[themercn] Error calculating luminance: ${color}`, error)
    return 0
  }
}

function getContrastRatio(color1: string, color2: string): number {
  const lum1 = getLuminance(color1)
  const lum2 = getLuminance(color2)
  const lighter = Math.max(lum1, lum2)
  const darker = Math.min(lum1, lum2)
  return (lighter + 0.05) / (darker + 0.05)
}

/** A ratio as shown in the dialog: two decimals, e.g. `4.50:1`. */
export function formatContrastRatio(ratio: number): string {
  return `${ratio.toFixed(2)}:1`
}

/**
 * WCAG compliance levels. "AA Large" meets AA for large text only, so it is
 * returned for normal text and still fails there; large text rates "AA" from
 * the same ratio.
 */
export type WCAGLevel = "AAA" | "AA" | "AA Large" | "Fail"

function checkWCAGCompliance(
  foreground: string,
  background: string
): { ratio: number; level: WCAGLevel; passes: boolean } {
  const ratio = getContrastRatio(foreground, background)

  if (ratio >= WCAG_CONTRAST.AAA_NORMAL) {
    return { ratio, level: "AAA", passes: true }
  }
  if (ratio >= WCAG_CONTRAST.AA_NORMAL) {
    return { ratio, level: "AA", passes: true }
  }
  if (ratio >= WCAG_CONTRAST.AA_LARGE) {
    return { ratio, level: "AA Large", passes: false }
  }
  return { ratio, level: "Fail", passes: false }
}

/**
 * A foreground/background token pair the contrast checker rates. `group`
 * optionally tags pairs that belong to one area (the sidebar pairs), so a
 * view can label or group them.
 */
interface ContrastPair {
  fg: string
  bg: string
  label: string
  group?: string
}

const standardColorPairs: readonly ContrastPair[] = [
  { fg: "foreground", bg: "background", label: "Text on Background" },
  { fg: "primary-foreground", bg: "primary", label: "Primary Button Text" },
  {
    fg: "secondary-foreground",
    bg: "secondary",
    label: "Secondary Button Text",
  },
  { fg: "muted-foreground", bg: "muted", label: "Muted Text" },
  { fg: "accent-foreground", bg: "accent", label: "Accent Text" },
  {
    fg: "destructive-foreground",
    bg: "destructive",
    label: "Destructive Button Text",
  },
  { fg: "card-foreground", bg: "card", label: "Card Text" },
  { fg: "popover-foreground", bg: "popover", label: "Popover Text" },
  {
    fg: "sidebar-foreground",
    bg: "sidebar",
    label: "Sidebar Text",
    group: "Sidebar",
  },
  {
    fg: "sidebar-primary-foreground",
    bg: "sidebar-primary",
    label: "Sidebar Primary Text",
    group: "Sidebar",
  },
  {
    fg: "sidebar-accent-foreground",
    bg: "sidebar-accent",
    label: "Sidebar Accent Text",
    group: "Sidebar",
  },
]

export interface ContrastResult extends ContrastPair {
  foreground: string
  background: string
  ratio: number
  level: WCAGLevel
  passes: boolean
}

/**
 * Rate each standard token pair against one mode's styles. A pair with a
 * missing or empty token is skipped; every rating is for normal text.
 */
export function checkThemeContrast(
  styles: Partial<ThemeStyleProps> | Partial<Record<string, string>>
): ContrastResult[] {
  const values = styles as Partial<Record<string, string>>
  return standardColorPairs.flatMap((pair) => {
    const foreground = values[pair.fg]
    const background = values[pair.bg]
    if (!foreground || !background) return []
    const { ratio, level, passes } = checkWCAGCompliance(foreground, background)
    return [{ ...pair, foreground, background, ratio, level, passes }]
  })
}
