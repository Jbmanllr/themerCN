import type { ComponentProps, HTMLAttributes } from "react"

import { cn } from "@workspace/ui/lib/utils"

export type MarkFinish =
  "none" | "extend" | "crosshair" | "brackets" | "crop" | "dots"

export type ContainerElement = "div" | "main"
export type ContainerWidth = "default" | "wide" | "full"

export interface ContainerProps extends HTMLAttributes<HTMLElement> {
  /** Semantic wrapper tag (defaults to `"div"`). */
  as?: ContainerElement
  /** Maximum content width (`default` = 75rem, `wide` = 90rem, `full` = 100%). */
  width?: ContainerWidth
}

/**
 * Simple horizontal width & gutter container (`data-container`, ADR 0004
 * Namespace 4). Draws zero borders or rails of its own — compose `<Grid>`
 * inside whenever you want architectural rules, edges, or corner marks.
 */
export function Container({
  as: Tag = "div",
  width = "default",
  className,
  ...props
}: ContainerProps) {
  return (
    <Tag
      data-container=""
      data-container-width={width}
      className={cn("group/container w-full", className)}
      {...props}
    />
  )
}

export type SectionElement =
  "section" | "div" | "article" | "aside" | "header" | "footer"

export type SectionTone = "default" | "muted" | "accent" | "inverted"
export type SectionSpace = "none" | "sm" | "default" | "lg"
export type SectionRuled = "none" | "top" | "bottom" | "both"

export interface SectionProps extends HTMLAttributes<HTMLElement> {
  /** Semantic landmark tag (defaults to `"section"`). */
  as?: SectionElement
  /** Surface tone (`default`, `muted`, `accent`, or `inverted`). */
  tone?: SectionTone
  /** Vertical padding cadence (`none`, `sm`, `default`, `lg`). */
  space?: SectionSpace
  /** Full-width horizontal band rules (`none`, `top`, `bottom`, or `both`). Adjacent `bottom` + `top` collapse to a single 1px seam. */
  ruled?: SectionRuled
}

/**
 * Simple vertical page band (`data-section`, ADR 0004 Namespace 4). Owns
 * background tone, vertical rhythm, and optional full-width horizontal band rules.
 */
export function Section({
  as: Tag = "section",
  tone = "default",
  space = "default",
  ruled = "none",
  className,
  ...props
}: SectionProps) {
  return (
    <Tag
      data-section=""
      data-section-tone={tone}
      data-section-space={space}
      data-section-ruled={
        ruled === "both" ? "top bottom" : ruled !== "none" ? ruled : undefined
      }
      className={cn("group/section relative w-full", className)}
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
