import type { ContainerFramingId } from "@/lib/design-system"

export type CatalogFrameEnvelope =
  "unified" | "nested" | "split" | "immersive" | "open"

export type CatalogFrameCap =
  | "integrated"
  | "nested"
  | "segmented"
  | "outboard"
  | "detached"
  | "sleeve"
  | "immersive"

export interface CatalogFrameComposition {
  readonly envelope: CatalogFrameEnvelope
  readonly header: CatalogFrameCap
  readonly footer: CatalogFrameCap
}

export interface FrameEnvelopeMeta {
  readonly id: CatalogFrameEnvelope
  readonly label: string
  readonly description: string
  readonly compatibleCaps: readonly CatalogFrameCap[]
  readonly legalCount: number
}

export interface FrameCapMeta {
  readonly id: CatalogFrameCap
  readonly label: string
  readonly description: string
}

/** Metadata by ID for all 5 Container Framing outer envelopes (1 + 4 + 25 + 4 + 16 = 50 legal tuples). */
export const FRAME_ENVELOPE_BY_ID = {
  unified: {
    id: "unified",
    label: "Unified",
    description:
      "Single closed container sharing one continuous surface plane.",
    compatibleCaps: ["integrated"],
    legalCount: 1,
  },
  nested: {
    id: "nested",
    label: "Nested",
    description:
      "Recessed outer tray framing an elevated inner CardSurface or SectionSurface.",
    compatibleCaps: ["integrated", "nested"],
    legalCount: 4,
  },
  split: {
    id: "split",
    label: "Split",
    description:
      "Transparent outer wrapper letting header, body, and footer separate cleanly.",
    compatibleCaps: [
      "integrated",
      "segmented",
      "outboard",
      "detached",
      "sleeve",
    ],
    legalCount: 25,
  },
  immersive: {
    id: "immersive",
    label: "Immersive",
    description:
      "Full-bleed canvas with optional translucent overlay header and footer bars.",
    compatibleCaps: ["integrated", "immersive"],
    legalCount: 4,
  },
  open: {
    id: "open",
    label: "Open",
    description:
      "Frameless editorial container anchored by an inline-start margin rule.",
    compatibleCaps: ["integrated", "outboard", "segmented", "detached"],
    legalCount: 16,
  },
} as const satisfies Record<CatalogFrameEnvelope, FrameEnvelopeMeta>

/** Ordered metadata list for all 5 Container Framing outer envelopes. */
export const FRAME_ENVELOPE_CATALOG: readonly FrameEnvelopeMeta[] = [
  FRAME_ENVELOPE_BY_ID.unified,
  FRAME_ENVELOPE_BY_ID.nested,
  FRAME_ENVELOPE_BY_ID.split,
  FRAME_ENVELOPE_BY_ID.immersive,
  FRAME_ENVELOPE_BY_ID.open,
] as const

/** Metadata by ID for all 7 Container Framing header and footer caps. */
export const FRAME_CAP_BY_ID = {
  integrated: {
    id: "integrated",
    label: "Integrated",
    description: "Shares the primary surface plane directly with body content.",
  },
  nested: {
    id: "nested",
    label: "Nested",
    description: "Rests inside the recessed outer tray around the inner plane.",
  },
  segmented: {
    id: "segmented",
    label: "Segmented",
    description: "Renders as an independent painted tile with a reveal gap.",
  },
  outboard: {
    id: "outboard",
    label: "Outboard",
    description: "Sits frameless outside the main elevated body plane.",
  },
  detached: {
    id: "detached",
    label: "Detached",
    description: "Floats as a separate action dock above or below the body.",
  },
  sleeve: {
    id: "sleeve",
    label: "Sleeve",
    description:
      "Tucks behind the primary surface like a recessed summary lip.",
  },
  immersive: {
    id: "immersive",
    label: "Immersive",
    description: "Floats translucently over the full-bleed canvas edge.",
  },
} as const satisfies Record<CatalogFrameCap, FrameCapMeta>

/** Ordered metadata list for all 7 Container Framing header and footer caps. */
export const FRAME_CAP_CATALOG: readonly FrameCapMeta[] = [
  FRAME_CAP_BY_ID.integrated,
  FRAME_CAP_BY_ID.nested,
  FRAME_CAP_BY_ID.segmented,
  FRAME_CAP_BY_ID.outboard,
  FRAME_CAP_BY_ID.detached,
  FRAME_CAP_BY_ID.sleeve,
  FRAME_CAP_BY_ID.immersive,
] as const

const CANONICAL_RECIPE_ORDER: readonly ContainerFramingId[] = [
  "unified",
  "nested",
  "segmented",
  "outboard",
  "detached",
  "open",
  "sleeve",
  "immersive",
] as const

const CANONICAL_RECIPE_TUPLES: Readonly<
  Record<ContainerFramingId, CatalogFrameComposition>
