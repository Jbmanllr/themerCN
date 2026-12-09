"use client"

// Single scoped override field card rendered inside `FamilyOverrideView`,
// displaying `Configured: <Tier> (<token>)`, the 3-node Cascade Trace, optional
// `Inspector-sampled (at pick)` telemetry, and the appropriate control editor.

import * as React from "react"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"
import { useEditorStore } from "../../stores/editor-store"
import type {
  ComponentFamilyId,
  DrawerScopeTarget,
  InspectorSampledTelemetry,
  ThemeFinishDomain,
  ThemeFramingDomain,
  ThemeMode,
} from "../../types"
import { HEADING_WEIGHTS } from "../../types/design-axes"
import {
  COMPONENT_FAMILIES,
  COMPONENT_OVERRIDE_REGISTRY,
} from "../../types/slot-registry"
import { resolveEffectiveColor } from "../../utils/effective-color"
import { singleToggleProps } from "../../utils/single-toggle"
import { ColorPicker } from "../editor/color-picker"
import type { ScopeRowModel } from "./family-override-rows"
import {
  FAMILY_SHORT_LABELS,
  SHADOW_PRESETS,
  resolveGlobalReadout,
} from "./family-override-schema"

const HEADING_WEIGHT_SET: ReadonlySet<string> = new Set(HEADING_WEIGHTS)

interface BufferedOverrideInputProps {
  ariaLabel: string
  activeValue: string | undefined
  placeholder: string
  onSet: (next: string) => void
  onReset: () => void
}

function BufferedOverrideInput({
  ariaLabel,
  activeValue,
  placeholder,
  onSet,
  onReset,
}: BufferedOverrideInputProps) {
  const stored = activeValue ?? ""
  const [draft, setDraft] = React.useState(stored)
  const [prevStored, setPrevStored] = React.useState(stored)
  if (stored !== prevStored) {
    setPrevStored(stored)
    setDraft(stored)
  }

  const commitDraft = () => {
    const trimmed = draft.trim()
    if (trimmed === stored) {
      if (draft !== stored) setDraft(stored)
      return
    }
    if (trimmed) {
      setDraft(trimmed)
      onSet(trimmed)
    } else {
      setDraft("")
      onReset()
    }
  }

  return (
    <Input
      type="text"
      aria-label={ariaLabel}
      value={draft}
      placeholder={placeholder}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commitDraft}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault()
          commitDraft()
        }
      }}
      className="font-mono text-xs md:text-xs"
    />
  )
}

interface ScopeFieldRowProps {
  family: ComponentFamilyId
  scope: DrawerScopeTarget
  row: ScopeRowModel
  currentMode: ThemeMode
  framing: ThemeFramingDomain
  finish: ThemeFinishDomain
  sampled: InspectorSampledTelemetry | null
}

