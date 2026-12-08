// Panel defaults and Component Family panel mapping for the 4-panel Themer UI.
//
// Contract:
// - Pure `config` layer module importing only `../types` (ADR 0003).
// - Kept out of `config/constants.ts` so size-budgeted `head-script` and `next`
//   entries carry zero panel metadata.

import type { ComponentFamilyId, ThemerPanel } from "../types"

/**
 * Default Themer UI panel opened when jumping to a Component Family from a
 * popover surface (such as `Toolbar` via `requestFamilyFocus`).
 */
export const FAMILY_DEFAULT_PANEL: Readonly<
  Record<ComponentFamilyId, ThemerPanel>
> = {
  cards: "framing",
  buttons: "framing",
  fields: "finish",
  overlays: "finish",
  navigation: "framing",
  shell: "colors",
  data: "framing",
  badges: "type",
  feedback: "colors",
  conversation: "type",
}
