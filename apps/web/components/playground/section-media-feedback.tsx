"use client"

import {
  CheckCircle2Icon,
  CircleAlertIcon,
  InfoIcon,
  LayersIcon,
  ShieldCheckIcon,
  SparklesIcon,
} from "lucide-react"
import { useState } from "react"

import { ComponentSlot } from "@/components/playground/component-slot"
import type { PlaygroundFilterResult } from "@/lib/design-system"
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import {
  Avatar,
  AvatarBadge,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
} from "@workspace/ui/components/avatar"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@workspace/ui/components/carousel"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
} from "@workspace/ui/components/item"
import {
  Progress,
  ProgressLabel,
  ProgressValue,
} from "@workspace/ui/components/progress"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { Spinner } from "@workspace/ui/components/spinner"

const CAROUSEL_SLIDES = [
  {
    id: "clean",
    title: "Clean · Hairline",
    detail: "0.5px elevation, unified framing, W = 1.5",
  },
  {
    id: "classic",
    title: "Classic · Nested",
    detail: "Passe-partout tray, concentric 16px/12px radii",
  },
  {
    id: "editorial",
    title: "Editorial · Outboard",
    detail: "Warm paper canvas, underlined fields, serif headings",
  },
] as const

const RELEASE_ITEMS = [
  {
    id: "bridge",
    title: "CSS Bridge v4 Verified",
    description: "0 !important declarations across 62 vendored components.",
    action: "Inspect",
    Icon: LayersIcon,
  },
  {
    id: "guardrails",
    title: "Guardrails Contrast Pass",
    description: "29/29 WCAG 2.2 + SC 1.4.11 pairs pass with APCA beta.",
    action: "Audit",
    Icon: ShieldCheckIcon,
  },
  {
    id: "registry",
    title: "Universal Registry Export",
    description: "Idempotent shadcn registry-item.json + DTCG 2025.10.",
    action: "Export",
    Icon: SparklesIcon,
  },
] as const

export function SectionMedia({ filter }: { filter: PlaygroundFilterResult }) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <ComponentSlot slug="carousel" filter={filter}>
        <Card>
          <CardHeader>
            <CardTitle>Flagship Deck Carousel</CardTitle>
            <CardDescription>
              Mirrors scroll direction automatically under LTR and RTL.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="px-10">
              <Carousel className="min-w-0">
                <CarouselContent>
                  {CAROUSEL_SLIDES.map((slide) => (
                    <CarouselItem
                      key={slide.id}
                      className="basis-4/5 sm:basis-2/3"
                    >
                      <div className="flex flex-col gap-2 rounded-2xl border border-border bg-muted p-4">
                        <Badge variant="secondary" className="w-fit">
                          Flagship
                        </Badge>
                        <p className="text-sm font-medium">{slide.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {slide.detail}
                        </p>
                      </div>
                    </CarouselItem>
                  ))}
                </CarouselContent>
                <CarouselPrevious />
                <CarouselNext />
              </Carousel>
            </div>
          </CardContent>
        </Card>
      </ComponentSlot>

      <ComponentSlot slug="item" filter={filter}>
        <Card>
          <CardHeader>
            <CardTitle>Release Activity ItemGroup</CardTitle>
            <CardDescription>
              Dense structured rows with icon media, descriptions, and inline
              actions.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ItemGroup>
              {RELEASE_ITEMS.map((entry, index) => (
                <div key={entry.id} role="listitem">
                  {index > 0 && <ItemSeparator />}
                  <Item size="sm">
                    <ItemMedia variant="icon">
                      <entry.Icon />
                    </ItemMedia>
                    <ItemContent>
                      <ItemTitle>{entry.title}</ItemTitle>
                      <ItemDescription>{entry.description}</ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      <Button size="xs" variant="outline">
                        {entry.action}
                      </Button>
                    </ItemActions>
                  </Item>
                </div>
              ))}
            </ItemGroup>
          </CardContent>
        </Card>
      </ComponentSlot>
    </div>
  )
}

