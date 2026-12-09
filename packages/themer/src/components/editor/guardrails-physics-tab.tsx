"use client"

// Tab 2 of `<GuardrailsDialog />`: advisory Visual Weight Budget (W),
// live Harmonize preview/commit controls, the 4 Physical Laws (plus `law: "weight"`
// findings so every counted finding is visible), and APCA Advisory Beta summary.

import * as React from "react"
import { AlertCircle, CheckCircle2, Sparkles } from "lucide-react"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { VISUAL_WEIGHT_BUDGET } from "../../config/constants"
import { useGuardrailsReport } from "../../hooks/use-guardrails-summary"
import type {
  GuardrailsHarmonizePreview,
  PhysicsFinding,
  ThemeMode,
  VisualWeightZone,
} from "../../types"
import { jumpToGuardrailsColor } from "./guardrails-contrast-tab"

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

export function GuardrailsPhysicsTab({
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
  const weightFindings = physicsFindings.filter((item) => item.law === "weight")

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

        {weightFindings.length > 0 ? (
          <div
            data-testid="themer-guardrails-weight-findings"
            className="flex flex-col gap-1.5 border-t pt-3"
          >
            {weightFindings.map((finding, index) => (
              <PhysicsFindingRow
                key={`${finding.id}:${finding.targetToken ?? index}`}
                finding={finding}
                canFocus={viewMode === pageMode}
              />
            ))}
          </div>
        ) : null}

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
                  {findings.map((finding, index) => (
                    <PhysicsFindingRow
                      key={`${finding.id}:${finding.targetToken ?? index}`}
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
  const targetToken = finding.targetToken
  return (
    <div
      data-testid="themer-guardrails-physics-finding"
      className="flex items-start justify-between gap-2 rounded-md bg-muted/50 px-2.5 py-2 text-xs"
    >
      <div className="flex flex-col gap-0.5">
        <div className="flex items-center gap-1.5">
          <Badge variant="outline">
            {finding.severity === "error" ? "Physical conflict" : "Advisory"}
          </Badge>
          <span className="font-medium text-foreground">{finding.title}</span>
        </div>
        <p className="text-muted-foreground">{finding.message}</p>
      </div>
      {targetToken ? (
        <Button
          variant="link"
          size="xs"
          disabled={!canFocus}
          onClick={() => jumpToGuardrailsColor(targetToken)}
        >
          {targetToken}
        </Button>
      ) : null}
    </div>
  )
}