> = {
  unified: { envelope: "unified", header: "integrated", footer: "integrated" },
  nested: { envelope: "nested", header: "nested", footer: "nested" },
  segmented: { envelope: "split", header: "segmented", footer: "segmented" },
  outboard: { envelope: "split", header: "outboard", footer: "outboard" },
  detached: { envelope: "split", header: "integrated", footer: "detached" },
  open: { envelope: "open", header: "integrated", footer: "integrated" },
  sleeve: { envelope: "split", header: "integrated", footer: "sleeve" },
  immersive: {
    envelope: "immersive",
    header: "immersive",
    footer: "immersive",
  },
}

function compositionKey(comp: CatalogFrameComposition): string {
  return `${comp.envelope}|${comp.header}|${comp.footer}`
}

function buildLegalFramingCompositions(): readonly CatalogFrameComposition[] {
  const result: CatalogFrameComposition[] = []
  const seen = new Set<string>()
  const push = (comp: CatalogFrameComposition) => {
    const key = compositionKey(comp)
    if (seen.has(key)) return
    seen.add(key)
    result.push(comp)
  }

  for (const recipeId of CANONICAL_RECIPE_ORDER) {
    push(CANONICAL_RECIPE_TUPLES[recipeId])
  }

  for (const env of FRAME_ENVELOPE_CATALOG) {
    for (const header of env.compatibleCaps) {
      for (const footer of env.compatibleCaps) {
        push({ envelope: env.id, header, footer })
      }
    }
  }

  return result
}

/**
 * All 50 legal `(Envelope × Compatible Header Cap × Compatible Footer Cap)`
 * compositions in canonical order (`0..7` canonical recipes, `8..49` asymmetric).
 */
export const LEGAL_FRAMING_COMPOSITIONS: readonly CatalogFrameComposition[] =
  buildLegalFramingCompositions()

const LEGAL_INDEX_BY_KEY: ReadonlyMap<string, number> = new Map(
  LEGAL_FRAMING_COMPOSITIONS.map((comp, idx) => [compositionKey(comp), idx + 1])
)

export function isCatalogFrameEnvelope(
  value: unknown
): value is CatalogFrameEnvelope {
  return (
    value === "unified" ||
    value === "nested" ||
    value === "split" ||
    value === "immersive" ||
    value === "open"
  )
}

export function isCatalogFrameCap(value: unknown): value is CatalogFrameCap {
  return (
    value === "integrated" ||
    value === "nested" ||
    value === "segmented" ||
    value === "outboard" ||
    value === "detached" ||
    value === "sleeve" ||
    value === "immersive"
  )
}

export function isContainerFramingRecipeId(
  value: unknown
): value is ContainerFramingId {
  return (
    value === "unified" ||
    value === "nested" ||
    value === "segmented" ||
    value === "outboard" ||
    value === "detached" ||
    value === "open" ||
    value === "sleeve" ||
    value === "immersive"
  )
}

/** Returns the matching canonical recipe ID if `(envelope, header, footer)` matches one of the 8 recipes, else `null`. */
export function matchCanonicalRecipe(
  comp: CatalogFrameComposition
): ContainerFramingId | null {
  for (const recipeId of CANONICAL_RECIPE_ORDER) {
    const recipe = CANONICAL_RECIPE_TUPLES[recipeId]
    if (
      recipe.envelope === comp.envelope &&
      recipe.header === comp.header &&
      recipe.footer === comp.footer
    ) {
      return recipeId
    }
  }
  return null
}

/** Returns the 1-based canonical legal composition index (`1..50`), or `-1` if illegal. */
export function getLegalCompositionIndex(
  comp: CatalogFrameComposition
): number {
  return LEGAL_INDEX_BY_KEY.get(compositionKey(comp)) ?? -1
}

/**
 * Returns `true` when the composition benefits from `<CardSurface>` / `<SectionSurface>`
 * to form a seamless shared plane (`nested` envelope, `detached`/`sleeve` caps, or
 * `split` compositions combining an `integrated` cap with the body).
 */
export function usesSurfaceWrapper(comp: CatalogFrameComposition): boolean {
  return (
    comp.envelope === "nested" ||
    comp.header === "detached" ||
    comp.footer === "detached" ||
    comp.header === "sleeve" ||
    comp.footer === "sleeve" ||
    (comp.envelope === "split" &&
      (comp.header === "integrated" || comp.footer === "integrated"))
  )
}

/** Returns deterministic copyable `frameProps(...)` code for any composition. */
export function formatFramePropsSnippet(comp: CatalogFrameComposition): string {
  const recipe = matchCanonicalRecipe(comp)
  if (recipe !== null) {
    return `frameProps("${recipe}")`
  }
  return `frameProps({ envelope: "${comp.envelope}", header: "${comp.header}", footer: "${comp.footer}" })`
}

/* --- Local Class B Surface Optics Catalog --- */

export type SurfaceMaterial = "opaque" | "frosted" | "liquid-glass"
export type SurfaceContour = "flat" | "pillow"
export type ControlBevel = "none" | "subtle" | "machined" | "press"
export type CornerShape = "round" | "squircle" | "chamfer"
export type FieldFill = "outlined" | "filled" | "underlined" | "ghost"