export function ScopeFieldRow({
  family,
  scope,
  row,
  currentMode,
  framing,
  finish,
  sampled,
}: ScopeFieldRowProps) {
  const {
    fieldKey,
    cssVarOrAttr,
    editor,
    activeValue,
    familyValue,
    onSet,
    onReset,
  } = row
  const fallbackColor = useEditorStore((state) =>
    editor.kind === "color" && editor.fallbackToken
      ? (resolveEffectiveColor(
          state.themeState,
          state.themeState.currentMode,
          editor.fallbackToken
        ).value ?? "")
      : ""
  )

  const isComponentScope = scope !== "all"
  const compSpec = isComponentScope ? COMPONENT_OVERRIDE_REGISTRY[scope] : null
  const familyDef = COMPONENT_FAMILIES[family]
  const familyShort = FAMILY_SHORT_LABELS[family]

  const isOverridden = activeValue !== undefined
  const globalReadout = resolveGlobalReadout(editor, fieldKey, framing, finish)

  const winner: "global" | "family" | "component" =
    isComponentScope && activeValue !== undefined
      ? "component"
      : familyValue !== undefined || (!isComponentScope && isOverridden)
        ? "family"
        : "global"

  const configuredText =
    winner === "component" && compSpec
      ? `Configured: ${compSpec.label} (${activeValue})`
      : winner === "family"
        ? `Configured: ${familyDef.label} (${familyValue ?? activeValue})`
        : `Configured: Global (${globalReadout})`

  const showSampledNote =
    sampled !== null &&
    sampled.property === "border-radius" &&
    fieldKey === "radius"

  const pickerScopeName =
    scope === "all"
      ? `family-${family}-${fieldKey}`
      : `component-${scope}-${fieldKey}`

  return (
    <div
      data-testid={`themer-drawer-field-${fieldKey}`}
      className="flex flex-col gap-2 rounded-lg border bg-card p-3"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate text-xs font-medium text-foreground">
            {editor.label}
          </span>
          <span className="text-2xs truncate font-mono text-muted-foreground">
            {cssVarOrAttr}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {isOverridden ? (
            <>
              <Badge variant="default">Override</Badge>
              <Button
                variant="link"
                size="xs"
                aria-label={`Reset ${editor.label}`}
                onClick={onReset}
              >
                Reset
              </Button>
            </>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1">
        <Badge
          variant={
            winner === "component"
              ? "default"
              : winner === "family"
                ? "secondary"
                : "outline"
          }
          data-testid={`themer-drawer-configured-${fieldKey}`}
          className="max-w-full"
        >
          <span className="truncate">{configuredText}</span>
        </Badge>
      </div>

      {editor.kind !== "enum" ? (
        <div
          data-testid={`themer-drawer-cascade-${fieldKey}`}
          className="text-2xs flex flex-wrap items-center gap-1 font-mono text-muted-foreground"
        >
          <span
            data-tier="global"
            data-active={winner === "global" ? "true" : "false"}
            className={
              winner === "global"
                ? "rounded-xs bg-muted px-1 font-medium text-foreground"
                : "px-0.5"
            }
          >
            Global
          </span>
          <span aria-hidden>→</span>
          <span
            data-tier="family"
            data-active={winner === "family" ? "true" : "false"}
            className={
              winner === "family"
                ? "rounded-xs bg-muted px-1 font-medium text-foreground"
                : "px-0.5"
            }
          >
            {familyShort}
          </span>
          <span aria-hidden>→</span>
          <span
            data-tier="component"
            data-active={winner === "component" ? "true" : "false"}
            className={
              winner === "component"
                ? "rounded-xs bg-muted px-1 font-medium text-foreground"
                : "px-0.5"
            }
          >
            {compSpec ? compSpec.label : "Component"}
          </span>
        </div>
      ) : null}

      {showSampledNote ? (
        <div
          data-testid={`themer-drawer-field-sampled-${fieldKey}`}
          className="text-2xs flex items-center justify-between gap-2 rounded-sm border bg-muted/40 px-2 py-1 text-muted-foreground"
        >
          <span className="truncate">Inspector-sampled (at pick)</span>
          <span className="shrink-0 font-mono font-medium text-foreground tabular-nums">
            {sampled.renderedValue}
          </span>
        </div>
      ) : null}

      {editor.kind === "enum" ? (
        <ToggleGroup
          aria-label={editor.label}
          variant="outline"
          size="sm"
          spacing={1}
          className="flex w-full flex-wrap"
          {...singleToggleProps({
            value: activeValue,
            guard: (candidate: unknown): candidate is string =>
              typeof candidate === "string" &&
              editor.options.some((opt) => opt.value === candidate),
            onValueChange: onSet,
          })}
        >
          {editor.options.map((opt) => (
            <ToggleGroupItem key={opt.value} value={opt.value}>
              <span className="text-xs">{opt.label}</span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      ) : null}

      {editor.kind === "length" ? (
        <div className="flex flex-col gap-2">
          <ToggleGroup
            aria-label={`${editor.label} presets`}
            variant="outline"
            size="sm"
            spacing={1}
            className="flex w-full flex-wrap"
            {...singleToggleProps({
              value: editor.presets.includes(activeValue ?? "")
                ? activeValue
                : undefined,
              guard: (candidate: unknown): candidate is string =>
                typeof candidate === "string" &&
                editor.presets.includes(candidate),
              onValueChange: onSet,
            })}
          >
            {editor.presets.map((preset) => (
              <ToggleGroupItem key={preset} value={preset}>
                <span className="text-xs tabular-nums">{preset}</span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <BufferedOverrideInput
            ariaLabel={`${editor.label} value`}
            activeValue={activeValue}
            placeholder={`Inherits (${editor.placeholder})`}
            onSet={onSet}
            onReset={onReset}
          />
        </div>
      ) : null}

      {editor.kind === "weight" ? (
        <ToggleGroup
          aria-label={editor.label}
          variant="outline"
          size="sm"
          spacing={1}
          className="grid w-full grid-cols-4"
          {...singleToggleProps({
            value: activeValue,
            guard: (candidate: unknown): candidate is string =>
              typeof candidate === "string" &&
              HEADING_WEIGHT_SET.has(candidate),
            onValueChange: onSet,
          })}
        >
          {HEADING_WEIGHTS.map((weight) => (
            <ToggleGroupItem key={weight} value={weight}>
              <span className="text-xs tabular-nums">{weight}</span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      ) : null}

      {editor.kind === "color" ? (
        <ColorPicker
          name={pickerScopeName}
          label={`${editor.label} (${currentMode === "dark" ? "Dark" : "Light"})`}
          color={activeValue ?? familyValue ?? fallbackColor}
          editContext={`${scope}:${currentMode}`}
          onChange={onSet}
        />
      ) : null}

      {editor.kind === "shadow" ? (
        <div className="flex flex-col gap-2">
          <ToggleGroup
            aria-label={`${editor.label} presets`}
            variant="outline"
            size="sm"
            spacing={1}
            className="flex w-full flex-wrap"
            {...singleToggleProps({
              value: SHADOW_PRESETS.find((p) => p.value === activeValue)?.value,
              guard: (candidate: unknown): candidate is string =>
                typeof candidate === "string" &&
                SHADOW_PRESETS.some((p) => p.value === candidate),
              onValueChange: onSet,
            })}
          >
            {SHADOW_PRESETS.map((preset) => (
              <ToggleGroupItem key={preset.label} value={preset.value}>
                <span className="text-xs">{preset.label}</span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <BufferedOverrideInput
            ariaLabel={`${editor.label} value`}
            activeValue={activeValue}
            placeholder="Inherits global shadow"
            onSet={onSet}
            onReset={onReset}
          />
        </div>
      ) : null}
    </div>
  )
}
