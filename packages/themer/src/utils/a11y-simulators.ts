// Non-destructive OS accessibility simulators:
// - prefers-reduced-motion: reduce      (`data-themer-sim-reduced-motion`)
// - prefers-reduced-transparency: reduce (`data-themer-sim-reduced-transparency`)
// - prefers-contrast: more              (`data-themer-sim-contrast-more`)
// - forced-colors: active               (`data-themer-sim-forced-colors`)
//
// Contract:
// - Pure `utils` layer module (ADR 0003). Never mutates `EditorStore`.
// - Uses `data-themer-sim-*` attributes and a lazy `<style data-themer-sim>`
//   sheet (`THEMER_SIM_ATTRIBUTE`, ADR 0004) mounted ONLY while >= 1 simulator
//   is active and removed immediately when all 4 are off.
// - `apply-theme` skips `<style data-themer-sim>` when checking non-Themer
//   stylesheet references, so toggling simulators incurs 0 extra CSSOM walks
//   and 0 extra override sheet writes (ADR 0002).
// - Protects `[data-themer]` in both `themerTheme="default"` and `"active"` via
//   `@scope (:root) to ([data-themer])` plus custom-property overrides scoped to
//   `body > :not([data-themer])` (never mutating `<html>` custom properties).
// - Maps Fluent 2 `--ui-stroke-transparent` to WHCM text / `CanvasText` under
//   `forced-colors: active`.

import {
  A11Y_SIMULATOR_ATTRIBUTES,
  THEMER_SIM_ATTRIBUTE,
} from "../config/constants"
import type { A11ySimulatorKey, A11ySimulatorsState } from "../types"
import { A11Y_SIMULATOR_KEYS } from "../types/guardrails"

export type A11ySimulatorScope = "document" | "frame"

const GLASS_SURFACE_SELECTORS = [
  '[data-slot="card"]',
  '[data-slot="popover-content"]',
  '[data-slot="dialog-content"]',
  '[data-slot="sheet-content"]',
  '[data-slot="drawer-content"]',
  '[data-slot="drawer-popup"]',
  '[data-slot="dropdown-menu-content"]',
  '[data-slot="context-menu-content"]',
  '[data-slot="sidebar-inner"]',
  '[data-slot="toast"]',
].join(", ")

const REDUCED_MOTION_VARS = `
  --default-transition-duration: 0.01ms;
  --duration-fast: 0.01ms;
  --duration-base: 0.01ms;
  --duration-slow: 0.01ms;
`

const REDUCED_MOTION_VISUAL = `
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
  [data-slot="skeleton"] {
    animation: none !important;
  }
  [data-slot="button"]:hover,
  [data-slot="button"]:active,
  [data-slot="card"]:hover,
  [data-interactive]:hover,
  [data-interactive]:active {
    transform: none !important;
  }
`

const REDUCED_TRANSPARENCY_VARS = `
  --material-blur: 0px;
  --material-saturate: 100%;
  --surface-tray: var(--muted);
  --surface-floating: var(--popover);
`

const REDUCED_TRANSPARENCY_VISUAL = `
  ${GLASS_SURFACE_SELECTORS} {
    backdrop-filter: none !important;
    -webkit-backdrop-filter: none !important;
  }
  :is([data-ui-material="frosted"], [data-ui-material="liquid-glass"]) [data-slot="card"],
  :is([data-ui-material="frosted"], [data-ui-material="liquid-glass"]) [data-frame="panel"],
  :is([data-ui-material="frosted"], [data-ui-material="liquid-glass"]):is([data-slot="card"], [data-frame="panel"]) {
    --_ui-bg: var(--_ui-override-bg, var(--card));
  }
  [data-slot="popover-content"],
  [data-slot="dialog-content"],
  [data-slot="sheet-content"],
  [data-slot="drawer-content"],
  [data-slot="drawer-popup"],
  [data-slot="dropdown-menu-content"],
  [data-slot="context-menu-content"],
  [data-slot="toast"] {
    background-color: var(--popover);
    border: 1px solid var(--border);
  }
`

const MORE_CONTRAST_LIGHT_VARS = `
  --foreground: oklch(0.08 0 0);
  --card-foreground: oklch(0.08 0 0);
  --popover-foreground: oklch(0.08 0 0);
  --muted-foreground: oklch(0.32 0 0);
  --border: oklch(0.42 0 0);
  --input: oklch(0.42 0 0);
  --ring: oklch(0.14 0 0);
  --border-width: max(1px, var(--ui-border-width-base, 1px));
  --contrast-ring-border-width: var(--border-width, 1px);
  --contrast-ring-shadow: 0 0 #0000;
  color: var(--foreground);
`

