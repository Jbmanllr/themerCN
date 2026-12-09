"use client"

// Tab 3 of `<GuardrailsDialog />`: non-destructive OS accessibility media-query
// simulators (Reduced Motion, Reduced Transparency, More Contrast, Forced Colors).

import { Eye, RotateCcw } from "lucide-react"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import { Label } from "@workspace/ui/components/label"
import { Switch } from "@workspace/ui/components/switch"
import { useThemerUIStore } from "../../stores/themer-ui-store"
import type { A11ySimulatorKey } from "../../types"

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

export function GuardrailsSimulatorsTab() {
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
