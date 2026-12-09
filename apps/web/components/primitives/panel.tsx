import type { ComponentProps, HTMLAttributes } from "react"

import { cn } from "@workspace/ui/lib/utils"

import { frameProps, type FramePropsInput } from "./frame-props"

export type PanelElement = "div" | "section" | "article" | "aside"

export interface PanelProps extends HTMLAttributes<HTMLElement> {
  /** Semantic root tag (defaults to `"div"`). */
  as?: PanelElement
  /** Standard (`default`) or compact (`sm`) internal spacing rhythm. */
  size?: "default" | "sm"
  /** Optional local Container Framing tuple resolved via `frameProps`. */
  framing?: FramePropsInput
  /**
   * Enables `@container/panel` paired with `w-full` (default `true`).
   * Pass `false` for intrinsic-width tracks or unportalled fixed descendants.
   */
  container?: boolean
}

/**
 * Opt-in Meso framed container Local Primitive (`data-frame="panel"`, ADR 0004
 * Namespace 4) for app panes, data tables, forms, and tool surfaces.
 * Participates in Meso Container Framing (`data-ui-framing`) and curated
 * Tier 3 `--panel-*` overrides with self-only local scoping so descendant
 * `<Card>` instances keep inheriting global framing.
 */
export function Panel({
  as: Tag = "div",
  size = "default",
  framing,
  container = true,
  className,
  ...props
}: PanelProps) {
  const framingAttrs = framing !== undefined ? frameProps(framing) : undefined

  return (
    <Tag
      data-frame="panel"
      data-size={size}
      {...framingAttrs}
      className={cn(
        "group/panel flex flex-col gap-(--panel-spacing) overflow-hidden rounded-4xl bg-card py-(--panel-spacing) text-sm text-card-foreground shadow-md ring-1 ring-foreground/5 [--panel-spacing:--spacing(6)] data-[size=sm]:[--panel-spacing:--spacing(4)] dark:ring-foreground/10",
        container && "@container/panel w-full",
        className
      )}
      {...props}
    />
  )
}

export type PanelHeaderProps = ComponentProps<"div">

/** Header slot (`data-frame-part="header"`) with `@container/panel-header` action/description grid tracks. */
export function PanelHeader({ className, ...props }: PanelHeaderProps) {
  return (
    <div
      data-frame-part="header"
      className={cn(
        "group/panel-header @container/panel-header grid auto-rows-min items-start gap-1.5 rounded-t-4xl px-(--panel-spacing) has-data-[frame-part=action]:grid-cols-[1fr_auto] has-data-[frame-part=description]:grid-rows-[auto_auto] [.border-b]:pb-(--panel-spacing)",
        className
      )}
      {...props}
    />
  )
}

export type PanelTitleProps = ComponentProps<"div">

/** Title slot (`data-frame-part="title"`). */
export function PanelTitle({ className, ...props }: PanelTitleProps) {
  return (
    <div
      data-frame-part="title"
      className={cn("font-heading text-base font-medium", className)}
      {...props}
    />
  )
}

export type PanelDescriptionProps = ComponentProps<"div">

/** Description slot (`data-frame-part="description"`). */
export function PanelDescription({
  className,
  ...props
}: PanelDescriptionProps) {
  return (
    <div
      data-frame-part="description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

export type PanelActionProps = ComponentProps<"div">

/** Header action slot (`data-frame-part="action"`), aligned to the inline-end grid column. */
export function PanelAction({ className, ...props }: PanelActionProps) {
  return (
    <div
      data-frame-part="action"
      className={cn(
        "col-start-2 row-span-2 row-start-1 self-start justify-self-end",
        className
      )}
      {...props}
    />
  )
}

export type PanelBodyProps = ComponentProps<"div">

/** Main content body slot (`data-frame-part="body"`). */
export function PanelBody({ className, ...props }: PanelBodyProps) {
  return (
    <div
      data-frame-part="body"
      className={cn("px-(--panel-spacing)", className)}
      {...props}
    />
  )
}

export type PanelFooterProps = ComponentProps<"div">

/** Footer slot (`data-frame-part="footer"`). */
export function PanelFooter({ className, ...props }: PanelFooterProps) {
  return (
    <div
      data-frame-part="footer"
      className={cn(
        "flex items-center rounded-b-4xl px-(--panel-spacing) [.border-t]:pt-(--panel-spacing)",
        className
      )}
      {...props}
    />
  )
}

export type PanelSurfaceProps = ComponentProps<"div">

/**
 * Shared plane wrapper (`data-frame-part="surface"`) for contiguous `integrated`
 * header/body/footer slots under `nested`, `detached`, `sleeve`, and asymmetric
 * framings. Always `display: flex; flex-direction: column` (never `display: contents`,
 * never `container-type: inline-size`) and visually transparent under `unified`,
 * `open`, and `immersive`.
 */
export function PanelSurface({ className, ...props }: PanelSurfaceProps) {
  return (
    <div
      data-frame-part="surface"
      className={cn(
        "group/panel-surface flex flex-col gap-(--panel-spacing) has-[>img:first-child]:pt-0",
        className
      )}
      {...props}
    />
  )
}