export function SectionFeedback({
  filter,
}: {
  filter: PlaygroundFilterResult
}) {
  const [progressValue, setProgressValue] = useState(72)

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Alerts, Badges &amp; Avatars</CardTitle>
          <CardDescription>
            Includes the destructive tint contrast probe, all stock Badge
            variants, and Avatar stacks.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <ComponentSlot slug="alert" filter={filter}>
            <div className="flex flex-col gap-3">
              <Alert>
                <InfoIcon />
                <AlertTitle>Clean Preset Active</AlertTitle>
                <AlertDescription>
                  Zero custom Host presets registered; PresetSelect leads with
                  Flagship.
                </AlertDescription>
                <AlertAction>
                  <Button size="xs" variant="outline">
                    Notes
                  </Button>
                </AlertAction>
              </Alert>

              <Alert variant="destructive">
                <CircleAlertIcon />
                <AlertTitle>Destructive Tint Contrast Probe</AlertTitle>
                <AlertDescription>
                  Verifies destructive ink legibility on tinted destructive
                  backgrounds in both light and dark modes.
                </AlertDescription>
              </Alert>
            </div>
          </ComponentSlot>

          <ComponentSlot slug="badge" filter={filter}>
            <div className="flex flex-wrap items-center gap-2">
              <Badge>Default</Badge>
              <Badge variant="secondary">Secondary</Badge>
              <Badge variant="outline">Outline</Badge>
              <Badge variant="ghost">Ghost</Badge>
              <Badge variant="destructive">Destructive</Badge>
              <Badge variant="link">Link</Badge>
              <Badge>
                <CheckCircle2Icon data-icon="inline-start" />
                62 / 62 verified
              </Badge>
            </div>
          </ComponentSlot>

          <ComponentSlot slug="avatar" filter={filter}>
            <div className="flex flex-wrap items-center gap-4">
              <Avatar size="sm">
                <AvatarFallback>CL</AvatarFallback>
              </Avatar>
              <Avatar>
                <AvatarFallback>ED</AvatarFallback>
                <AvatarBadge />
              </Avatar>
              <Avatar size="lg">
                <AvatarFallback>IK</AvatarFallback>
              </Avatar>
              <AvatarGroup>
                <Avatar>
                  <AvatarFallback>AL</AvatarFallback>
                </Avatar>
                <Avatar>
                  <AvatarFallback>GH</AvatarFallback>
                </Avatar>
                <Avatar>
                  <AvatarFallback>KJ</AvatarFallback>
                </Avatar>
                <AvatarGroupCount>+4</AvatarGroupCount>
              </AvatarGroup>
            </div>
          </ComponentSlot>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Progress, Motion-Aware Skeleton &amp; Spinner</CardTitle>
          <CardDescription>
            Skeleton pauses automatically when Motion is switched to instant.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <ComponentSlot slug="progress" filter={filter}>
            <div className="flex flex-col gap-3">
              <Progress value={progressValue}>
                <ProgressLabel>Token Audit Progress</ProgressLabel>
                <ProgressValue />
              </Progress>
              <div className="flex flex-wrap gap-2">
                {[25, 72, 100].map((val) => (
                  <Button
                    key={val}
                    size="xs"
                    variant={progressValue === val ? "default" : "outline"}
                    onClick={() => setProgressValue(val)}
                  >
                    {val}%
                  </Button>
                ))}
              </div>
            </div>
          </ComponentSlot>

          <ComponentSlot slug="skeleton" filter={filter}>
            <div className="flex items-center gap-3">
              <Skeleton className="size-12 shrink-0" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            </div>
          </ComponentSlot>

          <ComponentSlot slug="spinner" filter={filter}>
            <div className="flex flex-wrap items-center gap-4">
              <Spinner className="size-3" />
              <Spinner />
              <Spinner className="size-6" />
              <Button size="sm" disabled>
                <Spinner data-icon="inline-start" />
                Auditing tokens
              </Button>
            </div>
          </ComponentSlot>
        </CardContent>
      </Card>
    </div>
  )
}
