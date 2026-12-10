"use client"

import type { ReactNode } from "react"

import { useCanvasLayout } from "@/components/playground/canvas-layout-context"
import {
  FRAMING_PRESET_RECIPES,
  coerceFrameComposition,
  type FrameComposition,
} from "@/components/primitives/frame-props"
import { PanelSurface } from "@/components/primitives/panel"
import {
  Section,
  SectionAction,
  SectionContainer,
  SectionContent,
  SectionDescription,
  SectionEyebrow,
  SectionFooter,
  SectionHeader,
  SectionTitle,
  type SectionContainerSize,
  type SectionContentFrame,
  type SectionFooterFrame,
  type SectionGuide,
  type SectionHeaderAlign,
  type SectionLayout,
  type SectionMarks,
  type SectionRhythm,
  type SectionTone,
} from "@/components/primitives/section"
import {
  PANEL_FRAMING_SELECT_ITEMS,
  isPanelFramingSelectValue,
  type PanelFramingControl,
  type PanelFramingOverride,
  type PanelFramingSelectValue,
} from "@/lib/canvas-layout"
import { CONTAINER_FRAMINGS } from "@/lib/design-system"
import {
  isCatalogFrameCap,
  isCatalogFrameEnvelope,
  matchCanonicalRecipe,
  usesSurfaceWrapper,
  type CatalogFrameComposition,
} from "@/lib/framing-catalog"
import { useLiveDocumentTheme } from "@/lib/live-theme-attrs"
import { cn } from "@workspace/ui/lib/utils"
import { Badge } from "@workspace/ui/components/badge"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"

export interface PlaygroundSectionProps {
  /** Anchor ID matching `section#<id>` navigation and E2E selectors. */
  id: string
  /** Visible editorial section heading rendered as `<h2>`. */
  title: string
  /** Concise lead copy constrained to editorial measure. */
  description: string
  /** Optional technical eyebrow displayed above the section title. */
  eyebrow?: string
  /** Optional heading id for `aria-labelledby` (defaults to `${id}-heading`). */
  headingId?: string
  /** Optional tonal wash for alternating editorial bands. */
  tone?: SectionTone
  /** Whether the band sits within the guide rail (`contained`) or spans full bleed. */
  layout?: SectionLayout
  /** Optional per-band vertical rhythm override (defaults to Studio Bar rhythm). */
  rhythm?: SectionRhythm
  /** Optional per-section guide override (`none`, `ruled`, `rails`, or `grid`). */
  guide?: SectionGuide
  /** Optional per-section corner mark override (`none`, `extend`, `crosshair`, `brackets`, `crop`, or `dots`). */
  marks?: SectionMarks
  /** Optional `<SectionContainer>` width constraint override. */
  containerSize?: SectionContainerSize
  /** Header alignment (`start` editorial left or `center`). */
  align?: SectionHeaderAlign
  /** Optional content framing (`open`, `ruled`, `flush`, or `surface`). */
  contentFrame?: SectionContentFrame
  /** Optional footer framing (`open` or `ruled`). */
  footerFrame?: SectionFooterFrame
  /** Optional test identifier forwarded to the root `<Section>` element. */
  testId?: string
  /** Optional count badge label (e.g. `"8 components"` or `"5 Domains"`). */
  badge?: string
  /** Optional extra action node rendered in `<SectionAction>`. */
  headerAction?: ReactNode
  /** Optional footer left caption. */
  footerNote?: ReactNode
  /** Optional right-side footer badge text. */
  footerBadge?: string
  /** Show an editorial footer strip beneath `<SectionContent>`. */
  showFooter?: boolean
  children: ReactNode
}

function resolveLiveComposition(
  explicit: FrameComposition | undefined,
  liveTuple: { envelope: string; header: string; footer: string }
): CatalogFrameComposition {
  if (explicit !== undefined) return explicit
  return coerceFrameComposition({
    envelope: isCatalogFrameEnvelope(liveTuple.envelope)
      ? liveTuple.envelope
      : "unified",
    header: isCatalogFrameCap(liveTuple.header)
      ? liveTuple.header
      : "integrated",
    footer: isCatalogFrameCap(liveTuple.footer)
      ? liveTuple.footer
      : "integrated",
  })
}

/**
 * Resolves a Meso `<Panel>` container's effective Container Framing composition
 * from its optional per-panel override and the Studio Bar's Panel Framing control:
 * - `"global"` override forces global `<html>` inheritance (`undefined`),
 *   even when the Studio Bar overrides other panels.
 * - Recipe override applies that recipe locally to this panel only.
 * - No override (`undefined`) follows the Studio Bar (inheriting `<html>`
 *   when Studio is `"global"`).
 */
export function resolveEffectivePanelFraming(
  panelFraming: PanelFramingControl,
  override: PanelFramingOverride | undefined
): FrameComposition | undefined {
  if (override === "global") return undefined
  if (override !== undefined) return FRAMING_PRESET_RECIPES[override]
  return panelFraming === "global" ? undefined : panelFraming
}

function formatStudioFollowLabel(panelFraming: PanelFramingControl): string {
  if (panelFraming === "global") return "Inherit global"
  const recipe = matchCanonicalRecipe(panelFraming)
  if (recipe !== null) {
    const label =
      CONTAINER_FRAMINGS.find((item) => item.id === recipe)?.label ?? recipe
    return `Studio: ${label}`
  }
  return "Studio: Custom"
}

/**
 * Reusable per-panel framing override Select wired to `CanvasLayoutContext`.
 * Used on Meso `<Panel>` containers (`playground-panel-table`,
 * `playground-panel-items`) without touching Macro page `<Section>` bands.
 */