const MORE_CONTRAST_DARK_VARS = `
  --foreground: oklch(0.98 0 0);
  --card-foreground: oklch(0.98 0 0);
  --popover-foreground: oklch(0.98 0 0);
  --muted-foreground: oklch(0.84 0 0);
  --border: oklch(0.68 0 0);
  --input: oklch(0.68 0 0);
  --ring: oklch(0.95 0 0);
  --border-width: max(1px, var(--ui-border-width-base, 1px));
  --contrast-ring-border-width: var(--border-width, 1px);
  --contrast-ring-shadow: 0 0 #0000;
  color: var(--foreground);
`

const MORE_CONTRAST_VISUAL = `
  ${GLASS_SURFACE_SELECTORS} {
    backdrop-filter: none !important;
    -webkit-backdrop-filter: none !important;
  }
  :focus-visible {
    outline: 3px solid var(--foreground) !important;
    outline-offset: 2px !important;
    box-shadow: 0 0 0 5px var(--background) !important;
  }
`

const FORCED_COLORS_LIGHT_VARS = `
  --themer-sim-whcm-canvas: #ffffff;
  --themer-sim-whcm-text: #000000;
  --themer-sim-whcm-highlight: #00009f;
  --themer-sim-whcm-highlight-text: #ffffff;
  --themer-sim-whcm-disabled: #600000;
`

const FORCED_COLORS_DARK_VARS = `
  --themer-sim-whcm-canvas: #000000;
  --themer-sim-whcm-text: #ffffff;
  --themer-sim-whcm-highlight: #1aebff;
  --themer-sim-whcm-highlight-text: #000000;
  --themer-sim-whcm-disabled: #3ff23f;
`

const FORCED_COLORS_TOKEN_REMAP = `
  --ui-stroke-transparent: var(--themer-sim-whcm-text, CanvasText);
  --background: var(--themer-sim-whcm-canvas);
  --card: var(--themer-sim-whcm-canvas);
  --popover: var(--themer-sim-whcm-canvas);
  --sidebar: var(--themer-sim-whcm-canvas);
  --muted: var(--themer-sim-whcm-canvas);
  --secondary: var(--themer-sim-whcm-canvas);
  --surface-tray: var(--themer-sim-whcm-canvas);
  --surface-well: var(--themer-sim-whcm-canvas);
  --surface-floating: var(--themer-sim-whcm-canvas);
  --foreground: var(--themer-sim-whcm-text);
  --card-foreground: var(--themer-sim-whcm-text);
  --popover-foreground: var(--themer-sim-whcm-text);
  --secondary-foreground: var(--themer-sim-whcm-text);
  --muted-foreground: var(--themer-sim-whcm-text);
  --sidebar-foreground: var(--themer-sim-whcm-text);
  --primary: var(--themer-sim-whcm-highlight);
  --accent: var(--themer-sim-whcm-highlight);
  --ring: var(--themer-sim-whcm-highlight);
  --sidebar-primary: var(--themer-sim-whcm-highlight);
  --sidebar-accent: var(--themer-sim-whcm-highlight);
  --sidebar-ring: var(--themer-sim-whcm-highlight);
  --primary-foreground: var(--themer-sim-whcm-highlight-text);
  --accent-foreground: var(--themer-sim-whcm-highlight-text);
  --sidebar-primary-foreground: var(--themer-sim-whcm-highlight-text);
  --sidebar-accent-foreground: var(--themer-sim-whcm-highlight-text);
  --border: var(--themer-sim-whcm-text);
  --input: var(--themer-sim-whcm-text);
  --sidebar-border: var(--themer-sim-whcm-text);
`

const FORCED_COLORS_VISUAL = `
  *, *::before, *::after {
    box-shadow: none !important;
    text-shadow: none !important;
    background-image: none !important;
    backdrop-filter: none !important;
    -webkit-backdrop-filter: none !important;
  }
  [disabled], [aria-disabled="true"] {
    color: var(--themer-sim-whcm-disabled) !important;
    border-color: var(--themer-sim-whcm-disabled) !important;
  }
  [data-section-tone="inverted"] {
    background-color: var(--_section-bg, var(--themer-sim-whcm-text)) !important;
  }
  [data-section-break="hatched"]::before,
  [data-section-break="dotted"]::before {
    border-color: var(--themer-sim-whcm-text) !important;
  }
  :focus-visible {
    outline: 2px solid var(--themer-sim-whcm-highlight) !important;
    outline-offset: 2px !important;
  }
`

const RM = A11Y_SIMULATOR_ATTRIBUTES.reducedMotion
const RT = A11Y_SIMULATOR_ATTRIBUTES.reducedTransparency
const MC = A11Y_SIMULATOR_ATTRIBUTES.moreContrast
const FC = A11Y_SIMULATOR_ATTRIBUTES.forcedColors

