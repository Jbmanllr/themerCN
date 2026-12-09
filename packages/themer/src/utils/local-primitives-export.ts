// Verbatim consumer Local Primitive source files bundled into `registry-item.json`
// (`npx shadcn@latest add ./<slug>.json`). Mirrors `apps/web/components/primitives/`
// with standard shadcn `@/` import paths, zero `themercn` runtime dependency,
// zero `data-themer*`, and zero `!important`.

export interface LocalPrimitiveTemplate {
  readonly path: string
  readonly target: string
  readonly type: "registry:lib" | "registry:component"
  readonly content: string
}

const FRAME_PROPS_TS = `/**
 * Pure SSR/RSC-safe Container Framing tuple helper (Local Primitive).
 *
 * Emits complete canonical three-token \`data-ui-framing="e-<env> h-<head> f-<foot>"\`
 * attributes across the 50 legal \`(Envelope × Compatible Caps)\` compositions and
 * 8 named one-click recipes without importing \`themercn\` at runtime.
 */

export const FRAME_ENVELOPES = [
  "unified",
  "nested",
  "split",
  "immersive",
  "open",
] as const

export type FrameEnvelope = (typeof FRAME_ENVELOPES)[number]

export const FRAME_CAPS = [
  "integrated",
  "nested",
  "segmented",
  "outboard",
  "detached",
  "sleeve",
  "immersive",
] as const

export type FrameCap = (typeof FRAME_CAPS)[number]

export type ContainerFramingRecipe =
  | "unified"
  | "nested"
  | "segmented"
  | "outboard"
  | "detached"
  | "open"
  | "sleeve"
  | "immersive"

export const ENVELOPE_COMPATIBLE_CAPS = {
  unified: ["integrated"],
  nested: ["integrated", "nested"],
  split: ["integrated", "segmented", "outboard", "detached", "sleeve"],
  immersive: ["integrated", "immersive"],
  open: ["integrated", "outboard", "segmented", "detached"],
} as const satisfies Record<FrameEnvelope, readonly FrameCap[]>

export const ENVELOPE_DEFAULT_CAP: Readonly<Record<FrameEnvelope, FrameCap>> = {
  unified: "integrated",
  nested: "nested",
  split: "segmented",
  immersive: "immersive",
  open: "integrated",
}

export interface FrameComposition {
  readonly envelope: FrameEnvelope
  readonly header: FrameCap
  readonly footer: FrameCap
}

export const FRAMING_PRESET_RECIPES: Readonly<
  Record<ContainerFramingRecipe, FrameComposition>
> = {
  unified: { envelope: "unified", header: "integrated", footer: "integrated" },
  nested: { envelope: "nested", header: "nested", footer: "nested" },
  segmented: { envelope: "split", header: "segmented", footer: "segmented" },
  outboard: { envelope: "split", header: "outboard", footer: "outboard" },
  detached: { envelope: "split", header: "integrated", footer: "detached" },
  open: { envelope: "open", header: "integrated", footer: "integrated" },
  sleeve: { envelope: "split", header: "integrated", footer: "sleeve" },
  immersive: {
    envelope: "immersive",
    header: "immersive",
    footer: "immersive",
  },
}

/** Compile-time discriminated union restricting \`header\`/\`footer\` to caps compatible with \`envelope\`. */
export type FramePropsComposition = {
  [E in FrameEnvelope]: {
    readonly envelope: E
    readonly header?: (typeof ENVELOPE_COMPATIBLE_CAPS)[E][number]
    readonly footer?: (typeof ENVELOPE_COMPATIBLE_CAPS)[E][number]
  }
}[FrameEnvelope]

/** Base-recipe or base-composition override coerced against the 50 legal compositions. */
export interface FramePropsFromBase {
  readonly base: ContainerFramingRecipe | FrameComposition
  readonly envelope?: FrameEnvelope
  readonly header?: FrameCap
  readonly footer?: FrameCap
}

export type FramePropsInput =
  ContainerFramingRecipe | FramePropsComposition | FramePropsFromBase

export type FrameTupleAttributes = Readonly<{
  "data-ui-framing": string
}>

function resolveEnvelope(raw: string | undefined): FrameEnvelope {
  for (const candidate of FRAME_ENVELOPES) {
    if (candidate === raw) return candidate
  }
  return "unified"
}

function resolveCapForEnvelope(
  envelope: FrameEnvelope,
  raw: string | undefined
): FrameCap {
  const allowed: readonly FrameCap[] = ENVELOPE_COMPATIBLE_CAPS[envelope]
  for (const candidate of allowed) {
    if (candidate === raw) return candidate
  }
  return ENVELOPE_DEFAULT_CAP[envelope]
}

/** Pure coercion into one of the 50 legal \`(Envelope × Compatible Caps)\` compositions. */
export function coerceFrameComposition(input: {
  readonly envelope?: string
  readonly header?: string
  readonly footer?: string
}): FrameComposition {
  const envelope = resolveEnvelope(input.envelope)
  return {
    envelope,
    header: resolveCapForEnvelope(envelope, input.header),
    footer: resolveCapForEnvelope(envelope, input.footer),
  }
}

/** Serializes a validated composition into its complete canonical three-token wire tuple. */
export function formatFrameTuple(comp: FrameComposition): string {
  return \`e-\${comp.envelope} h-\${comp.header} f-\${comp.footer}\`
}

function lookupFramingRecipe(name: string): Partial<FrameComposition> {
  return Object.hasOwn(FRAMING_PRESET_RECIPES, name)
    ? FRAMING_PRESET_RECIPES[name as ContainerFramingRecipe]
    : {}
}

/**
 * Returns spreadable \`data-ui-framing\` attributes for a named recipe,
 * structured \`Envelope × Caps\` input, or \`{ base, ... }\` override.
 */
export function frameProps(input: FramePropsInput): FrameTupleAttributes {
  let raw: {
    readonly envelope?: string
    readonly header?: string
    readonly footer?: string
  }

  if (typeof input === "string") {
    raw = lookupFramingRecipe(input)
  } else if ("base" in input) {
    const baseComp =
      typeof input.base === "string"
        ? lookupFramingRecipe(input.base)
        : input.base
    raw = {
      envelope: input.envelope ?? baseComp.envelope,
      header: input.header ?? baseComp.header,
      footer: input.footer ?? baseComp.footer,
    }
  } else {
    const hasExplicitCap =
      input.header !== undefined || input.footer !== undefined
    const omittedDefault: FrameCap = hasExplicitCap
      ? "integrated"
      : ENVELOPE_DEFAULT_CAP[input.envelope]
    raw = {
      envelope: input.envelope,
      header: input.header ?? omittedDefault,
      footer: input.footer ?? omittedDefault,
    }
  }

  return {
    "data-ui-framing": formatFrameTuple(coerceFrameComposition(raw)),
  }
}
`

