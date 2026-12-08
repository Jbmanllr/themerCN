// Shared Tailwind v4 radius/surface scale constants shared by `theme-generator`,
// `registry-item-generator`, `dtcg-generator`, and `parse-css`. Keeping them in
// their own leaf module prevents `parse-css` (used by `CssImportDialog`) from
// pulling `theme-generator` and `generated/bridge-export-css` into `dist/index.js`.

export const RADIUS_SCALE = [
  ["sm", "0.6"],
  ["md", "0.8"],
  ["lg", null],
  ["xl", "1.4"],
  ["2xl", "1.8"],
  ["3xl", "2.2"],
  ["4xl", "2.6"],
] as const

export const EXTENDED_RADIUS_TOKENS = [
  "outer",
  "inner",
  "control",
  "textarea",
  "segment",
] as const

export const EXTENDED_SURFACE_COLOR_KEYS = [
  "surface-tray",
  "surface-well",
  "surface-floating",
  "surface-hairline",
] as const
