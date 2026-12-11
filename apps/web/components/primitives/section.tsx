import type { ComponentProps, HTMLAttributes } from "react"

import { cn } from "@workspace/ui/lib/utils"

export type MarkFinish =
  "none" | "extend" | "crosshair" | "brackets" | "crop" | "dots"

export type PageElement = "div" | "main"
export type PageWidth = "default" | "wide" | "full"

export interface PageProps extends HTMLAttributes<HTMLElement> {
  /** Semantic wrapper tag (defaults to `"div"`). */
  as?: PageElement
  /** Render continuous vertical guide rails flanking the content column. */
  rails?: boolean
  /** Render horizontal structural breaks between sibling `<Section>` bands. */
  breaks?: boolean
  /**
   * Orthogonal corner/intersection finish across `<Section>` children
   * (`"none"`, `"extend"`, `"crosshair"`, `"brackets"`, `"crop"`, or `"dots"`).
   * Individual `<Section>` children may override `marks` (including `"none"`).
   */
  marks?: MarkFinish
  /** Maximum content track measure (`default` = 75rem, `wide` = 90rem, `full` = 100%). */
  width?: PageWidth
}

/**
 * Style-agnostic editorial/app subgrid page wrapper (`data-page`, ADR 0004
 * Namespace 4). Coordinates optional vertical rails, horizontal breaks, and
 * orthogonal corner marks across direct `<Section>` children without coupling
 * page layout to Theme `data-ui-*` axes or Meso `<Card>` / `<Panel>` chrome.
 */
export function Page({
  as: Tag = "div",
  rails = false,
  breaks = false,
  marks = "none",
  width = "default",
  className,
  ...props
}: PageProps) {
  return (
    <Tag
      data-page=""
      data-page-width={width}
      data-rails={rails ? "" : undefined}
      data-breaks={breaks ? "" : undefined}
      data-marks={marks === "none" ? undefined : marks}
      className={cn("group/page relative w-full", className)}
      {...props}
    />
  )
}

export type SectionElement =
  "section" | "div" | "article" | "aside" | "header" | "footer"

export type SectionTone = "default" | "muted" | "accent" | "inverted"
export type SectionSpace = "none" | "sm" | "default" | "lg"

export interface SectionProps extends HTMLAttributes<HTMLElement> {
  /** Semantic landmark tag (defaults to `"section"`). */
  as?: SectionElement
  /** Editorial band tone (`default`, `muted`, `accent`, or `inverted`). */
  tone?: SectionTone
  /** Vertical padding & inter-child spacing cadence (`none`, `sm`, `default`, `lg`). */
  space?: SectionSpace
  /** Opt out of page rails and breaks for an open, unframed band. */
  bare?: boolean
  /**
   * Optional per-section corner mark override (`"none"`, `"extend"`,
   * `"crosshair"`, `"brackets"`, `"crop"`, or `"dots"`). Omit to inherit the
   * parent `<Page marks>`, or pass `"none"` to suppress locally.
   */
  marks?: MarkFinish
}

/**
 * Style-agnostic editorial/app page band (`data-section`, ADR 0004 Namespace 4).
 * Direct children land automatically on the `content` subgrid track (or span
 * `full` with `data-bleed=""`) with zero wrapper nesting.
 */
export function Section({
  as: Tag = "section",
  tone = "default",
  space = "default",
  bare = false,
  marks,
  className,
  ...props
}: SectionProps) {
  return (
    <Tag
      data-section=""
      data-section-tone={tone}
      data-section-space={space}
      data-bare={bare ? "" : undefined}
      data-marks={marks}
      className={cn("group/section relative", className)}
      {...props}
    />
  )
}

export type SectionHeaderAlign = "start" | "center"

export interface SectionHeaderProps extends ComponentProps<"header"> {
  /** Header text alignment (`start` or `center`). */
  align?: SectionHeaderAlign
}

/** Editorial section header (`data-section-part="header"`) with inline-size container layout. */
export function SectionHeader({
  align = "start",
  className,
  ...props
}: SectionHeaderProps) {
  return (
    <header
      data-section-part="header"
      data-section-align={align}
      className={cn("group/section-header", className)}
      {...props}
    />
  )
}

export type SectionEyebrowProps = ComponentProps<"p">

