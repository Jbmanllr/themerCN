"use client"

// Tab 1 of `<GuardrailsDialog />`: normative WCAG 2.2 / SC 1.4.11 contrast
// table, signed APCA Advisory Beta column (ADR 0005), mode & filter toggles,
// and single-undo per-pair Auto-Fix / Fix All actions.

import * as React from "react"
import { AlertCircle, CheckCircle2, Wrench, XCircle } from "lucide-react"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@workspace/ui/components/item"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"
import { isOneOf } from "../../config/settings"
import { focusColor } from "../../hooks/use-color-focus"
import {
  flushGuardrails,
  useGuardrailsReport,
} from "../../hooks/use-guardrails-summary"
import { useEditorStore } from "../../stores/editor-store"
import { useThemerUIStore } from "../../stores/themer-ui-store"
import type { ContrastResult, ThemeMode, WCAGLevel } from "../../types"
import {
  CONTRAST_PAIR_CATALOG,
  formatContrastRatio,
} from "../../utils/contrast-checker"
import {
  computeContrastFixAllPatch,
  computeSingleContrastFixPatch,
} from "../../utils/guardrails"
import { singleToggleProps } from "../../utils/single-toggle"

const PAIR_SPEC_BY_ID = new Map(
  CONTRAST_PAIR_CATALOG.map((spec) => [spec.id, spec])
)

export function jumpToGuardrailsColor(token: string) {
  useThemerUIStore.getState().closeDialog()
  focusColor(token)
}

const FILTER_MODES = ["all", "passing", "failing", "advisory"] as const
type FilterMode = (typeof FILTER_MODES)[number]
const isFilterMode = isOneOf(FILTER_MODES)

const FILTERS: ReadonlyArray<{ value: FilterMode; label: string }> = [
  { value: "all", label: "All" },
  { value: "passing", label: "Passing" },
  { value: "failing", label: "Failing" },
  { value: "advisory", label: "Advisory" },
]

const THEME_MODES = ["light", "dark"] as const satisfies readonly ThemeMode[]
const isThemeMode = isOneOf(THEME_MODES)

const MODES: ReadonlyArray<{ value: ThemeMode; label: string }> = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
]

