"use client"

// Adapted from tweakcn (Apache-2.0, github.com/jnsahaj/tweakcn @ a3b47b37); modified for themercn.
// Source: components/editor/inspector-overlay.tsx.
//
// Highlight box and scope-aware dual-jump card for the inspector:
// - When a hovered/pinned element belongs to a vendored Component Family or
//   curated Tier 3 primitive (resolved in findThemeClasses's single ancestor
//   walk via static O(1) capability maps on `data-slot` and `data-frame`, zero
//   extra DOM queries), displays configured source provenance, pick-only
//   Inspector-sampled rendered telemetry, primary "Edit <Component> scope" CTA
//   (when curated), and secondary "All <Family>" CTA above matched colour tokens.
// - Clicking either scope CTA calls `requestFamilyFocus(family, { scope, sampled })`
//   on `ThemerUIStore` (exiting fullscreen preview, expanding collapsed rails,
//   opening the matching Toolbar PanelPopover, or sliding open the 320px
//   Contextual Scope Drawer); clicking a colour token clears the drawer and
//   jumps to that token in `Colors`.

import { memo, type CSSProperties } from "react"
import {
  ArrowRight,
  Inspect,
  Layers,
  Pin,
  SlidersHorizontal,
} from "lucide-react"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Separator } from "@workspace/ui/components/separator"
import { cn } from "@workspace/ui/lib/utils"
import { useShallow } from "zustand/react/shallow"
import { useEditorStore } from "../../../stores/editor-store"
import { useThemerUIStore } from "../../../stores/themer-ui-store"
import type {
  ComponentFamilyId,
  ComponentOverrideId,
  InspectorSampledTelemetry,
  ScopeDrawerOpenOptions,
} from "../../../types"
import {
  COMPONENT_FAMILIES,
  COMPONENT_OVERRIDE_REGISTRY,
} from "../../../types/slot-registry"
import {
  getFamilyRadiusInheritsFrom,
  resolveEffectiveGlobalRadius,
} from "../../panels/family-override-schema"
import { InspectorClassItem } from "./inspector-class-item"
import { INSPECTOR_CARD_ATTRIBUTE, type InspectorState } from "./use-inspector"

const CARD_WIDTH = 288 // w-72
const GAP = 8
/** Below this much room above the element, the card goes underneath. */
const MIN_ROOM_ABOVE = 140

const cardAttributes = { [INSPECTOR_CARD_ATTRIBUTE]: "" }

function defaultFocusFamily(
  family: ComponentFamilyId,
  options?: ScopeDrawerOpenOptions
): void {
  useThemerUIStore.getState().requestFamilyFocus(family, options)
}

function readConfiguredRadius(entry: object | undefined): string | undefined {
  if (!entry) return undefined
  if ("radius" in entry && typeof entry.radius === "string") return entry.radius
  if ("bubbleRadius" in entry && typeof entry.bubbleRadius === "string") {
    return entry.bubbleRadius
  }
  return undefined
}

