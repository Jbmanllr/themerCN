"use client"

import {
  ChevronsUpDownIcon,
  InfoIcon,
  LayersIcon,
  PanelLeftIcon,
} from "lucide-react"
import { useState } from "react"

import { useCanvasLayout } from "@/components/playground/canvas-layout-context"
import { EscapeHatchesCard } from "@/components/playground/escape-hatches-card"
import { LiveThemeIsland } from "@/components/playground/live-theme-island"
import { CardSurface } from "@/components/primitives/card-surface"
import { frameProps } from "@/components/primitives/frame-props"
import { ItemBody } from "@/components/primitives/item-body"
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
  SCOPE_CASCADE_COMPONENTS,
  TIER2_FAMILY_PREFIXES,
  TIER3_COMPONENT_PREFIXES,
  type ScopeCascadeComponentId,
} from "@/lib/architecture-catalog"
import { useLiveDocumentTheme } from "@/lib/live-theme-attrs"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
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
import { Input } from "@workspace/ui/components/input"
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemHeader,
  ItemMedia,
  ItemTitle,
} from "@workspace/ui/components/item"
import { Kbd, KbdGroup } from "@workspace/ui/components/kbd"
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
} from "@workspace/ui/components/sidebar"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"
import { cn } from "@workspace/ui/lib/utils"

function isScopeCascadeComponentId(
  value: string | undefined
): value is ScopeCascadeComponentId {
  return (
    value === "card" ||
    value === "section" ||
    value === "button" ||
    value === "badge" ||
    value === "input" ||
    value === "alert" ||
    value === "dialog"
  )
}

