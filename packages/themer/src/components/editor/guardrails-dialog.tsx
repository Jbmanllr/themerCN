"use client"

// 3-tab Guardrails dialog (`Contrast`, `Physics & W`, `OS Simulators`).
//
// Contract:
// - Always controlled by `ThemerDialogs` (`actions/themer-dialogs.tsx`); inner
//   body mounts inside `DialogContent` only while open, so closed pages carry
//   zero store subscriptions or Guardrails timers.
// - Focus returns to the opener only when the user dismisses the dialog
//   (Escape, Close button, backdrop). Clicking a colour token closes the dialog
//   from the store and focuses that colour picker (`focusColor`), so focus must
//   not snap back to the opener on exit.
// - Normative pass/fail grading and Auto-Fix targets are strictly WCAG 2.2
//   (SC 1.4.3 / 1.4.6 / 1.4.11); APCA `0.0.98G-4g` is shown strictly as an
//   advisory beta column with signed polarity (`Lc +72` / `Lc -64`) and never
//   claims WCAG 3 compliance (ADR 0005).
// - Auto-Fix, Fix All, and 1-Click Harmonize commit atomically via
//   `EditorStore.applyHarmonizePatch` (1 undo entry) and flush Guardrails
//   immediately so counts update without a 200 ms delay.

import * as React from "react"
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  RotateCcw,
  Scale,
  ShieldCheck,
  Sparkles,
  Wrench,
  XCircle,
} from "lucide-react"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@workspace/ui/components/item"
import { Label } from "@workspace/ui/components/label"
import { ScrollArea } from "@workspace/ui/components/scroll-area"
import { Switch } from "@workspace/ui/components/switch"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/tabs"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"
import { VISUAL_WEIGHT_BUDGET } from "../../config/constants"
import { isOneOf } from "../../config/settings"
import { focusColor } from "../../hooks/use-color-focus"
import { useColorMode } from "../../hooks/use-color-mode"
import {
  flushGuardrails,
  useGuardrailsReport,
} from "../../hooks/use-guardrails-summary"
import { useEditorStore } from "../../stores/editor-store"
import { useThemerUIStore } from "../../stores/themer-ui-store"
import type {
  A11ySimulatorKey,
  ContrastResult,
  GuardrailsHarmonizePreview,
  GuardrailsTab,
  PhysicsFinding,
  ThemeMode,
  VisualWeightZone,
  WCAGLevel,
} from "../../types"
import { GUARDRAILS_TABS } from "../../types/editor"
import {
  CONTRAST_PAIR_CATALOG,
  formatContrastRatio,
} from "../../utils/contrast-checker"
import {
  computeContrastFixAllPatch,
  computeHarmonizePreview,
  computeSingleContrastFixPatch,
} from "../../utils/guardrails"
import { singleToggleProps } from "../../utils/single-toggle"

const isGuardrailsTab = isOneOf(GUARDRAILS_TABS)

const PAIR_SPEC_BY_ID = new Map(
  CONTRAST_PAIR_CATALOG.map((spec) => [spec.id, spec])
)

function jumpToColor(token: string) {
  useThemerUIStore.getState().closeDialog()
  focusColor(token)
}

interface GuardrailsDialogProps {
  open: boolean
  /** Called when the user asks to close the dialog. */
  onOpenChange: (open: boolean) => void
}

export function GuardrailsDialog({
  open,
  onOpenChange,
}: GuardrailsDialogProps) {
  const popupRef = React.useRef<HTMLDivElement>(null)
  const dismissedRef = React.useRef(false)

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) dismissedRef.current = true
        onOpenChange(next)
      }}
    >
      <DialogContent
        ref={popupRef}
        initialFocus={popupRef}
        finalFocus={() => {
          const returnFocus = dismissedRef.current
          dismissedRef.current = false
          return returnFocus
        }}
        data-testid="themer-guardrails-dialog"
        className="flex h-[min(85dvh,44rem)] max-h-[85dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl"
      >
        <GuardrailsDialogBody />
      </DialogContent>
    </Dialog>
  )
}

