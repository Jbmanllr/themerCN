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

import { useCanvasLayout } from "@/components/playground/canvas-layout-context"
import { ComponentSlot } from "@/components/playground/component-slot"
import {
  AdaptiveSectionSlots,
  SectionFramingSelect,
  resolveEffectiveSectionFraming,
} from "@/components/playground/playground-section"
import { frameProps } from "@/components/primitives/frame-props"
import { ItemBody } from "@/components/primitives/item-body"
import {
  Section,
  SectionAction,
  SectionBody,
  SectionDescription,
  SectionHeader,
  SectionTitle,
} from "@/components/primitives/section"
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
  ItemFooter,
  ItemGroup,
  ItemHeader,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
} from "@workspace/ui/components/item"
import {
  Progress,
  ProgressLabel,
  ProgressValue,
} from "@workspace/ui/components/progress"
import { Separator } from "@workspace/ui/components/separator"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { Spinner } from "@workspace/ui/components/spinner"
import { cn } from "@workspace/ui/lib/utils"

const CAROUSEL_SLIDES = [
  {
    id: "clean",
    title: "Clean · Hairline",
    detail: "Crisp hairline edges, unified framing, and neutral restraint.",
  },
  {
    id: "classic",
    title: "Classic · Nested",
    detail: "Recessed tray framing with concentric inner corners.",
  },
  {
    id: "editorial",
    title: "Editorial · Outboard",
    detail: "Warm paper canvas, underlined fields, and serif headings.",
  },
] as const

const RELEASE_ITEMS = [
  {
    id: "bridge",
    title: "CSS Bridge Verified",
    description:
      "Styles all 62 stock components without editing vendored code.",
    action: "Inspect",
    Icon: LayersIcon,
  },
  {
    id: "guardrails",
    title: "Contrast Guardrails Pass",
    description:
      "All 29 light and dark color pairs pass WCAG 2.2 AA with APCA guidance.",
    action: "Audit",
    Icon: ShieldCheckIcon,
  },
  {
    id: "registry",
    title: "Universal Registry Export",
    description:
      "Exports idempotent shadcn registry items and W3C DTCG tokens.",
    action: "Export",
    Icon: SparklesIcon,
  },
] as const

export function SectionMedia({
  filter,
  direction = "ltr",
}: {
  filter: PlaygroundFilterResult
  direction?: "ltr" | "rtl"
}) {
  const {
    gridGapClass,
    resolveCols,
    sectionFraming,
    sectionOverrides,
    sectionSize,
  } = useCanvasLayout()
  const effectiveMediaFraming = resolveEffectiveSectionFraming(
    sectionFraming,
    Object.hasOwn(sectionOverrides, "sec-media")
      ? sectionOverrides["sec-media"]
      : undefined
  )

  return (
    <div
      className={cn(
        "grid",
        gridGapClass,
        resolveCols("grid-cols-[minmax(0,1fr)] lg:grid-cols-2")
      )}
    >
      <ComponentSlot slug="carousel" filter={filter}>
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Flagship Preset Carousel</CardTitle>
            <CardDescription>
              Keyboard and arrow-controlled slide deck that mirrors scroll
              direction automatically under LTR and RTL.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="px-10">
              <Carousel opts={{ direction }} className="min-w-0">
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
        <Section
          data-testid="playground-section-items"
          size={sectionSize}
          framing={
            effectiveMediaFraming !== undefined
              ? { base: effectiveMediaFraming }
              : undefined
          }
          className="min-w-0"
        >
          <AdaptiveSectionSlots
            composition={effectiveMediaFraming}
            header={
              <SectionHeader>
                <SectionTitle>Release Activity</SectionTitle>
                <SectionDescription>
                  Structured list rows alongside an opted-in segmented item
                  using ItemBody to preserve horizontal alignment.
                </SectionDescription>
                <SectionAction>
                  <SectionFramingSelect
                    sectionId="sec-media"
                    label="Media & Lists"
                  />
                </SectionAction>
              </SectionHeader>
            }
            body={
              <SectionBody>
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

                  <div role="listitem">
                    <ItemSeparator />
                    <Item
                      size="sm"
                      data-testid="playground-item-body-demo"
                      {...frameProps("segmented")}
                    >
                      <ItemHeader>
                        <span className="text-xs font-medium text-muted-foreground">
                          Segmented Item · Opt-in framing
                        </span>
                        <Badge variant="secondary">ItemBody</Badge>
                      </ItemHeader>
                      <ItemBody>
                        <ItemMedia variant="icon">
                          <LayersIcon />
                        </ItemMedia>
                        <ItemContent>
                          <ItemTitle>Horizontal Row Preserved</ItemTitle>
                          <ItemDescription>
                            ItemBody keeps media, text, and actions aligned in a
                            row while the outer Item renders segmented header
                            and footer bands.
                          </ItemDescription>
                        </ItemContent>
                        <ItemActions>
                          <Button size="xs" variant="outline">
                            Inspect
                          </Button>
                        </ItemActions>
                      </ItemBody>
                      <ItemFooter>
                        <span className="font-mono text-xs text-muted-foreground">
                          e-split h-segmented f-segmented
                        </span>
                        <Badge variant="outline">Self-only</Badge>
                      </ItemFooter>
                    </Item>
                  </div>
                </ItemGroup>
              </SectionBody>
            }
          />
        </Section>
      </ComponentSlot>
    </div>
  )
}

