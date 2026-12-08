"use client"

// Adapted from tweakcn (Apache-2.0, github.com/jnsahaj/tweakcn @ a3b47b37); modified for themercn.
// Source: components/editor/inspector-overlay.tsx.
//
// Highlight box and dual-jump card for the inspector:
// - When a hovered/pinned element belongs to a vendored Component Family
//   (resolved in findThemeClasses's single ancestor walk via static
//   DATA_SLOT_TO_FAMILY, zero extra DOM queries), displays an "Override <Family>"
//   CTA with active override count above the matched colour-token buttons.
// - Clicking the family CTA calls `requestFamilyFocus(family)` on
//   `ThemerUIStore` (exiting fullscreen preview, expanding collapsed rails,
//   opening the matching Toolbar PanelPopover, or sliding open the Contextual
//   Drawer); clicking a colour token clears any open family drawer and jumps to
//   that token in `Colors`.

import { memo, type CSSProperties } from "react"
import { ArrowRight, Inspect, Layers, Pin } from "lucide-react"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Separator } from "@workspace/ui/components/separator"
import { cn } from "@workspace/ui/lib/utils"
import { useEditorStore } from "../../../stores/editor-store"
import { useThemerUIStore } from "../../../stores/themer-ui-store"
import type { ComponentFamilyId } from "../../../types"
import { COMPONENT_FAMILIES } from "../../../types/families"
import { InspectorClassItem } from "./inspector-class-item"
import { INSPECTOR_CARD_ATTRIBUTE, type InspectorState } from "./use-inspector"

const CARD_WIDTH = 288 // w-72
const GAP = 8
/** Below this much room above the element, the card goes underneath. */
const MIN_ROOM_ABOVE = 140

const cardAttributes = { [INSPECTOR_CARD_ATTRIBUTE]: "" }

function defaultFocusFamily(family: ComponentFamilyId): void {
  useThemerUIStore.getState().requestFamilyFocus(family)
}

function InspectorFamilyJumpButton({
  family,
  onFocusFamily,
}: {
  family: ComponentFamilyId
  onFocusFamily: (family: ComponentFamilyId) => void
}) {
  const overrideCount = useEditorStore((state) => {
    const entry = state.themeState.familyOverrides[family]
    return entry ? Object.keys(entry).length : 0
  })
  const label = COMPONENT_FAMILIES[family].label

  return (
    <div className="px-2 py-1">
      <Button
        variant="secondary"
        size="sm"
        className="w-full justify-between"
        data-testid={`themer-inspector-family-${family}`}
        onClick={() => onFocusFamily(family)}
      >
        <span className="flex min-w-0 items-center gap-1.5 truncate">
          <Layers data-icon="inline-start" aria-hidden />
          <span className="truncate">Override {label}</span>
        </span>
        {overrideCount > 0 ? (
          <Badge variant="default">
            <span className="tabular-nums">{overrideCount}</span>
          </Badge>
        ) : (
          <ArrowRight data-icon="inline-end" aria-hidden />
        )}
      </Button>
    </div>
  )
}

export const InspectorOverlay = memo(function InspectorOverlay({
  state,
  onFocusColor,
  onFocusFamily = defaultFocusFamily,
}: {
  state: InspectorState
  onFocusColor: (colorKey: string) => void
  onFocusFamily?: (family: ComponentFamilyId) => void
}) {
  const { rect, classes, family, slot, bounds, pinned } = state
  if (!rect || (classes.length === 0 && family === null)) return null

  const above = rect.top >= MIN_ROOM_ABOVE
  const left = Math.max(
    GAP,
    Math.min(rect.left, bounds.width - CARD_WIDTH - GAP)
  )
  const top = above
    ? rect.top - GAP
    : Math.min(rect.top + rect.height + GAP, Math.max(GAP, bounds.height - GAP))

  return (
    <div
      data-testid="themer-inspector-overlay"
      data-themer-surface=""
      data-ui-isolate=""
      className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
    >
      <div
        className="absolute top-(--inspector-top) left-(--inspector-left) h-(--inspector-height) w-(--inspector-width) rounded-xs bg-primary/10 ring-2 ring-primary transition-[top,left,width,height] duration-100 ease-out motion-reduce:transition-none"
        style={
          {
            "--inspector-top": `${rect.top}px`,
            "--inspector-left": `${rect.left}px`,
            "--inspector-width": `${rect.width}px`,
            "--inspector-height": `${rect.height}px`,
          } as CSSProperties
        }
      />
      <div
        {...cardAttributes}
        className={cn(
          "pointer-events-auto absolute top-(--inspector-card-top) left-(--inspector-card-left) w-72 max-w-[calc(100%-1rem)] rounded-lg border bg-popover/90 text-popover-foreground shadow-xl backdrop-blur-lg",
          above && "-translate-y-full"
        )}
        style={
          {
            "--inspector-card-top": `${top}px`,
            "--inspector-card-left": `${left}px`,
          } as CSSProperties
        }
      >
        <div className="flex items-center gap-1.5 px-2 pt-2 text-sm text-muted-foreground">
          <Inspect className="size-4 shrink-0" aria-hidden />
          <span className="truncate font-medium">Inspector</span>
          {slot ? (
            <span className="text-2xs truncate font-mono text-muted-foreground">
              [{slot}]
            </span>
          ) : null}
          <span className="ms-auto shrink-0">
            {pinned ? (
              <span className="flex items-center gap-1 text-xs">
                <Pin className="size-3" aria-hidden />
                Pinned · Esc
              </span>
            ) : (
              <span className="text-xs">Click to pin</span>
            )}
          </span>
        </div>
        <Separator className="my-1" />
        {family !== null ? (
          <>
            <InspectorFamilyJumpButton
              family={family}
              onFocusFamily={onFocusFamily}
            />
            {classes.length > 0 ? <Separator className="my-1" /> : null}
          </>
        ) : null}
        {classes.length > 0 ? (
          <div className="flex max-h-64 flex-col gap-1 overflow-y-auto px-1 pb-2">
            {classes.map((className) => (
              <InspectorClassItem
                key={className}
                className={className}
                onFocusColor={onFocusColor}
              />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
})
