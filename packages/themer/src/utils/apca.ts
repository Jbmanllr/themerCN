// Clean-room APCA 0.0.98G-4g perceptual lightness contrast (ADR 0005).
//
// Contract:
// - Pure `utils` layer module importing only `config` and `types` (ADR 0003).
// - Zero third-party APCA dependencies (`apca-w3` / `colorparsley` strictly
//   forbidden under ADR 0005) and NEVER uses `culori.wcagLuminance()`: APCA
//   0.0.98G-4g specifies a pure 2.4 power-law transfer function.
// - Strictly an advisory beta metric displayed with explicit signed polarity
//   (`Lc +72` / `Lc -64`) beside normative WCAG 2.2 ratios; never counts toward
//   blocking issue totals and never claims WCAG 3 compliance.

import { APCA_THRESHOLDS } from "../config/constants"
import type { ApcaBand, SrgbTuple } from "../types"

const MAIN_TRC = 2.4
const S_RCO = 0.2126729
const S_GCO = 0.7151522
const S_BCO = 0.072175

const BLK_THRS = 0.022
const BLK_CLMP = 1.414
const DELTA_Y_MIN = 0.0005

const NORM_BG = 0.56
const NORM_TXT = 0.57
const REV_TXT = 0.62
const REV_BG = 0.65

const SCALE_BOW = 1.14
const SCALE_WOB = 1.14
const LO_CLIP = 0.1
const LO_BOW_OFFSET = 0.027
const LO_WOB_OFFSET = 0.027

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0
  return value < 0 ? 0 : value > 1 ? 1 : value
}

function sRgbToY(rgb: SrgbTuple): number {
  return (
    S_RCO * clamp01(rgb.r) ** MAIN_TRC +
    S_GCO * clamp01(rgb.g) ** MAIN_TRC +
    S_BCO * clamp01(rgb.b) ** MAIN_TRC
  )
}

function softClampBlack(y: number): number {
  return y < BLK_THRS ? y + (BLK_THRS - y) ** BLK_CLMP : y
}

/**
 * Compute signed APCA `0.0.98G-4g` lightness contrast (`Lc`) from
 * gamut-clamped, alpha-composited sRGB `[0, 1]` channels.
 * Positive values indicate dark text on a lighter background (normal polarity);
 * negative values indicate light text on a darker background (reverse polarity).
 */
export function computeApcaLc(textRgb: SrgbTuple, bgRgb: SrgbTuple): number {
  const txtY = softClampBlack(sRgbToY(textRgb))
  const bgY = softClampBlack(sRgbToY(bgRgb))

  if (Math.abs(bgY - txtY) < DELTA_Y_MIN) return 0

  if (bgY > txtY) {
    const sapc = (bgY ** NORM_BG - txtY ** NORM_TXT) * SCALE_BOW
    return sapc < LO_CLIP ? 0 : (sapc - LO_BOW_OFFSET) * 100
  }

  const sapc = (bgY ** REV_BG - txtY ** REV_TXT) * SCALE_WOB
  return sapc > -LO_CLIP ? 0 : (sapc + LO_WOB_OFFSET) * 100
}

/**
 * Format signed APCA `Lc` with explicit polarity sign (`Lc +72`, `Lc -64`,
 * `Lc 0`) so light-on-dark and dark-on-light polarity are never conflated.
 */
export function formatApcaLc(lc: number): string {
  const rounded = Math.round(lc)
  if (rounded === 0) return "Lc 0"
  return rounded > 0 ? `Lc +${rounded}` : `Lc ${rounded}`
}

/** Classify advisory APCA `|Lc|` into its perceptual readability band. */
export function classifyApcaBand(lc: number): ApcaBand {
  const abs = Math.abs(lc)
  if (abs >= APCA_THRESHOLDS.PREFERRED_BODY) return "preferred-body"
  if (abs >= APCA_THRESHOLDS.BODY) return "body"
  if (abs >= APCA_THRESHOLDS.CONTENT) return "content"
  if (abs >= APCA_THRESHOLDS.LARGE) return "large"
  if (abs >= APCA_THRESHOLDS.SPOT) return "spot"
  if (abs >= APCA_THRESHOLDS.INVISIBLE) return "invisible"
  return "none"
}
