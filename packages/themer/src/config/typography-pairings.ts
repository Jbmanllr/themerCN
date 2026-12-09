// Curated 4-slot font stacks for every concrete Typography Pairing.
//
// Contract:
// - Pure `config` layer module importing only `../types` and `./defaults`
//   (ADR 0003); zero `culori`, zero DOM, zero runtime side effects.
// - Single source of truth shared by Flagship Presets (`config/flagship-presets.ts`)
//   and Typography store actions (`stores/editor-store.ts`).
// - `TYPOGRAPHY_PAIRING_FONTS.geometric` is locked to
//   `Inter / Source Serif 4 / Geist Mono`.

import type { ThemeFontSlots, TypographyPairing } from "../types"
import { DEFAULT_FONT_SLOTS } from "./defaults"

type ConcreteTypographyPairing = Exclude<TypographyPairing, "custom">

/** Curated 4-slot font stacks for every concrete Typography Pairing. */
export const TYPOGRAPHY_PAIRING_FONTS: Readonly<
  Record<ConcreteTypographyPairing, Readonly<ThemeFontSlots>>
> = {
  system: {
    sans: DEFAULT_FONT_SLOTS.sans,
    heading: DEFAULT_FONT_SLOTS.heading,
    serif: DEFAULT_FONT_SLOTS.serif,
    mono: DEFAULT_FONT_SLOTS.mono,
  },
  geometric: {
    sans: "Inter, ui-sans-serif, system-ui, sans-serif",
    heading: "Inter, ui-sans-serif, system-ui, sans-serif",
    serif: '"Source Serif 4", ui-serif, Georgia, serif',
    mono: '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
  },
  editorial: {
    sans: "Inter, ui-sans-serif, system-ui, sans-serif",
    heading: "Newsreader, ui-serif, Georgia, serif",
    serif: "Newsreader, ui-serif, Georgia, serif",
    mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
  },
  technical: {
    sans: "Inter, ui-sans-serif, system-ui, sans-serif",
    heading: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    serif: '"IBM Plex Serif", ui-serif, Georgia, serif',
    mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
  },
  rounded: {
    sans: "Nunito, ui-rounded, ui-sans-serif, system-ui, sans-serif",
    heading: "Nunito, ui-rounded, ui-sans-serif, system-ui, sans-serif",
    serif: "Fraunces, ui-serif, Georgia, serif",
    mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
  },
}
