/**
 * Pure SSR/RSC-safe Container Framing tuple helper (Local Primitive).
 *
 * Emits complete canonical three-token `data-ui-framing="e-<env> h-<head> f-<foot>"`
 * attributes across the 50 legal `(Envelope × Compatible Caps)` compositions and
 * 8 named one-click recipes without importing `themercn` at runtime.
 */

export const FRAME_ENVELOPES = [
  "unified",
  "nested",
  "split",
  "immersive",
  "open",
] as const

export type FrameEnvelope = (typeof FRAME_ENVELOPES)[number]

export const FRAME_CAPS = [
  "integrated",
  "nested",
  "segmented",
  "outboard",
  "detached",
  "sleeve",
  "immersive",
] as const

export type FrameCap = (typeof FRAME_CAPS)[number]

export type ContainerFramingRecipe =
  | "unified"
  | "nested"
  | "segmented"
  | "outboard"
  | "detached"
  | "open"
  | "sleeve"
  | "immersive"

export const ENVELOPE_COMPATIBLE_CAPS = {
  unified: ["integrated"],
  nested: ["integrated", "nested"],
  split: ["integrated", "segmented", "outboard", "detached", "sleeve"],
  immersive: ["integrated", "immersive"],
  open: ["integrated", "outboard", "segmented", "detached"],
} as const satisfies Record<FrameEnvelope, readonly FrameCap[]>

export const ENVELOPE_DEFAULT_CAP: Readonly<Record<FrameEnvelope, FrameCap>> = {
  unified: "integrated",
  nested: "nested",
  split: "segmented",
  immersive: "immersive",
  open: "integrated",
}

export interface FrameComposition {
  readonly envelope: FrameEnvelope
  readonly header: FrameCap
  readonly footer: FrameCap
}

export const FRAMING_PRESET_RECIPES: Readonly<
  Record<ContainerFramingRecipe, FrameComposition>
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

/** Compile-time discriminated union restricting `header`/`footer` to caps compatible with `envelope`. */
export type FramePropsComposition = {
  [E in FrameEnvelope]: {
    readonly envelope: E
    readonly header?: (typeof ENVELOPE_COMPATIBLE_CAPS)[E][number]
    readonly footer?: (typeof ENVELOPE_COMPATIBLE_CAPS)[E][number]
  }
}[FrameEnvelope]

/** Base-recipe or base-composition override coerced against the 50 legal compositions. */
export interface FramePropsFromBase {
  readonly base: ContainerFramingRecipe | FrameComposition
  readonly envelope?: FrameEnvelope
  readonly header?: FrameCap
  readonly footer?: FrameCap
}

export type FramePropsInput =
  ContainerFramingRecipe | FramePropsComposition | FramePropsFromBase

export type FrameTupleAttributes = Readonly<{
  "data-ui-framing": string
}>

function resolveEnvelope(raw: string | undefined): FrameEnvelope {
  for (const candidate of FRAME_ENVELOPES) {
    if (candidate === raw) return candidate
  }
  return "unified"
}

function resolveCapForEnvelope(
  envelope: FrameEnvelope,
  raw: string | undefined
): FrameCap {
  const allowed: readonly FrameCap[] = ENVELOPE_COMPATIBLE_CAPS[envelope]
  for (const candidate of allowed) {
    if (candidate === raw) return candidate
  }
  return ENVELOPE_DEFAULT_CAP[envelope]
}

/** Pure coercion into one of the 50 legal `(Envelope × Compatible Caps)` compositions. */
export function coerceFrameComposition(input: {
  readonly envelope?: string
  readonly header?: string
  readonly footer?: string
}): FrameComposition {
  const envelope = resolveEnvelope(input.envelope)
  return {
    envelope,
    header: resolveCapForEnvelope(envelope, input.header),
    footer: resolveCapForEnvelope(envelope, input.footer),
  }
}

/** Serializes a validated composition into its complete canonical three-token wire tuple. */
export function formatFrameTuple(comp: FrameComposition): string {
  return `e-${comp.envelope} h-${comp.header} f-${comp.footer}`
}

function lookupFramingRecipe(name: string): Partial<FrameComposition> {
  return Object.hasOwn(FRAMING_PRESET_RECIPES, name)
    ? FRAMING_PRESET_RECIPES[name as ContainerFramingRecipe]
    : {}
}

/**
 * Returns spreadable `data-ui-framing` attributes for a named recipe,
 * structured `Envelope × Caps` input, or `{ base, ... }` override.
 */
export function frameProps(input: FramePropsInput): FrameTupleAttributes {
  let raw: {
    readonly envelope?: string
    readonly header?: string
    readonly footer?: string
  }

  if (typeof input === "string") {
    raw = lookupFramingRecipe(input)
  } else if ("base" in input) {
    const baseComp =
      typeof input.base === "string"
        ? lookupFramingRecipe(input.base)
        : input.base
    raw = {
      envelope: input.envelope ?? baseComp.envelope,
      header: input.header ?? baseComp.header,
      footer: input.footer ?? baseComp.footer,
    }
  } else {
    const hasExplicitCap =
      input.header !== undefined || input.footer !== undefined
    const omittedDefault: FrameCap = hasExplicitCap
      ? "integrated"
      : ENVELOPE_DEFAULT_CAP[input.envelope]
    raw = {
      envelope: input.envelope,
      header: input.header ?? omittedDefault,
      footer: input.footer ?? omittedDefault,
    }
  }

  return {
    "data-ui-framing": formatFrameTuple(coerceFrameComposition(raw)),
  }
}
