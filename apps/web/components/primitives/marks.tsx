import type { HTMLAttributes } from "react"

import { cn } from "@workspace/ui/lib/utils"

import type { MarkFinish } from "./section"

export type MarksElement = "div" | "section" | "figure"

export interface MarksProps extends HTMLAttributes<HTMLElement> {
  /**
   * Corner mark finish (`"none"`, `"extend"`, `"crosshair"`, `"brackets"`,
   * `"crop"`, or `"dots"`). Defaults to `"crosshair"`.
   */
  finish?: MarkFinish
  /** Semantic wrapper tag (defaults to `"div"`). */
  as?: MarksElement
}

/**
 * Pure Server Component standalone 4-corner marks wrapper (`data-marks-frame`,
 * ADR 0004 Namespace 4). Paints corner marks via CSS around any wrapped surface
 * with zero client JavaScript.
 */
export function Marks({
  finish = "crosshair",
  as: Tag = "div",
  className,
  ...props
}: MarksProps) {
  return (
    <Tag
      data-marks-frame=""
      data-marks={finish === "none" ? undefined : finish}
      className={cn("relative", className)}
      {...props}
    />
  )
}