const DOCUMENT_SIM_CSS = /* css */ `
/* Host page custom-property overrides (never set on :root so [data-themer] never inherits them). */
:root[${RM}] body > :not([data-themer]) {${REDUCED_MOTION_VARS}}
:root[${RT}] body > :not([data-themer]) {${REDUCED_TRANSPARENCY_VARS}}
:root[${MC}]:not(.dark) body > :not([data-themer]) {${MORE_CONTRAST_LIGHT_VARS}}
:root.dark[${MC}] body > :not([data-themer]) {${MORE_CONTRAST_DARK_VARS}}
:root[${FC}]:not(.dark) body > :not([data-themer]) {${FORCED_COLORS_LIGHT_VARS}${FORCED_COLORS_TOKEN_REMAP}}
:root.dark[${FC}] body > :not([data-themer]) {${FORCED_COLORS_DARK_VARS}${FORCED_COLORS_TOKEN_REMAP}}

@media (forced-colors: active) {
  :root[${FC}] body > :not([data-themer]) {
    --ui-stroke-transparent: CanvasText;
  }
}

/* Host page visual simulator rules (exact dual of ThemerScope @scope). */
@scope (:root) to ([data-themer]) {
  :scope[${RM}] {${REDUCED_MOTION_VISUAL}}
  :scope[${RT}] {${REDUCED_TRANSPARENCY_VISUAL}}
  :scope[${MC}] {${MORE_CONTRAST_VISUAL}}
  :scope[${FC}]:not(.dark) body {
    background-color: #ffffff;
    color: #000000;
  }
  :scope.dark[${FC}] body {
    background-color: #000000;
    color: #ffffff;
  }
  :scope[${FC}] {${FORCED_COLORS_VISUAL}}
}

/* Workspace Preview canvas and preview portals custom-property overrides. */
:is([data-themer-preview-canvas], [data-themer-preview-portals])[${RM}] {${REDUCED_MOTION_VARS}}
:is([data-themer-preview-canvas], [data-themer-preview-portals])[${RT}] {${REDUCED_TRANSPARENCY_VARS}}
:root:not(.dark) :is([data-themer-preview-canvas], [data-themer-preview-portals])[${MC}] {${MORE_CONTRAST_LIGHT_VARS}}
:root.dark :is([data-themer-preview-canvas], [data-themer-preview-portals])[${MC}] {${MORE_CONTRAST_DARK_VARS}}
:root:not(.dark) :is([data-themer-preview-canvas], [data-themer-preview-portals])[${FC}] {${FORCED_COLORS_LIGHT_VARS}${FORCED_COLORS_TOKEN_REMAP}}
:root.dark :is([data-themer-preview-canvas], [data-themer-preview-portals])[${FC}] {${FORCED_COLORS_DARK_VARS}${FORCED_COLORS_TOKEN_REMAP}}

@media (forced-colors: active) {
  :is([data-themer-preview-canvas], [data-themer-preview-portals])[${FC}] {
    --ui-stroke-transparent: CanvasText;
  }
}

/* Workspace Preview visual simulator rules (stops at [data-themer-surface]). */
@scope ([data-themer-preview-canvas], [data-themer-preview-portals]) to ([data-themer-surface]) {
  :scope[${RM}] {${REDUCED_MOTION_VISUAL}}
  :scope[${RT}] {${REDUCED_TRANSPARENCY_VISUAL}}
  :scope[${MC}] {${MORE_CONTRAST_VISUAL}}
  :scope[${FC}] {
    background-color: var(--themer-sim-whcm-canvas);
    color: var(--themer-sim-whcm-text);
    ${FORCED_COLORS_VISUAL}
  }
}
`.trim()

const FRAME_SIM_CSS = /* css */ `
:root[${RM}] {${REDUCED_MOTION_VARS}${REDUCED_MOTION_VISUAL}}
:root[${RT}] {${REDUCED_TRANSPARENCY_VARS}${REDUCED_TRANSPARENCY_VISUAL}}
:root[${MC}]:not(.dark) {${MORE_CONTRAST_LIGHT_VARS}}
:root.dark[${MC}] {${MORE_CONTRAST_DARK_VARS}}
:root[${MC}] {${MORE_CONTRAST_VISUAL}}
:root[${FC}]:not(.dark) {${FORCED_COLORS_LIGHT_VARS}${FORCED_COLORS_TOKEN_REMAP}}
:root.dark[${FC}] {${FORCED_COLORS_DARK_VARS}${FORCED_COLORS_TOKEN_REMAP}}
:root[${FC}] {
  background-color: var(--themer-sim-whcm-canvas);
  color: var(--themer-sim-whcm-text);
  ${FORCED_COLORS_VISUAL}
}
:root[${FC}] body {
  background-color: var(--themer-sim-whcm-canvas);
  color: var(--themer-sim-whcm-text);
}
@media (forced-colors: active) {
  :root[${FC}] {
    --ui-stroke-transparent: CanvasText;
  }
}
`.trim()

