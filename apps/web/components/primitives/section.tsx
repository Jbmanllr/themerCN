import type { ComponentProps, HTMLAttributes } from "react"

import { cn } from "@workspace/ui/lib/utils"

export type SectionGuide = "none" | "rails" | "crosshairs" | "ruled"

export type SectionRailElement = "div" | "main"
export type SectionRailWidth = "default" | "wide" | "full"

export interface SectionRailProps extends HTMLAttributes<HTMLElement> {
  /** Semantic wrapper tag (defaults to `"div"`). */
  as?: SectionRailElement
  /**
   * Consumer-composed editorial guide cadence across direct `<Section>`
   * children (`"none"` default open bands, `"rails"` vertical guide rails,
   * `"crosshairs"` rails with `+` corner registration marks, or `"ruled"`
   * full-width horizontal dividers). Individual `<Section>` children may
   * override with `guide` or `marks`.
   */
  guide?: SectionGuide
  /** Maximum rail measure (`default` = 75rem, `wide` = 90rem, `full` = 100%). */
  width?: SectionRailWidth
}

/**
 * Style-agnostic editorial/app page-band rail (`data-frame="rail"`, ADR 0004
 * Namespace 4). Coordinates optional guide rails, crosshairs, or horizontal
 * rules across sibling `<Section>` children without coupling page layout to
 * the global Theme (`data-ui-*`) or Meso `<Card>` / `<Panel>` box chrome.
 */
export function SectionRail({
  as: Tag = "div",
  guide = "none",
  width = "default",
  className,
  ...props
}: SectionRailProps) {
  return (
    <Tag
      data-frame="rail"
      data-rail-width={width}
      data-rail-guide={guide === "none" ? undefined : guide}
      className={cn("group/rail relative flex w-full flex-col", className)}
      {...props}
    />
  )
}

export type SectionElement =
  "section" | "div" | "article" | "aside" | "header" | "footer"

export type SectionTone = "default" | "muted" | "inverted" | "accent"
export type SectionLayout = "contained" | "bleed"
export type SectionRhythm = "sm" | "default" | "lg"

export interface SectionProps extends HTMLAttributes<HTMLElement> {
  /** Semantic landmark tag (defaults to `"section"`). */
  as?: SectionElement
  /** Editorial band tone (`default`, `muted`, `inverted`, or `accent`). */
  tone?: SectionTone
  /** Whether the band stays rail-aligned (`contained`) or breaks edge-to-edge (`bleed`). */
  layout?: SectionLayout
  /** Vertical padding & header-to-content spacing cadence (`sm`, `default`, `lg`). */
  rhythm?: SectionRhythm
  /**
   * Optional per-section guide override (`"none"`, `"rails"`, `"crosshairs"`,
   * or `"ruled"`). When omitted, inherits the parent `<SectionRail guide>`.
   */
  guide?: SectionGuide
  /**
   * Tri-state architectural `+` corner crosshairs: omit to inherit from
   * `guide="crosshairs"` (rail or section), pass `true` to force marks on this
   * section, or `false` to suppress marks inside a `crosshairs` rail.
   */
  marks?: boolean
}

/**
 * Style-agnostic editorial/app page band (`data-frame="section"`, ADR 0004
 * Namespace 4). Stays open on the canvas by default and composes per-section
 * tone, bleed, rhythm, guide, and marks cleanly — reading only Theme color and
 * border tokens, never Meso Container Framing.
 */
export function Section({
  as: Tag = "section",
  tone = "default",
  layout = "contained",
  rhythm = "default",
  guide,
  marks,
  className,
  ...props
}: SectionProps) {
  return (
    <Tag
      data-frame="section"
      data-section-tone={tone}
      data-section-layout={layout}
      data-section-rhythm={rhythm}
      data-section-guide={guide}
      data-section-marks={
        marks === undefined ? undefined : marks ? "true" : "false"
      }
      className={cn("group/section relative block w-full", className)}
      {...props}
    />
  )
}

export type SectionContainerSize = "default" | "narrow" | "wide" | "full"

export interface SectionContainerProps extends ComponentProps<"div"> {
  /** Inner content measure bounded by the active rail width. */
  size?: SectionContainerSize
  /**
   * Enables `@container/section` on the rail-aligned measure (default `true`).
   * Pass `false` when descendants rely on viewport-fixed positioning.
   */
  container?: boolean
}

/**
 * Rail-aligned inner measure (`data-frame-part="section-container"`) providing
 * `@container/section`, responsive editorial gutters, and optional corner marks.
 */
export function SectionContainer({
  size = "default",
  container = true,
  className,
  ...props
}: SectionContainerProps) {
  return (
    <div
      data-frame-part="section-container"
      data-container-size={size}
      className={cn(
        "group/section-container relative mx-auto flex w-full flex-col",
        container && "@container/section",
        className
      )}
      {...props}
    />
  )
}

export type SectionHeaderAlign = "start" | "center"

export interface SectionHeaderProps extends ComponentProps<"header"> {
  /** Header text alignment (`start` or `center`). */
  align?: SectionHeaderAlign
}