function GuardrailsDialogBody() {
  const guardrailsTab = useThemerUIStore((state) => state.guardrailsTab)
  const setGuardrailsTab = useThemerUIStore((state) => state.setGuardrailsTab)
  const pageMode = useColorMode().mode
  const [viewMode, setViewMode] = React.useState<ThemeMode>(pageMode)
  const [harmonizePreview, setHarmonizePreview] =
    React.useState<GuardrailsHarmonizePreview | null>(null)
  const previewActiveRef = React.useRef(false)

  const clearHarmonizePreview = React.useCallback(() => {
    if (previewActiveRef.current) {
      previewActiveRef.current = false
      useEditorStore.getState().setPreviewThemeState(null)
    }
    setHarmonizePreview(null)
  }, [])

  React.useEffect(
    () => () => {
      if (previewActiveRef.current) {
        previewActiveRef.current = false
        useEditorStore.getState().setPreviewThemeState(null)
      }
    },
    []
  )

  const handleViewModeChange = React.useCallback(
    (nextMode: ThemeMode) => {
      clearHarmonizePreview()
      setViewMode(nextMode)
    },
    [clearHarmonizePreview]
  )

  const handleToggleHarmonizePreview = React.useCallback(() => {
    if (previewActiveRef.current) {
      clearHarmonizePreview()
      return
    }
    const themeState = useEditorStore.getState().themeState
    const nextPreview = computeHarmonizePreview(themeState, viewMode)
    if (!nextPreview) return
    previewActiveRef.current = true
    setHarmonizePreview(nextPreview)
    useEditorStore.getState().setPreviewThemeState(nextPreview.previewState)
  }, [clearHarmonizePreview, viewMode])

  const handleCommitHarmonize = React.useCallback(() => {
    const activePreview = harmonizePreview
    if (!activePreview) return
    previewActiveRef.current = false
    setHarmonizePreview(null)
    const store = useEditorStore.getState()
    store.setPreviewThemeState(null)
    store.applyHarmonizePatch(activePreview.patch)
    flushGuardrails(viewMode)
  }, [harmonizePreview, viewMode])

  const report = useGuardrailsReport(viewMode)
  const a11ySimulators = useThemerUIStore((state) => state.a11ySimulators)
  const activeSimCount = Object.values(a11ySimulators).filter(Boolean).length
  const wcagFailCount =
    report.summary.textFailCount + report.summary.nonTextFailCount
  const advisoryTotal =
    report.summary.physicsErrorCount + report.summary.advisoryCount

  return (
    <>
      <DialogHeader className="shrink-0 border-b px-6 py-4">
        <DialogTitle>Guardrails</DialogTitle>
        <DialogDescription>
          Normative WCAG 2.2 / SC 1.4.11 accessibility checks separated from
          non-blocking physical-style advisories, Visual Weight Budget (W), APCA
          telemetry, and OS simulators.
        </DialogDescription>
      </DialogHeader>

      <Tabs
        value={guardrailsTab}
        onValueChange={(value) => {
          if (isGuardrailsTab(value)) setGuardrailsTab(value as GuardrailsTab)
        }}
        className="flex min-h-0 flex-1 flex-col gap-0"
      >
        <div className="shrink-0 border-b px-6 py-2.5">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger
              value="contrast"
              data-testid="themer-guardrails-tab-contrast"
            >
              <ShieldCheck aria-hidden />
              <span>Normative · Contrast</span>
              {wcagFailCount > 0 ? (
                <Badge variant="destructive">
                  <span className="tabular-nums">{wcagFailCount}</span>
                </Badge>
              ) : null}
            </TabsTrigger>

            <TabsTrigger
              value="physics"
              data-testid="themer-guardrails-tab-physics"
            >
              <Scale aria-hidden />
              <span>Advisory · Physics &amp; W</span>
              <Badge
                variant={
                  advisoryTotal > 0 || report.visualWeight.total > 4.5
                    ? "outline"
                    : "secondary"
                }
              >
                <span className="tabular-nums">
                  W {report.visualWeight.total.toFixed(1)}
                </span>
              </Badge>
            </TabsTrigger>

            <TabsTrigger
              value="simulators"
              data-testid="themer-guardrails-tab-simulators"
            >
              <Eye aria-hidden />
              <span>OS Simulators</span>
              {activeSimCount > 0 ? (
                <Badge variant="default">
                  <span className="tabular-nums">{activeSimCount}</span>
                </Badge>
              ) : null}
            </TabsTrigger>
          </TabsList>
        </div>

        <ScrollArea data-lenis-prevent className="min-h-0 flex-1">
          <div className="p-6">
            <TabsContent value="contrast" className="mt-0">
              <GuardrailsContrastTab
                viewMode={viewMode}
                pageMode={pageMode}
                onViewModeChange={handleViewModeChange}
                onOpenAdvisory={() => setGuardrailsTab("physics")}
              />
            </TabsContent>

            <TabsContent value="physics" className="mt-0">
              <GuardrailsPhysicsTab
                viewMode={viewMode}
                pageMode={pageMode}
                harmonizePreview={harmonizePreview}
                onToggleHarmonizePreview={handleToggleHarmonizePreview}
                onCommitHarmonize={handleCommitHarmonize}
                onCancelHarmonize={clearHarmonizePreview}
              />
            </TabsContent>

            <TabsContent value="simulators" className="mt-0">
              <GuardrailsSimulatorsTab />
            </TabsContent>
          </div>
        </ScrollArea>
      </Tabs>
    </>
  )
}

