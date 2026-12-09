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
import { Eye, Scale, ShieldCheck } from "lucide-react"
import { Badge } from "@workspace/ui/components/badge"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"
import { ScrollArea } from "@workspace/ui/components/scroll-area"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/tabs"
import { VISUAL_WEIGHT_BUDGET } from "../../config/constants"
import { isOneOf } from "../../config/settings"
import { useColorMode } from "../../hooks/use-color-mode"
import {
  flushGuardrails,
  useGuardrailsReport,
} from "../../hooks/use-guardrails-summary"
import { useEditorStore } from "../../stores/editor-store"
import { useThemerUIStore } from "../../stores/themer-ui-store"
import type {
  GuardrailsHarmonizePreview,
  ThemeMode,
  ThemeState,
} from "../../types"
import { GUARDRAILS_TABS } from "../../types/editor"
import { computeHarmonizePreview } from "../../utils/guardrails"
import { GuardrailsContrastTab } from "./guardrails-contrast-tab"
import { GuardrailsPhysicsTab } from "./guardrails-physics-tab"
import { GuardrailsSimulatorsTab } from "./guardrails-simulators-tab"

const isGuardrailsTab = isOneOf(GUARDRAILS_TABS)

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

interface AnchoredHarmonizePreview {
  readonly baseThemeState: ThemeState
  readonly preview: GuardrailsHarmonizePreview
}

function GuardrailsDialogBody() {
  const guardrailsTab = useThemerUIStore((state) => state.guardrailsTab)
  const setGuardrailsTab = useThemerUIStore((state) => state.setGuardrailsTab)
  const pageMode = useColorMode().mode
  const [viewMode, setViewMode] = React.useState<ThemeMode>(pageMode)
  const [harmonizePreview, setHarmonizePreview] =
    React.useState<AnchoredHarmonizePreview | null>(null)
  const installedPreviewRef = React.useRef<ThemeState | null>(null)

  // Narrow reference-only subscriptions (0 parses, 0 deep compares, mounted
  // only while the dialog is open) so external Undo or Contrast Auto-Fix
  // immediately invalidates any active Harmonize preview banner.
  const currentThemeState = useEditorStore((state) => state.themeState)
  const storePreview = useEditorStore((state) => state.previewThemeState)

  const activeHarmonizePreview =
    harmonizePreview !== null &&
    harmonizePreview.baseThemeState === currentThemeState &&
    storePreview === harmonizePreview.preview.previewState
      ? harmonizePreview.preview
      : null

  const clearHarmonizePreview = React.useCallback(() => {
    const installed = installedPreviewRef.current
    installedPreviewRef.current = null
    if (
      installed !== null &&
      useEditorStore.getState().previewThemeState === installed
    ) {
      useEditorStore.getState().setPreviewThemeState(null)
    }
    setHarmonizePreview(null)
  }, [])

  React.useEffect(
    () => () => {
      const installed = installedPreviewRef.current
      installedPreviewRef.current = null
      if (
        installed !== null &&
        useEditorStore.getState().previewThemeState === installed
      ) {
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
    if (activeHarmonizePreview) {
      clearHarmonizePreview()
      return
    }
    const themeState = useEditorStore.getState().themeState
    const nextPreview = computeHarmonizePreview(themeState, viewMode)
    if (!nextPreview) return
    installedPreviewRef.current = nextPreview.previewState
    setHarmonizePreview({ baseThemeState: themeState, preview: nextPreview })
    useEditorStore.getState().setPreviewThemeState(nextPreview.previewState)
  }, [activeHarmonizePreview, clearHarmonizePreview, viewMode])

  const handleCommitHarmonize = React.useCallback(() => {
    const store = useEditorStore.getState()
    if (
      !harmonizePreview ||
      harmonizePreview.baseThemeState !== store.themeState ||
      store.previewThemeState !== harmonizePreview.preview.previewState
    ) {
      clearHarmonizePreview()
      return
    }
    installedPreviewRef.current = null
    setHarmonizePreview(null)
    store.setPreviewThemeState(null)
    store.applyHarmonizePatch(harmonizePreview.preview.patch)
    flushGuardrails(viewMode)
  }, [clearHarmonizePreview, harmonizePreview, viewMode])

  const report = useGuardrailsReport(viewMode)
  const a11ySimulators = useThemerUIStore((state) => state.a11ySimulators)
  const activeSimCount = Object.values(a11ySimulators).filter(Boolean).length
  const wcagFailCount =
    report.summary.textFailCount + report.summary.nonTextFailCount
  const hasPhysicsAdvisory =
    report.physicsFindings.length > 0 ||
    report.visualWeight.total > VISUAL_WEIGHT_BUDGET.OVERLOAD_NUDGE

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
          if (isGuardrailsTab(value)) setGuardrailsTab(value)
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
              <Badge variant={hasPhysicsAdvisory ? "outline" : "secondary"}>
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
                onBeforeContrastFix={clearHarmonizePreview}
              />
            </TabsContent>

            <TabsContent value="physics" className="mt-0">
              <GuardrailsPhysicsTab
                viewMode={viewMode}
                pageMode={pageMode}
                harmonizePreview={activeHarmonizePreview}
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
