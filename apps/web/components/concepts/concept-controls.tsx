"use client"

import { CheckIcon, CopyIcon, RotateCcwIcon, SparklesIcon } from "lucide-react"
import { useId, useState, type MouseEvent, type ReactNode } from "react"

import type { CellPattern } from "@/components/primitives/grid"
import type { SectionSpace, SectionTone } from "@/components/primitives/section"
import {
  RULE_STYLE_CLASS,
  RULE_STYLE_OPTIONS,
  isRuleStyleOption,
  type CanvasGridEdges,
  type RuleStyleOption,
} from "@/lib/canvas-layout"
import { Button } from "@workspace/ui/components/button"
import { Label } from "@workspace/ui/components/label"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import { Separator } from "@workspace/ui/components/separator"
import { Switch } from "@workspace/ui/components/switch"
import { Toggle } from "@workspace/ui/components/toggle"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"
import { cn } from "@workspace/ui/lib/utils"

export {
  RULE_STYLE_CLASS,
  RULE_STYLE_OPTIONS,
  isRuleStyleOption,
  type RuleStyleOption,
}

export interface ConceptSelectOption<T extends string> {
  readonly value: T
  readonly label: string
}

export type ConceptRuleWidth = "theme" | "0.5px" | "1px" | "2px"
export type PatternBreakOption = "none" | CellPattern
export type OverlayOpacity = "25" | "50" | "75" | "100"
export type ItemRules = "none" | "rows"

export const CONCEPT_RULE_WIDTH_OPTIONS: readonly ConceptSelectOption<ConceptRuleWidth>[] =
  [
    { value: "theme", label: "Theme" },
    { value: "0.5px", label: "0.5px" },
    { value: "1px", label: "1px" },
    { value: "2px", label: "2px" },
  ]

export const SECTION_TONE_OPTIONS: readonly ConceptSelectOption<SectionTone>[] =
  [
    { value: "default", label: "Default" },
    { value: "muted", label: "Muted" },
    { value: "accent", label: "Accent" },
    { value: "inverted", label: "Inverted" },
  ]

export const SECTION_SPACE_OPTIONS: readonly ConceptSelectOption<SectionSpace>[] =
  [
    { value: "none", label: "None" },
    { value: "sm", label: "Small" },
    { value: "default", label: "Default" },
    { value: "lg", label: "Large" },
  ]

export const PATTERN_BREAK_OPTIONS: readonly ConceptSelectOption<PatternBreakOption>[] =
  [
    { value: "none", label: "None" },
    { value: "hatched", label: "Hatched" },
    { value: "dotted", label: "Dotted" },
  ]

export const ITEM_RULES_OPTIONS: readonly ConceptSelectOption<ItemRules>[] = [
  { value: "none", label: "Gapped" },
  { value: "rows", label: "Rows" },
]

export const ITEM_EDGES_OPTIONS: readonly ConceptSelectOption<CanvasGridEdges>[] =
  [
    { value: "none", label: "No border" },
    { value: "all", label: "Square" },
    { value: "rounded", label: "Rounded" },
  ]

export const OVERLAY_OPACITY_OPTIONS: readonly ConceptSelectOption<OverlayOpacity>[] =
  [
    { value: "25", label: "25%" },
    { value: "50", label: "50%" },
    { value: "75", label: "75%" },
    { value: "100", label: "100%" },
  ]

export const OVERLAY_OPACITY_CLASS: Readonly<Record<OverlayOpacity, string>> = {
  "25": "opacity-25",
  "50": "opacity-50",
  "75": "opacity-75",
  "100": "opacity-100",
}

export const CONCEPT_RULE_WIDTH_CLASS: Readonly<
  Record<ConceptRuleWidth, string>
> = {
  theme: "",
  "0.5px": "[--rule-width:0.5px]",
  "1px": "[--rule-width:1px]",
  "2px": "[--rule-width:2px]",
}

export function isConceptRuleWidth(
  value: string | null
): value is ConceptRuleWidth {
  return (
    value === "theme" || value === "0.5px" || value === "1px" || value === "2px"
  )
}

export function isSectionTone(value: string | null): value is SectionTone {
  return (
    value === "default" ||
    value === "muted" ||
    value === "accent" ||
    value === "inverted"
  )
}

export function isSectionSpace(value: string | null): value is SectionSpace {
  return (
    value === "none" || value === "sm" || value === "default" || value === "lg"
  )
}

