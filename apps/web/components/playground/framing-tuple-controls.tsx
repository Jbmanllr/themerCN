"use client"

import { useId } from "react"

import {
  ENVELOPE_COMPATIBLE_CAPS,
  FRAME_CAPS,
  FRAME_ENVELOPES,
  coerceFrameComposition,
  type FrameCap,
  type FrameComposition,
  type FrameEnvelope,
} from "@/components/primitives/frame-props"
import {
  FRAME_CAP_BY_ID,
  FRAME_ENVELOPE_BY_ID,
  isCatalogFrameCap,
  isCatalogFrameEnvelope,
} from "@/lib/framing-catalog"
import { Label } from "@workspace/ui/components/label"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import { cn } from "@workspace/ui/lib/utils"

const ENVELOPE_SELECT_ITEMS: readonly {
  readonly value: FrameEnvelope
  readonly label: string
}[] = FRAME_ENVELOPES.map((envelope) => ({
  value: envelope,
  label: FRAME_ENVELOPE_BY_ID[envelope].label,
}))

const CAP_SELECT_ITEMS: readonly {
  readonly value: FrameCap
  readonly label: string
}[] = FRAME_CAPS.map((cap) => ({
  value: cap,
  label: FRAME_CAP_BY_ID[cap].label,
}))

export interface FramingTupleControlsProps {
  readonly composition: FrameComposition
  readonly onCompositionChange: (next: FrameComposition) => void
  readonly ariaLabels: {
    readonly envelope: string
    readonly header: string
    readonly footer: string
  }
  /** Show tuple/cap compatibility counts and concise descriptions beneath each select. */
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
  const idPrefix = useId()
  const envelopeId = `${idPrefix}-envelope`
  const headerId = `${idPrefix}-header`
  const footerId = `${idPrefix}-footer`

  const compatibleCaps: readonly FrameCap[] =
    ENVELOPE_COMPATIBLE_CAPS[composition.envelope]
  const activeEnvelopeMeta = FRAME_ENVELOPE_BY_ID[composition.envelope]
  const activeHeaderMeta = FRAME_CAP_BY_ID[composition.header]
  const activeFooterMeta = FRAME_CAP_BY_ID[composition.footer]

  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-3 sm:grid-cols-3",
        detailed && "sm:gap-4",
        className
      )}
    >
      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={envelopeId}>Envelope</Label>
          {detailed && (
            <span className="text-xs text-muted-foreground tabular-nums">
              {activeEnvelopeMeta.legalCount}{" "}
              {activeEnvelopeMeta.legalCount === 1 ? "tuple" : "tuples"}
            </span>
          )}
        </div>
        <Select
          items={ENVELOPE_SELECT_ITEMS}
          value={composition.envelope}
          onValueChange={(next) => {
            if (isCatalogFrameEnvelope(next)) {
              onCompositionChange(
                coerceFrameComposition({
                  envelope: next,
                  header: composition.header,
                  footer: composition.footer,
                })
              )
            }
          }}
        >
          <SelectTrigger
            id={envelopeId}
            size="sm"
            aria-label={ariaLabels.envelope}
            className="w-full"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false}>
            <SelectGroup>
              {ENVELOPE_SELECT_ITEMS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        {detailed && (
          <p className="text-xs text-muted-foreground">
            {activeEnvelopeMeta.description}
          </p>
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={headerId}>Header Cap</Label>
          {detailed && (
            <span className="text-xs text-muted-foreground tabular-nums">
              {compatibleCaps.length} / {FRAME_CAPS.length} compatible
            </span>
          )}
        </div>
        <Select
          items={CAP_SELECT_ITEMS}
          value={composition.header}
          onValueChange={(next) => {
            if (isCatalogFrameCap(next)) {
              onCompositionChange(
                coerceFrameComposition({
                  envelope: composition.envelope,
                  header: next,
                  footer: composition.footer,
                })
              )
            }
          }}
        >
          <SelectTrigger
            id={headerId}
            size="sm"
            aria-label={ariaLabels.header}
            className="w-full"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false}>
            <SelectGroup>
              {CAP_SELECT_ITEMS.map((item) => (
                <SelectItem
                  key={item.value}
                  value={item.value}
                  disabled={!compatibleCaps.includes(item.value)}
                >
                  {item.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        {detailed && (
          <p className="text-xs text-muted-foreground">
            {activeHeaderMeta.description}
          </p>
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={footerId}>Footer Cap</Label>
          {detailed && (
            <span className="text-xs text-muted-foreground tabular-nums">
              {compatibleCaps.length} / {FRAME_CAPS.length} compatible
            </span>
          )}
        </div>
        <Select
          items={CAP_SELECT_ITEMS}
          value={composition.footer}
          onValueChange={(next) => {
            if (isCatalogFrameCap(next)) {
              onCompositionChange(
                coerceFrameComposition({
                  envelope: composition.envelope,
                  header: composition.header,
                  footer: next,
                })
              )
            }
          }}
        >
          <SelectTrigger
            id={footerId}
            size="sm"
            aria-label={ariaLabels.footer}
            className="w-full"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false}>
            <SelectGroup>
              {CAP_SELECT_ITEMS.map((item) => (
                <SelectItem
                  key={item.value}
                  value={item.value}
                  disabled={!compatibleCaps.includes(item.value)}
                >
                  {item.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        {detailed && (
          <p className="text-xs text-muted-foreground">
            {activeFooterMeta.description}
          </p>
        )}
      </div>
    </div>
  )
}
