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

export type MarkFinish =
  "none" | "extend" | "crosshair" | "brackets" | "crop" | "dots"

export type ContainerElement = "div" | "main"
export type ContainerWidth = "default" | "wide" | "full"

export interface ContainerProps extends HTMLAttributes<HTMLElement> {
  /** Semantic wrapper tag (defaults to \`"div"\`). */
  as?: ContainerElement
  /** Maximum content width (\`default\` = 75rem, \`wide\` = 90rem, \`full\` = 100%). */
  width?: ContainerWidth
}

/**
 * Simple horizontal width & gutter container (\`data-container\`, ADR 0004
 * Namespace 4). Draws zero borders or rails of its own — compose \`<Grid>\`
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
  /** Semantic landmark tag (defaults to \`"section"\`). */
  as?: SectionElement
  /** Surface tone (\`default\`, \`muted\`, \`accent\`, or \`inverted\`). */
  tone?: SectionTone
  /** Vertical padding cadence (\`none\`, \`sm\`, \`default\`, \`lg\`). */
  space?: SectionSpace
  /** Full-width horizontal band rules (\`none\`, \`top\`, \`bottom\`, or \`both\`). Adjacent \`bottom\` + \`top\` collapse to a single 1px seam. */
  ruled?: SectionRuled
}

/**
 * Simple vertical page band (\`data-section\`, ADR 0004 Namespace 4). Owns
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
  /** Header text alignment (\`start\` or \`center\`). */
  align?: SectionHeaderAlign
}

/** Editorial section header (\`data-section-part="header"\`) with inline-size container layout. */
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

/** Uppercase technical eyebrow label (\`data-section-part="eyebrow"\`). */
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
  /** Semantic heading level (defaults to \`"h2"\`). */
  as?: SectionTitleHeading
}

/** Editorial section heading (\`data-section-part="title"\`). */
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

/** Constrained-measure editorial lead copy (\`data-section-part="description"\`). */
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

/** Inline-end header action cluster (\`data-section-part="action"\`). */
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

/** Editorial section footer (\`data-section-part="footer"\`). */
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
        "group/panel-header @container/panel-header grid auto-rows-min items-start gap-1.5 rounded-t-4xl has-data-[frame-part=action]:grid-cols-[1fr_auto] has-data-[frame-part=description]:grid-rows-[auto_auto] [.border-b]:pb-(--panel-spacing)",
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
      className={cn(
        "col-start-1 font-heading text-base font-medium",
        className
      )}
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
      className={cn("col-start-1 text-sm text-muted-foreground", className)}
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
  return <div data-frame-part="body" className={cn(className)} {...props} />
}

export type PanelFooterProps = ComponentProps<"div">