export function isPatternBreakOption(
  value: string | null
): value is PatternBreakOption {
  return value === "none" || value === "hatched" || value === "dotted"
}

export function isItemRules(value: string | null): value is ItemRules {
  return value === "none" || value === "rows"
}

export function isOverlayOpacity(
  value: string | null
): value is OverlayOpacity {
  return value === "25" || value === "50" || value === "75" || value === "100"
}

export interface SpotlightLayerMeta<T extends string> {
  readonly id: T
  readonly tag: string
  readonly summary: string
  readonly tokens: string
  readonly dotClass: string
  readonly overlayClass: string
  readonly badgeClass: string
}

export interface SpotlightInspector<T extends string> {
  readonly activeId: T | null
  readonly pinnedId: T | null
  readonly inspectAll: boolean
  readonly hoverInspect: boolean
  readonly overlayOpacity: OverlayOpacity
  readonly isLit: (id: T) => boolean
  readonly setHovered: (id: T | null) => void
  readonly togglePin: (id: T) => void
  readonly toggleInspectAll: (pressed: boolean) => void
  readonly setHoverInspect: (checked: boolean) => void
  readonly setOverlayOpacity: (next: OverlayOpacity) => void
  readonly clear: () => void
  readonly reset: () => void
  readonly hoverProps: (id: T) => {
    readonly onMouseOver: (event: MouseEvent<HTMLElement>) => void
    readonly onMouseOut: (event: MouseEvent<HTMLElement>) => void
    readonly onClick: (event: MouseEvent<HTMLElement>) => void
  }
}

export function useSpotlightInspector<T extends string>(options?: {
  readonly onPin?: (id: T) => void
}): SpotlightInspector<T> {
  const [hovered, setHovered] = useState<T | null>(null)
  const [pinned, setPinned] = useState<T | null>(null)
  const [inspectAll, setInspectAll] = useState(false)
  const [hoverInspect, setHoverInspectState] = useState(true)
  const [overlayOpacity, setOverlayOpacity] = useState<OverlayOpacity>("100")

  const effectiveHover = hoverInspect ? hovered : null
  const activeId: T | null = inspectAll ? null : (effectiveHover ?? pinned)

  const togglePin = (id: T) => {
    setInspectAll(false)
    setPinned((prev) => (prev === id ? null : id))
    options?.onPin?.(id)
  }

  const toggleInspectAll = (pressed: boolean) => {
    setInspectAll(pressed)
    if (pressed) setPinned(null)
  }

  const setHoverInspect = (checked: boolean) => {
    setHoverInspectState(checked)
    if (!checked) setHovered(null)
  }

  const clear = () => {
    setPinned(null)
    setInspectAll(false)
  }

  const reset = () => {
    setHoverInspectState(true)
    setOverlayOpacity("100")
    setHovered(null)
    setPinned(null)
    setInspectAll(false)
  }

  const hoverProps = (id: T) => ({
    onMouseOver: (event: MouseEvent<HTMLElement>) => {
      event.stopPropagation()
      if (hoverInspect) setHovered(id)
    },
    onMouseOut: (event: MouseEvent<HTMLElement>) => {
      event.stopPropagation()
      setHovered((prev) => (prev === id ? null : prev))
    },
    onClick: (event: MouseEvent<HTMLElement>) => {
      event.stopPropagation()
      if (hoverInspect || pinned !== null || inspectAll) {
        togglePin(id)
      }
    },
  })

  return {
    activeId,
    pinnedId: pinned,
    inspectAll,
    hoverInspect,
    overlayOpacity,
    isLit: (id: T) => inspectAll || activeId === id,
    setHovered,
    togglePin,
    toggleInspectAll,
    setHoverInspect,
    setOverlayOpacity,
    clear,
    reset,
    hoverProps,
  }
}

