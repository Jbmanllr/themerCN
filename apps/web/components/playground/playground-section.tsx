"use client"

import type { ReactNode } from "react"

import { useCanvasLayout } from "@/components/playground/canvas-layout-context"
import {
  FRAMING_PRESET_RECIPES,
  coerceFrameComposition,
  formatFrameTuple,
  type FrameComposition,
} from "@/components/primitives/frame-props"
import {
  Section,
  SectionAction,
  SectionBody,
  SectionDescription,
  SectionFooter,
  SectionHeader,
  SectionSurface,
  SectionTitle,
} from "@/components/primitives/section"
import {
  SECTION_FRAMING_SELECT_ITEMS,
  isSectionFramingSelectValue,
  type SectionFramingControl,
  type SectionFramingOverride,
  type SectionFramingSelectValue,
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
  /** Visible section heading rendered as `<h2>`. */
  title: string
  /** Concise one-sentence section explanation. */
  description: string
  /** Optional heading id for `aria-labelledby` (defaults to `${id}-heading`). */
  headingId?: string
  /** Optional count badge label (e.g. `"8 components"` or `"5 Domains"`). */
  badge?: string
  /** Optional extra action node rendered beside the per-section framing control. */
  headerAction?: ReactNode
  /** Optional footer left caption (defaults to active framing & grid spacing readout). */
  footerNote?: string
  /** Optional right-side footer badge text. */
  footerBadge?: string
  /** Hide the footer strip when a compact layout is preferred. */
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
 * Resolves a section's effective Container Framing composition from its
 * optional per-section override and the Studio Bar's section framing control:
 * - `"global"` override forces global `<html>` inheritance (`undefined`),
 *   even when the Studio Bar overrides other sections.
 * - Recipe override applies that recipe locally to this section only.
 * - No override (`undefined`) follows the Studio Bar (inheriting `<html>`
 *   when Studio is `"global"`).
 */
export function resolveEffectiveSectionFraming(
  sectionFraming: SectionFramingControl,
  override: SectionFramingOverride | undefined
): FrameComposition | undefined {
  if (override === "global") return undefined
  if (override !== undefined) return FRAMING_PRESET_RECIPES[override]
  return sectionFraming === "global" ? undefined : sectionFraming
}

function formatStudioFollowLabel(
  sectionFraming: SectionFramingControl
): string {
  if (sectionFraming === "global") return "Inherit global"
  const recipe = matchCanonicalRecipe(sectionFraming)
  if (recipe !== null) {
    const label =
      CONTAINER_FRAMINGS.find((item) => item.id === recipe)?.label ?? recipe
    return `Studio: ${label}`
  }
  return "Studio: Custom"
}

/**
 * Reusable per-section framing override Select wired to `CanvasLayoutContext`.
 * Shared by `<PlaygroundSection>` bands and standalone inner `<Section>`
 * showcases (`playground-section-table`, `playground-section-items`).
 */
export function SectionFramingSelect({
  sectionId,
  label,
}: {
  sectionId: string
  label: string
}) {
  const { sectionFraming, sectionOverrides, setSectionOverride } =
    useCanvasLayout()
  const override = Object.hasOwn(sectionOverrides, sectionId)
    ? sectionOverrides[sectionId]
    : undefined
  const selectValue: SectionFramingSelectValue = override ?? "follow"
  const followLabel = formatStudioFollowLabel(sectionFraming)

  const items = SECTION_FRAMING_SELECT_ITEMS.map((item) =>
    item.value === "follow" ? { ...item, label: followLabel } : item
  )

  return (
    <Select
      items={items}
      value={selectValue}
      onValueChange={(next) => {
        if (isSectionFramingSelectValue(next)) {
          setSectionOverride(sectionId, next)
        }
      }}
    >
      <SelectTrigger
        size="sm"
        aria-label={`${label} section framing`}
        data-testid={`section-framing-select-${sectionId}`}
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
 * Partitions `<SectionHeader>`, `<SectionBody>`, and optional `<SectionFooter>`
 * cleanly around `<SectionSurface>` for every legal `(Envelope × Caps)` tuple:
 * - Wraps contiguous `integrated` slots in `<SectionSurface>` under `nested`
 *   and surface-backed `split` (`detached`, `sleeve`, or integrated-cap) tuples.
 * - Renders direct sibling slots under `segmented`, `outboard`, `unified`,
 *   `open`, and `immersive` so split tiles, open borders, and outboard caps
 *   behave faithfully.
 */
export function AdaptiveSectionSlots({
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
      <SectionSurface>
        {headerIntegrated && header}
        {body}
        {footer && footerIntegrated ? footer : null}
      </SectionSurface>
      {footer && !footerIntegrated ? footer : null}
    </>
  )
}

/**
 * Full-screen Playground `<Section>` band backed by the real `<Section>` +
 * `<SectionSurface>` Local Primitives. Inherits live Section Framing and Size
 * from the Canvas Studio Bar (or global `html[data-ui-framing]`) while letting
 * the user override any individual section's framing inline without leaking to
 * descendant `<Card>` components.
 */
export function PlaygroundSection({
  id,
  title,
  description,
  headingId,
  badge,
  headerAction,
  footerNote,
  footerBadge,
  showFooter = true,
  children,
}: PlaygroundSectionProps) {
  const {
    sectionFraming,
    sectionOverrides,
    sectionSize,
    gridGap,
    gridVariant,
  } = useCanvasLayout()

  const override = Object.hasOwn(sectionOverrides, id)
    ? sectionOverrides[id]
    : undefined
  const effectiveComposition = resolveEffectiveSectionFraming(
    sectionFraming,
    override
  )

  const activeTupleLabel =
    effectiveComposition !== undefined
      ? formatFrameTuple(effectiveComposition)
      : "Inheriting global framing"

  const resolvedHeadingId = headingId ?? `${id}-heading`

  const sectionHeader = (
    <SectionHeader>
      <SectionTitle>
        <h2
          id={resolvedHeadingId}
          className="font-heading text-xl font-medium tracking-tight sm:text-2xl"
        >
          {title}
        </h2>
      </SectionTitle>
      <SectionDescription className="max-w-3xl">
        {description}
      </SectionDescription>
      <SectionAction>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {badge && <Badge variant="outline">{badge}</Badge>}
          {headerAction}
          <SectionFramingSelect sectionId={id} label={title} />
        </div>
      </SectionAction>
    </SectionHeader>
  )

  const sectionBody = (
    <SectionBody className="flex flex-col gap-6">{children}</SectionBody>
  )

  const sectionFooter = showFooter ? (
    <SectionFooter className="flex-wrap justify-between gap-2 text-xs text-muted-foreground">
      <span>
        {footerNote ?? (
          <>
            Section framing:{" "}
            <code className="font-mono text-foreground">
              {activeTupleLabel}
            </code>
          </>
        )}
      </span>
      <span className="font-mono">
        {footerBadge ?? `grid: ${gridVariant} · spacing: ${gridGap}`}
      </span>
    </SectionFooter>
  ) : undefined

  return (
    <Section
      as="section"
      id={id}
      aria-label={title}
      size={sectionSize}
      framing={
        effectiveComposition !== undefined
          ? { base: effectiveComposition }
          : undefined
      }
      className="scroll-mt-20"
    >
      <AdaptiveSectionSlots
        composition={effectiveComposition}
        header={sectionHeader}
        body={sectionBody}
        footer={sectionFooter}
      />
    </Section>
  )
}