function InspectorScopeJumpSection({
  family,
  component,
  sampled,
  onFocusFamily,
}: {
  family: ComponentFamilyId
  component: ComponentOverrideId | null
  sampled: InspectorSampledTelemetry | null
  onFocusFamily: (
    family: ComponentFamilyId,
    options?: ScopeDrawerOpenOptions
  ) => void
}) {
  const familyEntry = useEditorStore(
    (state) => state.themeState.familyOverrides[family]
  )
  const componentEntry = useEditorStore((state) =>
    component ? state.themeState.componentOverrides[component] : undefined
  )
  const framing = useEditorStore(
    useShallow((state) => ({
      radius: state.themeState.framing.radius,
      radiusMode: state.themeState.framing.radiusMode,
      radiusOuterPx: state.themeState.framing.radiusOuterPx,
      radiusInnerPx: state.themeState.framing.radiusInnerPx,
      cornerShape: state.themeState.framing.cornerShape,
      framePad: state.themeState.framing.framePad,
      density: state.themeState.framing.density,
      controlShape: state.themeState.framing.controlShape,
    }))
  )
  const finishProfile = useEditorStore(
    (state) => state.themeState.finish.profile
  )
  const finishBorderWidth = useEditorStore(
    (state) => state.themeState.finish.borderWidth
  )
  const finishBorderStyle = useEditorStore(
    (state) => state.themeState.finish.borderStyle
  )

  const familyOverrideCount = familyEntry ? Object.keys(familyEntry).length : 0
  const compOverrideCount = componentEntry
    ? Object.keys(componentEntry).length
    : 0
  const familyLabel = COMPONENT_FAMILIES[family].label
  const compSpec = component ? COMPONENT_OVERRIDE_REGISTRY[component] : null

  const compRadius = readConfiguredRadius(componentEntry)
  const famRadius = readConfiguredRadius(familyEntry)
  const globalRadius = resolveEffectiveGlobalRadius(
    getFamilyRadiusInheritsFrom(family),
    framing,
    {
      profile: finishProfile,
      borderWidth: finishBorderWidth,
      borderStyle: finishBorderStyle,
    }
  )

  const configuredSource =
    compSpec && compRadius
      ? `${compSpec.label} (--${compSpec.prefix}radius: ${compRadius})`
      : famRadius
        ? `${familyLabel} (${famRadius})`
        : `Global (${globalRadius.token}: ${globalRadius.value})`

  return (
    <div className="flex flex-col gap-1.5 px-2 py-1">
      <div
        data-testid="themer-inspector-provenance"
        className="text-2xs flex flex-col gap-0.5 rounded-md border bg-muted/40 px-2 py-1 text-muted-foreground"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="shrink-0">Configured</span>
          <span className="truncate font-mono text-foreground">
            {configuredSource}
          </span>
        </div>
        {sampled ? (
          <div
            data-testid="themer-inspector-sampled"
            className="flex items-center justify-between gap-2"
          >
            <span className="shrink-0">Inspector-sampled</span>
            <span className="shrink-0 font-mono font-medium text-foreground tabular-nums">
              {sampled.renderedValue}
            </span>
          </div>
        ) : null}
      </div>

      {compSpec ? (
        <Button
          variant="default"
          size="sm"
          className="w-full justify-between"
          data-testid={`themer-inspector-component-${compSpec.id}`}
          onClick={() => onFocusFamily(family, { scope: compSpec.id, sampled })}
        >
          <span className="flex min-w-0 items-center gap-1.5 truncate">
            <SlidersHorizontal data-icon="inline-start" aria-hidden />
            <span className="truncate">Edit {compSpec.label} scope</span>
          </span>
          {compOverrideCount > 0 ? (
            <Badge variant="secondary">
              <span className="tabular-nums">{compOverrideCount}</span>
            </Badge>
          ) : (
            <ArrowRight data-icon="inline-end" aria-hidden />
          )}
        </Button>
      ) : null}

      <Button
        variant="secondary"
        size="sm"
        className="w-full justify-between"
        data-testid={`themer-inspector-family-${family}`}
        onClick={() => onFocusFamily(family, { scope: "all", sampled })}
      >
        <span className="flex min-w-0 items-center gap-1.5 truncate">
          <Layers data-icon="inline-start" aria-hidden />
          <span className="truncate">All {familyLabel}</span>
        </span>
        {familyOverrideCount > 0 ? (
          <Badge variant="default">
            <span className="tabular-nums">{familyOverrideCount}</span>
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
  onFocusFamily?: (
    family: ComponentFamilyId,
    options?: ScopeDrawerOpenOptions
  ) => void
}) {
  const { rect, classes, family, component, slot, sampled, bounds, pinned } =
    state
  if (!rect || (classes.length === 0 && family === null)) return null

  const above = rect.top >= MIN_ROOM_ABOVE
  const belowTop = rect.top + rect.height + GAP
  const roomBelow = bounds.height - belowTop
  const clampBottom = !above && roomBelow < MIN_ROOM_ABOVE
  const anchorBottom = above || clampBottom
  const left = Math.max(
    GAP,
    Math.min(rect.left, bounds.width - CARD_WIDTH - GAP)
  )
  const top = above
    ? rect.top - GAP
    : clampBottom
      ? Math.max(GAP, bounds.height - GAP)
      : belowTop
  const maxCardHeight = above
    ? Math.max(MIN_ROOM_ABOVE, rect.top - GAP * 2)
    : clampBottom
      ? Math.max(0, bounds.height - GAP * 2)
      : Math.max(MIN_ROOM_ABOVE, roomBelow - GAP)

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
          "pointer-events-auto absolute top-(--inspector-card-top) left-(--inspector-card-left) flex max-h-(--inspector-card-max-h) w-72 max-w-[calc(100%-1rem)] flex-col overflow-y-auto rounded-lg border bg-popover/90 text-popover-foreground shadow-xl backdrop-blur-lg",
          anchorBottom && "-translate-y-full"
        )}
        style={
          {
            "--inspector-card-top": `${top}px`,
            "--inspector-card-left": `${left}px`,
            "--inspector-card-max-h": `${maxCardHeight}px`,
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
            <InspectorScopeJumpSection
              family={family}
              component={component}
              sampled={sampled}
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
