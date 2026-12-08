"use client"

import { ChevronsUpDownIcon, LayersIcon } from "lucide-react"
import { useState } from "react"

import { ComponentSlot } from "@/components/playground/component-slot"
import { BentoGrid } from "@/components/primitives/bento-grid"
import { CardSurface } from "@/components/primitives/card-surface"
import { Well } from "@/components/primitives/well"
import {
  CONTAINER_FRAMINGS,
  type ContainerFramingId,
  type PlaygroundFilterResult,
} from "@/lib/design-system"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@workspace/ui/components/accordion"
import { AspectRatio } from "@workspace/ui/components/aspect-ratio"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@workspace/ui/components/collapsible"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty"
import { Separator } from "@workspace/ui/components/separator"
import { toast } from "@workspace/ui/components/toast"

export function SectionFraming({ filter }: { filter: PlaygroundFilterResult }) {
  const [selectedFraming, setSelectedFraming] =
    useState<ContainerFramingId>("unified")

  return (
    <div className="flex flex-col gap-6">
      <ComponentSlot slug="card" filter={filter}>
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-medium">All 8 Container Framings</h3>
              <p className="text-xs text-muted-foreground">
                Each specimen applies a local{" "}
                <code className="font-mono">data-ui-framing</code>{" "}
                <code className="font-mono">@scope</code> override;{" "}
                <code className="font-mono">nested</code>,{" "}
                <code className="font-mono">detached</code>, and{" "}
                <code className="font-mono">sleeve</code> compose{" "}
                <code className="font-mono">&lt;CardSurface&gt;</code>.
              </p>
            </div>
            <Badge variant="outline">Active focus: {selectedFraming}</Badge>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {CONTAINER_FRAMINGS.map((framing) => {
              const isSelected = selectedFraming === framing.id
              const header = (
                <CardHeader>
                  <CardTitle>{framing.label}</CardTitle>
                  <CardDescription>{framing.summary}</CardDescription>
                  <CardAction>
                    <Badge variant={isSelected ? "default" : "secondary"}>
                      {framing.usesCardSurface ? "CardSurface" : "Universal"}
                    </Badge>
                  </CardAction>
                </CardHeader>
              )
              const body = (
                <CardContent>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">Release gate</span>
                    <span className="font-mono font-medium tabular-nums">
                      99.4%
                    </span>
                  </div>
                </CardContent>
              )

              return (
                <div
                  key={framing.id}
                  data-framing-demo={framing.id}
                  data-ui-framing={framing.id}
                >
                  <Card size="sm">
                    {framing.usesCardSurface ? (
                      <CardSurface>
                        {header}
                        {body}
                      </CardSurface>
                    ) : (
                      <>
                        {header}
                        {body}
                      </>
                    )}
                    <CardFooter className="justify-between gap-2">
                      <span className="text-xs text-muted-foreground">
                        {framing.id}
                      </span>
                      <Button
                        size="xs"
                        variant={isSelected ? "default" : "outline"}
                        onClick={() => setSelectedFraming(framing.id)}
                      >
                        {isSelected ? "Focused" : "Inspect"}
                      </Button>
                    </CardFooter>
                  </Card>
                </div>
              )
            })}
          </div>
        </div>
      </ComponentSlot>

      <BentoGrid
        variant="seamless"
        marks
        className="grid-cols-1 md:grid-cols-2 xl:grid-cols-3"
      >
        <div className="flex flex-col gap-4 bg-card p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-medium">
              &lt;Well data-depth=&quot;sunken&quot;&gt;
            </h3>
            <Badge variant="outline">Local Primitive</Badge>
          </div>
          <Well>
            <p className="text-sm font-medium">Recessed Telemetry Cavity</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Propagates <code className="font-mono">--ui-surface-current</code>{" "}
              to <code className="font-mono">--surface-well</code>, auto-dashes
              under graphic Finish (Law 2), and adds rim lift on black-floor
              dark canvases (Law 4).
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Badge variant="secondary">ΔL +0.049</Badge>
              <Badge variant="outline">W = 1.5</Badge>
            </div>
          </Well>

          <ComponentSlot slug="separator" filter={filter}>
            <div className="flex flex-col gap-2">
              <Separator />
              <div className="flex h-5 items-center gap-3 text-xs text-muted-foreground">
                <span>Layer 1 Tokens</span>
                <Separator orientation="vertical" />
                <span>Layer 2 Axes</span>
                <Separator orientation="vertical" />
                <span>Layer 3 Overrides</span>
              </div>
            </div>
          </ComponentSlot>

          <ComponentSlot slug="aspect-ratio" filter={filter}>
            <AspectRatio ratio={16 / 6}>
              <div className="flex size-full items-center justify-between rounded-xl border border-border bg-muted p-4">
                <div>
                  <p className="text-sm font-medium">AspectRatio 16:6</p>
                  <p className="text-xs text-muted-foreground">
                    Concentric inner radius surface frame
                  </p>
                </div>
                <Badge>Clean</Badge>
              </div>
            </AspectRatio>
          </ComponentSlot>
        </div>

        <div className="flex flex-col gap-4 bg-card p-5">
          <ComponentSlot slug="accordion" filter={filter}>
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-medium">Accordion</h3>
              <Accordion defaultValue={["bridge"]}>
                <AccordionItem value="bridge">
                  <AccordionTrigger>
                    Why does packages/ui stay untouched?
                  </AccordionTrigger>
                  <AccordionContent>
                    The CSS Bridge styles all 62 vendored base-luma slots from
                    the consuming side via @layer themer-bridge and
                    non-inheritable @property tokens.
                  </AccordionContent>
                </AccordionItem>
                <AccordionItem value="concentric">
                  <AccordionTrigger>
                    How are concentric radii computed?
                  </AccordionTrigger>
                  <AccordionContent>
                    R_inner subtracts framePad + borderWidth from R_outer while
                    preserving sharp 0px corners when radius is zero.
                  </AccordionContent>
                </AccordionItem>
                <AccordionItem value="guardrails">
                  <AccordionTrigger>
                    What do live Guardrails verify?
                  </AccordionTrigger>
                  <AccordionContent>
                    WCAG 2.2 AA/AAA contrast, SC 1.4.11 non-text boundaries,
                    APCA advisory Lc scores, and concentric radius physics.
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </div>
          </ComponentSlot>

          <ComponentSlot slug="collapsible" filter={filter}>
            <Collapsible defaultOpen className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">
                  Guardrails Audit Summary (3)
                </span>
                <CollapsibleTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Toggle Guardrails summary"
                    />
                  }
                >
                  <ChevronsUpDownIcon />
                </CollapsibleTrigger>
              </div>
              <CollapsibleContent>
                <div className="flex flex-col gap-1.5 text-xs text-muted-foreground">
                  <p>29/29 contrast pairs pass WCAG 2.2 AA &amp; SC 1.4.11</p>
                  <p>0 hard physical contradictions under Law 2</p>
                  <p>16/16 data-ui-* attributes stamped before first paint</p>
                </div>
              </CollapsibleContent>
            </Collapsible>
          </ComponentSlot>
        </div>

        <div className="flex flex-col justify-center bg-card p-5 md:col-span-2 xl:col-span-1">
          <ComponentSlot slug="empty" filter={filter}>
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <LayersIcon />
                </EmptyMedia>
                <EmptyTitle>No Family Overrides active</EmptyTitle>
                <EmptyDescription>
                  All 10 Component Families inherit global Clean tokens with
                  zero extra boilerplate CSS emitted.
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    toast.add({
                      title: "Tip: Open the Themer",
                      description:
                        "Use Override per family chips or Inspector click to scope tokens to one family.",
                      type: "info",
                    })
                  }
                >
                  Preview Family Override tip
                </Button>
              </EmptyContent>
            </Empty>
          </ComponentSlot>
        </div>
      </BentoGrid>
    </div>
  )
}
