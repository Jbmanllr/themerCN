"use client"

import { useState, type ReactNode } from "react"

import { useCanvasLayout } from "@/components/playground/canvas-layout-context"
import {
  FRAMING_PRESET_RECIPES,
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
  type SectionFramingSelectValue,
} from "@/lib/canvas-layout"
import { matchCanonicalRecipe } from "@/lib/framing-catalog"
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
  const { sectionFraming, sectionSize, gridGap, gridVariant } =
    useCanvasLayout()
  const [localOverride, setLocalOverride] =
    useState<SectionFramingSelectValue | null>(null)

  const effectiveComposition: FrameComposition | undefined =
    localOverride === "global"
      ? undefined
      : localOverride !== null
        ? FRAMING_PRESET_RECIPES[localOverride]
        : sectionFraming === "global"
          ? undefined
          : sectionFraming

  const selectValue: SectionFramingSelectValue =
    localOverride ??
    (sectionFraming === "global"
      ? "global"
      : (matchCanonicalRecipe(sectionFraming) ?? "global"))

  const activeTupleLabel =
    effectiveComposition !== undefined
      ? formatFrameTuple(effectiveComposition)
      : "Inheriting global framing"

  const resolvedHeadingId = headingId ?? `${id}-heading`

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
      <SectionSurface>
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
              <Select
                items={SECTION_FRAMING_SELECT_ITEMS}
                value={selectValue}
                onValueChange={(next) => {
                  if (isSectionFramingSelectValue(next)) {
                    setLocalOverride(next === "global" ? null : next)
                  }
                }}
              >
                <SelectTrigger
                  size="sm"
                  aria-label={`${title} section framing`}
                  data-testid={`section-framing-select-${id}`}
                  className="w-36"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {SECTION_FRAMING_SELECT_ITEMS.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
          </SectionAction>
        </SectionHeader>

        <SectionBody className="flex flex-col gap-6">{children}</SectionBody>
      </SectionSurface>

      {showFooter && (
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
      )}
    </Section>
  )
}
