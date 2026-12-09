// Shared shadcn v4 radius and surface scale constants consumed by both the
// CSS importer (`parse-css.ts`, eagerly loaded) and CSS/registry/DTCG exporters
// (`theme-generator.ts`, `registry-item-generator.ts`, `dtcg-generator.ts`),
// keeping export-only bridge strings out of the importer's module graph.

/**
 * shadcn v4's multiplicative radius scale, as the previewed host and the
 * Themer's own CSS declare it (`packages/ui/src/styles/globals.css`,
 * `styles/themer.css`), so an export rounds like the preview; `null` is
 * `var(--radius)` itself.
 */
export const RADIUS_SCALE = [
  ["sm", "0.6"],
  ["md", "0.8"],
  ["lg", null],
  ["xl", "1.4"],
  ["2xl", "1.8"],
  ["3xl", "2.2"],
  ["4xl", "2.6"],
] as const

/** Extended concentric geometry radius tokens exported alongside `RADIUS_SCALE`. */
export const EXTENDED_RADIUS_TOKENS = [
  "outer",
  "inner",
  "control",
  "textarea",
  "segment",
] as const

/** Derived surface colour tokens mapped into `@theme inline` (`--color-surface-*`). */
export const EXTENDED_SURFACE_COLOR_KEYS = [
  "surface-tray",
  "surface-well",
  "surface-floating",
  "surface-hairline",
] as const
