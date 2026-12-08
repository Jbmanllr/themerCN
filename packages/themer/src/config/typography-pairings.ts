// Curated 4-slot font stacks for every concrete Layer 2 Typography Pairing.
//
// Contract:
// - Pure `config` layer module importing only `../types` and `./defaults`
//   (ADR 0003); zero `culori`, zero DOM, zero runtime side effects.
// - Single source of truth shared by Flagship Presets (`config/flagship-presets.ts`)
//   and colour/typography actions (`utils/color-transforms.ts`) so re-selecting a
//   Flagship Preset's declared `typographyPairing` never flips its fonts.
// - `TYPOGRAPHY_PAIRING_FONTS.geometric` is locked to
//   `Inter / Source Serif 4 / Geist Mono` (Spec #225 / C8).

import type { TypographyPairing } from "../types"
import type { ThemeFontKey } from "../types/theme"
import { defaultLightStyles } from "./defaults"

type ConcreteTypographyPairing = Exclude<TypographyPairing, "custom">

/** Curated 4-slot font stacks for every concrete Layer 2 Typography Pairing. */
export const TYPOGRAPHY_PAIRING_FONTS: Readonly<
  Record<ConcreteTypographyPairing, Readonly<Record<ThemeFontKey, string>>>
> = {
  system: {
    "font-sans": defaultLightStyles["font-sans"],
    "font-heading": defaultLightStyles["font-heading"],
    "font-serif": defaultLightStyles["font-serif"],
    "font-mono": defaultLightStyles["font-mono"],
  },
  geometric: {
    "font-sans": "Inter, ui-sans-serif, system-ui, sans-serif",
    "font-heading": "Inter, ui-sans-serif, system-ui, sans-serif",
    "font-serif": '"Source Serif 4", ui-serif, Georgia, serif',
    "font-mono": '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
  },
  editorial: {
    "font-sans": "Inter, ui-sans-serif, system-ui, sans-serif",
    "font-heading": "Newsreader, ui-serif, Georgia, serif",
    "font-serif": "Newsreader, ui-serif, Georgia, serif",
    "font-mono":
      '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
  },
  technical: {
    "font-sans": "Inter, ui-sans-serif, system-ui, sans-serif",
    "font-heading":
      '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    "font-serif": '"IBM Plex Serif", ui-serif, Georgia, serif',
    "font-mono":
      '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
  },
  rounded: {
    "font-sans": "Nunito, ui-rounded, ui-sans-serif, system-ui, sans-serif",
    "font-heading": "Nunito, ui-rounded, ui-sans-serif, system-ui, sans-serif",
    "font-serif": "Fraunces, ui-serif, Georgia, serif",
    "font-mono":
      '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
  },
}
