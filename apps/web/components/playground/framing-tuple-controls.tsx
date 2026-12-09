"use client"

import {
  ENVELOPE_COMPATIBLE_CAPS,
  FRAME_CAPS,
  FRAME_ENVELOPES,
  coerceFrameComposition,
  type FrameCap,
  type FrameComposition,
} from "@/components/primitives/frame-props"
import {
  FRAME_CAP_BY_ID,
  FRAME_ENVELOPE_BY_ID,
  isCatalogFrameCap,
  isCatalogFrameEnvelope,
} from "@/lib/framing-catalog"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"
import { cn } from "@workspace/ui/lib/utils"

export interface FramingTupleControlsProps {
  readonly composition: FrameComposition
  readonly onCompositionChange: (next: FrameComposition) => void
  readonly ariaLabels: {
    readonly envelope: string
    readonly header: string
    readonly footer: string
  }
  /** Show numbered headings, tuple/cap counts, and explanatory captions (used in the full Composer). */
  readonly detailed?: boolean
  readonly className?: string
}

/**
 * Shared 3-column `(Envelope × Header Cap × Footer Cap)` selector across all
 * 50 legal Container Framing tuples. Used by both `FramingComposer` and the
 * `CanvasStudioBar` custom 5×7 drawer so coercion and compatibility rules live
 * in one place.
 */
export function FramingTupleControls({
  composition,
  onCompositionChange,
  ariaLabels,
  detailed = false,
  className,
}: FramingTupleControlsProps) {
  const compatibleCaps: readonly FrameCap[] =
    ENVELOPE_COMPATIBLE_CAPS[composition.envelope]
  const activeEnvelopeMeta = FRAME_ENVELOPE_BY_ID[composition.envelope]
  const activeHeaderMeta = FRAME_CAP_BY_ID[composition.header]
  const activeFooterMeta = FRAME_CAP_BY_ID[composition.footer]

  return (
    <div
      className={cn(
        "grid grid-cols-[minmax(0,1fr)] lg:grid-cols-3",
        detailed ? "gap-5" : "gap-4",
        className
      )}
    >
      <div
        className={cn("flex min-w-0 flex-col", detailed ? "gap-2" : "gap-1.5")}
      >
        <div className="flex items-center justify-between gap-2">
          <span
            className={cn(
              "text-xs font-medium",
              detailed ? "text-foreground" : "text-muted-foreground"
            )}
          >
            {detailed ? "1. Envelope" : "Envelope"}
          </span>
          {detailed && (
            <span className="text-xs text-muted-foreground tabular-nums">
              {activeEnvelopeMeta.legalCount}{" "}
              {activeEnvelopeMeta.legalCount === 1 ? "tuple" : "tuples"}
            </span>
          )}
        </div>
        <ToggleGroup
          aria-label={ariaLabels.envelope}
          variant="outline"
          size="sm"
          spacing={1}
          className="flex w-full max-w-full flex-wrap"
          value={[composition.envelope]}
          onValueChange={(next) => {
            const picked = next[0]
            if (isCatalogFrameEnvelope(picked)) {
              onCompositionChange(
                coerceFrameComposition({
                  envelope: picked,
                  header: composition.header,
                  footer: composition.footer,
                })
              )
            }
          }}
        >
          {FRAME_ENVELOPES.map((envelope) => (
            <ToggleGroupItem key={envelope} value={envelope}>
              {FRAME_ENVELOPE_BY_ID[envelope].label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {detailed && (
          <p className="text-xs text-muted-foreground">
            {activeEnvelopeMeta.description}
          </p>
        )}
      </div>

      <div
        className={cn("flex min-w-0 flex-col", detailed ? "gap-2" : "gap-1.5")}
      >
        <div className="flex items-center justify-between gap-2">
          <span
            className={cn(
              "text-xs font-medium",
              detailed ? "text-foreground" : "text-muted-foreground"
            )}
          >
            {detailed ? "2. Header Cap" : "Header Cap"}
          </span>
          {detailed && (
            <span className="text-xs text-muted-foreground tabular-nums">
              {compatibleCaps.length} / {FRAME_CAPS.length} compatible
            </span>
          )}
        </div>
        <ToggleGroup
          aria-label={ariaLabels.header}
          variant="outline"
          size="sm"
          spacing={1}
          className="flex w-full max-w-full flex-wrap"
          value={[composition.header]}
          onValueChange={(next) => {
            const picked = next[0]
            if (isCatalogFrameCap(picked)) {
              onCompositionChange(
                coerceFrameComposition({
                  envelope: composition.envelope,
                  header: picked,
                  footer: composition.footer,
                })
              )
            }
          }}
        >
          {FRAME_CAPS.map((cap) => (
            <ToggleGroupItem
              key={cap}
              value={cap}
              disabled={!compatibleCaps.includes(cap)}
            >
              {FRAME_CAP_BY_ID[cap].label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {detailed && (
          <p className="text-xs text-muted-foreground">
            {activeHeaderMeta.description}
          </p>
        )}
      </div>

      <div
        className={cn("flex min-w-0 flex-col", detailed ? "gap-2" : "gap-1.5")}
      >
        <div className="flex items-center justify-between gap-2">
          <span
            className={cn(
              "text-xs font-medium",
              detailed ? "text-foreground" : "text-muted-foreground"
            )}
          >
            {detailed ? "3. Footer Cap" : "Footer Cap"}
          </span>
          {detailed && (
            <span className="text-xs text-muted-foreground tabular-nums">
              {compatibleCaps.length} / {FRAME_CAPS.length} compatible
            </span>
          )}
        </div>
        <ToggleGroup
          aria-label={ariaLabels.footer}
          variant="outline"
          size="sm"
          spacing={1}
          className="flex w-full max-w-full flex-wrap"
          value={[composition.footer]}
          onValueChange={(next) => {
            const picked = next[0]
            if (isCatalogFrameCap(picked)) {
              onCompositionChange(
                coerceFrameComposition({
                  envelope: composition.envelope,
                  header: composition.header,
                  footer: picked,
                })
              )
            }
          }}
        >
          {FRAME_CAPS.map((cap) => (
            <ToggleGroupItem
              key={cap}
              value={cap}
              disabled={!compatibleCaps.includes(cap)}
            >
              {FRAME_CAP_BY_ID[cap].label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {detailed && (
          <p className="text-xs text-muted-foreground">
            {activeFooterMeta.description}
          </p>
        )}
      </div>
    </div>
  )
}
