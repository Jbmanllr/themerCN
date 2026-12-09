"use client"

import { ArrowRightIcon, SlidersHorizontalIcon } from "lucide-react"
import type { MouseEvent } from "react"

import {
  openMountedThemer,
  useLiveDocumentTheme,
  type FramingTuple,
} from "@/lib/live-theme-attrs"
import { Button, buttonVariants } from "@workspace/ui/components/button"
import { Kbd, KbdGroup } from "@workspace/ui/components/kbd"
import { cn } from "@workspace/ui/lib/utils"

export type SectionHeroNavigationTarget =
  | "overview"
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

interface QuickMapTile {
  readonly index: string
  readonly title: string
  readonly description: string
  readonly targetId: SectionHeroNavigationTarget
  readonly href: string
}

const QUICK_MAP_TILES: readonly QuickMapTile[] = [
  {
    index: "01",
    title: "Layers & Cascade",
    description:
      "Inspect all five domains, live Design Axes, and the seven-layer CSS cascade.",
    targetId: "sec-layers",
    href: "#sec-layers",
  },
  {
    index: "02",
    title: "Scopes & Islands",
    description:
      "Trace Family and Component Overrides, live Mode Islands, and override lanes.",
    targetId: "sec-scopes",
    href: "#sec-scopes",
  },
  {
    index: "03",
    title: "Framing & Primitives",
    description:
      "Compose Container Framings, test local surface optics, and toggle BentoGrid.",
    targetId: "sec-framing",
    href: "#sec-framing",
  },
  {
    index: "04",
    title: "All 62 Components",
    description:
      "Exercise every untouched shadcn/ui component from AI Workspace to Feedback.",
    targetId: "sec-ai",
    href: "#sec-ai",
  },
] as const

function formatFramingSummary(tuple: FramingTuple): string {
  const { envelope, header, footer } = tuple
  if (
    envelope === "unified" &&
    header === "integrated" &&
    footer === "integrated"
  ) {
    return "unified"
  }
  if (envelope === "nested" && header === "nested" && footer === "nested") {
    return "nested"
  }
  if (
    envelope === "open" &&
    header === "integrated" &&
    footer === "integrated"
  ) {
    return "open"
  }
  if (
    envelope === "immersive" &&
    header === "immersive" &&
    footer === "immersive"
  ) {
    return "immersive"
  }
  if (
    envelope === "split" &&
    header === "segmented" &&
    footer === "segmented"
  ) {
    return "segmented"
  }
  if (envelope === "split" && header === "outboard" && footer === "outboard") {
    return "outboard"
  }
  if (
    envelope === "split" &&
    header === "integrated" &&
    footer === "detached"
  ) {
    return "detached"
  }
  if (envelope === "split" && header === "integrated" && footer === "sleeve") {
    return "sleeve"
  }
  return `${envelope} (${header} / ${footer})`
}

export function SectionHero({
  direction,
  sidebarVariant,
  onNavigate,
}: SectionHeroProps) {
  const theme = useLiveDocumentTheme()
  const framingLabel = formatFramingSummary(theme.framingTuple)
  const shellLabel =
    theme.shell === "auto" ? `auto (${sidebarVariant})` : theme.shell

  const telemetryItems = [
    { label: "Mode", value: theme.colorMode },
    { label: "Finish", value: theme.finish },
    { label: "Framing", value: framingLabel, title: theme.framing },
    { label: "App Shell", value: shellLabel },
    { label: "Control Shape", value: theme.controlShape },
    {
      label: "Material / Corner",
      value: `${theme.material} · ${theme.cornerShape}`,
    },
    { label: "Direction", value: direction.toUpperCase() },
  ] as const

  return (
    <section
      id="overview"
      aria-labelledby="playground-hero-title"
      className="flex scroll-mt-20 flex-col gap-6"
    >
      <div className="flex flex-col gap-3">
        <h1
          id="playground-hero-title"
          className="font-heading text-3xl font-medium tracking-tight text-balance sm:text-4xl"
        >
          themerCN Playground
        </h1>
        <p className="max-w-2xl text-sm text-muted-foreground sm:text-base">
          An orthogonal theme engine that styles every untouched shadcn/ui
          component live across Color, Typography, Framing &amp; Geometry,
          Finish &amp; Depth, and Motion &amp; Interaction.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="inline-flex items-center gap-2">
          <Button
            type="button"
            data-testid="hero-open-themer"
            onClick={() => openMountedThemer()}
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

        <a
          href="#sec-framing"
          onClick={(event) => onNavigate("sec-framing", event)}
          className={cn(buttonVariants({ variant: "outline" }))}
        >
          Explore Framing Lab
        </a>
        <a
          href="#sec-scopes"
          onClick={(event) => onNavigate("sec-scopes", event)}
          className={cn(buttonVariants({ variant: "outline" }))}
        >
          Inspect Scopes
        </a>
        <a
          href="#sec-ai"
          onClick={(event) => onNavigate("sec-ai", event)}
          className={cn(buttonVariants({ variant: "outline" }))}
        >
          Browse 62 Components
        </a>
      </div>

      <dl
        data-testid="hero-live-telemetry"
        data-framing-tuple={theme.framing}
        className="grid grid-cols-2 gap-x-6 gap-y-3 border-y border-border py-3.5 sm:grid-cols-4 lg:grid-cols-7"
      >
        {telemetryItems.map((item) => (
          <div key={item.label} className="flex min-w-0 flex-col gap-0.5">
            <dt className="text-xs text-muted-foreground">{item.label}</dt>
            <dd
              title={"title" in item ? item.title : undefined}
              className="truncate font-mono text-xs font-medium text-foreground"
            >
              {item.value}
            </dd>
          </div>
        ))}
      </dl>

      <nav
        aria-label="Playground architecture quick map"
        className="grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-4"
      >
        {QUICK_MAP_TILES.map((tile) => (
          <a
            key={tile.targetId}
            href={tile.href}
            onClick={(event) => onNavigate(tile.targetId, event)}
            className="group flex flex-col justify-between gap-3 bg-background p-4 text-start transition-colors hover:bg-muted/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
          >
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-heading text-sm font-medium text-foreground">
                  {tile.title}
                </span>
                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                  {tile.index}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {tile.description}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
              Explore
              <ArrowRightIcon
                aria-hidden="true"
                className="size-3.5 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5"
              />
            </span>
          </a>
        ))}
      </nav>
    </section>
  )
}