export function SectionScopes() {
  const theme = useLiveDocumentTheme()
  const { gridGapClass, resolveCols } = useCanvasLayout()
  const [selectedScopeId, setSelectedScopeId] =
    useState<ScopeCascadeComponentId>("card")
  const [sidebarScopeRecipe, setSidebarScopeRecipe] = useState<
    "nested" | "open"
  >("nested")

  const activeScope =
    SCOPE_CASCADE_COMPONENTS.find((item) => item.id === selectedScopeId) ??
    SCOPE_CASCADE_COMPONENTS[0]

  return (
    <section
      id="sec-scopes"
      aria-labelledby="sec-scopes-heading"
      className={cn("flex min-w-0 scroll-mt-20 flex-col", gridGapClass)}
    >
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-3">
        <div className="flex flex-col gap-1">
          <h2
            id="sec-scopes-heading"
            className="font-heading text-xl font-medium tracking-tight"
          >
            Scopes, Isolation &amp; Mode Islands
          </h2>
          <p className="max-w-3xl text-sm text-muted-foreground">
            Trace how Global, Family, Component, and Instance tokens cascade
            without leaking, how local framing stays isolated, and how live Mode
            Islands coexist on one page.
          </p>
        </div>
        <Badge variant="outline">
          {TIER2_FAMILY_PREFIXES.length} Families ·{" "}
          {TIER3_COMPONENT_PREFIXES.length} Components
        </Badge>
      </div>

      {/* Sub-section A: Interactive Scope Cascade & Tier 3 Inspector Stage */}
      <div
        className={cn(
          "grid grid-cols-[minmax(0,1fr)] items-start lg:grid-cols-12",
          gridGapClass
        )}
      >
        <div className="flex min-w-0 flex-col gap-4 rounded-2xl border border-border bg-card p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-col gap-0.5">
              <h3 className="font-heading text-base font-medium text-foreground">
                Four-Tier Scope Cascade
              </h3>
              <p className="text-xs text-muted-foreground">
                Pick a primitive to inspect its inheritance ladder from global
                Theme tokens down to call-site overrides.
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <span>Inspector</span>
              <KbdGroup aria-label="Toggle Inspector shortcut: Control I">
                <Kbd>⌃</Kbd>
                <Kbd>I</Kbd>
              </KbdGroup>
            </div>
          </div>

          <ToggleGroup
            variant="outline"
            size="sm"
            spacing={0}
            value={[selectedScopeId]}
            onValueChange={(next) => {
              const picked = next[0]
              if (isScopeCascadeComponentId(picked)) {
                setSelectedScopeId(picked)
              }
            }}
            aria-label="Inspect component scope cascade"
            className="flex-wrap"
          >
            {SCOPE_CASCADE_COMPONENTS.map((comp) => (
              <ToggleGroupItem key={comp.id} value={comp.id}>
                {comp.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>

          {activeScope && (
            <div
              data-testid="scope-cascade-ladder"
              className="flex flex-col gap-3"
            >
              <p className="text-xs leading-relaxed text-muted-foreground">
                {activeScope.summary}
              </p>

              <ol className="flex flex-col divide-y divide-border overflow-hidden rounded-xl border border-border bg-background">
                <li className="flex flex-col gap-1.5 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-foreground">
                      1. Global Theme
                    </span>
                    <Badge variant="outline">All components</Badge>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeScope.globalTokens.map((token) => (
                      <code
                        key={token}
                        className="rounded-md border border-border bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground"
                      >
                        {token}
                      </code>
                    ))}
                  </div>
                </li>

                <li className="flex flex-col gap-1.5 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-foreground">
                      2. Tier 2 Family · {activeScope.familyLabel}
                    </span>
                    <code className="font-mono text-xs text-muted-foreground">
                      {activeScope.familyPrefix}
                    </code>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeScope.familyTokens.map((token) => (
                      <code
                        key={token}
                        className="rounded-md border border-border bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground"
                      >
                        {token}
                      </code>
                    ))}
                  </div>
                </li>

                <li className="flex flex-col gap-1.5 bg-muted/40 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-foreground">
                      3. Tier 3 Component · {activeScope.label}
                    </span>
                    <code className="font-mono text-xs font-medium text-foreground">
                      {activeScope.componentPrefix}
                    </code>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeScope.componentTokens.map((token) => (
                      <code
                        key={token}
                        className="rounded-md border border-border bg-background px-1.5 py-0.5 font-mono text-xs text-foreground"
                      >
                        {token}
                      </code>
                    ))}
                  </div>
                </li>

                <li className="flex flex-col gap-1.5 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-foreground">
                      4. Instance Override
                    </span>
                    <code className="font-mono text-xs text-muted-foreground">
                      {activeScope.slotHook}
                    </code>
                  </div>
                  <code className="overflow-x-auto rounded-md border border-border bg-muted px-2 py-1 font-mono text-xs text-foreground">
                    {activeScope.instanceExample}
                  </code>
                </li>
              </ol>

              <div className="rounded-xl border border-border bg-background px-3.5 py-2.5">
                <Collapsible>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-foreground">
                      All {TIER2_FAMILY_PREFIXES.length} Family &amp;{" "}
                      {TIER3_COMPONENT_PREFIXES.length} Component Prefixes
                    </span>
                    <CollapsibleTrigger
                      render={
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          aria-label="Toggle full prefix catalog"
                        />
                      }
                    >
                      <ChevronsUpDownIcon />
                    </CollapsibleTrigger>
                  </div>
                  <CollapsibleContent>
                    <div className="mt-3 flex flex-col gap-3 border-t border-border pt-3">
                      <div className="flex flex-col gap-1.5">
                        <span className="text-xs text-muted-foreground">
                          Tier 2 Component Families (plural prefixes)
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {TIER2_FAMILY_PREFIXES.map((family) => (
                            <code
                              key={family.id}
                              className="rounded-md border border-border bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground"
                            >
                              {family.prefix}
                            </code>
                          ))}
                        </div>
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <span className="text-xs text-muted-foreground">
                          Tier 3 Curated Components (singular prefixes)
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {TIER3_COMPONENT_PREFIXES.map((comp) => (
                            <code
                              key={comp.id}
                              className="rounded-md border border-border bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground"
                            >
                              {comp.prefix}
                            </code>
                          ))}
                        </div>
                      </div>
                    </div>
                  </CollapsibleContent>
                </Collapsible>
              </div>
            </div>
          )}
        </div>

        {/* Live Inspector Stage: global-inheriting <Section> + <SectionSurface> + all 7 Tier 3 probes */}
        <Section
          data-testid="playground-section-global"
          size="sm"
          className="min-w-0 lg:col-span-5"
        >
          <SectionSurface>
            <SectionHeader>
              <SectionTitle>Live Scope &amp; Inspector Stage</SectionTitle>
              <SectionDescription>
                Follows global Container Framing live. Activate Inspector (
                <code className="font-mono">Ctrl+I</code>) and click any probe
                below to open its Scope Drawer.
              </SectionDescription>
              <SectionAction>
                <Badge variant="secondary">Tier 3</Badge>
              </SectionAction>
            </SectionHeader>
            <SectionBody className="flex flex-col gap-3">
              <Card size="sm" data-testid="tier3-probe-card">
                <CardContent className="flex flex-wrap items-center gap-2">
                  <Button
                    size="xs"
                    type="button"
                    data-testid="tier3-probe-button"
                  >
                    Button
                  </Button>
                  <Badge variant="secondary" data-testid="tier3-probe-badge">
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
                      <DialogHeader className="pe-8">
                        <DialogTitle>Dialog Scope Probe</DialogTitle>
                        <DialogDescription>
                          Scoped via singular{" "}
                          <code className="font-mono">--dialog-*</code> tokens
                          beneath{" "}
                          <code className="font-mono">--overlays-*</code>{" "}
                          without affecting Sheets or Popovers.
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
                <AlertTitle>Alert Scope Probe</AlertTitle>
                <AlertDescription>
                  Click any control with the Inspector to inspect its live
                  Component Override cascade.
                </AlertDescription>
              </Alert>
            </SectionBody>
          </SectionSurface>
          <SectionFooter className="justify-between text-xs text-muted-foreground">
            <span>
              <code className="font-mono">--section-*</code> · 7 live scopes
            </span>
            <Badge variant="outline">Global framing</Badge>
          </SectionFooter>
        </Section>
      </div>

      {/* Sub-section B: Self-Only Isolation & Asymmetric Framing */}
      <div
        className={cn(
          "grid items-start",
          resolveCols("grid-cols-[minmax(0,1fr)] lg:grid-cols-2"),
          gridGapClass
        )}
      >
        <Section
          data-testid="playground-section-open-isolation"
          size="sm"
          className="min-w-0"
          {...frameProps("open")}
        >
          <SectionHeader>
            <SectionTitle>Self-Only Section Isolation</SectionTitle>
            <SectionDescription>
              Local{" "}
              <code className="font-mono">frameProps(&quot;open&quot;)</code>{" "}
              applies strictly to this outer Section; child Cards keep
              inheriting global{" "}
              <code className="font-mono">{theme.framing}</code> live.
            </SectionDescription>
            <SectionAction>
              <Badge variant="outline">open</Badge>
            </SectionAction>
          </SectionHeader>
          <SectionBody className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
            <Card
              size="sm"
              className="min-w-0"
              data-testid="open-isolation-child-card-1"
            >
              <CardHeader>
                <CardTitle>Inheriting Card A</CardTitle>
                <CardDescription>
                  Follows global Container Framing live with no leakage from the
                  parent open Section.
                </CardDescription>
              </CardHeader>
            </Card>
            <Card
              size="sm"
              className="min-w-0"
              data-testid="open-isolation-child-card-2"
            >
              <CardHeader>
                <CardTitle>Inheriting Card B</CardTitle>
                <CardDescription>
                  Switch global framing in the Themer to see both cards adapt
                  while this Section stays open.
                </CardDescription>
              </CardHeader>
            </Card>
          </SectionBody>
        </Section>

        <Card
          data-testid="playground-card-asymmetric"
          size="sm"
          className="min-w-0"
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
                Composes{" "}
                <code className="font-mono">
                  e-nested h-integrated f-nested
                </code>{" "}
                so the header and body share one seamless plane while the footer
                rests inside the recessed tray.
              </CardDescription>
              <CardAction>
                <Badge variant="secondary">Asymmetric</Badge>
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              <p className="text-xs leading-relaxed text-muted-foreground">
                Wrapping contiguous integrated slots inside{" "}
                <code className="font-mono">&lt;CardSurface&gt;</code> keeps
                concentric inner radii, focus outlines, and shadows intact
                across every Finish profile.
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
      </div>

      <Card size="sm" className="min-w-0">
        <CardHeader>
          <CardTitle>Self-Only Sidebar &amp; Item Isolation</CardTitle>
          <CardDescription>
            Local{" "}
            <code className="font-mono">
              frameProps(&quot;{sidebarScopeRecipe}&quot;)
            </code>{" "}
            on <code className="font-mono">&lt;Sidebar&gt;</code> and{" "}
            <code className="font-mono">frameProps(&quot;segmented&quot;)</code>{" "}
            on <code className="font-mono">&lt;Item&gt;</code> match strictly{" "}
            <code className="font-mono">:where(:scope)</code> without leaking to
            nested items or sibling cards.
          </CardDescription>
          <CardAction>
            <ToggleGroup
              aria-label="Self-scoped sidebar framing"
              variant="outline"
              size="sm"
              spacing={0}
              value={[sidebarScopeRecipe]}
              onValueChange={(next) => {
                const picked = next[0]
                if (picked === "nested" || picked === "open") {
                  setSidebarScopeRecipe(picked)
                }
              }}
            >
              <ToggleGroupItem value="nested">Nested</ToggleGroupItem>
              <ToggleGroupItem value="open">Open</ToggleGroupItem>
            </ToggleGroup>
          </CardAction>
        </CardHeader>
        <CardContent>
          <div
            className={cn(
              "grid items-start",
              resolveCols("grid-cols-[minmax(0,1fr)] md:grid-cols-2"),
              gridGapClass
            )}
          >
            <div className="min-w-0 overflow-hidden rounded-xl border border-border">
              <SidebarProvider defaultOpen className="min-h-0 w-full">
                <Sidebar
                  collapsible="none"
                  data-testid="playground-sidebar-self-scope"
                  className="w-full"
                  {...frameProps(sidebarScopeRecipe)}
                >
                  <SidebarHeader>
                    <div className="flex items-center justify-between gap-2 px-1 text-xs font-medium">
                      <span className="inline-flex items-center gap-1.5">
                        <PanelLeftIcon className="size-3.5" />
                        Self-Scoped Sidebar
                      </span>
                      <Badge variant="outline">{sidebarScopeRecipe}</Badge>
                    </div>
                  </SidebarHeader>
                  <SidebarContent>
                    <SidebarGroup>
                      <SidebarGroupLabel>Self-only scope</SidebarGroupLabel>
                      <SidebarGroupContent>
                        <SidebarMenu>
                          <SidebarMenuItem>
                            <SidebarMenuButton isActive size="sm">
                              <span>Tokens &amp; Axes</span>
                            </SidebarMenuButton>
                          </SidebarMenuItem>
                          <SidebarMenuItem>
                            <SidebarMenuButton size="sm">
                              <span>Export Registry</span>
                            </SidebarMenuButton>
                          </SidebarMenuItem>
                        </SidebarMenu>
                      </SidebarGroupContent>
                    </SidebarGroup>
                  </SidebarContent>
                </Sidebar>
              </SidebarProvider>
            </div>

            <Item
              size="sm"
              data-testid="playground-item-self-scope"
              className="min-w-0"
              {...frameProps("segmented")}
            >
              <ItemHeader>
                <span className="text-xs font-medium text-muted-foreground">
                  Self-Scoped Item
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
                    Opt-in framing stays strictly on this row without altering
                    sibling cards or the global frame tuple.
                  </ItemDescription>
                </ItemContent>
              </ItemBody>
            </Item>
          </div>
        </CardContent>
      </Card>

      {/* Sub-section C: Live Theme Island */}
      <LiveThemeIsland />

      {/* Sub-section D: Escape Hatches */}
      <EscapeHatchesCard />
    </section>
  )
}
