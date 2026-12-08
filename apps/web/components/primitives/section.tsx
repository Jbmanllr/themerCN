import type { ComponentProps, HTMLAttributes } from "react"

import { cn } from "@workspace/ui/lib/utils"

import { frameProps, type FramePropsInput } from "./frame-props"

export type SectionElement = "section" | "div" | "article" | "aside"

export interface SectionProps extends HTMLAttributes<HTMLElement> {
  /** Semantic root tag (defaults to `"section"`). */
  as?: SectionElement
  /** Standard (`default`) or compact (`sm`) internal spacing rhythm. */
  size?: "default" | "sm"
  /** Optional local Container Framing tuple resolved via `frameProps`. */
  framing?: FramePropsInput
  /**
   * Enables `@container/section` paired with `w-full` (default `true`).
   * Pass `false` for intrinsic-width tracks or unportalled fixed descendants.
   */
  container?: boolean
}

/**
 * Opt-in semantic container Local Primitive (`data-frame="section"`, ADR 0004
 * Namespace 4) for tables, forms, grids, and lists. Participates in Container
 * Framing and curated Tier 3 `--section-*` overrides with self-only local
 * scoping so descendant `<Card>` instances keep inheriting global framing.
 */
export function Section({
  as: Tag = "section",
  size = "default",
  framing,
  container = true,
  className,
  ...props
}: SectionProps) {
  const framingAttrs = framing !== undefined ? frameProps(framing) : undefined

  return (
    <Tag
      data-frame="section"
      data-size={size}
      {...framingAttrs}
      className={cn(
        "group/section flex flex-col gap-(--section-spacing) overflow-hidden rounded-4xl bg-card py-(--section-spacing) text-sm text-card-foreground shadow-md ring-1 ring-foreground/5 [--section-spacing:--spacing(6)] data-[size=sm]:[--section-spacing:--spacing(4)] dark:ring-foreground/10",
        container && "@container/section w-full",
        className
      )}
      {...props}
    />
  )
}

export type SectionHeaderProps = ComponentProps<"div">

/** Header slot (`data-frame-part="header"`) with `@container/section-header` action/description grid tracks. */
export function SectionHeader({ className, ...props }: SectionHeaderProps) {
  return (
    <div
      data-frame-part="header"
      className={cn(
        "group/section-header @container/section-header grid auto-rows-min items-start gap-1.5 rounded-t-4xl px-(--section-spacing) has-data-[frame-part=action]:grid-cols-[1fr_auto] has-data-[frame-part=description]:grid-rows-[auto_auto] [.border-b]:pb-(--section-spacing)",
        className
      )}
      {...props}
    />
  )
}

export type SectionTitleProps = ComponentProps<"div">

/** Title slot (`data-frame-part="title"`). */
export function SectionTitle({ className, ...props }: SectionTitleProps) {
  return (
    <div
      data-frame-part="title"
      className={cn("font-heading text-base font-medium", className)}
      {...props}
    />
  )
}

export type SectionDescriptionProps = ComponentProps<"div">

/** Description slot (`data-frame-part="description"`). */
export function SectionDescription({
  className,
  ...props
}: SectionDescriptionProps) {
  return (
    <div
      data-frame-part="description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

export type SectionActionProps = ComponentProps<"div">

/** Header action slot (`data-frame-part="action"`), aligned to the inline-end grid column. */
export function SectionAction({ className, ...props }: SectionActionProps) {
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

export type SectionBodyProps = ComponentProps<"div">

/** Main content body slot (`data-frame-part="body"`). */
export function SectionBody({ className, ...props }: SectionBodyProps) {
  return (
    <div
      data-frame-part="body"
      className={cn("px-(--section-spacing)", className)}
      {...props}
    />
  )
}

export type SectionFooterProps = ComponentProps<"div">

/** Footer slot (`data-frame-part="footer"`). */
export function SectionFooter({ className, ...props }: SectionFooterProps) {
  return (
    <div
      data-frame-part="footer"
      className={cn(
        "flex items-center rounded-b-4xl px-(--section-spacing) [.border-t]:pt-(--section-spacing)",
        className
      )}
      {...props}
    />
  )
}

export type SectionSurfaceProps = ComponentProps<"div">

/**
 * Shared plane wrapper (`data-frame-part="surface"`) for contiguous `integrated`
 * header/body/footer slots under `nested`, `detached`, `sleeve`, and asymmetric
 * framings. Always `display: flex; flex-direction: column` (never `display: contents`,
 * never `container-type: inline-size`) and visually transparent under `unified`,
 * `open`, and `immersive`.
 */
export function SectionSurface({ className, ...props }: SectionSurfaceProps) {
  return (
    <div
      data-frame-part="surface"
      className={cn(
        "group/section-surface flex flex-col gap-(--section-spacing) has-[>img:first-child]:pt-0",
        className
      )}
      {...props}
    />
  )
}
