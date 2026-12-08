import type { ComponentProps } from "react"

import { cn } from "@workspace/ui/lib/utils"

export interface WellProps extends ComponentProps<"div"> {
  /** Compact (`sm`) or standard (`default`) cavity padding. */
  size?: "sm" | "default"
}

/**
 * Opt-in Local Primitive for local sunken cavities (`data-depth="sunken"`),
 * rebinding `--ui-surface-current` to `--surface-well` via the CSS Bridge.
 * Never applied to `<html>` or floating overlay portals.
 */
export function Well({ size = "default", className, ...props }: WellProps) {
  return (
    <div
      data-depth="sunken"
      data-size={size}
      className={cn(
        "relative rounded-(--radius-inner) p-4 data-[size=sm]:p-2.5",
        className
      )}
      {...props}
    />
  )
}
