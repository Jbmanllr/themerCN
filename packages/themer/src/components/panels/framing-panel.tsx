"use client"

// Panel 2 — Framing (Linear Studio):
// - Level 1 (always visible): 8 canonical Container Framing recipe tiles
//   (4x2 diagrams; badge switches to "Custom" on any of the 42 non-recipe
//   legal tuples), Control Shape, Density, inline Component Family chips
//   (Cards, Navigation, Shell; plus Buttons, Fields, Badges), and Framing
//   pin bar (`N pinned · Reset to defaults`).
// - Level 2 (collapsible): Macro App Shell (`Auto | Docked | Floating | Inset`),
//   Meso `Envelope × Compatible Caps` composer with live coercion notice pill,
//   Border Radius, Geometry Precision (zero border controls — Borders & Strokes
//   live in Panel 3 Finish & Depth), and Base Spacing.

import * as React from "react"
import { useShallow } from "zustand/react/shallow"
import { Badge } from "@workspace/ui/components/badge"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"
import { RADIUS_PRESETS, SPACING_PRESETS } from "../../config/constants"
import { DEFAULT_FRAMING_DOMAIN } from "../../config/defaults"
import { isOneOf } from "../../config/settings"
import { useEditorStore } from "../../stores/editor-store"
import type {
  AppShellMode,
  ComponentFamilyId,
  ContainerFraming,
  ControlShape,
  CornerShape,
  Density,
  FrameCap,
  FrameEnvelope,
  PageSectionStyle,
  RadiusMode,
} from "../../types"
import {
  APP_SHELL_MODES,
  CONTAINER_FRAMINGS,
  ENVELOPE_COMPATIBLE_CAPS,
  FRAME_CAPS,
  FRAME_ENVELOPES,
  PAGE_SECTION_STYLES,
  coerceFrameEnvelopeSwitch,
  formatFramingAttr,
  matchFramingRecipe,
} from "../../types/design-axes"
import {
  computeInnerRadiusPx,
  computeOuterRadiusPx,
  resolveFramingPhysics,
} from "../../utils/derive-surface"
import { formatCssNumber, parseLength } from "../../utils/length"
import { singleToggleProps } from "../../utils/single-toggle"
import { ControlSection } from "../editor/control-section"
import { PresetSliderControl } from "../editor/preset-slider-control"
import {
  AxisChipGroup,
  DomainPinBar,
  InlineFamilyChips,
  OverrideChipGroup,
  OverrideLengthControl,
  OverrideNumericControl,
  type ChipOption,
} from "./axis-controls"

const isContainerFraming = isOneOf(CONTAINER_FRAMINGS)
const isAppShellMode = isOneOf(APP_SHELL_MODES)
const isPageSectionStyle = isOneOf(PAGE_SECTION_STYLES)
const isFrameEnvelope = isOneOf(FRAME_ENVELOPES)
const isFrameCap = isOneOf(FRAME_CAPS)

const CONTROL_SHAPE_OPTIONS: readonly ChipOption<ControlShape>[] = [
  { value: "matched", label: "Matched" },
  { value: "pill", label: "Pill" },
]

const DENSITY_OPTIONS: readonly ChipOption<Density>[] = [
  { value: "compact", label: "Compact" },
  { value: "standard", label: "Standard" },
  { value: "comfortable", label: "Comfortable" },
]

const APP_SHELL_OPTIONS: readonly ChipOption<AppShellMode>[] = [
  { value: "auto", label: "Auto" },
  { value: "docked", label: "Docked" },
  { value: "floating", label: "Floating" },
  { value: "inset", label: "Inset" },
]

const PAGE_SECTION_OPTIONS: readonly ChipOption<PageSectionStyle>[] = [
  { value: "open", label: "Open" },
  { value: "rails", label: "Rails" },
  { value: "crosshairs", label: "Marks" },
  { value: "ruled", label: "Ruled" },
  { value: "boxed", label: "Boxed" },
]

const CORNER_SHAPE_OPTIONS: readonly ChipOption<CornerShape>[] = [
  { value: "round", label: "Round" },
  { value: "squircle", label: "Squircle" },
  { value: "chamfer", label: "Chamfer" },
]

const RADIUS_MODE_OPTIONS: readonly ChipOption<RadiusMode>[] = [
  { value: "concentric", label: "Concentric" },
  { value: "uniform", label: "Uniform" },
]