export function PanelFramingSelect({
  panelId,
  label,
}: {
  panelId: string
  label: string
}) {
  const { panelFraming, panelOverrides, setPanelOverride } = useCanvasLayout()
  const override = Object.hasOwn(panelOverrides, panelId)
    ? panelOverrides[panelId]
    : undefined
  const selectValue: PanelFramingSelectValue = override ?? "follow"
  const followLabel = formatStudioFollowLabel(panelFraming)

  const items = PANEL_FRAMING_SELECT_ITEMS.map((item) =>
    item.value === "follow" ? { ...item, label: followLabel } : item
  )

  return (
    <Select
      items={items}
      value={selectValue}
      onValueChange={(next) => {
        if (isPanelFramingSelectValue(next)) {
          setPanelOverride(panelId, next)
        }
      }}
    >
      <SelectTrigger
        size="sm"
        aria-label={`${label} panel framing`}
        data-testid={`panel-framing-select-${panelId}`}
        className="w-38"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}

/**
 * Partitions `<PanelHeader>`, `<PanelBody>`, and optional `<PanelFooter>`
 * cleanly around `<PanelSurface>` for every legal `(Envelope × Caps)` tuple:
 * - Wraps contiguous `integrated` slots in `<PanelSurface>` under `nested`
 *   and surface-backed `split` (`detached`, `sleeve`, or integrated-cap) tuples.
 * - Renders direct sibling slots under `segmented`, `outboard`, `unified`,
 *   `open`, and `immersive` so split tiles, open borders, and outboard caps
 *   behave faithfully.
 */
export function AdaptivePanelSlots({
  composition,
  header,
  body,
  footer,
}: {
  composition?: FrameComposition
  header: ReactNode
  body: ReactNode
  footer?: ReactNode
}) {
  const { framingTuple } = useLiveDocumentTheme()
  const active = resolveLiveComposition(composition, framingTuple)
  const shouldWrapSurface = usesSurfaceWrapper(active)
  const headerIntegrated = active.header === "integrated"
  const footerIntegrated = active.footer === "integrated"

  if (!shouldWrapSurface) {
    return (
      <>
        {header}
        {body}
        {footer}
      </>
    )
  }

  return (
    <>
      {!headerIntegrated && header}
      <PanelSurface>
        {headerIntegrated && header}
        {body}
        {footer && footerIntegrated ? footer : null}
      </PanelSurface>
      {footer && !footerIntegrated ? footer : null}
    </>
  )
}

/**
 * Style-agnostic editorial Playground band built from `<Section>`,
 * `<SectionContainer>`, `<SectionHeader>`, `<SectionContent>`, and optional
 * `<SectionFooter>`. Renders open by default and composes per-section guides,
 * marks, and flush grids cleanly without ever taking on Meso `<Card>` /
 * `<Panel>` container framing chrome.
 */
export function PlaygroundSection({
  id,
  title,
  description,
  eyebrow,
  headingId,
  tone = "default",
  layout = "contained",
  rhythm,
  guide,
  marks,
  containerSize = "default",
  align = "start",
  contentFrame = "open",
  footerFrame = "ruled",
  testId,
  badge,
  headerAction,
  footerNote,
  footerBadge,
  showFooter = false,
  children,
}: PlaygroundSectionProps) {
  const { sectionRhythm, gridGap, gridVariant } = useCanvasLayout()
  const resolvedHeadingId = headingId ?? `${id}-heading`
  const hasActions = Boolean(badge || headerAction)

  return (
    <Section
      as="section"
      id={id}
      data-testid={testId}
      aria-label={title}
      tone={tone}
      layout={layout}
      rhythm={rhythm ?? sectionRhythm}
      guide={guide}
      marks={marks}
      className="scroll-mt-14"
    >
      <SectionContainer size={containerSize}>
        <SectionHeader align={align}>
          {eyebrow && <SectionEyebrow>{eyebrow}</SectionEyebrow>}
          <SectionTitle as="h2" id={resolvedHeadingId}>
            {title}
          </SectionTitle>
          <SectionDescription>{description}</SectionDescription>
          {hasActions && (
            <SectionAction>
              {badge && <Badge variant="outline">{badge}</Badge>}
              {headerAction}
            </SectionAction>
          )}
        </SectionHeader>

        <SectionContent frame={contentFrame}>{children}</SectionContent>

        {showFooter && (
          <SectionFooter frame={footerFrame} className="text-xs">
            <span>{footerNote}</span>
            <span className="font-mono">
              {footerBadge ?? `grid: ${gridVariant} · spacing: ${gridGap}`}
            </span>
          </SectionFooter>
        )}
      </SectionContainer>
    </Section>
  )
}

/**
 * Open editorial column rendered directly inside a Catalog `<SectionContent>`
 * grid (no wrapper `<Card>`). When `divided` is true, renders a leading subtle border
 * divider only when a preceding sibling is mounted (`not-first:`) and aligns
 * its breakpoint to the Studio Bar's active column override (`auto` activates at
 * `lg`, explicit multi-column overrides activate at `md`).
 */
export function ShowcaseColumn({
  title,
  description,
  divided = false,
  className,
  children,
}: {
  title: string
  description: string
  divided?: boolean
  className?: string
  children: ReactNode
}) {
  const { gridCols } = useCanvasLayout()
  const dividerClass = !divided
    ? undefined
    : gridCols === "auto"
      ? "not-first:lg:border-s not-first:lg:border-border/70 not-first:lg:ps-6"
      : "not-first:md:border-s not-first:md:border-border/70 not-first:md:ps-6"

  return (
    <div className={cn("flex min-w-0 flex-col gap-5", dividerClass, className)}>
      <div className="flex flex-col gap-1">
        <h3 className="font-heading text-base font-medium tracking-tight">
          {title}
        </h3>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <div className="flex flex-col gap-5">{children}</div>
    </div>
  )
}
