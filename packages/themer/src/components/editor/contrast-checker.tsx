"use client"

// WCAG contrast checker: rates the standard token pairs (utils/
// contrast-checker.ts checkThemeContrast) for one mode. The Light/Dark
// toggle here only changes which mode is rated; it never flips the page, so
// the focus buttons (which close the dialog and jump to the editor's controls
// for the page's mode) are disabled while another mode is viewed. Levels: AAA >= 7,
// AA >= 4.5, AA Large >= 3 (large text only; fails normal text), Fail.
//
// See: packages/themer/ARCHITECTURE.md (Contrast Checker).

import * as React from "react"
import { AlertCircle, CheckCircle2, XCircle } from "lucide-react"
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
import { useColorMode } from "../../hooks/use-color-mode"
import { useGuardrailsReport } from "../../hooks/use-guardrails-summary"
import {
  formatContrastRatio,
  type ContrastResult,
  type WCAGLevel,
} from "../../utils/contrast-checker"
import { singleToggleProps } from "../../utils/single-toggle"
import { focusColor } from "../../hooks/use-color-focus"
import { useThemerUIStore } from "../../stores/themer-ui-store"
import type { ThemeMode } from "../../types"

/**
 * A row's colour jump: close the dialog first, so the highlight is not hidden
 * behind its backdrop, then show the token's control.
 */
function jumpToColor(token: string) {
  useThemerUIStore.getState().closeDialog()
  focusColor(token)
}

const FILTER_MODES = ["all", "passing", "failing"] as const
type FilterMode = (typeof FILTER_MODES)[number]
const isFilterMode = isOneOf(FILTER_MODES)

const FILTERS: ReadonlyArray<{ value: FilterMode; label: string }> = [
  { value: "all", label: "All" },
  { value: "passing", label: "Passing" },
  { value: "failing", label: "Failing" },
]

const THEME_MODES = ["light", "dark"] as const satisfies readonly ThemeMode[]
const isThemeMode = isOneOf(THEME_MODES)

const MODES: ReadonlyArray<{ value: ThemeMode; label: string }> = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
]

/**
 * The contrast panel: pass/fail counts, a Light/Dark switch for the mode
 * rated (it starts on the editor's current mode), an All/Passing/Failing
 * filter and one row per rated pair.
 */
export function ContrastChecker() {
  const pageMode = useColorMode().mode
  const [viewMode, setViewMode] = React.useState<ThemeMode>(pageMode)
  const [filterMode, setFilterMode] = React.useState<FilterMode>("all")

  const report = useGuardrailsReport(viewMode)
  const results = report.contrastResults
  const passingCount = results.filter((result) => result.passes).length
  const failingCount = results.length - passingCount
  const visibleResults =
    filterMode === "all"
      ? results
      : results.filter((result) =>
          filterMode === "passing" ? result.passes : !result.passes
        )
  const canFocus = viewMode === pageMode

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4 text-sm">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 aria-hidden className="size-4 text-primary" />
            {passingCount} passing
          </span>
          <span className="flex items-center gap-1.5">
            <XCircle aria-hidden className="size-4 text-destructive" />
            {failingCount} failing
          </span>
        </div>
        <ToggleGroup
          aria-label="Theme mode to check"
          variant="outline"
          size="sm"
          spacing={0}
          {...singleToggleProps({
            value: viewMode,
            guard: isThemeMode,
            onValueChange: setViewMode,
          })}
        >
          {MODES.map((mode) => (
            <ToggleGroupItem key={mode.value} value={mode.value}>
              {mode.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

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
          />
        ))}
      </ItemGroup>
    </div>
  )
}

interface ContrastResultItemProps {
  result: ContrastResult
  canFocus: boolean
}

function ContrastResultItem({ result, canFocus }: ContrastResultItemProps) {
  const { level, passes, ratio, foreground, background, label, group } = result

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
          Aa
        </div>
      </ItemMedia>

      <ItemContent className="min-w-0 gap-0">
        <ItemTitle>
          {/* One flex item, so a long label wraps with its group inline. */}
          <span>
            {label}
            {group ? (
              <span className="ms-1.5 text-xs font-normal text-muted-foreground">
                {group}
              </span>
            ) : null}
          </span>
        </ItemTitle>
        {/* A row of two focus buttons: overflow stays visible so the line
            clamp's hidden overflow never clips their focus rings. */}
        <ItemDescription className="flex flex-wrap items-center gap-x-1 overflow-visible text-xs">
          <Button
            variant="link"
            size="xs"
            disabled={!canFocus}
            onClick={() => jumpToColor(result.fg)}
          >
            <span className="text-muted-foreground">{result.fg}</span>
          </Button>
          <span aria-hidden>/</span>
          {result.bgKind === "token" ? (
            <Button
              variant="link"
              size="xs"
              disabled={!canFocus}
              onClick={() => jumpToColor(result.bg)}
            >
              <span className="text-muted-foreground">{result.bg}</span>
            </Button>
          ) : (
            <span className="px-1 text-muted-foreground">{result.bg}</span>
          )}
        </ItemDescription>
      </ItemContent>

      <ItemActions className="shrink-0">
        <span
          className="text-xs text-muted-foreground tabular-nums"
          title="APCA (Advisory Beta)"
        >
          {result.apcaFormatted}
        </span>
        <span className="text-sm text-muted-foreground tabular-nums">
          {formatContrastRatio(ratio)}
        </span>
        <ContrastBadge level={level} />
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

/** One WCAG level as a badge; "AA Large" carries a warning icon, not a check. */
function ContrastBadge({ level }: { level: WCAGLevel }) {
  const { variant, Icon } = BADGES[level]
  return (
    <Badge variant={variant}>
      <Icon aria-hidden />
      {level}
    </Badge>
  )
}