const FRAME_PAD_PRESETS = ["0px", "4px", "6px", "8px", "12px"] as const

const FRAMING_FAMILIES: readonly ComponentFamilyId[] = [
  "cards",
  "navigation",
  "shell",
]
const SHAPE_FAMILIES: readonly ComponentFamilyId[] = [
  "buttons",
  "fields",
  "badges",
]

function capitalize(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1)
}

function FramingGlyph({ framing }: { framing: ContainerFraming }) {
  switch (framing) {
    case "unified":
      return (
        <span
          aria-hidden
          className="flex h-5 w-8 flex-col justify-between rounded-xs border border-border bg-background p-0.5"
        >
          <span className="h-1 w-4 rounded-xs bg-foreground/40" />
          <span className="h-1.5 w-full rounded-xs bg-muted" />
        </span>
      )
    case "nested":
      return (
        <span
          aria-hidden
          className="flex h-5 w-8 flex-col justify-between rounded-xs border border-border bg-muted p-0.5"
        >
          <span className="h-1 w-4 rounded-xs bg-foreground/40" />
          <span className="h-2 w-full rounded-xs border border-border bg-background" />
        </span>
      )
    case "segmented":
      return (
        <span aria-hidden className="flex h-5 w-8 flex-col gap-0.5">
          <span className="h-1.5 w-full rounded-xs border border-border bg-background" />
          <span className="h-3 w-full rounded-xs border border-border bg-background" />
        </span>
      )
    case "outboard":
      return (
        <span aria-hidden className="flex h-5 w-8 flex-col gap-0.5">
          <span className="h-1 w-4 rounded-xs bg-foreground/50" />
          <span className="h-3.5 w-full rounded-xs border border-border bg-background" />
        </span>
      )
    case "detached":
      return (
        <span
          aria-hidden
          className="flex h-5 w-8 flex-col justify-between rounded-xs border border-border bg-background p-0.5"
        >
          <span className="h-1 w-5 rounded-xs bg-foreground/40" />
          <span className="h-1.5 w-full rounded-xs bg-muted" />
        </span>
      )
    case "open":
      return (
        <span
          aria-hidden
          className="flex h-5 w-8 flex-col justify-between border-t border-b border-border py-0.5"
        >
          <span className="h-1 w-4 rounded-xs bg-foreground/40" />
          <span className="h-1.5 w-full rounded-xs bg-muted" />
        </span>
      )
    case "sleeve":
      return (
        <span
          aria-hidden
          className="flex h-5 w-8 flex-col overflow-hidden rounded-xs border border-border bg-background"
        >
          <span className="h-1.5 w-full bg-muted" />
          <span className="flex-1 bg-background" />
        </span>
      )
    case "immersive":
      return (
        <span
          aria-hidden
          className="relative flex h-5 w-8 items-end overflow-hidden rounded-xs border border-border bg-primary/20 p-0.5"
        >
          <span className="h-1.5 w-5 rounded-xs bg-background" />
        </span>
      )
  }
}