/** Uppercase technical eyebrow label (`data-section-part="eyebrow"`). */
export function SectionEyebrow({ className, ...props }: SectionEyebrowProps) {
  return (
    <p
      data-section-part="eyebrow"
      className={cn(
        "font-mono text-xs font-medium tracking-widest uppercase",
        className
      )}
      {...props}
    />
  )
}

export type SectionTitleHeading = "h1" | "h2" | "h3" | "h4"

export interface SectionTitleProps extends HTMLAttributes<HTMLHeadingElement> {
  /** Semantic heading level (defaults to `"h2"`). */
  as?: SectionTitleHeading
}

/** Editorial section heading (`data-section-part="title"`). */
export function SectionTitle({
  as: Tag = "h2",
  className,
  ...props
}: SectionTitleProps) {
  return (
    <Tag
      data-section-part="title"
      className={cn(
        "font-heading text-2xl font-semibold tracking-tight sm:text-3xl",
        className
      )}
      {...props}
    />
  )
}

export type SectionDescriptionProps = ComponentProps<"p">

/** Constrained-measure editorial lead copy (`data-section-part="description"`). */
export function SectionDescription({
  className,
  ...props
}: SectionDescriptionProps) {
  return (
    <p
      data-section-part="description"
      className={cn(
        "max-w-2xl text-sm leading-relaxed sm:text-base",
        className
      )}
      {...props}
    />
  )
}

export type SectionActionProps = ComponentProps<"div">

/** Inline-end header action cluster (`data-section-part="action"`). */
export function SectionAction({ className, ...props }: SectionActionProps) {
  return (
    <div
      data-section-part="action"
      className={cn("flex flex-wrap items-center gap-2", className)}
      {...props}
    />
  )
}

export interface SectionFooterProps extends ComponentProps<"footer"> {
  /** Render a top rule above the section footer. */
  ruled?: boolean
}

/** Editorial section footer (`data-section-part="footer"`). */
export function SectionFooter({
  ruled = false,
  className,
  ...props
}: SectionFooterProps) {
  return (
    <footer
      data-section-part="footer"
      data-footer-ruled={ruled ? "" : undefined}
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 text-sm",
        className
      )}
      {...props}
    />
  )
}

export type SectionBreakVariant = "gap" | "rails" | "hatched" | "dotted"
export type SectionBreakSize = "sm" | "default" | "lg"

export interface SectionBreakProps extends Omit<
  ComponentProps<"div">,
  "children"
> {
  /**
   * Inter-section structural pause:
   * - `"gap"` (default): open canvas break closing upper rails/breaks/marks and reopening the next band.
   * - `"rails"`: continuous vertical page rails across empty breathing space.
   * - `"hatched"`: integer-tile diagonal hatch band aligned to `[content]` rails (or `[full]` when `bleed` or rail-less).
   * - `"dotted"`: integer-tile architectural dot-matrix band aligned to `[content]` rails (or `[full]` when `bleed` or rail-less).
   */
  variant?: SectionBreakVariant
  /** Vertical cadence (`sm` = 1.5rem, `default` = 3rem, `lg` = 5rem; overridable via `--break-size` or `h-*`). */
  size?: SectionBreakSize
  /** Allow `hatched` or `dotted` patterns to span `[full]` across page gutters under `<Page rails>`. */
  bleed?: boolean
  /** Purely visual cadence by default (`aria-hidden="true"`). Pass `false` for `role="separator"`. */
  decorative?: boolean
}

/**
 * Strictly void 0-JS Server Component inter-section break (`data-section-break`,
 * ADR 0004 Namespace 4). Joins `<Page>`'s 3-track CSS subgrid natively and shares
 * the unified `--rule-*` token contract with zero duplicate top/bottom seams.
 */
export function SectionBreak({
  variant = "gap",
  size = "default",
  bleed = false,
  decorative = true,
  className,
  ...props
}: SectionBreakProps) {
  return (
    <div
      data-section-break={variant}
      data-section-break-size={size === "default" ? undefined : size}
      data-bleed={bleed ? "" : undefined}
      aria-hidden={decorative ? "true" : undefined}
      role={decorative ? undefined : "separator"}
      aria-orientation={decorative ? undefined : "horizontal"}
      className={cn("relative w-full shrink-0", className)}
      {...props}
    />
  )
}