const SECTION_TSX = `import type { ComponentProps, HTMLAttributes } from "react"

import { cn } from "@/lib/utils"

export type PageSectionStyle =
  "open" | "rails" | "crosshairs" | "ruled" | "boxed"

export type SectionRailElement = "div" | "main"
export type SectionRailWidth = "default" | "wide" | "full"

export interface SectionRailProps extends HTMLAttributes<HTMLElement> {
  /** Semantic wrapper tag (defaults to \`"div"\`). */
  as?: SectionRailElement
  /**
   * Optional local Macro Page Sections override (\`data-ui-page\`). When omitted,
   * the rail inherits \`html[data-ui-page]\` (\`"open"\` by default).
   */
  pageStyle?: PageSectionStyle
  /** Maximum rail measure (\`default\` = 75rem, \`wide\` = 90rem, \`full\` = 100%). */
  width?: SectionRailWidth
}

/**
 * Macro editorial/app page-band rail (\`data-frame="rail"\`, ADR 0004 Namespace 4).
 * Coordinates continuous guide rails, crosshairs, horizontal rules, or boxed
 * bands across sibling \`<Section>\` children via \`data-ui-page\` without turning
 * sections into Meso \`<Card>\` boxes.
 */
export function SectionRail({
  as: Tag = "div",
  pageStyle,
  width = "default",
  className,
  ...props
}: SectionRailProps) {
  return (
    <Tag
      data-frame="rail"
      data-rail-width={width}
      data-ui-page={pageStyle}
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
  /** Semantic landmark tag (defaults to \`"section"\`). */
  as?: SectionElement
  /** Editorial band tone (\`default\`, \`muted\`, \`inverted\`, or \`accent\`). */
  tone?: SectionTone
  /** Whether the band stays rail-aligned (\`contained\`) or breaks edge-to-edge (\`bleed\`). */
  layout?: SectionLayout
  /** Vertical padding & header-to-content spacing cadence (\`sm\`, \`default\`, \`lg\`). */
  rhythm?: SectionRhythm
  /** Opt-in architectural \`+\` corner crosshairs on this section's container. */
  marks?: boolean
}

/**
 * Macro editorial/app page band (\`data-frame="section"\`, ADR 0004 Namespace 4).
 * Stays open on the canvas by default and responds strictly to Macro Page
 * Sections (\`data-ui-page\`) and Density — never Meso Container Framing.
 */
export function Section({
  as: Tag = "section",
  tone = "default",
  layout = "contained",
  rhythm = "default",
  marks = false,
  className,
  ...props
}: SectionProps) {
  return (
    <Tag
      data-frame="section"
      data-section-tone={tone}
      data-section-layout={layout}
      data-section-rhythm={rhythm}
      data-section-marks={marks ? "true" : undefined}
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
   * Enables \`@container/section\` on the rail-aligned measure (default \`true\`).
   * Pass \`false\` when descendants rely on viewport-fixed positioning.
   */
  container?: boolean
}

/**
 * Rail-aligned inner measure (\`data-frame-part="section-container"\`) providing
 * \`@container/section\`, responsive editorial gutters, and optional corner marks.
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
  /** Header text alignment (\`start\` or \`center\`). */
  align?: SectionHeaderAlign
}

/** Editorial section header (\`data-frame-part="section-header"\`) with \`@container/section-header\` action placement. */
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

/** Uppercase technical eyebrow label (\`data-frame-part="section-eyebrow"\`). */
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
  /** Semantic heading level (defaults to \`"h2"\`). */
  as?: SectionTitleHeading
}

/** Editorial section heading (\`data-frame-part="section-title"\`). */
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

/** Constrained-measure editorial lead copy (\`data-frame-part="section-description"\`). */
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

/** Inline-end header action cluster (\`data-frame-part="section-action"\`). */
export function SectionAction({ className, ...props }: SectionActionProps) {
  return (
    <div
      data-frame-part="section-action"
      className={cn("flex flex-wrap items-center gap-2", className)}
      {...props}
    />
  )
}

export type SectionContentFrame = "open" | "ruled" | "surface"

export interface SectionContentProps extends ComponentProps<"div"> {
  /**
   * Optional content framing (\`open\` canvas default, \`ruled\` top hairline
   * divider, or \`surface\` contained inset stage).
   */
  frame?: SectionContentFrame
}

/** Main editorial section body (\`data-frame-part="section-content"\`). */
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
  /** Whether the footer sits flush (\`open\`) or beneath a hairline rule (\`ruled\`). */
  frame?: SectionFooterFrame
}

/** Editorial section footer (\`data-frame-part="section-footer"\`). */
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
`

