"use client"

import { SlidersHorizontalIcon } from "lucide-react"
import type { MouseEvent } from "react"

import { useCanvasLayout } from "@/components/playground/canvas-layout-context"
import {
  Section,
  SectionContainer,
  SectionEyebrow,
} from "@/components/primitives/section"
import {
  isCatalogFrameCap,
  isCatalogFrameEnvelope,
  matchCanonicalRecipe,
} from "@/lib/framing-catalog"
import {
  toggleMountedThemer,
  useLiveDocumentTheme,
  type FramingTuple,
} from "@/lib/live-theme-attrs"
import { Button, buttonVariants } from "@workspace/ui/components/button"
import { Kbd, KbdGroup } from "@workspace/ui/components/kbd"
import { Separator } from "@workspace/ui/components/separator"
import { cn } from "@workspace/ui/lib/utils"

export type SectionHeroNavigationTarget =
  | "overview"
  | "sec-layout-atlas"
  | "sec-layers"
  | "sec-scopes"
  | "sec-framing"
  | "sec-ai"
  | "sec-actions"
  | "sec-forms"
  | "sec-nav"
  | "sec-data"
  | "sec-overlays"
  | "sec-media"
  | "sec-feedback"
  | "live-theme-island"

export interface SectionHeroProps {
  direction: "ltr" | "rtl"
  sidebarVariant: "sidebar" | "floating" | "inset"
  onNavigate: (
    targetId: SectionHeroNavigationTarget,
    event?: Pick<MouseEvent<HTMLElement>, "preventDefault">
  ) => void
}

interface HeroQuickLink {
  readonly label: string
  readonly targetId: SectionHeroNavigationTarget
  readonly href: string
}

const HERO_QUICK_LINKS: readonly HeroQuickLink[] = [
  {
    label: "Framing & Surfaces",
    targetId: "sec-framing",
    href: "#sec-framing",
  },
  {
    label: "Sections & Grids",
    targetId: "sec-layout-atlas",
    href: "#sec-layout-atlas",
  },
  {
    label: "Layers & Cascade",
    targetId: "sec-layers",
    href: "#sec-layers",
  },
  {
    label: "Scopes & Islands",
    targetId: "sec-scopes",
    href: "#sec-scopes",
  },
  {
    label: "62 Components",
    targetId: "sec-ai",
    href: "#sec-ai",
  },
] as const

const HERO_SURFACE_CHIPS = [
  { label: "Background", className: "bg-background" },
  { label: "Card", className: "bg-card" },
  { label: "Primary", className: "bg-primary" },
  { label: "Accent", className: "bg-accent" },
  { label: "Muted", className: "bg-muted" },
  { label: "Destructive", className: "bg-destructive" },
] as const

function formatFramingSummary(tuple: FramingTuple): string {
  const { envelope, header, footer } = tuple
  if (
    isCatalogFrameEnvelope(envelope) &&
    isCatalogFrameCap(header) &&
    isCatalogFrameCap(footer)
  ) {
    const canonical = matchCanonicalRecipe({ envelope, header, footer })
    if (canonical !== null) return canonical
  }
  return `${envelope} (${header} / ${footer})`
}

export function SectionHero({
  direction,
  sidebarVariant,
  onNavigate,
}: SectionHeroProps) {
  const theme = useLiveDocumentTheme()
  const { railWidth } = useCanvasLayout()
  const framingLabel = formatFramingSummary(theme.framingTuple)
  const shellLabel =
    theme.shell === "auto" ? `auto (${sidebarVariant})` : theme.shell

  const telemetryItems = [
    { label: "Mode", value: theme.colorMode },
    { label: "Finish", value: theme.finish },
    { label: "Density", value: theme.density },
    {
      label: "Container Framing",
      value: framingLabel,
      title: theme.framing,
      spanClass: "sm:col-span-2",
    },
    { label: "App Shell", value: shellLabel },
    { label: "Direction", value: direction.toUpperCase() },
    {
      label: "Material / Corner",
      value: `${theme.material} · ${theme.cornerShape}`,
      spanClass: "col-span-2",
    },
  ] as const

  return (
    <Section
      as="section"
      id="overview"
      rhythm="lg"
      aria-labelledby="playground-hero-title"
      className="scroll-mt-14"
    >
      <SectionContainer size={railWidth}>
        <div className="grid grid-cols-[minmax(0,1fr)] items-end gap-10 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-6">
            <div className="flex flex-col gap-3">
              <SectionEyebrow>
                Live Design System · 62 shadcn/ui · 8 Local Primitives
              </SectionEyebrow>
              <h1
                id="playground-hero-title"
                className="font-heading text-4xl font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl"
              >
                themerCN Playground
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                Style every untouched shadcn/ui component live across Color,
                Typography, Framing &amp; Geometry, Finish &amp; Depth, and
                Motion &amp; Interaction.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex items-center gap-2">
                <Button
                  type="button"
                  data-testid="hero-open-themer"
                  onClick={() => toggleMountedThemer()}
                >
                  <SlidersHorizontalIcon data-icon="inline-start" />
                  Open Theme Editor
                </Button>
                <KbdGroup
                  aria-label="Open Theme Editor shortcut: Control Shift E"
                  className="hidden sm:inline-flex"
                >
                  <Kbd>⌃</Kbd>
                  <Kbd>⇧</Kbd>
                  <Kbd>E</Kbd>
                </KbdGroup>
              </div>

              {HERO_QUICK_LINKS.map((link) => (
                <a
                  key={link.targetId}
                  href={link.href}
                  onClick={(event) => onNavigate(link.targetId, event)}
                  className={cn(buttonVariants({ variant: "outline" }))}
                >
                  {link.label}
                </a>
              ))}
            </div>
          </div>

          <div className="@container/telemetry flex min-w-0 flex-col gap-4 rounded-2xl border border-border bg-card p-5">
            <dl
              data-testid="hero-live-telemetry"
              data-framing-tuple={theme.framing}
              className="grid grid-cols-2 gap-x-5 gap-y-3 sm:grid-cols-3"
            >
              {telemetryItems.map((item) => (
                <div
                  key={item.label}
                  className={cn(
                    "flex min-w-0 flex-col gap-0.5",
                    "spanClass" in item ? item.spanClass : undefined
                  )}
                >
                  <dt className="text-xs text-muted-foreground">
                    {item.label}
                  </dt>
                  <dd
                    title={"title" in item ? item.title : undefined}
                    className="truncate font-mono text-xs font-medium text-foreground"
                  >
                    {item.value}
                  </dd>
                </div>
              ))}
            </dl>

            <Separator />

            <ul
              aria-label="Live semantic surface tokens"
              className="grid grid-cols-3 gap-2 @[32rem]/telemetry:grid-cols-6"
            >
              {HERO_SURFACE_CHIPS.map((chip) => (
                <li key={chip.label} className="flex min-w-0 flex-col gap-1">
                  <div
                    aria-hidden="true"
                    className={cn(
                      "h-6 w-full rounded-md border border-border",
                      chip.className
                    )}
                  />
                  <span className="truncate text-xs text-muted-foreground">
                    {chip.label}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </SectionContainer>
    </Section>
  )
}