export function ScopeSwitcher<T extends string>({
  ariaLabel,
  value,
  options,
  onChange,
}: {
  readonly ariaLabel: string
  readonly value: T
  readonly options: readonly ConceptSelectOption<T>[]
  readonly onChange: (next: T) => void
}) {
  return (
    <div className="flex items-center gap-3">
      <ToggleGroup
        aria-label={ariaLabel}
        size="sm"
        variant="outline"
        spacing={0}
        value={[value]}
        onValueChange={(nextValues) => {
          const picked = nextValues.find((v) => v !== value) ?? nextValues[0]
          if (picked === undefined) return
          const match = options.find((opt) => opt.value === picked)
          if (match !== undefined) onChange(match.value)
        }}
      >
        {options.map((opt) => (
          <ToggleGroupItem key={opt.value} value={opt.value}>
            {opt.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <Separator orientation="vertical" className="hidden h-5 sm:block" />
    </div>
  )
}

export function InlineSelect({
  id,
  label,
  ariaLabel,
  value,
  items,
  widthClass = "w-28",
  onValueChange,
}: {
  readonly id: string
  readonly label: string
  readonly ariaLabel: string
  readonly value: string
  readonly items: readonly ConceptSelectOption<string>[]
  readonly widthClass?: string
  readonly onValueChange: (next: string | null) => void
}) {
  return (
    <div className="flex items-center gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select items={items} value={value} onValueChange={onValueChange}>
        <SelectTrigger
          id={id}
          size="sm"
          aria-label={ariaLabel}
          className={widthClass}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>
          <SelectGroup>
            {items.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  )
}

/**
 * Non-interactive translucent tint + outline layer placed inside a `relative`
 * host so `overlayOpacity` scales the highlight cleanly without dimming text.
 */
export function SpotlightOverlay({
  visible,
  overlayClass,
  opacity = "100",
}: {
  readonly visible: boolean
  readonly overlayClass: string
  readonly opacity?: OverlayOpacity
}) {
  if (!visible) return null
  return (
    <span
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 z-10 transition-opacity duration-150",
        overlayClass,
        OVERLAY_OPACITY_CLASS[opacity]
      )}
    />
  )
}

export function SpotlightTag({
  visible,
  label,
  badgeClass,
  positionClass,
  opacity = "100",
}: {
  readonly visible: boolean
  readonly label: string
  readonly badgeClass: string
  readonly positionClass: string
  readonly opacity?: OverlayOpacity
}) {
  if (!visible) return null
  return (
    <span
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute z-20 inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-xs leading-tight font-medium backdrop-blur-xs transition-opacity duration-150",
        badgeClass,
        positionClass,
        OVERLAY_OPACITY_CLASS[opacity]
      )}
    >
      {label}
    </span>
  )
}

/**
 * Sticky slim toolbar directly above the live full-viewport example.
 * Row 1: scope switcher + focused controls + Reset.
 * Row 2: hover chips + Show all + Hover on/off switch + Opacity + Clear.
 * Row 3: fixed-height (h-7) single-line status strip (0px layout shift on hover).
 */
export function PageInspectorBar<T extends string>({
  controls,
  layers,
  inspector,
  onReset,
  idleHint,
}: {
  readonly controls: ReactNode
  readonly layers: readonly SpotlightLayerMeta<T>[]
  readonly inspector: SpotlightInspector<T>
  readonly onReset: () => void
  readonly idleHint: string
}) {
  const {
    activeId,
    pinnedId,
    inspectAll,
    hoverInspect,
    overlayOpacity,
    setHovered: onHoverChange,
    togglePin: onTogglePin,
    toggleInspectAll: onToggleInspectAll,
    setHoverInspect: onHoverInspectChange,
    setOverlayOpacity: onOverlayOpacityChange,
    clear: onClear,
  } = inspector
  const barId = useId()
  const activeMeta =
    activeId !== null
      ? (layers.find((layer) => layer.id === activeId) ?? null)
      : null

  return (
    <div className="sticky top-12 z-20 border-b border-border bg-muted/40 backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-border/60 px-4 py-2 sm:px-6">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {controls}
        </div>
        <Button size="xs" variant="ghost" onClick={onReset}>
          <RotateCcwIcon aria-hidden="true" data-icon="inline-start" />
          Reset
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 pt-2 pb-1.5 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup
            aria-label="Highlight element"
            size="sm"
            variant="outline"
            spacing={1}
            value={
              inspectAll
                ? layers.map((layer) => layer.id)
                : pinnedId !== null
                  ? [pinnedId]
                  : []
            }
            onValueChange={(nextValues) => {
              const added = nextValues.find((v) => v !== pinnedId)
              const target = added ?? nextValues[0]
              if (target === undefined) {
                onClear()
                return
              }
              const match = layers.find((layer) => layer.id === target)
              if (match !== undefined) onTogglePin(match.id)
            }}
            className="flex-wrap"
          >
            {layers.map((layer) => (
              <ToggleGroupItem
                key={layer.id}
                value={layer.id}
                onMouseEnter={() => {
                  if (hoverInspect) onHoverChange(layer.id)
                }}
                onMouseLeave={() => onHoverChange(null)}
                onFocus={() => {
                  if (hoverInspect) onHoverChange(layer.id)
                }}
                onBlur={() => onHoverChange(null)}
              >
                <span
                  aria-hidden="true"
                  className={cn("size-2 rounded-full", layer.dotClass)}
                />
                <span className="font-mono text-xs">{layer.tag}</span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>

          <Toggle
            size="sm"
            variant="outline"
            pressed={inspectAll}
            onPressedChange={onToggleInspectAll}
          >
            <SparklesIcon aria-hidden="true" data-icon="inline-start" />
            Show all
          </Toggle>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <Switch
              id={`${barId}-hover`}
              size="sm"
              checked={hoverInspect}
              onCheckedChange={onHoverInspectChange}
            />
            <Label htmlFor={`${barId}-hover`}>Hover overlay</Label>
          </div>

          <InlineSelect
            id={`${barId}-opacity`}
            label="Opacity"
            ariaLabel="Overlay opacity"
            value={overlayOpacity}
            items={OVERLAY_OPACITY_OPTIONS}
            widthClass="w-24"
            onValueChange={(v) => {
              if (isOverlayOpacity(v)) onOverlayOpacityChange(v)
            }}
          />

          <Button
            size="xs"
            variant="ghost"
            disabled={pinnedId === null && !inspectAll}
            onClick={onClear}
          >
            Clear
          </Button>
        </div>
      </div>

      <div className="flex h-7 items-center gap-3 overflow-hidden border-t border-border/40 px-4 text-xs sm:px-6">
        {inspectAll ? (
          <span className="truncate text-muted-foreground">
            All elements outlined on the live page below.
          </span>
        ) : activeMeta !== null ? (
          <>
            <span
              aria-hidden="true"
              className={cn(
                "size-2 shrink-0 rounded-full",
                activeMeta.dotClass
              )}
            />
            <span className="truncate font-medium text-foreground">
              {activeMeta.summary}
            </span>
            <code className="hidden shrink-0 font-mono text-muted-foreground sm:inline">
              {activeMeta.tokens}
            </code>
          </>
        ) : !hoverInspect ? (
          <span className="truncate text-muted-foreground">
            Hover overlay is off. Click a chip or Show all to inspect, or turn
            Hover overlay back on.
          </span>
        ) : (
          <span className="truncate text-muted-foreground">{idleHint}</span>
        )}
      </div>
    </div>
  )
}

export function ConceptCodeBlock({
  title = "JSX",
  note,
  code,
}: {
  readonly title?: string
  readonly note?: string
  readonly code: string
}) {
  const [copied, setCopied] = useState(false)

  const handleCopy = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(code).then(() => {
        setCopied(true)
        window.setTimeout(() => setCopied(false), 1800)
      })
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="font-mono text-xs font-medium text-foreground">
            {title}
          </span>
          {note !== undefined && (
            <span className="text-xs text-muted-foreground">{note}</span>
          )}
        </div>
        <Button size="xs" variant="outline" onClick={handleCopy}>
          {copied ? (
            <CheckIcon aria-hidden="true" data-icon="inline-start" />
          ) : (
            <CopyIcon aria-hidden="true" data-icon="inline-start" />
          )}
          {copied ? "Copied" : "Copy JSX"}
        </Button>
      </div>

      <pre
        tabIndex={0}
        aria-label={`${title} snippet`}
        className="overflow-x-auto rounded-xl border border-border bg-card p-4 font-mono text-xs leading-relaxed text-foreground focus-visible:outline-2 focus-visible:outline-ring"
      >
        <code>{code}</code>
      </pre>
    </div>
  )
}

export function ConceptCodeSection({
  title = "Best-practice JSX",
  note,
  code,
}: {
  readonly title?: string
  readonly note?: string
  readonly code: string
}) {
  return (
    <section
      aria-label={title}
      className="w-full border-t border-border bg-muted/20"
    >
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-8 sm:px-6">
        <ConceptCodeBlock title={title} note={note} code={code} />
      </div>
    </section>
  )
}