const PANEL_TSX = `import type { ComponentProps, HTMLAttributes } from "react"

import { cn } from "@/lib/utils"

import { frameProps, type FramePropsInput } from "@/lib/frame-props"

export type PanelElement = "div" | "section" | "article" | "aside"

export interface PanelProps extends HTMLAttributes<HTMLElement> {
  /** Semantic root tag (defaults to \`"div"\`). */
  as?: PanelElement
  /** Standard (\`default\`) or compact (\`sm\`) internal spacing rhythm. */
  size?: "default" | "sm"
  /** Optional local Container Framing tuple resolved via \`frameProps\`. */
  framing?: FramePropsInput
  /**
   * Enables \`@container/panel\` paired with \`w-full\` (default \`true\`).
   * Pass \`false\` for intrinsic-width tracks or unportalled fixed descendants.
   */
  container?: boolean
}

/**
 * Opt-in Meso framed container Local Primitive (\`data-frame="panel"\`, ADR 0004
 * Namespace 4) for app panes, data tables, forms, and tool surfaces.
 * Participates in Meso Container Framing (\`data-ui-framing\`) and curated
 * Tier 3 \`--panel-*\` overrides with self-only local scoping so descendant
 * \`<Card>\` instances keep inheriting global framing.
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

/** Header slot (\`data-frame-part="header"\`) with \`@container/panel-header\` action/description grid tracks. */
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

/** Title slot (\`data-frame-part="title"\`). */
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

/** Description slot (\`data-frame-part="description"\`). */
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

/** Header action slot (\`data-frame-part="action"\`), aligned to the inline-end grid column. */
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

/** Main content body slot (\`data-frame-part="body"\`). */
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

/** Footer slot (\`data-frame-part="footer"\`). */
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
 * Shared plane wrapper (\`data-frame-part="surface"\`) for contiguous \`integrated\`
 * header/body/footer slots under \`nested\`, \`detached\`, \`sleeve\`, and asymmetric
 * framings. Always \`display: flex; flex-direction: column\` (never \`display: contents\`,
 * never \`container-type: inline-size\`) and visually transparent under \`unified\`,
 * \`open\`, and \`immersive\`.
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
`