/** Editorial section header (`data-frame-part="section-header"`) with `@container/section-header` action placement. */
export function SectionHeader({
  align = "start",
  className,
  ...props
}: SectionHeaderProps) {
  return (
    <header
      data-frame-part="section-header"
      data-section-align={align}
      className={cn("group/section-header", className)}
      {...props}
    />
  )
}

export type SectionEyebrowProps = ComponentProps<"p">

/** Uppercase technical eyebrow label (`data-frame-part="section-eyebrow"`). */
export function SectionEyebrow({ className, ...props }: SectionEyebrowProps) {
  return (
    <p
      data-frame-part="section-eyebrow"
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

/** Editorial section heading (`data-frame-part="section-title"`). */
export function SectionTitle({
  as: Tag = "h2",
  className,
  ...props
}: SectionTitleProps) {
  return (
    <Tag
      data-frame-part="section-title"
      className={cn(
        "font-heading text-2xl font-semibold tracking-tight sm:text-3xl",
        className
      )}
      {...props}
    />
  )
}

export type SectionDescriptionProps = ComponentProps<"p">

/** Constrained-measure editorial lead copy (`data-frame-part="section-description"`). */
export function SectionDescription({
  className,
  ...props
}: SectionDescriptionProps) {
  return (
    <p
      data-frame-part="section-description"
      className={cn(
        "max-w-2xl text-sm leading-relaxed sm:text-base",
        className
      )}
      {...props}
    />
  )
}

export type SectionActionProps = ComponentProps<"div">

/** Inline-end header action cluster (`data-frame-part="section-action"`). */
export function SectionAction({ className, ...props }: SectionActionProps) {
  return (
    <div
      data-frame-part="section-action"
      className={cn("flex flex-wrap items-center gap-2", className)}
      {...props}
    />
  )
}

export type SectionContentFrame = "open" | "ruled" | "flush" | "surface"

export interface SectionContentProps extends ComponentProps<"div"> {
  /**
   * Optional content framing (`open` canvas default, `ruled` top border
   * divider, `flush` edge-to-edge against section rails for zero-double-border
   * grids, or `surface` contained inset stage).
   */
  frame?: SectionContentFrame
}

/** Main editorial section body (`data-frame-part="section-content"`). */
export function SectionContent({
  frame = "open",
  className,
  ...props
}: SectionContentProps) {
  return (
    <div
      data-frame-part="section-content"
      data-content-frame={frame}
      className={cn("flex flex-col gap-6", className)}
      {...props}
    />
  )
}

export type SectionFooterFrame = "open" | "ruled"

export interface SectionFooterProps extends ComponentProps<"footer"> {
  /** Whether the footer sits flush (`open`) or beneath a horizontal border (`ruled`). */
  frame?: SectionFooterFrame
}

/** Editorial section footer (`data-frame-part="section-footer"`). */
export function SectionFooter({
  frame = "open",
  className,
  ...props
}: SectionFooterProps) {
  return (
    <footer
      data-frame-part="section-footer"
      data-footer-frame={frame}
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 text-sm",
        className
      )}
      {...props}
    />
  )
}

export type SectionBreakVariant = "gap" | "rails" | "hatched"
export type SectionBreakSize = "sm" | "default" | "lg"

export interface SectionBreakProps extends Omit<
  ComponentProps<"div">,
  "children"
> {
  /**
   * Inter-section transition geometry:
   * - `"gap"` (default): open canvas break closing upper and reopening lower rails/rules.
   * - `"rails"`: continuous vertical guide rails aligned to `--section-break-width` / `--frame-rail-width`.
   * - `"hatched"`: integer-tile diagonal hatch band aligned to the active rail (or full-width standalone).
   */
  variant?: SectionBreakVariant
  /** Vertical cadence (`sm` = 1.5rem, `default` = 3rem, `lg` = 5rem; overridable via `--section-break-size` or `h-*`). */
  size?: SectionBreakSize
  /**
   * Purely visual cadence by default (`aria-hidden="true"`). Pass `false` to expose
   * a horizontal `role="separator"` to assistive technology.
   */
  decorative?: boolean
}

/**
 * Strictly void inter-section structural break (`data-frame-part="section-break"`,
 * ADR 0004 Namespace 4). Closes preceding rail/rule/crosshair continuity and
 * reopens the next `<Section>` cleanly with optional rails or diagonal hatch.
 */
export function SectionBreak({
  variant = "gap",
  size = "default",
  decorative = true,
  className,
  ...props
}: SectionBreakProps) {
  return (
    <div
      data-frame-part="section-break"
      data-section-break={variant}
      data-section-break-size={size === "default" ? undefined : size}
      aria-hidden={decorative ? "true" : undefined}
      role={decorative ? undefined : "separator"}
      aria-orientation={decorative ? undefined : "horizontal"}
      className={cn(
        "group/section-break relative block w-full shrink-0",
        className
      )}
      {...props}
    />
  )
}
