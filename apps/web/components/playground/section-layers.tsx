"use client"

import { InfoIcon, LayersIcon, SlidersHorizontalIcon } from "lucide-react"
import { useState } from "react"

import { useCanvasLayout } from "@/components/playground/canvas-layout-context"
import { Well } from "@/components/primitives/well"
import {
  APPLY_SCOPE_SHORTCUTS,
  CSS_CASCADE_LAYERS,
  DESIGN_AXIS_CATALOG,
  THEME_DOMAINS,
  type CssCascadeBandId,
  type ThemeDomainId,
} from "@/lib/architecture-catalog"
import {
  toggleMountedThemer,
  useLiveDocumentTheme,
  type LiveDocumentTheme,
} from "@/lib/live-theme-attrs"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import { Input } from "@workspace/ui/components/input"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@workspace/ui/components/item"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/tabs"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"
import { cn } from "@workspace/ui/lib/utils"

type AxisDomainFilter = "all" | ThemeDomainId

function isThemeDomainId(value: string | undefined): value is ThemeDomainId {
  return (
    value === "color" ||
    value === "typography" ||
    value === "framing" ||
    value === "finish" ||
    value === "interaction"
  )
}

function isAxisDomainFilter(
  value: string | undefined
): value is AxisDomainFilter {
  return value === "all" || isThemeDomainId(value)
}

const COLOR_SWATCHES = [
  { label: "Background", token: "--background", className: "bg-background" },
  { label: "Card", token: "--card", className: "bg-card" },
  { label: "Primary", token: "--primary", className: "bg-primary" },
  { label: "Secondary", token: "--secondary", className: "bg-secondary" },
  { label: "Accent", token: "--accent", className: "bg-accent" },
  { label: "Muted", token: "--muted", className: "bg-muted" },
  { label: "Destructive", token: "--destructive", className: "bg-destructive" },
  { label: "Ring", token: "--ring", className: "bg-ring" },
] as const

function DomainLiveSpecimen({
  domainId,
  theme,
}: {
  domainId: ThemeDomainId
  theme: LiveDocumentTheme
}) {
  switch (domainId) {
    case "color":
      return (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">Mode: {theme.colorMode}</Badge>
            <Badge variant="outline">Contrast: {theme.contrast}</Badge>
            <Badge variant="outline">Polarity: {theme.regionPolarity}</Badge>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {COLOR_SWATCHES.map((swatch) => (
              <div
                key={swatch.token}
                className="flex flex-col gap-1.5 rounded-xl border border-border bg-background p-2.5"
              >
                <div
                  className={cn(
                    "h-8 w-full rounded-lg border border-border",
                    swatch.className
                  )}
                />
                <div className="flex flex-col">
                  <span className="text-xs font-medium text-foreground">
                    {swatch.label}
                  </span>
                  <code className="truncate font-mono text-xs text-muted-foreground">
                    {swatch.token}
                  </code>
                </div>
              </div>
            ))}
          </div>
        </div>
      )

    case "typography":
      return (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">Tracking: {theme.tracking}</Badge>
            <Badge variant="outline">Type Scale: {theme.typeScale}</Badge>
          </div>
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-background p-4">
            <p className="font-heading text-xl font-medium tracking-tight text-foreground">
              The quick brown fox jumps over calm, structured interfaces.
            </p>
            <p className="font-sans text-sm text-muted-foreground">
              Body sans pairs cleanly with headings and inherits optical
              tracking across compact, standard, and expressive scales.
            </p>
            <div className="grid gap-3 border-t border-border pt-3 sm:grid-cols-2">
              <div className="flex flex-col gap-0.5">
                <span className="text-xs text-muted-foreground">
                  Serif slot
                </span>
                <p className="font-serif text-sm text-foreground">
                  Editorial contrast for long-form callouts and quotes.
                </p>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-xs text-muted-foreground">
                  Monospace slot
                </span>
                <p className="font-mono text-xs text-foreground tabular-nums">
                  --font-mono · 0123456789 · 99.4%
                </p>
              </div>
            </div>
          </div>
        </div>
      )

    case "framing":
      return (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">
              Envelope: {theme.framingTuple.envelope}
            </Badge>
            <Badge variant="outline">App Shell: {theme.shell}</Badge>
            <Badge variant="outline">Control: {theme.controlShape}</Badge>
            <Badge variant="outline">Corner: {theme.cornerShape}</Badge>
            <Badge variant="outline">Density: {theme.density}</Badge>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-2 rounded-2xl border border-border bg-background p-3.5">
              <span className="text-xs text-muted-foreground">
                Active Container Framing tuple
              </span>
              <code className="font-mono text-xs font-medium text-foreground">
                {theme.framing}
              </code>
              <p className="text-xs text-muted-foreground">
                Header cap{" "}
                <code className="font-mono">{theme.framingTuple.header}</code> ·
                Footer cap{" "}
                <code className="font-mono">{theme.framingTuple.footer}</code>
              </p>
            </div>
            <div className="flex flex-col justify-between gap-2 rounded-2xl border border-border bg-background p-3.5">
              <span className="text-xs text-muted-foreground">
                Live control silhouette &amp; corner curvature
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" type="button">
                  Primary
                </Button>
                <Button size="sm" variant="outline" type="button">
                  Secondary
                </Button>
                <Badge variant="secondary">{theme.controlShape}</Badge>
              </div>
            </div>
          </div>
        </div>
      )

    case "finish":
      return (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">Finish: {theme.finish}</Badge>
            <Badge variant="outline">Material: {theme.material}</Badge>
            <Badge variant="outline">Contour: {theme.contour}</Badge>
            <Badge variant="outline">Bevel: {theme.bevel}</Badge>
            <Badge variant="outline">Border: {theme.borderStyle}</Badge>
            <Badge variant="outline">Field Fill: {theme.fieldFill}</Badge>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
            <Card size="sm" className="min-w-0">
              <CardHeader>
                <CardTitle>Live Finish Surface</CardTitle>
                <CardDescription>
                  Reflects active Finish, elevation shadows, and contour live.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-2.5">
                <Input
                  aria-label="Live Field Fill specimen"
                  defaultValue={`Field Fill: ${theme.fieldFill}`}
                  readOnly
                />
              </CardContent>
            </Card>
            <Well size="sm" className="flex flex-col justify-between gap-2">
              <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-foreground">
                  Recessed Surface Cavity
                </span>
                <p className="text-xs text-muted-foreground">
                  Adapts automatically to dark mode, hairline rings, and border
                  style changes.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Badge variant="secondary">sunken</Badge>
                <Badge variant="outline">{theme.borderStyle}</Badge>
              </div>
            </Well>
          </div>
        </div>
      )

    case "interaction":
      return (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">Motion: {theme.motion}</Badge>
            <Badge variant="outline">Response: {theme.stateResponse}</Badge>
            <Badge variant="outline">Focus: {theme.focus}</Badge>
          </div>
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-background p-4">
            <p className="text-xs text-muted-foreground">
              Hover, press, or press Tab across these live controls to feel the
              current transition tempo, State Response, and focus ring style.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" type="button">
                Test Hover &amp; Press
              </Button>
              <Button size="sm" variant="outline" type="button">
                Test Keyboard Focus
              </Button>
              <Button size="sm" variant="secondary" type="button">
                Secondary Action
              </Button>
            </div>
          </div>
        </div>
      )

    default: {
      const _exhaustive: never = domainId
      return _exhaustive
    }
  }
}