/** Footer slot (\`data-frame-part="footer"\`). */
export function PanelFooter({ className, ...props }: PanelFooterProps) {
  return (
    <div
      data-frame-part="footer"
      className={cn(
        "flex items-center rounded-b-4xl [.border-t]:pt-(--panel-spacing)",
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

const GRID_TSX = `import type { ComponentProps, CSSProperties, ReactNode } from "react"

import { cn } from "@/lib/utils"

import type { MarkFinish } from "./section"

export type GridRules = "none" | "rows" | "cols" | "rows cols"
export type GridEdges = "none" | "inline" | "all" | "rounded"
export type GridMarks = MarkFinish

type GridFrameMode = "all" | "inner" | "inline" | "rounded"

export interface GridProps extends ComponentProps<"div"> {
  /** Fixed column track count; sets \`--_cols\` fallback so responsive Tailwind \`[--cols:N]\` classes can override per breakpoint. */
  columns?: number
  /** Minimum track width for responsive \`auto-fit\` grids; sets \`data-min=""\` and \`--cell-min\`. */
  min?: string
  /** Interior cell partition rules (\`"none"\`, \`"rows"\`, \`"cols"\`, or \`"rows cols"\`). */
  rules?: GridRules
  /** Outer perimeter framing (\`"none"\`, \`"inline"\`, \`"all"\`, or \`"rounded"\`). \`"inline"\` draws left/right vertical rails only (pair with \`<Section ruled>\` for full-width seams); adjacent \`"all"\` and \`"inline"\` grids stack with 1px seams. */
  edges?: GridEdges
  /**
   * Optional corner/intersection mark finish (\`"none"\`, \`"extend"\`,
   * \`"crosshair"\`, \`"brackets"\`, \`"crop"\`, or \`"dots"\`).
   */
  marks?: GridMarks
  /**
   * Optional client overlay slot (e.g. \`<GridVertices />\`) mounted inside
   * \`[data-grid-frame]\` beside \`[data-grid]\` / \`[data-grid-clip]\`.
   */
  markOverlay?: ReactNode
  /**
   * Optional classes applied to the outer \`[data-grid-frame]\` wrapper when
   * clipping, corner marks, or \`markOverlay\` are active.
   */
  frameClassName?: string
}

/**
 * Pure Server Component local 2D grid primitive (\`data-grid\`, ADR 0004
 * Namespace 4) supporting orthogonal interior \`rules\`, outer \`edges\`,
 * Geist-style vertical stacking, pure-CSS 4-corner \`marks\`, and an opt-in
 * \`markOverlay\` slot with zero client JavaScript by default.
 */
export function Grid({
  columns,
  min,
  rules = "none",
  edges = "none",
  marks = "none",
  markOverlay,
  frameClassName,
  className,
  style,
  children,
  ...props
}: GridProps) {
  const activeMarks = marks !== "none" ? marks : undefined
  const activeRules = rules !== "none" ? rules : undefined
  const activeEdges = edges !== "none" ? edges : undefined
  const isPartitioned = activeRules !== undefined || activeEdges !== undefined
  const needsClip = isPartitioned && edges !== "all"
  const needsFrame =
    needsClip || activeMarks !== undefined || markOverlay !== undefined
  const frameMode: GridFrameMode =
    edges === "none" ? (isPartitioned ? "inner" : "all") : edges

  const customCols =
    style !== undefined && "--cols" in style
      ? (style as Record<string, string | number | undefined>)["--cols"]
      : undefined
  const customCellMin =
    style !== undefined && "--cell-min" in style
      ? (style as Record<string, string | number | undefined>)["--cell-min"]
      : undefined
  const resolvedCols = customCols !== undefined ? customCols : undefined
  const fallbackCols = customCols === undefined ? columns : undefined
  const resolvedCellMin = customCellMin ?? min
  const hasGridVars =
    resolvedCols !== undefined ||
    fallbackCols !== undefined ||
    resolvedCellMin !== undefined

  // Because \`[data-grid]\` resets \`--cols\` and \`--cell-min\` to \`initial\` to block outer-to-inner nesting leaks,
  // consumer \`style["--cols"]\` / \`style["--cell-min"]\` always land directly on \`[data-grid]\`.
  const gridVarStyle = hasGridVars
    ? ({
        "--cols": resolvedCols,
        "--_cols": fallbackCols,
        "--cell-min": resolvedCellMin,
      } as CSSProperties)
    : undefined
  const mergedGridStyle =
    fallbackCols !== undefined || min !== undefined
      ? ({
          "--_cols": fallbackCols,
          "--cell-min": min,
          ...style,
        } as CSSProperties)
      : style

  const grid = (
    <div
      key="grid"
      data-grid=""
      data-min={min !== undefined ? "" : undefined}
      data-rules={activeRules}
      data-edges={activeEdges}
      className={cn("grid", className)}
      style={needsFrame ? gridVarStyle : mergedGridStyle}
      {...props}
    >
      {children}
    </div>
  )

  if (!needsFrame) {
    return grid
  }

  return (
    <div
      data-grid-frame={frameMode}
      data-marks={activeMarks}
      className={frameClassName}
      style={style}
    >
      {needsClip ? (
        <div key="clip" data-grid-clip="">
          {grid}
        </div>
      ) : (
        grid
      )}
      {markOverlay}
    </div>
  )
}

export type CellPattern = "hatched" | "dotted"

export interface CellProps extends ComponentProps<"div"> {
  /** Column span (\`--span\`), clamped safely to \`--cols\`/\`--_cols\` inside fixed-column \`[data-grid]\`. */
  span?: number
  /** Row span (\`--row-span\`). */
  rowSpan?: number
  /** Apply default cell padding (\`--cell-pad\`); defaults to \`true\`. */
  padded?: boolean
  /** Optional 0-JS CSS background texture (\`"hatched"\` or \`"dotted"\`), useful for architectural breaks or decorative filler cells. */
  pattern?: CellPattern
}

/** Local grid cell primitive (\`data-cell\`, ADR 0004 Namespace 4). */
export function Cell({
  span,
  rowSpan,
  padded = true,
  pattern,
  className,
  style,
  ...props
}: CellProps) {
  const hasCellVars = span !== undefined || rowSpan !== undefined
  const cellStyle = hasCellVars
    ? ({
        "--span": span,
        "--row-span": rowSpan,
        ...style,
      } as CSSProperties)
    : style

  return (
    <div
      data-cell=""
      data-cell-padded={padded ? "" : undefined}
      data-pattern={pattern}
      className={cn("min-w-0", className)}
      style={cellStyle}
      {...props}
    />
  )
}

export type GridMarkFinish = "crosshair" | "dots"

export interface GridMarkProps extends Omit<
  ComponentProps<"span">,
  "children"
> {
  /** 1-based CSS Grid column line (e.g. \`1\` = leading edge, \`columns + 1\` = trailing edge). */
  col: number
  /** 1-based CSS Grid row line (e.g. \`1\` = top edge, \`rows + 1\` = bottom edge). */
  row: number
  /** Optional finish override (\`"crosshair"\` or \`"dots"\`). Defaults to \`"crosshair"\`, or inherits \`"dots"\` from \`<Grid marks="dots">\`. */
  finish?: GridMarkFinish
}

/**
 * Pure-CSS 0-JS explicit grid-line intersection mark (\`data-grid-mark\`, ADR 0004
 * Namespace 4). Anchors to any \`(col, row)\` CSS Grid line in both LTR and RTL
 * via logical inset with zero observers and zero impact on cell auto-flow.
 */
export function GridMark({
  col,
  row,
  finish,
  className,
  style,
  ...props
}: GridMarkProps) {
  return (
    <span
      aria-hidden="true"
      data-grid-mark=""
      data-grid-mark-finish={finish}
      className={cn("pointer-events-none", className)}
      style={
        {
          "--mark-col": col,
          "--mark-row": row,
          ...style,
        } as CSSProperties
      }
      {...props}
    />
  )
}
`

const GRID_VERTICES_TSX = `"use client"

import { useEffect, useRef, useState, type CSSProperties } from "react"

export type GridVertexRole =
  "tl" | "tr" | "bl" | "br" | "t" | "b" | "l" | "r" | "x"

export type GridOuterEdge = "tl" | "tr" | "bl" | "br" | "t" | "b" | "l" | "r"

export interface GridCellBox {
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
}

export interface GridVertex {
  readonly key: string
  readonly x: number
  readonly y: number
  readonly role: GridVertexRole
  readonly outer?: GridOuterEdge
}

const SNAP_TOLERANCE_PX = 1
const NESTED_PARTITION_SELECTOR =
  '[data-grid][data-rules], [data-grid-frame]:has(> [data-mark-layer="vertices"])'
const GRID_TARGET_SELECTOR =
  ":scope > [data-grid], :scope > [data-grid-clip] > [data-grid]"

function hasOuterPartition(host: HTMLElement): boolean {
  // Start above the host so the grid's own vertex layer never counts.
  return Boolean(host.parentElement?.closest(NESTED_PARTITION_SELECTOR))
}

const dirListeners = new Set<() => void>()
let dirObserver: MutationObserver | null = null

function subscribeDocumentDir(listener: () => void): () => void {
  dirListeners.add(listener)
  if (
    dirObserver === null &&
    typeof document !== "undefined" &&
    typeof MutationObserver === "function"
  ) {
    dirObserver = new MutationObserver(() => {
      for (const cb of dirListeners) cb()
    })
    dirObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["dir"],
    })
  }
  return () => {
    dirListeners.delete(listener)
    if (dirListeners.size === 0 && dirObserver !== null) {
      dirObserver.disconnect()
      dirObserver = null
    }
  }
}

function isMarkOverlayChild(el: HTMLElement): boolean {
  return (
    el.hasAttribute("data-mark-layer") ||
    el.hasAttribute("data-mark-vertex") ||
    el.hasAttribute("data-grid-mark")
  )
}

function roundSubpixel(value: number): number {
  return Math.round(value * 64) / 64
}

function snapAxis(values: readonly number[]): Map<number, number> {
  const sorted = Array.from(new Set(values)).sort((a, b) => a - b)
  const map = new Map<number, number>()
  let clusterStart: number | undefined
  let cluster: number[] = []

  const flush = () => {
    if (cluster.length === 0) return
    const avg = roundSubpixel(
      cluster.reduce((acc, v) => acc + v, 0) / cluster.length
    )
    for (const v of cluster) map.set(v, avg)
  }

  for (const v of sorted) {
    if (clusterStart === undefined || v - clusterStart > SNAP_TOLERANCE_PX) {
      flush()
      clusterStart = v
      cluster = [v]
    } else {
      cluster.push(v)
    }
  }
  flush()
  return map
}

function resolveVertexRole(
  up: boolean,
  right: boolean,
  down: boolean,
  left: boolean
): GridVertexRole | null {
  if (up && right && down && left) return "x"
  if (left && right && down && !up) return "t"
  if (left && right && up && !down) return "b"
  if (up && down && right && !left) return "l"
  if (up && down && left && !right) return "r"
  if (right && down && !up && !left) return "tl"
  if (left && down && !up && !right) return "tr"
  if (right && up && !down && !left) return "bl"
  if (left && up && !down && !right) return "br"
  return null
}

/**
 * Pure topological vertex solver for arbitrary responsive CSS Grid layouts
 * (including \`col-span-*\`, \`row-span-*\`, and trailing orphan slots). Returns
 * every unique outer corner, perimeter T-junction, interior T-junction, and
 * interior 4-way cross with exact open-edge exposure for \`extend\` / \`crop\`.
 */
export function computeGridVertices(
  rawBoxes: readonly GridCellBox[]
): readonly GridVertex[] {
  const validBoxes = rawBoxes.filter(
    (box) => box.right > box.left && box.bottom > box.top
  )
  if (validBoxes.length === 0) return []

  const xs: number[] = []
  const ys: number[] = []
  for (const box of validBoxes) {
    xs.push(box.left, box.right)
    ys.push(box.top, box.bottom)
  }
  const snapX = snapAxis(xs)
  const snapY = snapAxis(ys)

  const boxes: GridCellBox[] = validBoxes.map((box) => ({
    left: snapX.get(box.left) ?? box.left,
    right: snapX.get(box.right) ?? box.right,
    top: snapY.get(box.top) ?? box.top,
    bottom: snapY.get(box.bottom) ?? box.bottom,
  }))

  const pointMap = new Map<string, { x: number; y: number }>()
  for (const box of boxes) {
    for (const [x, y] of [
      [box.left, box.top],
      [box.right, box.top],
      [box.left, box.bottom],
      [box.right, box.bottom],
    ] as const) {
      const key = \`\${x}:\${y}\`
      if (!pointMap.has(key)) {
        pointMap.set(key, { x, y })
      }
    }
  }

  const vertices: GridVertex[] = []
  for (const [key, { x, y }] of pointMap) {
    let up = false
    let down = false
    let left = false
    let right = false
    let blockedUp = false
    let blockedDown = false
    let blockedLeft = false
    let blockedRight = false

    for (const box of boxes) {
      if (box.left === x || box.right === x) {
        if (box.top < y && box.bottom >= y) up = true
        if (box.top <= y && box.bottom > y) down = true
      }
      if (box.top === y || box.bottom === y) {
        if (box.left < x && box.right >= x) left = true
        if (box.left <= x && box.right > x) right = true
      }
      if (box.left < x && box.right > x) {
        if (box.top < y && box.bottom >= y) blockedUp = true
        if (box.top <= y && box.bottom > y) blockedDown = true
      }
      if (box.top < y && box.bottom > y) {
        if (box.left < x && box.right >= x) blockedLeft = true
        if (box.left <= x && box.right > x) blockedRight = true
      }
    }

    const role = resolveVertexRole(up, right, down, left)
    if (role === null) continue

    let outer: GridOuterEdge | undefined
    if (role === "tl" || role === "tr" || role === "bl" || role === "br") {
      outer = role
    } else if (role === "t" && !blockedUp) {
      outer = "t"
    } else if (role === "b" && !blockedDown) {
      outer = "b"
    } else if (role === "l" && !blockedLeft) {
      outer = "l"
    } else if (role === "r" && !blockedRight) {
      outer = "r"
    }

    vertices.push({ key, x, y, role, outer })
  }

  return vertices.sort((a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x))
}

function verticesEqual(
  prev: readonly GridVertex[] | null,
  next: readonly GridVertex[]
): boolean {
  if (prev === null || prev.length !== next.length) return false
  for (let i = 0; i < prev.length; i++) {
    const a = prev[i]
    const b = next[i]
    if (
      a === undefined ||
      b === undefined ||
      a.key !== b.key ||
      a.role !== b.role ||
      a.outer !== b.outer
    ) {
      return false
    }
  }
  return true
}

function measureGridVertices(grid: HTMLElement, overlayHost: HTMLElement) {
  const gridRect = grid.getBoundingClientRect()
  const hostRect =
    overlayHost === grid ? gridRect : overlayHost.getBoundingClientRect()
  const useRect =
    gridRect.width > 0 &&
    gridRect.height > 0 &&
    hostRect.width > 0 &&
    hostRect.height > 0
  const gridStyle =
    typeof getComputedStyle === "function" ? getComputedStyle(grid) : null
  const isRtl = gridStyle?.direction === "rtl"
  const hostStyle =
    overlayHost === grid
      ? gridStyle
      : useRect
        ? getComputedStyle(overlayHost)
        : null
  const hostBorderLeft =
    hostStyle !== null ? parseFloat(hostStyle.borderLeftWidth) || 0 : 0
  const hostBorderTop =
    hostStyle !== null ? parseFloat(hostStyle.borderTopWidth) || 0 : 0
  const scaleSource =
    overlayHost.offsetWidth > 0 && overlayHost.offsetHeight > 0
      ? { el: overlayHost, rect: hostRect }
      : { el: grid, rect: gridRect }
  const scaleX =
    useRect &&
    scaleSource.el.offsetWidth > 0 &&
    Math.abs(scaleSource.rect.width - scaleSource.el.offsetWidth) > 1
      ? scaleSource.rect.width / scaleSource.el.offsetWidth
      : 1
  const scaleY =
    useRect &&
    scaleSource.el.offsetHeight > 0 &&
    Math.abs(scaleSource.rect.height - scaleSource.el.offsetHeight) > 1
      ? scaleSource.rect.height / scaleSource.el.offsetHeight
      : 1
  const originX = hostRect.left + hostBorderLeft * scaleX
  const originY = hostRect.top + hostBorderTop * scaleY

  // CSS centers marks on the preceding rule. Include a grid-owned end
  // border only where the cell reaches it, leaving orphan slots untouched.
  const inlineEndWidth = parseFloat(
    (isRtl ? gridStyle?.borderLeftWidth : gridStyle?.borderRightWidth) ?? "0"
  )
  const bottomWidth = parseFloat(gridStyle?.borderBottomWidth ?? "0")
  const touchesBorder = (gap: number, width: number) =>
    width > 0 && Math.abs(gap - width) <= SNAP_TOLERANCE_PX

  const boxes: GridCellBox[] = []
  for (const child of Array.from(grid.children)) {
    if (!(child instanceof HTMLElement) || isMarkOverlayChild(child)) {
      continue
    }
    if (useRect) {
      const rect = child.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) continue
      const inlineGap = isRtl
        ? rect.left - gridRect.left
        : gridRect.right - rect.right
      const atEnd = touchesBorder(inlineGap / scaleX, inlineEndWidth)
      const left = isRtl && atEnd ? gridRect.left : rect.left
      const right = !isRtl && atEnd ? gridRect.right : rect.right
      const bottomGap = gridRect.bottom - rect.bottom
      const bottom = touchesBorder(bottomGap / scaleY, bottomWidth)
        ? gridRect.bottom
        : rect.bottom
      boxes.push({
        left: roundSubpixel((left - originX) / scaleX),
        top: roundSubpixel((rect.top - originY) / scaleY),
        right: roundSubpixel((right - originX) / scaleX),
        bottom: roundSubpixel((bottom - originY) / scaleY),
      })
    } else {
      if (child.offsetWidth === 0 || child.offsetHeight === 0) continue
      boxes.push({
        left: child.offsetLeft,
        top: child.offsetTop,
        right: child.offsetLeft + child.offsetWidth,
        bottom: child.offsetTop + child.offsetHeight,
      })
    }
  }
  return { vertices: computeGridVertices(boxes), isRtl }
}

type VertexListener = (
  vertices: readonly GridVertex[] | null,
  isRtl: boolean
) => void

/**
 * Attaches \`ResizeObserver\`, \`MutationObserver\`, and a shared ref-counted
 * \`documentElement[dir]\` observer to a partitioned grid element, invoking
 * \`onChange(vertices, isRtl)\` whenever measured subpixel vertices or computed
 * text direction change relative to \`overlayHost\`'s padding box. Returns a
 * teardown callback that disconnects observers and resets state to \`(null, false)\`.
 */
export function observeGridVertices(
  grid: HTMLElement,
  onChange: VertexListener,
  overlayHost: HTMLElement = grid
): () => void {
  if (hasOuterPartition(overlayHost)) return () => {}
  return observeVertexChanges(grid, onChange, overlayHost)
}

function observeVertexChanges(
  grid: HTMLElement,
  onChange: VertexListener,
  overlayHost: HTMLElement
): () => void {
  let prev: readonly GridVertex[] | null = null
  let prevRtl: boolean | null = null
  const update = () => {
    const { vertices: next, isRtl: nextRtl } = measureGridVertices(
      grid,
      overlayHost
    )
    if (!verticesEqual(prev, next) || prevRtl !== nextRtl) {
      prev = next
      prevRtl = nextRtl
      onChange(next, nextRtl)
    }
  }

  update()

  const ro =
    typeof ResizeObserver === "function" ? new ResizeObserver(update) : null
  if (ro !== null) {
    ro.observe(grid)
    if (overlayHost !== grid) {
      ro.observe(overlayHost)
    }
    for (const child of Array.from(grid.children)) {
      if (child instanceof HTMLElement && !isMarkOverlayChild(child)) {
        ro.observe(child)
      }
    }
  }

  const mo =
    typeof MutationObserver === "function"
      ? new MutationObserver((records) => {
          let needsUpdate = false
          for (const record of records) {
            if (record.type === "attributes") {
              needsUpdate = true
              continue
            }
            for (const node of Array.from(record.addedNodes)) {
              if (node instanceof HTMLElement && !isMarkOverlayChild(node)) {
                needsUpdate = true
                ro?.observe(node)
              }
            }
            for (const node of Array.from(record.removedNodes)) {
              if (node instanceof HTMLElement && !isMarkOverlayChild(node)) {
                needsUpdate = true
                ro?.unobserve(node)
              }
            }
          }
          if (needsUpdate) update()
        })
      : null
  mo?.observe(grid, {
    childList: true,
    attributes: true,
    attributeFilter: ["dir"],
  })

  const unsubDir = subscribeDocumentDir(update)

  return () => {
    ro?.disconnect()
    mo?.disconnect()
    unsubDir()
    onChange(null, false)
  }
}

/**
 * Standalone opt-in Client Component overlay (\`data-mark-layer="vertices"\`)
 * passed via \`<Grid markOverlay={<GridVertices />} />\`. Discovers its sibling
 * \`[data-grid]\` inside \`[data-grid-frame]\` and paints measured subpixel
 * topological vertices across all outer corners, T-junctions, and 4-way crosses.
 */
export function GridVertices() {
  const layerRef = useRef<HTMLDivElement | null>(null)
  const [state, setState] = useState<{
    readonly vertices: readonly GridVertex[] | null
    readonly isRtl: boolean
  }>({ vertices: null, isRtl: false })

  useEffect(() => {
    const layer = layerRef.current
    const host = layer?.parentElement
    if (!host) return

    let observedGrid: HTMLElement | null = null
    let teardownGrid: (() => void) | null = null

    const handleChange: VertexListener = (nextVertices, nextRtl) => {
      setState({ vertices: nextVertices, isRtl: nextRtl })
    }

    const bind = () => {
      const next = hasOuterPartition(host)
        ? null
        : host.querySelector(GRID_TARGET_SELECTOR)
      const nextGrid = next instanceof HTMLElement ? next : null
      if (nextGrid === observedGrid) return
      teardownGrid?.()
      observedGrid = nextGrid
      teardownGrid =
        nextGrid === null
          ? null
          : observeVertexChanges(nextGrid, handleChange, host)
    }

    bind()

    const hostObserver =
      typeof MutationObserver === "function" ? new MutationObserver(bind) : null
    hostObserver?.observe(host, { childList: true })
    // An outer grid can toggle rules or its overlay without remounting this layer.
    for (
      let el = host.parentElement;
      hostObserver && el;
      el = el.parentElement
    ) {
      if (el.hasAttribute("data-grid")) {
        hostObserver.observe(el, { attributeFilter: ["data-rules"] })
      } else if (el.hasAttribute("data-grid-frame")) {
        hostObserver.observe(el, { childList: true })
      }
    }

    return () => {
      hostObserver?.disconnect()
      teardownGrid?.()
      teardownGrid = null
      observedGrid = null
    }
  }, [])

  const { vertices, isRtl } = state

  return (
    <div
      ref={layerRef}
      aria-hidden="true"
      data-mark-layer="vertices"
      dir={isRtl ? "rtl" : undefined}
      data-measured={vertices !== null ? "true" : undefined}
      className="pointer-events-none absolute inset-0 z-10"
    >
      {vertices?.map((v) => (
        <span
          key={v.key}
          data-mark-vertex={v.role}
          data-mark-outer={v.outer}
          style={
            {
              "--_gv-x": \`\${v.x}px\`,
              "--_gv-y": \`\${v.y}px\`,
            } as CSSProperties
          }
          className="pointer-events-none absolute"
        />
      ))}
    </div>
  )
}
`

const MARKS_TSX = `import type { HTMLAttributes } from "react"

import { cn } from "@/lib/utils"

import type { MarkFinish } from "./section"

export type MarksElement = "div" | "section" | "figure"

export interface MarksProps extends HTMLAttributes<HTMLElement> {
  /**
   * Corner mark finish (\`"none"\`, \`"extend"\`, \`"crosshair"\`, \`"brackets"\`,
   * \`"crop"\`, or \`"dots"\`). Defaults to \`"crosshair"\`.
   */
  finish?: MarkFinish
  /** Semantic wrapper tag (defaults to \`"div"\`). */
  as?: MarksElement
}

/**
 * Pure Server Component standalone 4-corner marks wrapper (\`data-marks-frame\`,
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
    path: "components/themer/grid.tsx",
    target: "@components/themer/grid.tsx",
    type: "registry:component",
    content: GRID_TSX,
  },
  {
    path: "components/themer/grid-vertices.tsx",
    target: "@components/themer/grid-vertices.tsx",
    type: "registry:component",
    content: GRID_VERTICES_TSX,
  },
  {
    path: "components/themer/marks.tsx",
    target: "@components/themer/marks.tsx",
    type: "registry:component",
    content: MARKS_TSX,
  },
  {
    path: "components/themer/well.tsx",
    target: "@components/themer/well.tsx",
    type: "registry:component",
    content: WELL_TSX,
  },
]