const simStyleElements = new WeakMap<Document, HTMLStyleElement>()

/** Return whether at least one of the 4 transient OS A11y simulators is active. */
export function hasActiveA11ySimulators(
  simulators: A11ySimulatorsState
): boolean {
  return (
    simulators.reducedMotion ||
    simulators.reducedTransparency ||
    simulators.moreContrast ||
    simulators.forcedColors
  )
}

/** Return the scoped CSS string for `<style data-themer-sim>`. */
export function buildA11ySimulatorCss(scope: A11ySimulatorScope): string {
  return scope === "frame" ? FRAME_SIM_CSS : DOCUMENT_SIM_CSS
}

/** Return declarative JSX `data-themer-sim-*` props for Workspace Preview nodes. */
export function getA11ySimulatorAttributeProps(
  simulators: A11ySimulatorsState
): Readonly<Record<string, "" | undefined>> {
  return {
    [A11Y_SIMULATOR_ATTRIBUTES.reducedMotion]: simulators.reducedMotion
      ? ""
      : undefined,
    [A11Y_SIMULATOR_ATTRIBUTES.reducedTransparency]:
      simulators.reducedTransparency ? "" : undefined,
    [A11Y_SIMULATOR_ATTRIBUTES.moreContrast]: simulators.moreContrast
      ? ""
      : undefined,
    [A11Y_SIMULATOR_ATTRIBUTES.forcedColors]: simulators.forcedColors
      ? ""
      : undefined,
  }
}

/** Set or remove the 4 `data-themer-sim-*` attributes on `element`. */
export function syncA11ySimulatorAttributes(
  element: Element | null | undefined,
  simulators: A11ySimulatorsState
): void {
  if (!element) return
  for (const key of A11Y_SIMULATOR_KEYS as readonly A11ySimulatorKey[]) {
    const attr = A11Y_SIMULATOR_ATTRIBUTES[key]
    if (simulators[key]) {
      if (element.getAttribute(attr) !== "") element.setAttribute(attr, "")
    } else if (element.hasAttribute(attr)) {
      element.removeAttribute(attr)
    }
  }
}

/** Remove all 4 `data-themer-sim-*` attributes from `element` (no-op if none set). */
export function clearA11ySimulatorAttributes(
  element: Element | null | undefined
): void {
  if (!element) return
  for (const key of A11Y_SIMULATOR_KEYS as readonly A11ySimulatorKey[]) {
    const attr = A11Y_SIMULATOR_ATTRIBUTES[key]
    if (element.hasAttribute(attr)) element.removeAttribute(attr)
  }
}

/**
 * Lazily mount `<style data-themer-sim>` into `doc.head` when `active` is true,
 * and remove it when `active` is false. `apply-theme` excludes Themer-owned
 * sheets from its stylesheet reference snapshot so toggling incurs 0 CSSOM walks.
 */
export function syncA11ySimulatorStyle(
  doc: Document | null | undefined,
  scope: A11ySimulatorScope,
  active: boolean
): void {
  if (!doc || !doc.head) return
  const existing = simStyleElements.get(doc)

  if (!active) {
    if (!existing) return
    existing.remove()
    simStyleElements.delete(doc)
    return
  }

  const css = buildA11ySimulatorCss(scope)
  if (existing?.isConnected === true) {
    if (existing.textContent !== css) existing.textContent = css
    return
  }

  const style = doc.createElement("style")
  style.setAttribute(THEMER_SIM_ATTRIBUTE, "")
  style.textContent = css
  doc.head.appendChild(style)
  simStyleElements.set(doc, style)
}

/**
 * Synchronize both `<style data-themer-sim>` and (optionally) `<html>`
 * `data-themer-sim-*` attributes on `doc` in one call.
 */
export function syncA11ySimulatorsToDocument(
  doc: Document | null | undefined,
  simulators: A11ySimulatorsState,
  scope: A11ySimulatorScope,
  applyAttrsToRoot: boolean
): void {
  if (!doc) return
  const active = hasActiveA11ySimulators(simulators)
  syncA11ySimulatorStyle(doc, scope, active)
  if (active && applyAttrsToRoot) {
    syncA11ySimulatorAttributes(doc.documentElement, simulators)
  } else {
    clearA11ySimulatorAttributes(doc.documentElement)
  }
}
