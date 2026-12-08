// Pure SSR/RSC-safe framing tuple helper proved in #255 (from #252 contract).
// Distributed via registry-item.json / Playground in production; placed here on
// the throwaway spike branch `spike/v2-vertical-slice` to prove complete 3-token
// tuple generation and coercion end-to-end.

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

export type FramePropsComposition = {
  [E in FrameEnvelope]: {
    envelope: E
    header?: (typeof ENVELOPE_COMPATIBLE_CAPS)[E][number]
    footer?: (typeof ENVELOPE_COMPATIBLE_CAPS)[E][number]
  }
}[FrameEnvelope]

export type FramePropsFromBase = {
  base: ContainerFramingRecipe | FrameComposition
  envelope?: FrameEnvelope
  header?: FrameCap
  footer?: FrameCap
}

export type FramePropsInput =
  | ContainerFramingRecipe
  | FramePropsComposition
  | FramePropsFromBase

export function coerceFrameComposition(input: {
  envelope?: string
  header?: string
  footer?: string
}): FrameComposition {
  const envelope: FrameEnvelope = (
    FRAME_ENVELOPES as readonly string[]
  ).includes(input.envelope ?? "")
    ? (input.envelope as FrameEnvelope)
    : "unified"
  const allowed: readonly string[] = ENVELOPE_COMPATIBLE_CAPS[envelope]
  const fallback = ENVELOPE_DEFAULT_CAP[envelope]
  const header = allowed.includes(input.header ?? "")
    ? (input.header as FrameCap)
    : fallback
  const footer = allowed.includes(input.footer ?? "")
    ? (input.footer as FrameCap)
    : fallback
  return { envelope, header, footer }
}

export function formatFrameTuple(comp: FrameComposition): string {
  return `e-${comp.envelope} h-${comp.header} f-${comp.footer}`
}

export function frameProps(input: FramePropsInput): {
  readonly "data-ui-framing": string
} {
  let raw: { envelope?: string; header?: string; footer?: string }
  if (typeof input === "string") {
    raw = FRAMING_PRESET_RECIPES[input]
  } else if ("base" in input) {
    const baseComp =
      typeof input.base === "string"
        ? FRAMING_PRESET_RECIPES[input.base]
        : input.base
    raw = {
      envelope: input.envelope ?? baseComp.envelope,
      header: input.header ?? baseComp.header,
      footer: input.footer ?? baseComp.footer,
    }
  } else {
    const hasExplicitCap =
      input.header !== undefined || input.footer !== undefined
    const omittedDefault = hasExplicitCap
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