// --- Tab 1: Contrast (WCAG 2.2 + SC 1.4.11 + APCA Advisory Beta) -------------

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

function GuardrailsContrastTab({
  viewMode,
  pageMode,
  onViewModeChange,
  onOpenAdvisory,
}: {
  viewMode: ThemeMode
  pageMode: ThemeMode
  onViewModeChange: (mode: ThemeMode) => void
  onOpenAdvisory: () => void
}) {
  const [filterMode, setFilterMode] = React.useState<FilterMode>("all")
  const report = useGuardrailsReport(viewMode)
  const results = report.contrastResults
  const passingCount = results.filter((result) => result.passes).length
  const failingCount = results.filter(
    (result) => !result.passes && result.tier === "required"
  ).length
  const advisoryCount = results.filter(
    (result) =>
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
        return !result.passes && result.tier === "required"
      case "advisory":
        return (
          (!result.passes && result.tier === "advisory") ||
          result.apcaAdvisoryBelowTarget
        )
    }
  })

  const canFocus = viewMode === pageMode

  const handleFixAll = React.useCallback(() => {
    const themeState = useEditorStore.getState().themeState
    const patch = computeContrastFixAllPatch(themeState, viewMode)
    if (!patch) return
    useEditorStore.getState().applyHarmonizePatch(patch)
    flushGuardrails(viewMode)
  }, [viewMode])

  const handleAutoFixPair = React.useCallback(
    (pairId: string) => {
      const spec = PAIR_SPEC_BY_ID.get(pairId)
      if (!spec) return
      const themeState = useEditorStore.getState().themeState
      const patch = computeSingleContrastFixPatch(spec, themeState, viewMode)
      if (!patch) return
      useEditorStore.getState().applyHarmonizePatch(patch)
      flushGuardrails(viewMode)
    },
    [viewMode]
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
  const canAutoFix = !passes && tier !== "informational"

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
          {tier === "advisory" && !passes ? (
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
          {result.apcaFormatted}
        </span>
        <span className="text-sm text-muted-foreground tabular-nums">
          {formatContrastRatio(ratio)}
        </span>
        <ContrastBadge level={level} />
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

// --- Tab 2: Physics & Visual Weight Budget (W) -------------------------------

const ZONE_META: Readonly<
  Record<
    VisualWeightZone,
    {
      label: string
      variant: "default" | "secondary" | "outline" | "destructive"
    }
  >
> = {
  under: { label: "Under 1.0 (Tonal)", variant: "outline" },
  "sweet-spot": { label: "Sweet spot (1.0–4.0)", variant: "secondary" },
  margin: { label: "Margin (4.0–4.5)", variant: "outline" },
  overload: { label: "Overload (> 4.5)", variant: "destructive" },
}

const PHYSICAL_LAWS = [
  {
    law: 1 as const,
    name: "Law 1 — Figure-Ground Separation",
    summary:
      "Raised surfaces and wells maintain luminance separation against their parent plane.",
  },
  {
    law: 2 as const,
    name: "Law 2 — Lighting Unity & Anti-False-Signifier",
    summary:
      "Material, elevation, contour, bevel, and light angle stay physically consistent.",
  },
  {
    law: 3 as const,
    name: "Law 3 — Concentric Geometry",
    summary:
      "Nested radii stay concentric with frame padding and border width.",
  },
  {
    law: 4 as const,
    name: "Law 4 — Dark Polarity & Chroma",
    summary:
      "Dark elevation, anti-halation ceiling, yellow-ink legibility, and chroma balance.",
  },
] as const

function GuardrailsPhysicsTab({
  viewMode,
  pageMode,
  harmonizePreview,
  onToggleHarmonizePreview,
  onCommitHarmonize,
  onCancelHarmonize,
}: {
  viewMode: ThemeMode
  pageMode: ThemeMode
  harmonizePreview: GuardrailsHarmonizePreview | null
  onToggleHarmonizePreview: () => void
  onCommitHarmonize: () => void
  onCancelHarmonize: () => void
}) {
  const report = useGuardrailsReport(viewMode)
  const { visualWeight, physicsFindings, canHarmonize, contrastResults } =
    report
  const zoneMeta = ZONE_META[visualWeight.zone]
  const meterPct = Math.min(100, Math.round((visualWeight.total / 6) * 100))
  const apcaBelowTarget = contrastResults.filter(
    (result) => result.apcaAdvisoryBelowTarget
  )

  const dimensions = [
    { label: "Border", value: visualWeight.border },
    { label: "Elevation", value: visualWeight.elevation },
    { label: "Contour", value: visualWeight.contour },
    { label: "Bevel", value: visualWeight.bevel },
    { label: "Specular", value: visualWeight.specular },
    { label: "Material", value: visualWeight.material },
  ]

  return (
    <section
      data-testid="themer-guardrails-advisory-zone"
      className="flex flex-col gap-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-muted/30 p-3.5">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <Badge variant="outline">Advisory · Non-blocking</Badge>
            <h3 className="text-sm font-semibold text-foreground">
              Physical Laws, Weight (W) &amp; APCA
            </h3>
          </div>
          <p className="text-xs text-muted-foreground">
            Aesthetic and physical-coherence guidance — separated from normative
            WCAG 2.2 accessibility checks.
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-col gap-0.5">
            <span className="text-sm font-semibold text-foreground">
              Visual Weight Budget (W)
            </span>
            <span className="text-xs text-muted-foreground">
              Non-blocking relief score across surface physics (sweet spot{" "}
              {VISUAL_WEIGHT_BUDGET.SWEET_SPOT_MIN.toFixed(1)}–
              {VISUAL_WEIGHT_BUDGET.SWEET_SPOT_MAX.toFixed(1)})
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-base font-semibold text-foreground tabular-nums">
              W {visualWeight.total.toFixed(2)}
            </span>
            <Badge variant={zoneMeta.variant}>{zoneMeta.label}</Badge>
          </div>
        </div>

        {/* Segmented W budget meter: 0..1 under | 1..4 sweet spot | 4..4.5 margin | 4.5..6 overload */}
        <div className="flex flex-col gap-1.5">
          <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full w-(--meter-pct) rounded-full bg-primary transition-[width] duration-200 motion-reduce:transition-none"
              style={{ "--meter-pct": `${meterPct}%` } as React.CSSProperties}
            />
          </div>
          <div className="text-2xs flex justify-between text-muted-foreground tabular-nums">
            <span>0.0</span>
            <span>1.0 Sweet spot</span>
            <span>4.0</span>
            <span>4.5 Nudge</span>
            <span>6.0+</span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {dimensions.map((dim) => (
            <div
              key={dim.label}
              className="flex flex-col items-center rounded-md border bg-background px-2 py-1.5"
            >
              <span className="text-2xs text-muted-foreground">
                {dim.label}
              </span>
              <span className="font-mono text-xs font-medium text-foreground tabular-nums">
                {dim.value.toFixed(1)}
              </span>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
          <span className="text-xs text-muted-foreground tabular-nums">
            Sunken Well local preview: W{" "}
            {visualWeight.localSunkenTotal.toFixed(2)} (+
            {VISUAL_WEIGHT_BUDGET.SUNKEN_LOCAL_DELTA.toFixed(1)})
          </span>
          <Button
            variant={harmonizePreview ? "secondary" : "default"}
            size="sm"
            data-testid="themer-guardrails-preview-harmonize"
            disabled={!canHarmonize && !harmonizePreview}
            onClick={onToggleHarmonizePreview}
          >
            <Sparkles data-icon="inline-start" aria-hidden />
            {harmonizePreview ? "Hide Preview" : "Preview Harmonize"}
          </Button>
        </div>

        {harmonizePreview ? (
          <div
            data-testid="themer-guardrails-harmonize-preview"
            className="flex flex-col gap-2.5 rounded-lg border bg-muted/50 p-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-foreground tabular-nums">
                Live Preview Active on Canvas (W{" "}
                {harmonizePreview.weightBefore.toFixed(2)} →{" "}
                {harmonizePreview.weightAfter.toFixed(2)})
              </span>
              <Badge variant="secondary">Not committed yet</Badge>
            </div>

            {harmonizePreview.diffs.length > 0 ? (
              <ul className="flex flex-col gap-1 text-xs text-muted-foreground">
                {harmonizePreview.diffs.map((diff) => (
                  <li
                    key={`${diff.label}-${diff.before}-${diff.after}`}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="font-medium text-foreground">
                      {diff.label}
                    </span>
                    <span className="font-mono text-xs tabular-nums">
                      {diff.before} → {diff.after}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button
                variant="default"
                size="xs"
                data-testid="themer-guardrails-commit-harmonize"
                onClick={onCommitHarmonize}
              >
                Commit Harmonize (1 undo)
              </Button>
              <Button
                variant="outline"
                size="xs"
                data-testid="themer-guardrails-cancel-harmonize"
                onClick={onCancelHarmonize}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold text-foreground">
          The 4 Physical Laws
        </h3>
        {PHYSICAL_LAWS.map((lawMeta) => {
          const findings = physicsFindings.filter(
            (item) => item.law === lawMeta.law
          )
          return (
            <div
              key={lawMeta.law}
              className="flex flex-col gap-2 rounded-lg border bg-card p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs font-semibold text-foreground">
                    {lawMeta.name}
                  </span>
                  <span className="text-2xs text-muted-foreground">
                    {lawMeta.summary}
                  </span>
                </div>
                {findings.length === 0 ? (
                  <Badge variant="secondary">
                    <CheckCircle2 aria-hidden />
                    Pass
                  </Badge>
                ) : (
                  <Badge variant="outline">
                    <AlertCircle aria-hidden />
                    <span className="tabular-nums">{findings.length}</span>
                  </Badge>
                )}
              </div>

              {findings.length > 0 ? (
                <div className="flex flex-col gap-1.5 border-t pt-2">
                  {findings.map((finding) => (
                    <PhysicsFindingRow
                      key={finding.id}
                      finding={finding}
                      canFocus={viewMode === pageMode}
                    />
                  ))}
                </div>
              ) : null}
            </div>
          )
        })}
      </div>

      <div className="flex flex-col gap-2 rounded-lg border bg-card p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col gap-0.5">
            <span className="text-xs font-semibold text-foreground">
              APCA Perceptual Readability (Advisory Beta)
            </span>
            <span className="text-2xs text-muted-foreground">
              Clean-room APCA 0.0.98G-4g telemetry per ADR 0005 — informational
              only alongside normative WCAG 2.2.
            </span>
          </div>
          <Badge variant="secondary">
            <span className="tabular-nums">
              {apcaBelowTarget.length === 0
                ? "Aligned"
                : `${apcaBelowTarget.length} notes`}
            </span>
          </Badge>
        </div>
        {apcaBelowTarget.length > 0 ? (
          <div className="flex flex-col gap-1 border-t pt-2">
            {apcaBelowTarget.slice(0, 6).map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 text-xs text-muted-foreground"
              >
                <span className="truncate text-foreground">{item.label}</span>
                <span className="shrink-0 font-mono tabular-nums">
                  {item.apcaFormatted} (target |Lc| ≥ {item.apcaTarget})
                </span>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  )
}

function PhysicsFindingRow({
  finding,
  canFocus,
}: {
  finding: PhysicsFinding
  canFocus: boolean
}) {
  return (
    <div className="flex items-start justify-between gap-2 rounded-md bg-muted/50 px-2.5 py-2 text-xs">
      <div className="flex flex-col gap-0.5">
        <div className="flex items-center gap-1.5">
          <Badge variant="outline">
            {finding.severity === "error" ? "Physical conflict" : "Advisory"}
          </Badge>
          <span className="font-medium text-foreground">{finding.title}</span>
        </div>
        <p className="text-muted-foreground">{finding.message}</p>
      </div>
      {finding.targetToken ? (
        <Button
          variant="link"
          size="xs"
          disabled={!canFocus}
          onClick={() => jumpToColor(finding.targetToken!)}
        >
          {finding.targetToken}
        </Button>
      ) : null}
    </div>
  )
}

// --- Tab 3: Non-destructive OS A11y Simulators -------------------------------

const SIMULATOR_ROWS: ReadonlyArray<{
  readonly key: A11ySimulatorKey
  readonly title: string
  readonly mediaQuery: string
  readonly description: string
}> = [
  {
    key: "reducedMotion",
    title: "Reduced Motion",
    mediaQuery: "prefers-reduced-motion: reduce",
    description:
      "Collapses transition durations and disables spring/bounce choreography on the previewed surface.",
  },
  {
    key: "reducedTransparency",
    title: "Reduced Transparency",
    mediaQuery: "prefers-reduced-transparency: reduce",
    description:
      "Replaces frosted and liquid-glass translucent surfaces with opaque backing planes.",
  },
  {
    key: "moreContrast",
    title: "More Contrast",
    mediaQuery: "prefers-contrast: more",
    description:
      "Strengthens borders, hairline strokes, and focus rings for high-contrast OS preferences.",
  },
  {
    key: "forcedColors",
    title: "Forced Colors",
    mediaQuery: "forced-colors: active",
    description:
      "Simulates Windows High Contrast Mode, mapping --ui-stroke-transparent to CanvasText without mutating tokens.",
  },
]

function GuardrailsSimulatorsTab() {
  const simulators = useThemerUIStore((state) => state.a11ySimulators)
  const toggleA11ySimulator = useThemerUIStore(
    (state) => state.toggleA11ySimulator
  )
  const resetA11ySimulators = useThemerUIStore(
    (state) => state.resetA11ySimulators
  )
  const activeCount = Object.values(simulators).filter(Boolean).length

  return (
    <div className="flex flex-col gap-4">
      <Alert>
        <Eye aria-hidden />
        <AlertTitle>Non-destructive live simulation</AlertTitle>
        <AlertDescription>
          OS simulators preview accessibility media queries on the Preview or
          Host page while keeping the Themer UI isolated and your saved Theme
          untouched. All simulators reset automatically when the Themer closes.
        </AlertDescription>
      </Alert>

      <div className="flex flex-col gap-2.5">
        {SIMULATOR_ROWS.map((row) => {
          const id = `themer-sim-${row.key}`
          return (
            <div
              key={row.key}
              className="flex items-center justify-between gap-4 rounded-lg border bg-card p-3.5"
            >
              <div className="flex min-w-0 flex-col gap-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Label htmlFor={id} className="text-sm font-medium">
                    {row.title}
                  </Label>
                  <span className="text-2xs font-mono text-muted-foreground">
                    {row.mediaQuery}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {row.description}
                </p>
              </div>
              <Switch
                id={id}
                checked={simulators[row.key]}
                onCheckedChange={() => toggleA11ySimulator(row.key)}
                data-testid={`themer-sim-switch-${row.key}`}
              />
            </div>
          )
        })}
      </div>

      <div className="flex justify-end">
        <Button
          variant="outline"
          size="sm"
          data-testid="themer-sim-reset-all"
          disabled={activeCount === 0}
          onClick={resetA11ySimulators}
        >
          <RotateCcw data-icon="inline-start" aria-hidden />
          Reset all simulators
        </Button>
      </div>
    </div>
  )
}
