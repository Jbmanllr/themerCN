"use client"

// Floating Button tab of SettingsDialog: breakpoint-slice visibility matrix
// (with live viewport highlight) and 2x2 physical screen corner picker.
// Respects the Host's `showTrigger={false}` hard lock.

import { Info } from "lucide-react"
import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Label } from "@workspace/ui/components/label"
import {
  RadioGroup,
  RadioGroupItem,
} from "@workspace/ui/components/radio-group"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"
import { cn } from "@workspace/ui/lib/utils"
import { useShallow } from "zustand/react/shallow"
import {
  THEMER_BREAKPOINT_META,
  TRIGGER_BREAKPOINT_PRESETS,
  TRIGGER_CORNER_META,
  isThemerBreakpoint,
  isThemerTriggerCorner,
} from "../../../config/settings"
import { useCurrentBreakpoint } from "../../../hooks/use-mobile-drawer"
import { useThemerContext } from "../../../hooks/use-themer-context"
import {
  useTriggerBreakpoints,
  useTriggerCorner,
} from "../../../hooks/use-themer-settings"
import { usePreferencesStore } from "../../../stores/preferences-store"
import type { ThemerBreakpoint } from "../../../types"

export function FloatingButtonTab() {
  const { config } = useThemerContext()
  const triggerBreakpoints = useTriggerBreakpoints()
  const triggerCorner = useTriggerCorner()
  const currentBreakpoint = useCurrentBreakpoint()
  const { setTriggerBreakpoints, setTriggerCorner } = usePreferencesStore(
    useShallow((state) => ({
      setTriggerBreakpoints: state.setTriggerBreakpoints,
      setTriggerCorner: state.setTriggerCorner,
    }))
  )

  if (!config.showTrigger) {
    return (
      <Alert data-testid="themer-settings-trigger-host-disabled">
        <Info />
        <AlertDescription>
          Disabled by host (<code>showTrigger=&#123;false&#125;</code>). The
          floating button is locked off by this Host app.
        </AlertDescription>
      </Alert>
    )
  }

  const matchesPreset = (preset: readonly ThemerBreakpoint[]) =>
    preset.length === triggerBreakpoints.length &&
    preset.every((bp, index) => triggerBreakpoints[index] === bp)

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-0.5">
          <div className="text-sm font-medium">Visible breakpoints</div>
          <p className="text-xs text-muted-foreground">
            Choose which viewport widths show the floating button while the
            Themer UI is closed. Your current viewport is highlighted.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {TRIGGER_BREAKPOINT_PRESETS.map((preset) => {
            const active = matchesPreset(preset.breakpoints)
            return (
              <Button
                key={preset.id}
                type="button"
                size="xs"
                variant={active ? "secondary" : "outline"}
                data-testid={`themer-settings-trigger-preset-${preset.id}`}
                onClick={() => setTriggerBreakpoints([...preset.breakpoints])}
              >
                {preset.label}
              </Button>
            )
          })}
        </div>

        <ToggleGroup
          multiple
          aria-label="Visible breakpoints"
          variant="outline"
          value={triggerBreakpoints}
          onValueChange={(values) => {
            setTriggerBreakpoints(values.filter(isThemerBreakpoint))
          }}
          className="grid w-full grid-cols-2 gap-2 sm:grid-cols-3"
        >
          {THEMER_BREAKPOINT_META.map((slice) => {
            const isCurrent = currentBreakpoint === slice.id
            return (
              <ToggleGroupItem
                key={slice.id}
                value={slice.id}
                data-current-viewport={isCurrent ? "true" : undefined}
                data-testid={`themer-settings-trigger-bp-${slice.id}`}
                className="flex h-auto flex-col items-start gap-1 px-3 py-2 text-left"
              >
                <div className="flex w-full items-center justify-between gap-1">
                  <span className="font-mono text-xs font-semibold">
                    {slice.label}
                  </span>
                  {isCurrent ? <Badge variant="default">Current</Badge> : null}
                </div>
                <span className="text-xs font-normal text-muted-foreground">
                  {slice.range}
                </span>
              </ToggleGroupItem>
            )
          })}
        </ToggleGroup>
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-0.5">
          <div className="text-sm font-medium">Screen corner</div>
          <p className="text-xs text-muted-foreground">
            Pick which physical corner the floating button sits in (16 px
            inset).
          </p>
        </div>

        <div className="max-w-xs rounded-xl border bg-muted/30 p-3">
          <RadioGroup
            aria-label="Floating button corner"
            value={triggerCorner}
            onValueChange={(value) => {
              if (isThemerTriggerCorner(value)) setTriggerCorner(value)
            }}
            className="grid grid-cols-2 gap-2"
          >
            {TRIGGER_CORNER_META.map((corner) => (
              <div
                key={corner.id}
                className="flex h-16 flex-col rounded-lg border bg-background transition-colors hover:bg-muted/50 has-data-checked:border-ring has-data-checked:bg-secondary"
              >
                <Label
                  data-testid={`themer-settings-trigger-corner-${corner.id}`}
                  className={cn(
                    "flex size-full cursor-pointer flex-col gap-1.5 p-2.5",
                    corner.id === "top-left" && "items-start justify-start",
                    corner.id === "top-right" && "items-end justify-start",
                    corner.id === "bottom-left" && "items-start justify-end",
                    corner.id === "bottom-right" && "items-end justify-end"
                  )}
                >
                  <RadioGroupItem value={corner.id} aria-label={corner.label} />
                  <span className="text-xs font-medium text-muted-foreground">
                    {corner.label}
                  </span>
                </Label>
              </div>
            ))}
          </RadioGroup>
        </div>
      </div>
    </div>
  )
}
