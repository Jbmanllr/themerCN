// Consuming-side CSS Bridge accessors and reusable Host/exported CSS builders.
//
// Contract:
// - Runtime `<style data-themer-bridge>` consumes `getRuntimeBridgeCss()`
//   (mounted once per themed document by `utils/apply-theme.ts` and removed on
//   teardown).
// - Host apps and Spec 2 CSS / Registry exports consume `getHostBridgeCss()`
//   and the individual `TIER_A_THEME_INLINE_CSS`, `BRIDGE_PROPERTIES_CSS`, and
//   `BRIDGE_RULES_CSS` slices, all strictly free of `!important` and
//   `data-themer*` strings (ADR 0004).
// - Lives inside the `utils` ADR 0003 layer; keeps `src/styles/themer.css`
//   completely free of `@layer themer-bridge` and `--_ui-*`.

import {
  BRIDGE_LAYERS_PRETTY_CSS,
  BRIDGE_LAYER_ORDER_CSS,
  BRIDGE_PROPERTIES_CSS,
  BRIDGE_PROPERTIES_PRETTY_CSS,
  BRIDGE_PROPERTY_NAMES,
  BRIDGE_REGISTRY_CSS,
  BRIDGE_RULES_CSS,
  HOST_BRIDGE_CSS,
  RUNTIME_BRIDGE_CSS,
  TIER_A_THEME_INLINE_CSS,
  type BridgeRegistryCssTree,
} from "../generated/bridge-css"

export {
  BRIDGE_LAYERS_PRETTY_CSS,
  BRIDGE_LAYER_ORDER_CSS,
  BRIDGE_PROPERTIES_CSS,
  BRIDGE_PROPERTIES_PRETTY_CSS,
  BRIDGE_PROPERTY_NAMES,
  BRIDGE_REGISTRY_CSS,
  BRIDGE_RULES_CSS,
  HOST_BRIDGE_CSS,
  RUNTIME_BRIDGE_CSS,
  TIER_A_THEME_INLINE_CSS,
  type BridgeRegistryCssTree,
}

/** Options controlling which slices `getHostBridgeCss` composes for Host/export CSS. */
export interface HostBridgeCssOptions {
  /** Include the Tier A `@theme inline` `--radius-*` / `--shadow-*` indirection block. */
  includeThemeInline?: boolean
  /** Include the top-level non-inheritable `@property --_ui-*` declarations (default `true`). */
  includeProperties?: boolean
}

/**
 * Returns the static CSS Bridge stylesheet mounted into `<style data-themer-bridge>`
 * for live themed documents (Host page, Live frame, and built-in Workspace Preview tabs).
 */
export function getRuntimeBridgeCss(): string {
  return RUNTIME_BRIDGE_CSS
}

/**
 * Composes the clean, zero-`data-themer*`, zero-`!important` CSS Bridge slices
 * for Host stylesheets and Spec 2 exported CSS / registry items.
 */
export function getHostBridgeCss(options: HostBridgeCssOptions = {}): string {
  const { includeThemeInline = false, includeProperties = true } = options
  const parts: string[] = []
  if (includeThemeInline) parts.push(TIER_A_THEME_INLINE_CSS)
  if (includeProperties) parts.push(BRIDGE_PROPERTIES_CSS)
  parts.push(BRIDGE_RULES_CSS)
  return parts.join("\n")
}