const CARD_SURFACE_TSX = `import type { ComponentProps } from "react"

import { cn } from "@/lib/utils"

export type CardSurfaceProps = ComponentProps<"div">

/**
 * Opt-in Local Primitive wrapping contiguous \`integrated\` slots inside \`<Card>\`
 * for \`nested\`, \`detached\`, \`sleeve\`, and asymmetric Container Framings (zero
 * \`clip-path\` hacks). Always \`display: flex; flex-direction: column\` (never
 * \`display: contents\`, never \`container-type: inline-size\`) and visually
 * transparent under \`unified\`, \`open\`, and \`immersive\`.
 */
export function CardSurface({ className, ...props }: CardSurfaceProps) {
  return (
    <div
      data-slot="card-surface"
      className={cn(
        "group/card-surface flex flex-col gap-(--card-spacing) has-[>img:first-child]:pt-0",
        className
      )}
      {...props}
    />
  )
}
`

const APP_SIDEBAR_TSX = `"use client"

import { useSyncExternalStore, type ComponentProps } from "react"

import { Sidebar, useSidebar } from "@/components/ui/sidebar"
import { cn } from "@/lib/utils"

export type AppShellMode = "auto" | "docked" | "floating" | "inset"
export type SidebarVariant = "sidebar" | "floating" | "inset"

export interface AppSidebarProps extends ComponentProps<typeof Sidebar> {
  /**
   * Optional controlled Macro App Shell mode. When omitted, observes
   * \`html[data-ui-shell]\` via one module-level ref-counted \`MutationObserver\`
   * with SSR snapshot \`"auto"\`.
   */
  shell?: AppShellMode
}

const PUSH_INSET_CLASS =
  "data-[side=left]:left-[var(--themer-inset-left,0px)] data-[side=left]:group-data-[collapsible=offcanvas]:left-[calc(var(--sidebar-width)*-1)] data-[side=right]:right-[var(--themer-inset-right,0px)] data-[side=right]:group-data-[collapsible=offcanvas]:right-[calc(var(--sidebar-width)*-1)]"

const listeners = new Set<() => void>()
let observer: MutationObserver | null = null
let cachedShell: AppShellMode = "auto"

function readHtmlShellAttribute(): AppShellMode {
  if (typeof document === "undefined") return "auto"
  const raw = document.documentElement.getAttribute("data-ui-shell")
  if (raw === "docked" || raw === "floating" || raw === "inset") {
    return raw
  }
  return "auto"
}

function handleShellMutation() {
  const next = readHtmlShellAttribute()
  if (next === cachedShell) return
  cachedShell = next
  for (const listener of listeners) {
    listener()
  }
}

/**
 * Module-level ref-counted subscription to \`html[data-ui-shell]\`.
 * Shares one Host-side \`MutationObserver\` across all mounted consumers and
 * disconnects when the last listener unsubscribes.
 */
export function subscribeAppShell(listener: () => void): () => void {
  listeners.add(listener)
  if (
    typeof document !== "undefined" &&
    observer === null &&
    typeof MutationObserver !== "undefined"
  ) {
    cachedShell = readHtmlShellAttribute()
    observer = new MutationObserver(handleShellMutation)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-ui-shell"],
    })
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0 && observer !== null) {
      observer.disconnect()
      observer = null
    }
  }
}

/** Current client snapshot of \`html[data-ui-shell]\` (\`"auto"\` when absent or SSR). */
export function getAppShellSnapshot(): AppShellMode {
  return readHtmlShellAttribute()
}

function getServerShellSnapshot(): AppShellMode {
  return "auto"
}

function noopSubscribe(): () => void {
  return () => {}
}

/**
 * Subscribes to the active Macro App Shell mode (\`html[data-ui-shell]\`) unless
 * a controlled \`shell\` value is passed.
 */
export function useAppShell(controlled?: AppShellMode): AppShellMode {
  const observed = useSyncExternalStore(
    controlled === undefined ? subscribeAppShell : noopSubscribe,
    controlled === undefined ? getAppShellSnapshot : getServerShellSnapshot,
    getServerShellSnapshot
  )
  return controlled ?? observed
}

/** Resolves a Macro App Shell mode against the Host sidebar's native \`variant\` prop. */
export function resolveAppSidebarVariant(
  shell: AppShellMode,
  hostVariant: SidebarVariant = "sidebar"
): SidebarVariant {
  switch (shell) {
    case "auto":
      return hostVariant
    case "docked":
      return "sidebar"
    case "floating":
      return "floating"
    case "inset":
      return "inset"
    default: {
      const _exhaustive: never = shell
      return _exhaustive
    }
  }
}

/**
 * Removes framing/depth \`data-*\` attributes before forwarding props into
 * vendored \`<Sidebar>\`'s mobile \`<Sheet>\` branch so Base UI's \`<Sheet>\` root
 * never receives unknown framing attributes.
 */
export function stripMobileFramingProps<T extends object>(props: T): T {
  const copy = { ...props }
  for (const key of Object.keys(copy)) {
    if (
      key.startsWith("data-ui-") ||
      key.startsWith("data-frame") ||
      key === "data-depth"
    ) {
      Reflect.deleteProperty(copy, key)
    }
  }
  return copy
}

/**
 * Opt-in consuming adapter around untouched vendored \`<Sidebar>\` that follows
 * live Macro **App Shell** switching (\`auto | docked | floating | inset\`)
 * across desktop, static \`collapsible="none"\`, \`side="right"\`, and mobile
 * \`<Sheet>\` render paths with zero runtime dependency on \`themercn\`.
 */
export function AppSidebar({
  shell,
  variant = "sidebar",
  collapsible = "offcanvas",
  side = "left",
  className,
  children,
  ...props
}: AppSidebarProps) {
  const activeShell = useAppShell(shell)
  const effectiveVariant = resolveAppSidebarVariant(activeShell, variant)
  const { isMobile } = useSidebar()

  if (collapsible === "none") {
    const inlineMode =
      effectiveVariant === "sidebar" ? "docked" : effectiveVariant

    return (
      <div
        data-app-sidebar-inline={inlineMode}
        className={cn(
          "flex flex-col",
          effectiveVariant === "floating" && "p-2",
          effectiveVariant === "inset" && "bg-sidebar p-2",
          effectiveVariant === "sidebar" && [
            "border-sidebar-border",
            side === "right" ? "border-l" : "border-r",
          ],
          className
        )}
      >
        <div
          className={cn(
            "flex min-h-0 flex-1 flex-col",
            effectiveVariant === "floating" &&
              "overflow-hidden rounded-2xl shadow-sm ring-1 ring-sidebar-border",
            effectiveVariant === "inset" &&
              "overflow-hidden rounded-2xl border border-sidebar-border"
          )}
        >
          <Sidebar
            collapsible="none"
            side={side}
            data-variant={effectiveVariant}
            className="h-full w-full"
            {...props}
          >
            {children}
          </Sidebar>
        </div>
      </div>
    )
  }

  if (isMobile) {
    const safeMobileProps = stripMobileFramingProps(props)
    return (
      <Sidebar
        variant={effectiveVariant}
        collapsible={collapsible}
        side={side}
        className={className}
        {...safeMobileProps}
      >
        {children}
      </Sidebar>
    )
  }

  return (
    <Sidebar
      variant={effectiveVariant}
      collapsible={collapsible}
      side={side}
      className={cn(PUSH_INSET_CLASS, className)}
      {...props}
    >
      {children}
    </Sidebar>
  )
}
`

