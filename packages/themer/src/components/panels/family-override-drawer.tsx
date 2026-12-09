"use client"

// 320px Contextual Scope Drawer for Tier 2 Component Families and curated
// Tier 3 Component Overrides (`Linear Studio` + inline 3-node Cascade Trace).
//
// Contract:
// - Covers all 10 Component Families (`COMPONENT_FAMILY_IDS`) and all 17
//   curated Class A Tier 3 primitives (`COMPONENT_OVERRIDE_REGISTRY`, zero dead
//   rows) inside a single 320px view via a single-line Scope `<Select>`.
// - Preserves `SIDEBAR_WIDTHS.expanded = "20rem"` (320 px) in Workspace,
//   Overlay, and Push by sliding over PanelTabs; swaps `PopoverContent` in
//   place (`← Back`, zero nested popovers) in Toolbar and Collapsed Rail; and
//   pushes an in-sheet view inside MobileDrawer preserving snap points.
// - Every continuous property card displays `Configured: <Tier> (<token>)` and
//   an inline 3-node `Global -> Family -> Component` Cascade Trace, strictly
//   separated from `Inspector-sampled (at pick)` rendered telemetry.
// - Discrete family-only controls (`cards.framing`, `buttons.bevel`,
//   `overlays.material`) display a compact 1-line `"Family-level"` pointer when
//   a curated Tier 3 component is selected.
// - Sticky footer pairs 1-click `Copy CSS` (active component/family overrides
//   plus `frameProps(...)` when Section/Card framing is active) with strictly
//   separated 1-undo resets (`Reset <Component>`, `Reset family defaults`,
//   `Reset child overrides`).
// - Zero selector colour parses (`Store action: selector colour parses = 0`).

import * as React from "react"
import { ArrowLeft, ArrowRight, Check, Copy, RotateCcw } from "lucide-react"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import { useCopyFeedback } from "../../hooks/use-copy-feedback"
import {
  selectComponentOverrides,
  selectCurrentMode,
  selectFamilyOverrides,
  selectFinishDomain,
  selectFramingDomain,
} from "../../selectors/editor-selectors"
import { useEditorStore } from "../../stores/editor-store"
import { useThemerUIStore } from "../../stores/themer-ui-store"
import type { ComponentFamilyId, DrawerScopeTarget } from "../../types"
import {
  COMPONENT_FAMILIES,
  COMPONENT_OVERRIDE_REGISTRY,
} from "../../types/slot-registry"
import { formatScopedOverrideCss } from "../../utils/scoped-css-copy"
import { FamilyBrowserView, FamilyOverrideFooter } from "./family-browser-view"
import {
  buildComponentScopeRows,
  buildFamilyScopeRows,
  type ScopeOverrideActions,
} from "./family-override-rows"
import {
  FAMILY_CURATED_COMPONENTS,
  FAMILY_SHORT_LABELS,
  capitalize,
  countComponentOverrides,
  countFamilyChildOverrides,
  countFamilyOverrides,
  getDiscreteFamilyPointer,
  getFamilyPrefix,
} from "./family-override-schema"
import { ScopeFieldRow } from "./scope-field-row"

export { FamilyBrowserView, FamilyOverrideFooter }

interface FamilyOverrideViewProps {
  family: ComponentFamilyId
  backLabel: "Global" | "Back"
  onBack: () => void
  onBrowseAll?: () => void
}