export function GuardrailsContrastTab({
  viewMode,
  pageMode,
  onViewModeChange,
  onOpenAdvisory,
  onBeforeContrastFix,
}: {
  viewMode: ThemeMode
  pageMode: ThemeMode
  onViewModeChange: (mode: ThemeMode) => void
  onOpenAdvisory: () => void
  onBeforeContrastFix: () => void
}) {
  const [filterMode, setFilterMode] = React.useState<FilterMode>("all")
  const report = useGuardrailsReport(viewMode)
  const results = report.contrastResults
  const passingCount = results.filter((result) => result.passes).length
  const failingCount = results.filter(
    (result) =>
      !result.passes && !result.unresolved && result.tier === "required"
  ).length
  const advisoryCount = results.filter(
    (result) =>
      Boolean(result.unresolved) ||
      (!result.passes && result.tier === "advisory") ||
      result.apcaAdvisoryBelowTarget
  ).length
  const physicsNoticeCount = report.physicsFindings.length

  const visibleResults = results.filter((result) => {
    switch (filterMode) {
      case "all":
        return true
      case "passing":
        return result.passes
      case "failing":
        return (
          !result.passes && !result.unresolved && result.tier === "required"
        )
      case "advisory":
        return (
          Boolean(result.unresolved) ||
          (!result.passes && result.tier === "advisory") ||
          result.apcaAdvisoryBelowTarget
        )
    }
  })

  const canFocus = viewMode === pageMode

  const handleFixAll = React.useCallback(() => {
    onBeforeContrastFix()
    const themeState = useEditorStore.getState().themeState
    const patch = computeContrastFixAllPatch(themeState, viewMode)
    if (!patch) return
    useEditorStore.getState().applyHarmonizePatch(patch)
    flushGuardrails(viewMode)
  }, [onBeforeContrastFix, viewMode])

  const handleAutoFixPair = React.useCallback(
    (pairId: string) => {
      const spec = PAIR_SPEC_BY_ID.get(pairId)
      if (!spec) return
      onBeforeContrastFix()
      const themeState = useEditorStore.getState().themeState
      const patch = computeSingleContrastFixPatch(spec, themeState, viewMode)
      if (!patch) return
      useEditorStore.getState().applyHarmonizePatch(patch)
      flushGuardrails(viewMode)
    },
    [onBeforeContrastFix, viewMode]
  )

  return (
    <section
      data-testid="themer-guardrails-normative-zone"
      className="flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-3.5">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <Badge variant={failingCount > 0 ? "destructive" : "secondary"}>
              Normative
            </Badge>
            <h3 className="text-sm font-semibold text-foreground">
              WCAG 2.2 &amp; SC 1.4.11 Contrast
            </h3>
          </div>
          <p className="text-xs text-muted-foreground">
            {failingCount === 0
              ? "All required text and UI contrast pairs pass normative WCAG 2.2 thresholds."
              : `${failingCount} normative contrast ${failingCount === 1 ? "failure requires" : "failures require"} adjustment.`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="default"
            size="sm"
            data-testid="themer-guardrails-fix-all"
            disabled={!report.canFixContrast}
            onClick={handleFixAll}
          >
            <Wrench data-icon="inline-start" aria-hidden />
            Fix All (1 undo)
          </Button>
          <ToggleGroup
            aria-label="Theme mode to check"
            variant="outline"
            size="sm"
            spacing={0}
            {...singleToggleProps({
              value: viewMode,
              guard: isThemeMode,
              onValueChange: onViewModeChange,
            })}
          >
            {MODES.map((mode) => (
              <ToggleGroupItem key={mode.value} value={mode.value}>
                {mode.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="flex items-center gap-1.5 tabular-nums">
            <CheckCircle2 aria-hidden className="size-4 text-primary" />
            {passingCount} passing
          </span>
          <span className="flex items-center gap-1.5 tabular-nums">
            <XCircle aria-hidden className="size-4 text-destructive" />
            {failingCount} failing
          </span>
          {advisoryCount > 0 ? (
            <span className="flex items-center gap-1.5 text-muted-foreground tabular-nums">
              <AlertCircle aria-hidden className="size-4" />
              {advisoryCount} advisory
            </span>
          ) : null}
        </div>

        {physicsNoticeCount > 0 ? (
          <Button variant="link" size="xs" onClick={onOpenAdvisory}>
            <span className="tabular-nums">
              {physicsNoticeCount} physical-style{" "}
              {physicsNoticeCount === 1 ? "advisory" : "advisories"} →
            </span>
          </Button>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <ToggleGroup
          aria-label="Filter results"
          size="sm"
          spacing={1}
          {...singleToggleProps({
            value: filterMode,
            guard: isFilterMode,
            onValueChange: setFilterMode,
          })}
        >
          {FILTERS.map((filter) => (
            <ToggleGroupItem key={filter.value} value={filter.value}>
              {filter.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        <span className="text-2xs text-muted-foreground">
          WCAG 2.2 normative · APCA Lc (Advisory Beta · ADR 0005)
        </span>
      </div>

      {!canFocus ? (
        <p className="text-xs text-muted-foreground">
          Viewing the {viewMode} theme. Switch the editor to {viewMode} mode to
          jump to these colors.
        </p>
      ) : null}

      <ItemGroup className="gap-2 has-data-[size=sm]:gap-2">
        {visibleResults.map((result) => (
          <ContrastResultItem
            key={result.id}
            result={result}
            canFocus={canFocus}
            onAutoFix={handleAutoFixPair}
          />
        ))}
      </ItemGroup>
    </section>
  )
}

function ContrastResultItem({
  result,
  canFocus,
  onAutoFix,
}: {
  result: ContrastResult
  canFocus: boolean
  onAutoFix: (pairId: string) => void
}) {
  const { level, passes, ratio, foreground, background, label, group, tier } =
    result
  const canAutoFix = !passes && !result.unresolved && tier !== "informational"

  return (
    <Item role="listitem" variant={passes ? "muted" : "outline"} size="sm">
      <ItemMedia>
        <div
          aria-hidden
          className="flex h-8 w-12 shrink-0 items-center justify-center rounded border bg-(--contrast-bg) text-xs font-medium text-(--contrast-fg)"
          style={
            {
              "--contrast-bg": background,
              "--contrast-fg": foreground,
            } as React.CSSProperties
          }
        >
          {result.category === "non-text" ? (
            <span className="size-3.5 rounded-sm border-2 border-(--contrast-fg)" />
          ) : (
            "Aa"
          )}
        </div>
      </ItemMedia>

      <ItemContent className="min-w-0 gap-0">
        <ItemTitle>
          <span>
            {label}
            {group ? (
              <span className="ms-1.5 text-xs font-normal text-muted-foreground">
                {group}
              </span>
            ) : null}
          </span>
        </ItemTitle>
        <ItemDescription className="flex flex-wrap items-center gap-x-1 overflow-visible">
          <Button
            variant="link"
            size="xs"
            disabled={!canFocus}
            onClick={() => jumpToGuardrailsColor(result.fg)}
          >
            <span className="text-muted-foreground">{result.fg}</span>
          </Button>
          <span aria-hidden>/</span>
          {result.bgKind === "token" ? (
            <Button
              variant="link"
              size="xs"
              disabled={!canFocus}
              onClick={() => jumpToGuardrailsColor(result.bg)}
            >
              <span className="text-muted-foreground">{result.bg}</span>
            </Button>
          ) : (
            <span className="px-1 text-muted-foreground">{result.bg}</span>
          )}
          {!result.unresolved && tier === "advisory" && !passes ? (
            <Badge variant="outline">Advisory</Badge>
          ) : null}
          {tier === "informational" ? (
            <Badge variant="secondary">Info</Badge>
          ) : null}
        </ItemDescription>
      </ItemContent>

      <ItemActions className="shrink-0">
        <span
          className="text-xs text-muted-foreground tabular-nums"
          title="APCA (Advisory Beta)"
        >
          {result.unresolved ? "—" : result.apcaFormatted}
        </span>
        <span className="text-sm text-muted-foreground tabular-nums">
          {result.unresolved ? "—" : formatContrastRatio(ratio)}
        </span>
        {result.unresolved ? (
          <Badge variant="outline">
            <AlertCircle aria-hidden />
            Unresolved
          </Badge>
        ) : (
          <ContrastBadge level={level} />
        )}
        {canAutoFix ? (
          <Button
            variant="outline"
            size="xs"
            data-testid={`themer-guardrails-autofix-${result.id}`}
            onClick={() => onAutoFix(result.id)}
          >
            Auto-Fix
          </Button>
        ) : null}
      </ItemActions>
    </Item>
  )
}

const BADGES: Record<
  WCAGLevel,
  {
    variant: "default" | "secondary" | "destructive" | "outline"
    Icon: typeof CheckCircle2
  }
> = {
  AAA: { variant: "default", Icon: CheckCircle2 },
  AA: { variant: "secondary", Icon: CheckCircle2 },
  "AA UI": { variant: "secondary", Icon: CheckCircle2 },
  "AA Large": { variant: "outline", Icon: AlertCircle },
  Fail: { variant: "destructive", Icon: XCircle },
}

function ContrastBadge({ level }: { level: WCAGLevel }) {
  const { variant, Icon } = BADGES[level]
  return (
    <Badge variant={variant}>
      <Icon aria-hidden />
      {level}
    </Badge>
  )
}