const ITEM_BODY_TSX = `import type { ComponentProps } from "react"

import { cn } from "@/lib/utils"

export type ItemBodyProps = ComponentProps<"div">

/**
 * Opt-in Local Primitive (\`data-frame-part="item-body"\`, ADR 0004 Namespace 4)
 * wrapping \`<ItemMedia>\`, \`<ItemContent>\`, and \`<ItemActions>\` inside a locally
 * framed stock \`<Item>\`. Preserves horizontal \`flex-wrap\` alignment, adjacent
 * \`<ItemContent>\` sibling rules, and \`group/item\` descendant selectors while
 * allowing the outer framed \`<Item>\` to run vertical \`Envelope × Caps\` framing
 * across \`<ItemHeader>\`, \`<ItemBody>\`, and \`<ItemFooter>\`. Never declares
 * \`container-type: inline-size\`.
 */
export function ItemBody({ className, ...props }: ItemBodyProps) {
  return (
    <div
      data-frame-part="item-body"
      className={cn(
        "flex w-full flex-wrap items-center gap-3.5 group-data-[size=xs]/item:gap-2.5",
        className
      )}
      {...props}
    />
  )
}
`

const BENTO_GRID_TSX = `import type { ComponentProps } from "react"

import { cn } from "@/lib/utils"

export type BentoGridVariant = "gapped" | "seamless"

export interface BentoGridProps extends ComponentProps<"div"> {
  /** Shared 1-hairline (\`seamless\`) or spaced (\`gapped\`) layout. */
  variant?: BentoGridVariant
  /** Render out-of-flow Swiss \`+\` registration marks at the four outer corners (\`seamless\` only). */
  marks?: boolean
}

const MARK_POSITIONS = ["tl", "tr", "bl", "br"] as const

/**
 * Opt-in Local Primitive for shared-hairline grids (\`data-grid\`) and optional
 * corner registration marks (\`data-grid-marks\`). Never applied to \`<html>\`.
 */
export function BentoGrid({
  variant = "gapped",
  marks = false,
  className,
  children,
  ...props
}: BentoGridProps) {
  const showMarks = variant === "seamless" && marks
  return (
    <div
      data-grid={variant}
      data-grid-marks={showMarks ? "true" : undefined}
      className={cn("grid", className)}
      {...props}
    >
      {children}
      {showMarks &&
        MARK_POSITIONS.map((pos) => (
          <span
            key={pos}
            aria-hidden="true"
            data-grid-mark={pos}
            className="pointer-events-none absolute z-10 size-2.5"
          />
        ))}
    </div>
  )
}
`