/** 320px Contextual Scope Drawer editor for one Component Family & its curated Tier 3 primitives. */
export function FamilyOverrideView({
  family,
  backLabel,
  onBack,
  onBrowseAll,
}: FamilyOverrideViewProps) {
  const familyOverrides = useEditorStore(selectFamilyOverrides)
  const componentOverrides = useEditorStore(selectComponentOverrides)
  const currentMode = useEditorStore(selectCurrentMode)
  const framing = useEditorStore(selectFramingDomain)
  const finish = useEditorStore(selectFinishDomain)
  const setFamilyOverride = useEditorStore((state) => state.setFamilyOverride)
  const resetFamilyOverride = useEditorStore(
    (state) => state.resetFamilyOverride
  )
  const setComponentOverride = useEditorStore(
    (state) => state.setComponentOverride
  )
  const resetComponentOverride = useEditorStore(
    (state) => state.resetComponentOverride
  )
  const resetFamilyOverrides = useEditorStore(
    (state) => state.resetFamilyOverrides
  )
  const resetComponentOverrides = useEditorStore(
    (state) => state.resetComponentOverrides
  )
  const resetFamilyChildOverrides = useEditorStore(
    (state) => state.resetFamilyChildOverrides
  )

  const rawScope = useThemerUIStore((state) => state.activeComponentScope)
  const setActiveComponentScope = useThemerUIStore(
    (state) => state.setActiveComponentScope
  )
  const sampled = useThemerUIStore((state) => state.inspectorSampled)
  const [copied, copy] = useCopyFeedback()

  const definition = COMPONENT_FAMILIES[family]
  const curatedComponents = FAMILY_CURATED_COMPONENTS[family]
  const effectiveScope: DrawerScopeTarget =
    rawScope !== "all" && curatedComponents.includes(rawScope)
      ? rawScope
      : "all"
  const activeCompSpec =
    effectiveScope !== "all"
      ? COMPONENT_OVERRIDE_REGISTRY[effectiveScope]
      : null

  const familyCount = countFamilyOverrides(familyOverrides, family)
  const compCount = activeCompSpec
    ? countComponentOverrides(componentOverrides, activeCompSpec.id)
    : 0
  const childCount = countFamilyChildOverrides(componentOverrides, family)
  const totalInFamily = familyCount + childCount

  const discretePointer = getDiscreteFamilyPointer(family, familyOverrides)

  const actions = React.useMemo<ScopeOverrideActions>(
    () => ({
      setFamilyOverride,
      resetFamilyOverride,
      setComponentOverride,
      resetComponentOverride,
    }),
    [
      resetComponentOverride,
      resetFamilyOverride,
      setComponentOverride,
      setFamilyOverride,
    ]
  )

  const rows = React.useMemo(
    () =>
      effectiveScope === "all"
        ? buildFamilyScopeRows(family, familyOverrides, currentMode, actions)
        : buildComponentScopeRows(
            effectiveScope,
            componentOverrides,
            familyOverrides,
            currentMode,
            actions
          ),
    [
      actions,
      componentOverrides,
      currentMode,
      effectiveScope,
      family,
      familyOverrides,
    ]
  )

  const scopeValueLabel = activeCompSpec
    ? `${activeCompSpec.label}${compCount > 0 ? ` (${compCount})` : ""}`
    : `All ${definition.label}${familyCount > 0 ? ` (${familyCount})` : ""}`

  const handleScopeChange = React.useCallback(
    (next: string | null) => {
      if (!next) return
      if (next === "all") {
        setActiveComponentScope("all")
        return
      }
      const matched = curatedComponents.find((compId) => compId === next)
      if (matched) {
        setActiveComponentScope(matched)
      }
    },
    [curatedComponents, setActiveComponentScope]
  )

  const handleCopyCss = React.useCallback(() => {
    const result = formatScopedOverrideCss(
      useEditorStore.getState().themeState,
      family,
      effectiveScope
    )
    if (result.hasContent) void copy(result.css)
  }, [copy, effectiveScope, family])

  const canCopyCss =
    (activeCompSpec ? compCount > 0 : familyCount > 0) ||
    (family === "cards" &&
      ((effectiveScope !== "section" &&
        Boolean(familyOverrides.cards?.framing)) ||
        framing.envelope !== "unified" ||
        framing.header !== "integrated" ||
        framing.footer !== "integrated"))

  const familyPrefix = getFamilyPrefix(family)

  return (
    <div
      className="flex min-h-0 flex-1 flex-col"
      data-testid={`themer-family-drawer-${family}`}
    >
      <div className="flex shrink-0 flex-col gap-2 border-b bg-muted/40 px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <Button
            variant="ghost"
            size="xs"
            data-testid="themer-family-drawer-back"
            onClick={onBack}
          >
            <ArrowLeft data-icon="inline-start" aria-hidden />
            {backLabel}
          </Button>
          <div className="flex items-center gap-1">
            {onBrowseAll ? (
              <Button variant="ghost" size="xs" onClick={onBrowseAll}>
                All 10
              </Button>
            ) : null}
            {totalInFamily > 0 ? (
              <Badge variant="default">
                <span className="tabular-nums">{totalInFamily}</span>
              </Badge>
            ) : (
              <Badge variant="secondary">Inherits</Badge>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="truncate text-sm font-semibold text-foreground">
              {definition.label}
            </h3>
            <span className="text-2xs shrink-0 text-muted-foreground tabular-nums">
              {curatedComponents.length > 0
                ? `${curatedComponents.length} scoped`
                : "Family only"}
            </span>
          </div>

          <Select value={effectiveScope} onValueChange={handleScopeChange}>
            <SelectTrigger
              size="sm"
              className="w-full"
              aria-label="Target scope"
              data-testid="themer-drawer-scope-select"
            >
              <SelectValue>{scopeValueLabel}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="all">
                  All {definition.label}
                  {familyCount > 0 ? ` (${familyCount})` : ""}
                </SelectItem>
                {curatedComponents.map((compId) => {
                  const spec = COMPONENT_OVERRIDE_REGISTRY[compId]
                  const count = countComponentOverrides(
                    componentOverrides,
                    compId
                  )
                  return (
                    <SelectItem key={compId} value={compId}>
                      {spec.label}
                      {count > 0 ? ` (${count})` : ""}
                    </SelectItem>
                  )
                })}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>

        <div
          data-testid="themer-drawer-provenance"
          className="text-2xs flex flex-col gap-1 rounded-md border bg-background/70 px-2 py-1.5 text-muted-foreground"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-mono">
              {activeCompSpec
                ? `Tier 3 · --${activeCompSpec.prefix}*`
                : `Tier 2 · ${familyPrefix}`}
            </span>
            <Badge variant={activeCompSpec ? "default" : "secondary"}>
              <span>
                {activeCompSpec
                  ? `${activeCompSpec.label} only`
                  : "Family defaults"}
              </span>
            </Badge>
          </div>
          {sampled ? (
            <div
              data-testid="themer-drawer-inspector-sampled"
              className="flex items-center justify-between gap-2 border-t pt-1"
            >
              <span className="truncate">
                Inspector-sampled [{sampled.slot}]
              </span>
              <span className="shrink-0 font-mono font-medium text-foreground tabular-nums">
                {sampled.property}: {sampled.renderedValue}
              </span>
            </div>
          ) : null}
        </div>
      </div>

      <div
        className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto overscroll-contain p-3"
        data-lenis-prevent
      >
        {activeCompSpec !== null && discretePointer ? (
          <div
            data-testid="themer-drawer-family-level-pointer"
            className="flex items-center justify-between gap-2 rounded-lg border bg-muted/30 px-2.5 py-2"
          >
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-xs font-medium text-foreground">
                {discretePointer.label}
              </span>
              <span className="text-2xs truncate text-muted-foreground">
                Family-level ·{" "}
                {discretePointer.value
                  ? capitalize(discretePointer.value)
                  : "Global"}
              </span>
            </div>
            <Button
              variant="outline"
              size="xs"
              data-testid="themer-drawer-jump-family-level"
              onClick={() => setActiveComponentScope("all")}
            >
              <span className="truncate">
                All {FAMILY_SHORT_LABELS[family]}
              </span>
              <ArrowRight data-icon="inline-end" aria-hidden />
            </Button>
          </div>
        ) : null}

        {rows.map((row) => (
          <ScopeFieldRow
            key={`${effectiveScope}-${row.fieldKey}`}
            family={family}
            scope={effectiveScope}
            row={row}
            currentMode={currentMode}
            framing={framing}
            finish={finish}
            sampled={sampled}
          />
        ))}
      </div>

      <div
        data-testid="themer-drawer-footer"
        className="flex shrink-0 flex-col gap-2 border-t bg-muted/40 px-3 py-2"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-2xs font-medium text-muted-foreground">
            Scoped Actions (1 undo each)
          </span>
          <Button
            variant="outline"
            size="xs"
            data-testid="themer-drawer-copy-css"
            disabled={!canCopyCss}
            onClick={handleCopyCss}
          >
            {copied ? (
              <Check data-icon="inline-start" aria-hidden />
            ) : (
              <Copy data-icon="inline-start" aria-hidden />
            )}
            <span>{copied ? "Copied" : "Copy CSS"}</span>
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {activeCompSpec ? (
            <Button
              variant="outline"
              size="xs"
              data-testid="themer-drawer-reset-component"
              disabled={compCount === 0}
              onClick={() => resetComponentOverrides(activeCompSpec.id)}
            >
              <RotateCcw data-icon="inline-start" aria-hidden />
              <span className="tabular-nums">
                Reset {activeCompSpec.label}
                {compCount > 0 ? ` (${compCount})` : ""}
              </span>
            </Button>
          ) : null}

          <Button
            variant="outline"
            size="xs"
            data-testid="themer-family-reset"
            disabled={familyCount === 0}
            onClick={() => resetFamilyOverrides(family)}
          >
            <RotateCcw data-icon="inline-start" aria-hidden />
            <span className="tabular-nums">
              Reset family defaults
              {familyCount > 0 ? ` (${familyCount})` : ""}
            </span>
          </Button>

          {curatedComponents.length > 0 ? (
            <Button
              variant="outline"
              size="xs"
              data-testid="themer-drawer-reset-children"
              disabled={childCount === 0}
              onClick={() => resetFamilyChildOverrides(family)}
            >
              <RotateCcw data-icon="inline-start" aria-hidden />
              <span className="tabular-nums">
                Reset child overrides
                {childCount > 0 ? ` (${childCount})` : ""}
              </span>
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  )
}

/**
 * Slide-over Contextual Drawer container mounted inside ExpandedContent
 * (Workspace / Overlay / Push) and MobileDrawer. Renders nothing while closed.
 */
export function ContextualFamilyDrawer() {
  const activeFamily = useThemerUIStore((state) => state.activeFamilyDrawer)
  const browserOpen = useThemerUIStore((state) => state.familyBrowserOpen)
  const closeFamilyDrawer = useThemerUIStore((state) => state.closeFamilyDrawer)
  const openFamilyBrowser = useThemerUIStore((state) => state.openFamilyBrowser)
  const closeFamilyBrowser = useThemerUIStore(
    (state) => state.closeFamilyBrowser
  )

  if (!activeFamily && !browserOpen) return null

  return (
    <div
      className="absolute inset-0 z-10 flex animate-in flex-col bg-background duration-200 fade-in-0 slide-in-from-right-4 motion-reduce:animate-none"
      data-testid="themer-contextual-drawer"
    >
      {activeFamily ? (
        <FamilyOverrideView
          family={activeFamily}
          backLabel="Global"
          onBack={closeFamilyDrawer}
          onBrowseAll={openFamilyBrowser}
        />
      ) : (
        <FamilyBrowserView backLabel="Global" onBack={closeFamilyBrowser} />
      )}
    </div>
  )
}
