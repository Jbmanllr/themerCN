// Runtime-only CSS Bridge accessors (`generated/bridge-runtime-css.ts`).
// Export-only pretty/registry CSS strings live in `css-bridge-export.ts` so
// bundlers never pull export strings into the eager runtime entry.

import {
  BRIDGE_LAYER_ORDER_CSS,
  BRIDGE_PROPERTIES_CSS,
  BRIDGE_PROPERTY_NAMES,
  BRIDGE_RADII_FALLBACK_CSS,
  BRIDGE_RULES_CSS,
  HOST_BRIDGE_CSS,
  RUNTIME_BRIDGE_CSS,
  WORKSPACE_PREVIEW_BRIDGE_CSS,
} from "../generated/bridge-runtime-css"

export {
  BRIDGE_LAYER_ORDER_CSS,
  BRIDGE_PROPERTIES_CSS,
  BRIDGE_PROPERTY_NAMES,
  BRIDGE_RADII_FALLBACK_CSS,
  BRIDGE_RULES_CSS,
  HOST_BRIDGE_CSS,
  RUNTIME_BRIDGE_CSS,
  WORKSPACE_PREVIEW_BRIDGE_CSS,
}

/** Options controlling which slices `getRuntimeBridgeCss` composes for a live document. */
export interface RuntimeBridgeCssOptions {
  /** When true (Host declares `--themer-tier-a-radii: 1`), omit competing Tier B scale-radius fallbacks. */
  tierARadii?: boolean
  /** When false (e.g. Live preview iframe with no Workspace canvas), omit `WORKSPACE_PREVIEW_BRIDGE_CSS`. */
  includePreviewMirror?: boolean
}

/**
 * Returns the static CSS Bridge stylesheet mounted into `<style data-themer-bridge>`
 * for a live themed document (Host page, Live frame, or built-in Workspace Preview tabs).
 */
export function getRuntimeBridgeCss(
  options: RuntimeBridgeCssOptions = {}
): string {
  const { tierARadii = true, includePreviewMirror = true } = options
  const parts: string[] = [HOST_BRIDGE_CSS]
  if (!tierARadii && BRIDGE_RADII_FALLBACK_CSS) {
    parts.push(BRIDGE_RADII_FALLBACK_CSS)
  }
  if (includePreviewMirror) {
    parts.push(WORKSPACE_PREVIEW_BRIDGE_CSS)
  }
  return parts.join("\n")
}
