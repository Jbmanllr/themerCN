"use client"

import {
  ChevronsUpDownIcon,
  InfoIcon,
  LayersIcon,
  PanelLeftIcon,
} from "lucide-react"
import { useState } from "react"

import { useCanvasLayout } from "@/components/playground/canvas-layout-context"
import { EscapeHatches } from "@/components/playground/escape-hatches-card"
import { LiveThemeIsland } from "@/components/playground/live-theme-island"
import { PlaygroundSection } from "@/components/playground/playground-section"
import { CardSurface } from "@/components/primitives/card-surface"
import { frameProps } from "@/components/primitives/frame-props"
import { ItemBody } from "@/components/primitives/item-body"
import {
  Panel,
  PanelAction,
  PanelBody,
  PanelDescription,
  PanelFooter,
  PanelHeader,
  PanelSurface,
  PanelTitle,
} from "@/components/primitives/panel"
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
    value === "panel" ||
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
    <>
      {/* Band 1: Interactive Scope Cascade & Tier 3 Inspector Stage */}
      <PlaygroundSection
        id="sec-scopes"
        eyebrow="Architecture 06 · Scope Cascade"
        title="Four-Tier Scope Cascade"
        description="Trace how Global, Family, Component, and Instance tokens inherit without leaking, then inspect live Tier 3 probes directly beside the ladder."
        badge="10 Families · 17 Components"
        tone="muted"
        headerAction={
          <div className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <span>Inspector</span>
            <KbdGroup aria-label="Toggle Inspector shortcut: Control I">
              <Kbd>⌃</Kbd>
              <Kbd>I</Kbd>
            </KbdGroup>
          </div>
        }
      >
        <div
          className={cn(
            "grid grid-cols-[minmax(0,1fr)] items-start lg:grid-cols-12",
            gridGapClass
          )}
        >
          <div className="flex min-w-0 flex-col gap-4 lg:col-span-7">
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
                className="flex flex-col gap-4"
              >
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {activeScope.summary}
                </p>

                <ol className="flex flex-col divide-y divide-border/80 border-y border-border/80">
                  <li className="flex flex-col gap-1.5 py-3">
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
                          className="rounded-md border border-border bg-background px-1.5 py-0.5 font-mono text-xs text-foreground"
                        >
                          {token}
                        </code>
                      ))}
                    </div>
                  </li>

                  <li className="flex flex-col gap-1.5 py-3">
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
                          className="rounded-md border border-border bg-background px-1.5 py-0.5 font-mono text-xs text-foreground"
                        >
                          {token}
                        </code>
                      ))}
                    </div>
                  </li>

                  <li className="flex flex-col gap-1.5 py-3">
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

                  <li className="flex flex-col gap-1.5 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-foreground">
                        4. Instance Override
                      </span>
                      <code className="font-mono text-xs text-muted-foreground">
                        {activeScope.slotHook}
                      </code>
                    </div>
                    <code className="overflow-x-auto rounded-md border border-border bg-background px-2 py-1 font-mono text-xs text-foreground">
                      {activeScope.instanceExample}
                    </code>
                  </li>
                </ol>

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
                    <div className="mt-3 flex flex-col gap-3 border-t border-border/70 pt-3">
                      <div className="flex flex-col gap-1.5">
                        <span className="text-xs text-muted-foreground">
                          Tier 2 Component Families (plural prefixes)
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {TIER2_FAMILY_PREFIXES.map((family) => (
                            <code
                              key={family.id}
                              className="rounded-md border border-border bg-background px-1.5 py-0.5 font-mono text-xs text-foreground"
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
                              className="rounded-md border border-border bg-background px-1.5 py-0.5 font-mono text-xs text-foreground"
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
            )}
          </div>

          {/* Live Inspector Stage: global-inheriting <Panel> + <PanelSurface> + all 7 Tier 3 probes */}
          <Panel
            data-testid="playground-panel-global"
            size="sm"
            className="min-w-0 lg:col-span-5"
          >
            <PanelSurface>
              <PanelHeader>
                <PanelTitle>Live Scope &amp; Inspector Stage</PanelTitle>
                <PanelDescription>
                  Follows global Container Framing live. Activate Inspector (
                  <code className="font-mono">Ctrl+I</code>) and click any probe
                  below to open its Scope Drawer.
                </PanelDescription>
                <PanelAction>
                  <Badge variant="secondary">Tier 3</Badge>
                </PanelAction>
              </PanelHeader>
              <PanelBody className="flex flex-col gap-3">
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
              </PanelBody>
            </PanelSurface>
            <PanelFooter className="justify-between text-xs text-muted-foreground">
              <span>
                <code className="font-mono">--panel-*</code> · 7 live scopes
              </span>
              <Badge variant="outline">Global framing</Badge>
            </PanelFooter>
          </Panel>
        </div>
      </PlaygroundSection>

      {/* Band 2: Self-Only Isolation & Asymmetric Framing */}
      <PlaygroundSection
        id="sec-isolation"
        eyebrow="Architecture 07 · Self-Only Isolation"
        title="Self-Only Isolation & Asymmetric Framing"
        description="Local frameProps attributes stay strictly on the target container via :where(:scope) without leaking into child Cards, sibling Panels, Sidebars, or Items."
        badge="Zero Leakage"
        tone="default"
        marks
      >
        <div className={cn("flex min-w-0 flex-col", gridGapClass)}>
          <div
            className={cn(
              "grid items-start",
              resolveCols("grid-cols-[minmax(0,1fr)] lg:grid-cols-2"),
              gridGapClass
            )}
          >
            <Panel
              data-testid="playground-panel-open-isolation"
              size="sm"
              className="min-w-0"
              {...frameProps("open")}
            >
              <PanelHeader>
                <PanelTitle>Self-Only Panel Isolation</PanelTitle>
                <PanelDescription>
                  Local{" "}
                  <code className="font-mono">
                    frameProps(&quot;open&quot;)
                  </code>{" "}
                  applies strictly to this outer Panel; child Cards keep
                  inheriting global{" "}
                  <code className="font-mono">{theme.framing}</code> live.
                </PanelDescription>
                <PanelAction>
                  <Badge variant="outline">open</Badge>
                </PanelAction>
              </PanelHeader>
              <PanelBody className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
                <Card
                  size="sm"
                  className="min-w-0"
                  data-testid="open-isolation-child-card-1"
                >
                  <CardHeader>
                    <CardTitle>Inheriting Card A</CardTitle>
                    <CardDescription>
                      Follows global Container Framing live with no leakage from
                      the parent open Panel.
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
                      Switch global framing in the Themer to see both cards
                      adapt while this Panel stays open.
                    </CardDescription>
                  </CardHeader>
                </Card>
              </PanelBody>
            </Panel>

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
                    so the header and body share one seamless plane while the
                    footer rests inside the recessed tray.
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

          <div
            className={cn(
              "grid items-start border-t border-border/70 pt-6",
              resolveCols("grid-cols-[minmax(0,1fr)] md:grid-cols-2"),
              gridGapClass
            )}
          >
            <div className="flex min-w-0 flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium text-foreground">
                    Self-Scoped Sidebar
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Local{" "}
                    <code className="font-mono">
                      frameProps(&quot;{sidebarScopeRecipe}&quot;)
                    </code>{" "}
                    matches strictly <code className="font-mono">:scope</code>.
                  </span>
                </div>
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
              </div>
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
            </div>

            <div className="flex min-w-0 flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium text-foreground">
                    Self-Scoped Item + ItemBody
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Local{" "}
                    <code className="font-mono">
                      frameProps(&quot;segmented&quot;)
                    </code>{" "}
                    keeps sibling rows untouched.
                  </span>
                </div>
                <Badge variant="secondary">ItemBody</Badge>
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
          </div>
        </div>
      </PlaygroundSection>

      {/* Band 3: Live Mode Islands */}
      <PlaygroundSection
        id="live-theme-island"
        testId="playground-live-theme-island"
        eyebrow="Architecture 08 · Mode Islands"
        title="Live Mode Islands"
        description="Compare the ambient canvas beside a localized [data-ui-mode='dark'] island with portalled overlays and a nested [data-ui-mode='light'] surface updating simultaneously."
        badge="Dual-mode live tokens"
        tone="muted"
      >
        <LiveThemeIsland />
      </PlaygroundSection>

      {/* Band 4: Consumer Escape Hatches */}
      <PlaygroundSection
        id="sec-escape-hatches"
        testId="playground-escape-hatches"
        eyebrow="Architecture 09 · Escape Hatches"
        title="Override Escape Hatches"
        description="Three native override lanes—inline CSS variables, unlayered author CSS, and Tailwind v4 utilities—that win cleanly over the active Theme with zero !important."
        badge="Zero !important"
        tone="default"
      >
        <EscapeHatches />
      </PlaygroundSection>
    </>
  )
}
