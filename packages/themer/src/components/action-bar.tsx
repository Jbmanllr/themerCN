"use client"

// The Themer's actions as a bar: Guardrails status pill + active OS-simulator
// chip, light/dark, undo/redo, reset, CSS import, the code export and the
// theme override switch. Workspace shows it as the bar above the preview;
// Overlay and Push at the foot of their expanded sidebar (`stacked`), where
// it wraps onto two rows. Each action subscribes narrowly to its own slice so
// ActionBar itself never re-renders on store edits.
//
// See: packages/themer/ARCHITECTURE.md

import { cn } from "@workspace/ui/lib/utils"
import { ButtonGroup } from "@workspace/ui/components/button-group"
import { Separator } from "@workspace/ui/components/separator"
import {
  ActiveSimulatorsChip,
  GuardrailsStatusPill,
  ThemeOverrideSwitch,
  ThemerActionButton,
  ThemerCodeButton,
} from "./actions/themer-actions"
import { ModeToggle } from "./ui/mode-toggle"

/**
 * The Themer's actions: `bar` is the strip above Workspace's preview,
 * `stacked` the sidebar footer of the in-place sidebar layouts (Overlay,
 * Push).
 */
export function ActionBar({
  variant = "bar",
}: {
  variant?: "bar" | "stacked"
}) {
  return (
    <div
      data-themer-surface=""
      data-ui-isolate=""
      className={cn(
        variant === "bar" &&
          "h-12 shrink-0 border-b bg-background/95 backdrop-blur-sm"
      )}
    >
      <div
        className={cn(
          "flex items-center justify-between",
          variant === "bar" ? "h-full px-4" : "flex-wrap gap-2"
        )}
      >
        <div className="flex flex-wrap items-center gap-1">
          <GuardrailsStatusPill
            variant={variant === "bar" ? "full" : "compact"}
          />
          <ActiveSimulatorsChip />

          <Separator orientation="vertical" className="h-6.5" />

          <ModeToggle data-testid="themer-mode-toggle" />

          <Separator orientation="vertical" className="h-6.5" />

          <ButtonGroup aria-label="History">
            <ThemerActionButton id="undo" />
            <ThemerActionButton id="redo" />
          </ButtonGroup>

          <Separator orientation="vertical" className="h-6.5" />

          <ThemerActionButton id="reset" />
          <ThemerActionButton id="importCss" />
        </div>

        <div className="flex items-center gap-1">
          <ThemerCodeButton />
          <ThemeOverrideSwitch />
          <ThemerActionButton id="settings" />
        </div>
      </div>
    </div>
  )
}