export function SectionFeedback({
  filter,
}: {
  filter: PlaygroundFilterResult
}) {
  const { gridGapClass, resolveCols } = useCanvasLayout()
  const [progressValue, setProgressValue] = useState(72)

  return (
    <div
      className={cn(
        "grid",
        gridGapClass,
        resolveCols("grid-cols-[minmax(0,1fr)] lg:grid-cols-2")
      )}
    >
      <Card className="min-w-0">
        <CardHeader>
          <CardTitle>Alerts, Badges &amp; Avatars</CardTitle>
          <CardDescription>
            Standard and destructive inline alerts, status badge variants, and
            stacked avatar groups.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <ComponentSlot slug="alert" filter={filter}>
            <div className="flex flex-col gap-3">
              <Alert>
                <InfoIcon />
                <AlertTitle>Clean Preset Active</AlertTitle>
                <AlertDescription>
                  The Playground boots on the built-in Clean preset and updates
                  live as you adjust tokens in the Themer.
                </AlertDescription>
                <AlertAction>
                  <Button size="xs" variant="outline">
                    Notes
                  </Button>
                </AlertAction>
              </Alert>

              <Alert variant="destructive">
                <CircleAlertIcon />
                <AlertTitle>Destructive Contrast Alert</AlertTitle>
                <AlertDescription>
                  Verifies clear foreground contrast on tinted destructive
                  surfaces in both light and dark modes.
                </AlertDescription>
              </Alert>
            </div>
          </ComponentSlot>

          <Separator />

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

          <Separator />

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

      <Card className="min-w-0">
        <CardHeader>
          <CardTitle>Progress, Skeleton &amp; Spinner</CardTitle>
          <CardDescription>
            Interactive progress tracking, motion-aware loading placeholders,
            and indeterminate activity spinners.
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

          <Separator />

          <ComponentSlot slug="skeleton" filter={filter}>
            <div className="flex items-center gap-3">
              <Skeleton className="size-12 shrink-0" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            </div>
          </ComponentSlot>

          <Separator />

          <ComponentSlot slug="spinner" filter={filter}>
            <div className="flex flex-wrap items-center gap-4">
              <Spinner className="size-3" />
              <Spinner />
              <Spinner className="size-6" />
              <Button size="sm" disabled>
                <Spinner data-icon="inline-start" aria-hidden />
                Auditing tokens
              </Button>
            </div>
          </ComponentSlot>
        </CardContent>
      </Card>
    </div>
  )
}