const WELL_TSX = `import type { ComponentProps } from "react"

import { cn } from "@/lib/utils"

export interface WellProps extends ComponentProps<"div"> {
  /** Compact (\`sm\`) or standard (\`default\`) cavity padding. */
  size?: "sm" | "default"
}

/**
 * Opt-in Local Primitive for local sunken cavities (\`data-depth="sunken"\`),
 * rebinding \`--ui-surface-current\` to \`--surface-well\` via the CSS Bridge.
 * Never applied to \`<html>\` or floating overlay portals.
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
`

export const LOCAL_PRIMITIVE_FILES: readonly LocalPrimitiveTemplate[] = [
  {
    path: "lib/frame-props.ts",
    target: "@lib/frame-props.ts",
    type: "registry:lib",
    content: FRAME_PROPS_TS,
  },
  {
    path: "components/themer/section.tsx",
    target: "@components/themer/section.tsx",
    type: "registry:component",
    content: SECTION_TSX,
  },
  {
    path: "components/themer/panel.tsx",
    target: "@components/themer/panel.tsx",
    type: "registry:component",
    content: PANEL_TSX,
  },
  {
    path: "components/themer/card-surface.tsx",
    target: "@components/themer/card-surface.tsx",
    type: "registry:component",
    content: CARD_SURFACE_TSX,
  },
  {
    path: "components/themer/app-sidebar.tsx",
    target: "@components/themer/app-sidebar.tsx",
    type: "registry:component",
    content: APP_SIDEBAR_TSX,
  },
  {
    path: "components/themer/item-body.tsx",
    target: "@components/themer/item-body.tsx",
    type: "registry:component",
    content: ITEM_BODY_TSX,
  },
  {
    path: "components/themer/bento-grid.tsx",
    target: "@components/themer/bento-grid.tsx",
    type: "registry:component",
    content: BENTO_GRID_TSX,
  },
  {
    path: "components/themer/well.tsx",
    target: "@components/themer/well.tsx",
    type: "registry:component",
    content: WELL_TSX,
  },
]
