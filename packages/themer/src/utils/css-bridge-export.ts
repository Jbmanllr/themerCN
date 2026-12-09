// Export-only CSS Bridge builders (`generated/bridge-export-css.ts`).
// Imported only by `theme-generator.ts`, `registry-item-generator.ts`, and
// tests so eager runtime modules stay decoupled from pretty/registry CSS.

import {
  BRIDGE_LAYERS_PRETTY_CSS,
  BRIDGE_PROPERTIES_PRETTY_CSS,
  BRIDGE_REGISTRY_CSS,
  TIER_A_THEME_INLINE_CSS,
  type BridgeRegistryCssTree,
} from "../generated/bridge-export-css"
import {
  BRIDGE_LAYER_ORDER_CSS,
  BRIDGE_PROPERTIES_CSS,
  BRIDGE_RULES_CSS,
} from "../generated/bridge-runtime-css"

export {
  BRIDGE_LAYERS_PRETTY_CSS,
  BRIDGE_LAYER_ORDER_CSS,
  BRIDGE_PROPERTIES_CSS,
  BRIDGE_PROPERTIES_PRETTY_CSS,
  BRIDGE_REGISTRY_CSS,
  BRIDGE_RULES_CSS,
  TIER_A_THEME_INLINE_CSS,
  type BridgeRegistryCssTree,
}

/** Options controlling which slices `getHostBridgeCss` composes for Host/export CSS. */
export interface HostBridgeCssOptions {
  /** Include the Tier A `@theme inline` all-7-radii / shadow indirection block + marker. */
  includeThemeInline?: boolean
  /** Include the top-level non-inheritable `@property --_ui-*` declarations (default `true`). */
  includeProperties?: boolean
}

/**
 * Composes the clean, zero-`data-themer*`, zero-`!important` CSS Bridge slices
 * for Host stylesheets and exported CSS / registry items.
 */
export function getHostBridgeCss(options: HostBridgeCssOptions = {}): string {
  const { includeThemeInline = false, includeProperties = true } = options
  const parts: string[] = []
  if (includeThemeInline) parts.push(TIER_A_THEME_INLINE_CSS)
  if (includeProperties) parts.push(BRIDGE_PROPERTIES_CSS)
  parts.push(BRIDGE_RULES_CSS)
  return parts.join("\n")
}