function ContainerFramingPicker({
  onSelectRecipe,
}: {
  onSelectRecipe: (recipe: ContainerFraming) => void
}) {
  const framingTuple = useEditorStore(
    useShallow((state) => ({
      envelope: state.themeState.framing.envelope,
      header: state.themeState.framing.header,
      footer: state.themeState.framing.footer,
    }))
  )
  const framing = matchFramingRecipe(framingTuple)

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-foreground">
          Container Framing
        </span>
        {framing === null ? (
          <Badge variant="outline" data-testid="themer-framing-recipe-readout">
            Custom
          </Badge>
        ) : (
          <span
            data-testid="themer-framing-recipe-readout"
            className="text-2xs text-muted-foreground capitalize"
          >
            {framing}
          </span>
        )}
      </div>
      <ToggleGroup
        aria-label="Container Framing"
        variant="outline"
        size="lg"
        spacing={1}
        className="grid w-full grid-cols-4"
        {...singleToggleProps({
          value: framing ?? undefined,
          guard: isContainerFraming,
          onValueChange: onSelectRecipe,
        })}
      >
        {CONTAINER_FRAMINGS.map((option) => (
          <ToggleGroupItem
            key={option}
            value={option}
            data-testid={`themer-framing-recipe-${option}`}
            className="flex flex-col gap-0.5 px-1 py-1"
          >
            <FramingGlyph framing={option} />
            <span className="text-2xs leading-none capitalize">{option}</span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  )
}

function PageSectionGlyph({ pageStyle }: { pageStyle: PageSectionStyle }) {
  switch (pageStyle) {
    case "open":
      return (
        <span
          aria-hidden
          className="flex h-4 w-7 flex-col justify-center gap-1 px-1"
        >
          <span className="h-0.5 w-3.5 rounded-xs bg-foreground/45" />
          <span className="h-1 w-full rounded-xs bg-muted" />
        </span>
      )
    case "rails":
      return (
        <span
          aria-hidden
          className="flex h-4 w-7 flex-col justify-between border-x border-border px-1 py-0.5"
        >
          <span className="h-0.5 w-3 rounded-xs bg-foreground/45" />
          <span className="h-px w-full bg-border" />
          <span className="h-0.5 w-4 rounded-xs bg-muted-foreground/40" />
        </span>
      )
    case "crosshairs":
      return (
        <span
          aria-hidden
          className="relative flex h-4 w-7 flex-col justify-between border-x border-t border-border px-1 py-0.5"
        >
          <span className="absolute -top-0.5 -left-0.5 size-1 rounded-full bg-foreground/65" />
          <span className="absolute -top-0.5 -right-0.5 size-1 rounded-full bg-foreground/65" />
          <span className="h-0.5 w-3 rounded-xs bg-foreground/45" />
          <span className="h-0.5 w-4 rounded-xs bg-muted-foreground/40" />
        </span>
      )
    case "ruled":
      return (
        <span
          aria-hidden
          className="flex h-4 w-7 flex-col justify-between border-y border-border py-0.5"
        >
          <span className="h-0.5 w-3.5 rounded-xs bg-foreground/45" />
          <span className="h-px w-full bg-border" />
        </span>
      )
    case "boxed":
      return (
        <span aria-hidden className="flex h-4 w-7 flex-col gap-0.5 p-0.5">
          <span className="flex-1 rounded-xs border border-border bg-background" />
          <span className="flex-1 rounded-xs border border-border bg-muted/60" />
        </span>
      )
  }
}

function PageSectionsPicker() {
  const page = useEditorStore((state) => state.themeState.framing.page)
  const updateFraming = useEditorStore((state) => state.updateFraming)

  const handleChange = React.useCallback(
    (next: PageSectionStyle) => updateFraming({ page: next }),
    [updateFraming]
  )

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-foreground">
          Page Sections
        </span>
        <span
          data-testid="themer-page-readout"
          className="text-2xs text-muted-foreground capitalize"
        >
          {page}
        </span>
      </div>
      <ToggleGroup
        aria-label="Page Sections"
        variant="outline"
        size="lg"
        spacing={1}
        className="grid w-full grid-cols-5"
        {...singleToggleProps({
          value: page,
          guard: isPageSectionStyle,
          onValueChange: handleChange,
        })}
      >
        {PAGE_SECTION_OPTIONS.map((option) => (
          <ToggleGroupItem
            key={option.value}
            value={option.value}
            data-testid={`themer-page-${option.value}`}
            className="flex min-w-0 flex-col gap-0.5 px-1 py-1"
          >
            <PageSectionGlyph pageStyle={option.value} />
            <span className="text-2xs truncate leading-none">
              {option.label}
            </span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  )
}

function AppShellControl() {
  const shell = useEditorStore((state) => state.themeState.framing.shell)
  const updateFraming = useEditorStore((state) => state.updateFraming)

  const handleChange = React.useCallback(
    (next: AppShellMode) => updateFraming({ shell: next }),
    [updateFraming]
  )

  return (
    <div className="flex flex-col gap-2">
      <ToggleGroup
        aria-label="App Shell"
        variant="outline"
        size="sm"
        spacing={1}
        className="grid w-full grid-cols-4"
        {...singleToggleProps({
          value: shell,
          guard: isAppShellMode,
          onValueChange: handleChange,
        })}
      >
        {APP_SHELL_OPTIONS.map((option) => (
          <ToggleGroupItem
            key={option.value}
            value={option.value}
            data-testid={`themer-shell-${option.value}`}
            className="min-w-0 px-1.5"
          >
            <span className="truncate text-xs">{option.label}</span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <p className="text-2xs text-muted-foreground">
        Emits <code className="font-mono">data-ui-shell</code> on Host; omitted
        on <code className="font-mono">auto</code>.
      </p>
    </div>
  )
}

function EnvelopeCapsComposer({
  coercionNotice,
  onEnvelopeChange,
  onCapChange,
}: {
  coercionNotice: string | null
  onEnvelopeChange: (nextEnvelope: FrameEnvelope) => void
  onCapChange: (position: "header" | "footer", cap: FrameCap) => void
}) {
  const framing = useEditorStore(
    useShallow((state) => ({
      envelope: state.themeState.framing.envelope,
      header: state.themeState.framing.header,
      footer: state.themeState.framing.footer,
    }))
  )
  const compatibleCaps = ENVELOPE_COMPATIBLE_CAPS[framing.envelope]

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-foreground">Envelope</span>
          <span className="text-2xs text-muted-foreground tabular-nums">
            {compatibleCaps.length} compatible{" "}
            {compatibleCaps.length === 1 ? "cap" : "caps"}
          </span>
        </div>
        <ToggleGroup
          aria-label="Framing Envelope"
          variant="outline"
          size="sm"
          spacing={1}
          className="flex w-full flex-wrap"
          {...singleToggleProps({
            value: framing.envelope,
            guard: isFrameEnvelope,
            onValueChange: onEnvelopeChange,
          })}
        >
          {FRAME_ENVELOPES.map((env) => (
            <ToggleGroupItem
              key={env}
              value={env}
              data-testid={`themer-envelope-${env}`}
              className="px-2"
            >
              <span className="text-xs capitalize">{env}</span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      {coercionNotice ? (
        <div
          role="status"
          data-testid="themer-framing-coercion-notice"
          className="text-2xs rounded-md border bg-muted/50 px-2.5 py-1.5 text-muted-foreground"
        >
          {coercionNotice}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-foreground">
            Header Cap
          </span>
          <Select
            value={framing.header}
            onValueChange={(next) => {
              if (isFrameCap(next)) onCapChange("header", next)
            }}
          >
            <SelectTrigger
              size="sm"
              className="w-full"
              aria-label="Header Cap"
              data-testid="themer-header-cap-select"
            >
              <SelectValue>{capitalize(framing.header)}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {compatibleCaps.map((cap) => (
                  <SelectItem key={cap} value={cap}>
                    {capitalize(cap)}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-foreground">
            Footer Cap
          </span>
          <Select
            value={framing.footer}
            onValueChange={(next) => {
              if (isFrameCap(next)) onCapChange("footer", next)
            }}
          >
            <SelectTrigger
              size="sm"
              className="w-full"
              aria-label="Footer Cap"
              data-testid="themer-footer-cap-select"
            >
              <SelectValue>{capitalize(framing.footer)}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {compatibleCaps.map((cap) => (
                  <SelectItem key={cap} value={cap}>
                    {capitalize(cap)}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
      </div>

      <p className="text-2xs text-muted-foreground">
        Tuple:{" "}
        <code className="font-mono text-foreground">
          {formatFramingAttr(framing)}
        </code>
      </p>
    </div>
  )
}

function RadiusPreviewWithConcentricReadout({ radius }: { radius: string }) {
  const {
    radiusMode,
    cornerShape,
    framePad,
    density,
    radiusOuterPx,
    radiusInnerPx,
    finishProfile,
    finishBorderWidth,
  } = useEditorStore(
    useShallow((state) => ({
      radiusMode: state.themeState.framing.radiusMode,
      cornerShape: state.themeState.framing.cornerShape,
      framePad: state.themeState.framing.framePad,
      density: state.themeState.framing.density,
      radiusOuterPx: state.themeState.framing.radiusOuterPx,
      radiusInnerPx: state.themeState.framing.radiusInnerPx,
      finishProfile: state.themeState.finish.profile,
      finishBorderWidth: state.themeState.finish.borderWidth,
    }))
  )
  const physics = resolveFramingPhysics(
    {
      ...DEFAULT_FRAMING_DOMAIN,
      radiusMode,
      cornerShape,
      framePad,
      density,
    },
    finishProfile,
    finishBorderWidth
  )

  const radiusValue = radius || DEFAULT_FRAMING_DOMAIN.radius
  const outerPx = computeOuterRadiusPx(radiusValue, { radiusOuterPx })
  const innerPx = computeInnerRadiusPx({
    radius: radiusValue,
    physics,
    framing: { radiusOuterPx, radiusInnerPx },
  })

  return (
    <div className="flex flex-col gap-2 pt-2">
      <div className="grid grid-cols-4 gap-2">
        <div
          className="h-10 w-full rounded-(length:--preview-radius) bg-primary"
          style={{ "--preview-radius": radius } as React.CSSProperties}
        />
        <div
          className="h-10 w-full rounded-(length:--preview-radius) border-2 border-primary"
          style={{ "--preview-radius": radius } as React.CSSProperties}
        />
        <div
          className="h-10 w-full rounded-(length:--preview-radius) bg-secondary"
          style={
            {
              "--preview-radius": `calc(${radius} - 2px)`,
            } as React.CSSProperties
          }
        />
        <div
          className="h-10 w-full rounded-(length:--preview-radius) bg-muted"
          style={
            {
              "--preview-radius": `calc(${radius} + 4px)`,
            } as React.CSSProperties
          }
        />
      </div>
      <div className="text-2xs flex items-center justify-between rounded-md border bg-muted/50 px-2.5 py-1.5 text-muted-foreground tabular-nums">
        <span>Outer radius: {formatCssNumber(outerPx, 1)}px</span>
        <span>
          Inner radius ({physics.radiusMode}): {formatCssNumber(innerPx, 1)}px
        </span>
      </div>
    </div>
  )
}

function renderRadiusPreview(radius: string) {
  return <RadiusPreviewWithConcentricReadout radius={radius} />
}

function GeometryPrecisionControls() {
  const {
    radius: radiusRaw,
    radiusMode,
    cornerShape,
    framePad,
    density,
    radiusOuterPx,
    finishProfile,
    finishBorderWidth,
  } = useEditorStore(
    useShallow((state) => ({
      radius: state.themeState.framing.radius,
      radiusMode: state.themeState.framing.radiusMode,
      cornerShape: state.themeState.framing.cornerShape,
      framePad: state.themeState.framing.framePad,
      density: state.themeState.framing.density,
      radiusOuterPx: state.themeState.framing.radiusOuterPx,
      finishProfile: state.themeState.finish.profile,
      finishBorderWidth: state.themeState.finish.borderWidth,
    }))
  )

  const physics = resolveFramingPhysics(
    {
      ...DEFAULT_FRAMING_DOMAIN,
      radiusMode,
      cornerShape,
      framePad,
      density,
    },
    finishProfile,
    finishBorderWidth
  )

  const radiusValue = radiusRaw || DEFAULT_FRAMING_DOMAIN.radius
  const defaultOuterPx = Math.min(
    64,
    Math.round(computeOuterRadiusPx(radiusValue))
  )
  const defaultBorderPx = parseLength(physics.borderWidth, "px", 1)
  const defaultInnerPx = Math.round(
    computeInnerRadiusPx({
      radius: radiusValue,
      physics,
      framing: { radiusOuterPx },
      ignoreInnerOverride: true,
    })
  )
  const defaultSegGapPx = Math.max(3, Math.round(defaultBorderPx * 2 + 1))

  return (
    <div className="flex flex-col gap-4">
      <OverrideChipGroup
        overrideKey="cornerShape"
        label="Corner Shape"
        options={CORNER_SHAPE_OPTIONS}
        cols={3}
        source="Finish"
      />
      <OverrideChipGroup
        overrideKey="radiusMode"
        label="Radius Mode"
        options={RADIUS_MODE_OPTIONS}
        cols={2}
        source="Default"
      />
      <OverrideLengthControl
        overrideKey="framePad"
        label="Frame Pad"
        presets={FRAME_PAD_PRESETS}
        min={0}
        max={24}
        step={1}
        source="Finish"
      />
      <OverrideNumericControl
        overrideKey="radiusOuterPx"
        label="Outer Radius"
        defaultValue={defaultOuterPx}
        step={1}
        unit="px"
        source="Radius"
      />
      <OverrideNumericControl
        overrideKey="radiusInnerPx"
        label="Inner Radius"
        defaultValue={defaultInnerPx}
        step={1}
        unit="px"
        source="Concentric"
      />
      <OverrideNumericControl
        overrideKey="segmentedGapPx"
        label="Segmented Gap"
        defaultValue={defaultSegGapPx}
        step={1}
        unit="px"
        source="Border"
      />
    </div>
  )
}

export function FramingPanel() {
  const { shell, envelope, header, footer } = useEditorStore(
    useShallow((state) => ({
      shell: state.themeState.framing.shell,
      envelope: state.themeState.framing.envelope,
      header: state.themeState.framing.header,
      footer: state.themeState.framing.footer,
    }))
  )
  const setFrameRecipe = useEditorStore((state) => state.setFrameRecipe)
  const setFrameEnvelope = useEditorStore((state) => state.setFrameEnvelope)
  const setFrameCap = useEditorStore((state) => state.setFrameCap)
  const [coercionNotice, setCoercionNotice] = React.useState<string | null>(
    null
  )

  const handleSelectRecipe = React.useCallback(
    (recipe: ContainerFraming) => {
      setCoercionNotice(null)
      setFrameRecipe(recipe)
    },
    [setFrameRecipe]
  )

  const handleEnvelopeChange = React.useCallback(
    (nextEnvelope: FrameEnvelope) => {
      const prev = useEditorStore.getState().themeState.framing
      const coerced = coerceFrameEnvelopeSwitch(prev, nextEnvelope)
      const changed: string[] = []
      if (coerced.header !== prev.header) {
        changed.push(`header -> ${coerced.header}`)
      }
      if (coerced.footer !== prev.footer) {
        changed.push(`footer -> ${coerced.footer}`)
      }
      setCoercionNotice(
        changed.length > 0
          ? `Adjusted caps for ${nextEnvelope} envelope: ${changed.join(", ")}.`
          : null
      )
      setFrameEnvelope(nextEnvelope)
    },
    [setFrameEnvelope]
  )

  const handleCapChange = React.useCallback(
    (position: "header" | "footer", cap: FrameCap) => {
      setCoercionNotice(null)
      setFrameCap(position, cap)
    },
    [setFrameCap]
  )

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3">
        <ContainerFramingPicker onSelectRecipe={handleSelectRecipe} />
        <PageSectionsPicker />
        <InlineFamilyChips families={FRAMING_FAMILIES} />
        <AxisChipGroup
          axis="controlShape"
          label="Control Shape"
          hint="Textarea capped at 16px"
          options={CONTROL_SHAPE_OPTIONS}
          cols={2}
        />
        <AxisChipGroup
          axis="density"
          label="Density"
          options={DENSITY_OPTIONS}
          cols={3}
        />
        <InlineFamilyChips families={SHAPE_FAMILIES} />
        <DomainPinBar scope="framing" showGlobalReset />
      </div>

      <div className="flex flex-col">
        <ControlSection
          id="framing-shell"
          title="App Shell"
          description="Macro Host sidebar chrome (isolated from Themer UI)"
          headerAction={
            <Badge variant="secondary">
              <span className="capitalize">{shell}</span>
            </Badge>
          }
        >
          <AppShellControl />
        </ControlSection>

        <ControlSection
          id="framing-compose"
          title="Envelope × Compatible Caps"
          description={formatFramingAttr({ envelope, header, footer })}
        >
          <EnvelopeCapsComposer
            coercionNotice={coercionNotice}
            onEnvelopeChange={handleEnvelopeChange}
            onCapChange={handleCapChange}
          />
        </ControlSection>

        <ControlSection
          id="framing-radius"
          title="Border Radius"
          description="Corner rounding & concentric inner radius"
        >
          <PresetSliderControl
            styleKey="radius"
            presets={RADIUS_PRESETS}
            presetsLabel="Radius presets"
            sliderLabel="Custom"
            renderPreview={renderRadiusPreview}
          />
        </ControlSection>

        <ControlSection
          id="framing-geometry"
          title="Geometry Precision"
          description="Corners, frame padding & nested radii"
        >
          <GeometryPrecisionControls />
        </ControlSection>

        <ControlSection
          id="framing-spacing"
          title="Base Spacing"
          description="Component spacing scale"
        >
          <PresetSliderControl
            styleKey="spacing"
            presets={SPACING_PRESETS}
            presetsLabel="Spacing presets"
            sliderLabel="Custom"
            presetClassName="capitalize"
          />
        </ControlSection>
      </div>
    </div>
  )
}
