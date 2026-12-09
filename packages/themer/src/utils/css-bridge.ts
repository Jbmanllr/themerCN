// Runtime-only Host CSS Bridge accessors (`generated/bridge-runtime-css.ts`).
// Workspace Preview mirror CSS lives in `css-bridge-preview.ts` (lazy-loaded
// only while `WorkspaceLayout` is mounted), and export-only pretty/registry CSS
// strings live in `css-bridge-export.ts` so bundlers never pull them into the
// eager runtime entry.

import {
  BRIDGE_LAYER_ORDER_CSS,
  BRIDGE_PROPERTIES_CSS,
  BRIDGE_PROPERTY_NAMES,
  BRIDGE_RADII_FALLBACK_CSS,
  BRIDGE_RULES_CSS,
  HOST_BRIDGE_CSS,
  TRANSPARENT_OUTER_FRAMING_LIMIT,
  TRANSPARENT_OUTER_FRAMING_SELECTORS,
} from "../generated/bridge-runtime-css"

export {
  BRIDGE_LAYER_ORDER_CSS,
  BRIDGE_PROPERTIES_CSS,
  BRIDGE_PROPERTY_NAMES,
  BRIDGE_RADII_FALLBACK_CSS,
  BRIDGE_RULES_CSS,
  HOST_BRIDGE_CSS,
  TRANSPARENT_OUTER_FRAMING_LIMIT,
  TRANSPARENT_OUTER_FRAMING_SELECTORS,
}

/** Options controlling which slices `getRuntimeBridgeCss` composes for a live document. */
export interface RuntimeBridgeCssOptions {
  /** When true (Host declares `--themer-tier-a-radii: 1`), omit competing Tier B scale-radius fallbacks. */
  tierARadii?: boolean
}

/**
 * Returns the static Host CSS Bridge stylesheet mounted into
 * `<style data-themer-bridge>` for a live themed document (Host page or Live
 * iframe) when the Host does not already ship the static bridge CSS.
 */
export function getRuntimeBridgeCss(
  options: RuntimeBridgeCssOptions = {}
): string {
  const { tierARadii = true } = options
  if (!tierARadii && BRIDGE_RADII_FALLBACK_CSS) {
    return `${HOST_BRIDGE_CSS}\n${BRIDGE_RADII_FALLBACK_CSS}`
  }
  return HOST_BRIDGE_CSS
}