export function SectionLayers() {
  const theme = useLiveDocumentTheme()
  const { gridGapClass, gridVariant, resolveCols } = useCanvasLayout()
  const [selectedDomain, setSelectedDomain] = useState<ThemeDomainId>("color")
  const [axisFilter, setAxisFilter] = useState<AxisDomainFilter>("all")
  const [selectedCascadeId, setSelectedCascadeId] =
    useState<CssCascadeBandId>("themer-bridge")

  const activeDomain =
    THEME_DOMAINS.find((domain) => domain.id === selectedDomain) ??
    THEME_DOMAINS[0]

  const activeCascadeBand =
    CSS_CASCADE_LAYERS.find((band) => band.id === selectedCascadeId) ??
    CSS_CASCADE_LAYERS[5]

  const visibleAxes =
    axisFilter === "all"
      ? DESIGN_AXIS_CATALOG
      : DESIGN_AXIS_CATALOG.filter((axis) => axis.domain === axisFilter)

  return (
    <div
      data-testid="layers-explorer"
      className={cn("flex min-w-0 flex-col", gridGapClass)}
    >
      <Tabs defaultValue="domains" className="min-w-0 gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="max-w-full overflow-x-auto pb-1">
            <TabsList>
              <TabsTrigger value="domains" data-testid="layers-tab-domains">
                Layer 1 · 5 Orthogonal Domains
              </TabsTrigger>
              <TabsTrigger value="axes" data-testid="layers-tab-axes">
                Layer 2 · Design Axes
              </TabsTrigger>
              <TabsTrigger value="cascade" data-testid="layers-tab-cascade">
                Layer 3 · 7-Layer CSS Cascade
              </TabsTrigger>
            </TabsList>
          </div>
          <Button
            size="sm"
            variant="outline"
            type="button"
            onClick={() => toggleMountedThemer()}
          >
            <SlidersHorizontalIcon data-icon="inline-start" />
            Edit Live
          </Button>
        </div>

        <TabsContent value="domains" className="min-w-0">
          <div className={cn("flex min-w-0 flex-col", gridGapClass)}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <ToggleGroup
                variant="outline"
                size="sm"
                spacing={0}
                value={[selectedDomain]}
                onValueChange={(next) => {
                  const picked = next[0]
                  if (isThemeDomainId(picked)) {
                    setSelectedDomain(picked)
                  }
                }}
                aria-label="Inspect Theme domain"
              >
                {THEME_DOMAINS.map((domain) => (
                  <ToggleGroupItem key={domain.id} value={domain.id}>
                    {domain.shortLabel}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              {activeDomain && (
                <Badge variant="outline">
                  Plane 2 scope: {activeDomain.applyScopeLabel}
                </Badge>
              )}
            </div>

            {activeDomain && (
              <div
                className={cn(
                  "grid",
                  gridGapClass,
                  resolveCols(
                    "grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
                  )
                )}
              >
                <div className="flex min-w-0 flex-col justify-between gap-4 rounded-2xl border border-border bg-card p-5">
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-heading text-base font-medium text-foreground">
                        {activeDomain.label}
                      </h3>
                      <Badge variant="secondary">Domain</Badge>
                    </div>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {activeDomain.summary}
                    </p>
                    <ul className="flex flex-col gap-1.5 text-xs text-muted-foreground">
                      {activeDomain.coordinates.map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <span
                            aria-hidden="true"
                            className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary"
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="flex flex-col gap-2 border-t border-border pt-3">
                    <span className="text-xs font-medium text-muted-foreground">
                      Tokens &amp; document attributes
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {activeDomain.keyTokens.map((token) => (
                        <code
                          key={token}
                          className="rounded-md border border-border bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground"
                        >
                          {token}
                        </code>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex min-w-0 flex-col justify-between gap-4 rounded-2xl border border-border bg-card p-5">
                  <DomainLiveSpecimen
                    domainId={activeDomain.id}
                    theme={theme}
                  />

                  <div className="flex flex-col gap-2.5 border-t border-border pt-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-foreground">
                        Composable Apply Scopes
                      </span>
                      <span className="text-xs text-muted-foreground">
                        Mix Presets cleanly without fusing domains
                      </span>
                    </div>
                    <div className="grid grid-cols-[minmax(0,1fr)] gap-2.5 sm:grid-cols-3">
                      {APPLY_SCOPE_SHORTCUTS.map((scope) => {
                        const includesActive = scope.domains.includes(
                          activeDomain.id
                        )
                        return (
                          <div
                            key={scope.id}
                            className={cn(
                              "flex flex-col gap-1 rounded-xl border p-3 transition-colors",
                              includesActive
                                ? "border-primary/40 bg-muted/60"
                                : "border-border bg-background"
                            )}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-xs font-medium text-foreground">
                                {scope.label}
                              </span>
                              {includesActive && (
                                <Badge variant="secondary">Includes</Badge>
                              )}
                            </div>
                            <p className="text-xs leading-relaxed text-muted-foreground">
                              {scope.summary}
                            </p>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="axes" className="min-w-0">
          <div className={cn("flex min-w-0 flex-col", gridGapClass)}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <ToggleGroup
                variant="outline"
                size="sm"
                spacing={0}
                value={[axisFilter]}
                onValueChange={(next) => {
                  const picked = next[0]
                  if (isAxisDomainFilter(picked)) {
                    setAxisFilter(picked)
                  }
                }}
                aria-label="Filter Design Axes by domain"
              >
                <ToggleGroupItem value="all">All</ToggleGroupItem>
                {THEME_DOMAINS.map((domain) => (
                  <ToggleGroupItem key={domain.id} value={domain.id}>
                    {domain.shortLabel}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              <span className="text-xs text-muted-foreground tabular-nums">
                Showing {visibleAxes.length} live attributes on{" "}
                <code className="font-mono text-foreground">&lt;html&gt;</code>
              </span>
            </div>

            <div
              data-testid="live-design-axes-matrix"
              className={cn(
                "grid",
                resolveCols(
                  "grid-cols-[minmax(0,1fr)] sm:grid-cols-2 lg:grid-cols-3"
                ),
                gridVariant === "seamless"
                  ? "gap-px overflow-hidden rounded-2xl border border-border bg-border"
                  : gridGapClass
              )}
            >
              {visibleAxes.map((axis) => {
                const rawValue = theme[axis.field]
                const displayValue =
                  rawValue.length > 0 ? rawValue : "none active"
                return (
                  <div
                    key={axis.attribute}
                    className={cn(
                      "flex min-w-0 flex-col justify-between gap-2 bg-card p-4",
                      gridVariant === "gapped" &&
                        "rounded-2xl border border-border"
                    )}
                  >
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-foreground">
                          {axis.label}
                        </span>
                        <Badge
                          variant={
                            rawValue.length > 0 ? "secondary" : "outline"
                          }
                        >
                          <span className="max-w-36 truncate font-mono">
                            {displayValue}
                          </span>
                        </Badge>
                      </div>
                      <code className="font-mono text-xs text-muted-foreground">
                        {axis.attribute}
                      </code>
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {axis.coordinates}
                    </p>
                  </div>
                )
              })}
            </div>

            <Alert>
              <InfoIcon />
              <AlertTitle>Explicit Pin preservation</AlertTitle>
              <AlertDescription>
                Switching a Design Axis such as Finish or Container Framing
                updates unpinned defaults automatically while preserving your
                Explicit Pins, Family Overrides, and Component Overrides until
                you choose to reset them.
              </AlertDescription>
            </Alert>
          </div>
        </TabsContent>

        <TabsContent value="cascade" className="min-w-0">
          <div className={cn("flex min-w-0 flex-col", gridGapClass)}>
            <div
              className={cn(
                "grid",
                gridGapClass,
                resolveCols("grid-cols-[minmax(0,1fr)] lg:grid-cols-2")
              )}
            >
              <div
                role="group"
                aria-label="CSS cascade priority order"
                className="flex min-w-0 flex-col gap-2"
              >
                {CSS_CASCADE_LAYERS.map((band) => {
                  const isSelected = activeCascadeBand?.id === band.id
                  return (
                    <Item
                      key={band.id}
                      variant={isSelected ? "muted" : "outline"}
                      size="xs"
                      aria-pressed={isSelected}
                      data-testid={`cascade-layer-${band.id}`}
                      onClick={() => setSelectedCascadeId(band.id)}
                      render={<button type="button" />}
                    >
                      <ItemMedia>
                        <span className="w-5 font-mono text-xs text-muted-foreground tabular-nums">
                          {String(band.priority).padStart(2, "0")}
                        </span>
                      </ItemMedia>
                      <ItemContent>
                        <ItemTitle>
                          <code className="font-mono text-xs">
                            {band.declaration}
                          </code>
                        </ItemTitle>
                        <ItemDescription>{band.label}</ItemDescription>
                      </ItemContent>
                      <ItemActions>
                        <Badge variant={isSelected ? "default" : "outline"}>
                          {band.owner}
                        </Badge>
                      </ItemActions>
                    </Item>
                  )
                })}
              </div>

              {activeCascadeBand && (
                <div className="flex min-w-0 flex-col gap-4">
                  <div
                    data-testid="cascade-layer-detail"
                    className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-col gap-0.5">
                        <h3 className="font-heading text-base font-medium text-foreground">
                          {activeCascadeBand.label}
                        </h3>
                        <code className="font-mono text-xs text-muted-foreground">
                          {activeCascadeBand.declaration}
                        </code>
                      </div>
                      <Badge variant="secondary">
                        Priority {activeCascadeBand.priority} of{" "}
                        {CSS_CASCADE_LAYERS.length}
                      </Badge>
                    </div>

                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {activeCascadeBand.summary}
                    </p>

                    <div className="flex flex-col gap-1 rounded-xl border border-border bg-background p-3.5">
                      <span className="text-xs font-medium text-foreground">
                        Why it sits here
                      </span>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {activeCascadeBand.whyItLivesHere}
                      </p>
                    </div>

                    <div className="flex flex-col gap-1">
                      <span className="text-xs font-medium text-muted-foreground">
                        Representative rule
                      </span>
                      <pre className="overflow-x-auto rounded-xl border border-border bg-muted p-3 font-mono text-xs text-foreground">
                        <code>{activeCascadeBand.exampleRule}</code>
                      </pre>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2.5 rounded-2xl border border-border bg-card p-5">
                    <div className="flex items-center gap-2">
                      <LayersIcon
                        aria-hidden="true"
                        className="size-4 text-muted-foreground"
                      />
                      <h3 className="font-heading text-sm font-medium text-foreground">
                        Top-level @property pipes &amp; zero-!important
                        overrides
                      </h3>
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Internal bridge tokens such as{" "}
                      <code className="font-mono text-foreground">
                        @property --_ui-override-radius
                      </code>{" "}
                      and{" "}
                      <code className="font-mono text-foreground">
                        --_ui-r-sm..4xl
                      </code>{" "}
                      are registered at CSS top level with{" "}
                      <code className="font-mono text-foreground">
                        inherits: false
                      </code>
                      . Scoped values stay confined to the target slot instead
                      of leaking into nested cards, while placing shadow
                      variants above{" "}
                      <code className="font-mono text-foreground">
                        @layer themer-bridge
                      </code>{" "}
                      lets Tailwind v4 utilities override defaults naturally.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}