export interface SurfaceOpticOption<T extends string> {
  readonly value: T
  readonly label: string
  readonly description: string
}

export interface SurfaceOpticsState {
  readonly material: SurfaceMaterial
  readonly contour: SurfaceContour
  readonly bevel: ControlBevel
  readonly cornerShape: CornerShape
  readonly fieldFill: FieldFill
}

export const MATERIAL_OPTIONS: readonly SurfaceOpticOption<SurfaceMaterial>[] =
  [
    {
      value: "opaque",
      label: "Opaque",
      description: "Solid surface with no backdrop blur.",
    },
    {
      value: "frosted",
      label: "Frosted",
      description: "Translucent 84% card surface with soft backdrop blur.",
    },
    {
      value: "liquid-glass",
      label: "Liquid Glass",
      description: "High-transmission 68% glass with deeper saturation blur.",
    },
  ] as const

export const CONTOUR_OPTIONS: readonly SurfaceOpticOption<SurfaceContour>[] = [
  {
    value: "flat",
    label: "Flat",
    description: "Uniform planar luminance across the surface face.",
  },
  {
    value: "pillow",
    label: "Pillow",
    description: "Subtle convex top-to-bottom highlight gradient.",
  },
] as const

export const BEVEL_OPTIONS: readonly SurfaceOpticOption<ControlBevel>[] = [
  {
    value: "none",
    label: "None",
    description: "No directional bevel shadow on interactive buttons.",
  },
  {
    value: "subtle",
    label: "Subtle",
    description: "Crisp top specular edge and soft bottom rim.",
  },
  {
    value: "machined",
    label: "Machined",
    description: "Directional top-lit metallic gradient with crisp rim.",
  },
  {
    value: "press",
    label: "Press",
    description: "Tactile 3px lower lip that compresses on active press.",
  },
] as const

export const CORNER_SHAPE_OPTIONS: readonly SurfaceOpticOption<CornerShape>[] =
  [
    {
      value: "round",
      label: "Round",
      description: "Standard circular border-radius arcs.",
    },
    {
      value: "squircle",
      label: "Squircle",
      description: "Continuous superellipse curvature where supported.",
    },
    {
      value: "chamfer",
      label: "Chamfer",
      description: "45-degree beveled corner cuts where supported.",
    },
  ] as const

export const FIELD_FILL_OPTIONS: readonly SurfaceOpticOption<FieldFill>[] = [
  {
    value: "outlined",
    label: "Outlined",
    description: "Hairline bordered field container.",
  },
  {
    value: "filled",
    label: "Filled",
    description: "Soft tinted field well with focus reveal.",
  },
  {
    value: "underlined",
    label: "Underlined",
    description: "Editorial bottom-rule field with flush corners.",
  },
  {
    value: "ghost",
    label: "Ghost",
    description: "Borderless field surfacing on hover and focus.",
  },
] as const

export const DEFAULT_SURFACE_OPTICS: SurfaceOpticsState = {
  material: "opaque",
  contour: "flat",
  bevel: "none",
  cornerShape: "round",
  fieldFill: "outlined",
}

export const INITIAL_SURFACE_OPTICS: SurfaceOpticsState = {
  material: "frosted",
  contour: "flat",
  bevel: "subtle",
  cornerShape: "round",
  fieldFill: "outlined",
}

export function isSurfaceMaterial(value: unknown): value is SurfaceMaterial {
  return value === "opaque" || value === "frosted" || value === "liquid-glass"
}

export function isSurfaceContour(value: unknown): value is SurfaceContour {
  return value === "flat" || value === "pillow"
}

export function isControlBevel(value: unknown): value is ControlBevel {
  return (
    value === "none" ||
    value === "subtle" ||
    value === "machined" ||
    value === "press"
  )
}

export function isCornerShape(value: unknown): value is CornerShape {
  return value === "round" || value === "squircle" || value === "chamfer"
}

export function isFieldFill(value: unknown): value is FieldFill {
  return (
    value === "outlined" ||
    value === "filled" ||
    value === "underlined" ||
    value === "ghost"
  )
}

export function isDefaultSurfaceOptics(state: SurfaceOpticsState): boolean {
  return (
    state.material === DEFAULT_SURFACE_OPTICS.material &&
    state.contour === DEFAULT_SURFACE_OPTICS.contour &&
    state.bevel === DEFAULT_SURFACE_OPTICS.bevel &&
    state.cornerShape === DEFAULT_SURFACE_OPTICS.cornerShape &&
    state.fieldFill === DEFAULT_SURFACE_OPTICS.fieldFill
  )
}

export function formatSurfaceOpticsAttrs(
  state: SurfaceOpticsState
): readonly string[] {
  return [
    `data-ui-material="${state.material}"`,
    `data-ui-contour="${state.contour}"`,
    `data-ui-bevel="${state.bevel}"`,
    `data-ui-corner-shape="${state.cornerShape}"`,
    `data-ui-field-fill="${state.fieldFill}"`,
  ]
}
