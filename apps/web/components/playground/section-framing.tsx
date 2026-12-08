"use client"

import { ChevronsUpDownIcon, InfoIcon, LayersIcon } from "lucide-react"
import { useState } from "react"

import { ComponentSlot } from "@/components/playground/component-slot"
import { EscapeHatchesCard } from "@/components/playground/escape-hatches-card"
import { BentoGrid } from "@/components/primitives/bento-grid"
import { CardSurface } from "@/components/primitives/card-surface"
import { frameProps } from "@/components/primitives/frame-props"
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
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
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
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@workspace/ui/components/dialog"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty"
import { Input } from "@workspace/ui/components/input"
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
                Each specimen applies a canonical three-token{" "}
                <code className="font-mono">frameProps(...)</code>{" "}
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
                  {...frameProps(framing.id)}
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

      {/* Local Primitives & Scoping Composition row (hidden while search filtering; zero duplicate data-component markers) */}
      {!filter.isFiltering && (
        <div className="flex flex-col gap-6">
          <div className="grid items-start gap-4 lg:grid-cols-3">
            {/* 1. Global-inheriting <Section> + <SectionSurface> + curated Tier 3 Inspector probes */}
            <Section
              data-testid="playground-section-global"
              size="sm"
              className="lg:col-span-1"
            >
              <SectionSurface>
                <SectionHeader>
                  <SectionTitle>Global &lt;Section&gt; + Tier 3</SectionTitle>
                  <SectionDescription>
                    Inherits global framing live and embeds curated Tier 3
                    Inspector probes.
                  </SectionDescription>
                  <SectionAction>
                    <Badge variant="secondary">Tier 3</Badge>
                  </SectionAction>
                </SectionHeader>
                <SectionBody className="flex flex-col gap-3">
                  <Card size="sm" data-testid="tier3-probe-card">
                    <CardContent className="flex flex-wrap items-center gap-2">
                      <Button size="xs" data-testid="tier3-probe-button">
                        Button
                      </Button>
                      <Badge
                        variant="secondary"
                        data-testid="tier3-probe-badge"
                      >
                        Badge
                      </Badge>
                      <Dialog>
                        <DialogTrigger
                          render={
                            <Button
                              size="xs"
                              variant="outline"
                              data-testid="tier3-probe-dialog-trigger"
                            />
                          }
                        >
                          Dialog
                        </DialogTrigger>
                        <DialogContent>
                          <DialogHeader>
                            <DialogTitle>Tier 3 Dialog Probe</DialogTitle>
                            <DialogDescription>
                              Scoped via singular --dialog-* tokens beneath
                              --overlays-*.
                            </DialogDescription>
                          </DialogHeader>
                          <DialogFooter>
                            <DialogClose render={<Button size="sm" />}>
                              Close
                            </DialogClose>
                          </DialogFooter>
                        </DialogContent>
                      </Dialog>
                    </CardContent>
                  </Card>
                  <Input
                    aria-label="Tier 3 input probe"
                    data-testid="tier3-probe-input"
                    defaultValue="--input-radius"
                    readOnly
                  />
                  <Alert data-testid="tier3-probe-alert">
                    <InfoIcon />
                    <AlertTitle>Tier 3 Alert Probe</AlertTitle>
                    <AlertDescription>
                      Click any probe with the Inspector to jump directly to its
                      Component Override scope.
                    </AlertDescription>
                  </Alert>
                </SectionBody>
              </SectionSurface>
              <SectionFooter className="justify-between text-xs text-muted-foreground">
                <span>--section-* · 7 Tier 3 scopes</span>
                <Badge variant="outline">Global framing</Badge>
              </SectionFooter>
            </Section>

            {/* 2. Asymmetric <CardSurface> specimen (e-nested h-integrated f-nested) */}
            <Card
              data-testid="playground-card-asymmetric"
              size="sm"
              {...frameProps({
                base: "nested",
                header: "integrated",
                footer: "nested",
              })}
            >
              <CardSurface>
                <CardHeader>
                  <CardTitle>Asymmetric CardSurface</CardTitle>
                  <CardDescription>
                    <code className="font-mono">
                      e-nested h-integrated f-nested
                    </code>{" "}
                    — header + content share one seamless plane while the footer
                    sits in the recessed tray.
                  </CardDescription>
                  <CardAction>
                    <Badge variant="secondary">Asymmetric</Badge>
                  </CardAction>
                </CardHeader>
                <CardContent className="flex flex-col gap-2">
                  <p className="text-xs text-muted-foreground">
                    Contrasts directly with symmetric{" "}
                    <code className="font-mono">nested</code> above using zero{" "}
                    <code className="font-mono">clip-path</code> hacks.
                  </p>
                </CardContent>
              </CardSurface>
              <CardFooter className="justify-between gap-2">
                <span className="text-xs text-muted-foreground">
                  Recessed tray footer
                </span>
                <Badge variant="outline">frameProps(base)</Badge>
              </CardFooter>
            </Card>

            {/* 3. Self-only scoping isolation: <Section {...frameProps("open")}> wrapping global-inheriting stock Cards */}
            <Section
              data-testid="playground-section-open-isolation"
              size="sm"
              {...frameProps("open")}
            >
              <SectionHeader>
                <SectionTitle>Open Section Scoping Isolation</SectionTitle>
                <SectionDescription>
                  Local{" "}
                  <code className="font-mono">
                    frameProps(&quot;open&quot;)
                  </code>{" "}
                  applies strictly to this &lt;Section&gt;; child Cards keep
                  inheriting global Theme framing.
                </SectionDescription>
              </SectionHeader>
              <SectionBody className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                <Card size="sm" data-testid="open-isolation-child-card-1">
                  <CardHeader>
                    <CardTitle>Inheriting Card A</CardTitle>
                    <CardDescription>
                      Follows live global Theme framing unaffected by parent
                      open Section.
                    </CardDescription>
                  </CardHeader>
                </Card>
                <Card size="sm" data-testid="open-isolation-child-card-2">
                  <CardHeader>
                    <CardTitle>Inheriting Card B</CardTitle>
                    <CardDescription>
                      Self-only @scope isolation prevents cross-scale leakage.
                    </CardDescription>
                  </CardHeader>
                </Card>
              </SectionBody>
            </Section>
          </div>

          <EscapeHatchesCard />
        </div>
      )}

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
                <span>5 Domains</span>
                <Separator orientation="vertical" />
                <span>Tier 2 Families</span>
                <Separator orientation="vertical" />
                <span>Tier 3 Components</span>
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
                    R_inner subtracts framePad + borderWidth from R_outer via
                    local CSS calc() while preserving sharp 0px corners when
                    radius is zero.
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
                  <p>
                    &lt;= 19 data-ui-* attributes stamped before first paint (16
                    base + conditional shell, polarity, and families)
                  </p>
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
                <EmptyTitle>
                  No Family &amp; Component Overrides active
                </EmptyTitle>
                <EmptyDescription>
                  All 10 Component Families and 17 curated Tier 3 components
                  inherit global Clean tokens with zero extra boilerplate CSS
                  emitted.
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
                        "Use Family & Component Override chips or Inspector click-to-jump to scope tokens in the 320px Scope Drawer.",
                      type: "info",
                    })
                  }
                >
                  Preview Scope Drawer tip
                </Button>
              </EmptyContent>
            </Empty>
          </ComponentSlot>
        </div>
      </BentoGrid>
    </div>
  )
}
