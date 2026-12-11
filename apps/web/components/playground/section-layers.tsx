"use client"

import { InfoIcon, LayersIcon, SlidersHorizontalIcon } from "lucide-react"
import { useId, useState } from "react"

import { useCanvasLayout } from "@/components/playground/canvas-layout-context"
import { Grid } from "@/components/primitives/grid"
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
import { Label } from "@workspace/ui/components/label"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/tabs"
import { cn } from "@workspace/ui/lib/utils"

type AxisDomainFilter = "all" | ThemeDomainId

const DOMAIN_SELECT_ITEMS: readonly {
  readonly value: ThemeDomainId
  readonly label: string
}[] = THEME_DOMAINS.map((domain) => ({
  value: domain.id,
  label: domain.label,
}))

const AXIS_FILTER_SELECT_ITEMS: readonly {
  readonly value: AxisDomainFilter
  readonly label: string
}[] = [{ value: "all", label: "All domains" }, ...DOMAIN_SELECT_ITEMS]

function isThemeDomainId(value: unknown): value is ThemeDomainId {
  return (
    value === "color" ||
    value === "typography" ||
    value === "framing" ||
    value === "finish" ||
    value === "interaction"
  )
}

function isAxisDomainFilter(value: unknown): value is AxisDomainFilter {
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

function TelemetryStrip({
  items,
}: {
  readonly items: readonly { readonly label: string; readonly value: string }[]
}) {
  return (
    <dl className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {items.map((item) => (
        <div key={item.label} className="inline-flex items-center gap-1.5">
          <dt>{item.label}</dt>
          <dd className="font-mono text-foreground">{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}

function DomainLiveSpecimen({
  domainId,
  theme,
}: {
  readonly domainId: ThemeDomainId
  readonly theme: LiveDocumentTheme
}) {
  switch (domainId) {
    case "color":
      return (
        <div className="flex flex-col gap-4">
          <TelemetryStrip
            items={[
              { label: "Mode", value: theme.colorMode },
              { label: "Contrast", value: theme.contrast },
              { label: "Polarity", value: theme.regionPolarity },
            ]}
          />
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
          <TelemetryStrip
            items={[
              { label: "Tracking", value: theme.tracking },
              { label: "Type Scale", value: theme.typeScale },
            ]}
          />
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-background p-4">
            <p className="font-heading text-xl font-medium tracking-tight text-foreground">
              The quick brown fox jumps over calm, structured interfaces.
            </p>
            <p className="font-sans text-sm text-muted-foreground">
              Body sans pairs cleanly with headings across compact, standard,
              and expressive type scales.
            </p>
            <div className="grid gap-3 border-t border-border pt-3 sm:grid-cols-2">
              <div className="flex flex-col gap-0.5">
                <span className="text-xs text-muted-foreground">Serif</span>
                <p className="font-serif text-sm text-foreground">
                  Editorial contrast for quotes and callouts.
                </p>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-xs text-muted-foreground">Monospace</span>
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
          <TelemetryStrip
            items={[
              { label: "Envelope", value: theme.framingTuple.envelope },
              { label: "Shell", value: theme.shell },
              { label: "Control", value: theme.controlShape },
              { label: "Corner", value: theme.cornerShape },
              { label: "Density", value: theme.density },
            ]}
          />
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-2 rounded-2xl border border-border bg-background p-3.5">
              <span className="text-xs text-muted-foreground">
                Active Container Framing tuple
              </span>
              <code className="font-mono text-xs font-medium text-foreground">
                {theme.framing}
              </code>
              <p className="text-xs text-muted-foreground">
                Header{" "}
                <code className="font-mono">{theme.framingTuple.header}</code> ·
                Footer{" "}
                <code className="font-mono">{theme.framingTuple.footer}</code>
              </p>
            </div>
            <div className="flex flex-col justify-between gap-2 rounded-2xl border border-border bg-background p-3.5">
              <span className="text-xs text-muted-foreground">
                Control silhouette &amp; corner shape
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" type="button">
                  Primary
                </Button>
                <Button size="sm" variant="outline" type="button">
                  Secondary
                </Button>
                <code className="font-mono text-xs text-muted-foreground">
                  {theme.controlShape}
                </code>
              </div>
            </div>
          </div>
        </div>
      )

    case "finish":
      return (
        <div className="flex flex-col gap-4">
          <TelemetryStrip
            items={[
              { label: "Finish", value: theme.finish },
              { label: "Material", value: theme.material },
              { label: "Contour", value: theme.contour },
              { label: "Bevel", value: theme.bevel },
              { label: "Border", value: theme.borderStyle },
              { label: "Field Fill", value: theme.fieldFill },
            ]}
          />
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
            <Card size="sm" className="min-w-0">
              <CardHeader>
                <CardTitle>Live Finish Surface</CardTitle>
                <CardDescription>
                  Reflects active finish, shadows, and contour live.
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
                  Recessed Well
                </span>
                <p className="text-xs text-muted-foreground">
                  Adapts automatically to color mode and border style.
                </p>
              </div>
              <span className="font-mono text-xs text-muted-foreground">
                sunken · {theme.borderStyle}
              </span>
            </Well>
          </div>
        </div>
      )

    case "interaction":
      return (
        <div className="flex flex-col gap-4">
          <TelemetryStrip
            items={[
              { label: "Motion", value: theme.motion },
              { label: "Response", value: theme.stateResponse },
              { label: "Focus", value: theme.focus },
            ]}
          />
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-background p-4">
            <p className="text-xs text-muted-foreground">
              Hover, press, or Tab across these controls to feel the active
              tempo, hover response, and focus ring.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" type="button">
                Hover &amp; Press
              </Button>
              <Button size="sm" variant="outline" type="button">
                Keyboard Focus
              </Button>
              <Button size="sm" variant="secondary" type="button">
                Secondary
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
  const { gridGapClass, gridRules, resolveCols } = useCanvasLayout()
  const isPartitioned = gridRules !== "none"
  const [selectedDomain, setSelectedDomain] = useState<ThemeDomainId>("color")
  const [axisFilter, setAxisFilter] = useState<AxisDomainFilter>("all")
  const [selectedCascadeId, setSelectedCascadeId] =
    useState<CssCascadeBandId>("themer-bridge")
  const idPrefix = useId()
  const domainSelectId = `${idPrefix}-domain`
  const axisFilterSelectId = `${idPrefix}-axis-filter`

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
                Layer 1 · 5 Domains
              </TabsTrigger>
              <TabsTrigger value="axes" data-testid="layers-tab-axes">
                Layer 2 · Design Axes
              </TabsTrigger>
              <TabsTrigger value="cascade" data-testid="layers-tab-cascade">
                Layer 3 · 7-Layer Cascade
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
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-1.5">
                <Label htmlFor={domainSelectId}>Theme domain</Label>
                <Select
                  items={DOMAIN_SELECT_ITEMS}
                  value={selectedDomain}
                  onValueChange={(next) => {
                    if (isThemeDomainId(next)) {
                      setSelectedDomain(next)
                    }
                  }}
                >
                  <SelectTrigger
                    id={domainSelectId}
                    size="sm"
                    aria-label="Inspect Theme domain"
                    className="w-52"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent alignItemWithTrigger={false}>
                    <SelectGroup>
                      {DOMAIN_SELECT_ITEMS.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
              {activeDomain && (
                <p className="text-xs text-muted-foreground">
                  Apply scope:{" "}
                  <span className="font-medium text-foreground">
                    {activeDomain.applyScopeLabel}
                  </span>
                </p>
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
                <div className="flex min-w-0 flex-col justify-between gap-5">
                  <div className="flex flex-col gap-3">
                    <h3 className="font-heading text-base font-medium text-foreground">
                      {activeDomain.label}
                    </h3>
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

                  <div className="flex flex-col gap-2 border-t border-border/70 pt-4">
                    <span className="text-xs font-medium text-muted-foreground">
                      Key CSS tokens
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

                <div className="flex min-w-0 flex-col justify-between gap-5 lg:border-s lg:border-border/70 lg:ps-6">
                  <DomainLiveSpecimen
                    domainId={activeDomain.id}
                    theme={theme}
                  />

                  <div className="flex flex-col gap-2.5 border-t border-border/70 pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-foreground">
                        Composable Apply Scopes
                      </span>
                      <span className="text-xs text-muted-foreground">
                        Apply a preset to selected domains only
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
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-1.5">
                <Label htmlFor={axisFilterSelectId}>Filter by domain</Label>
                <Select
                  items={AXIS_FILTER_SELECT_ITEMS}
                  value={axisFilter}
                  onValueChange={(next) => {
                    if (isAxisDomainFilter(next)) {
                      setAxisFilter(next)
                    }
                  }}
                >
                  <SelectTrigger
                    id={axisFilterSelectId}
                    size="sm"
                    aria-label="Filter by domain"
                    className="w-52"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent alignItemWithTrigger={false}>
                    <SelectGroup>
                      {AXIS_FILTER_SELECT_ITEMS.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
              <span className="text-xs text-muted-foreground tabular-nums">
                {visibleAxes.length} live attributes on{" "}
                <code className="font-mono text-foreground">&lt;html&gt;</code>
              </span>
            </div>

            <Grid
              data-testid="live-design-axes-matrix"
              rules={gridRules}
              edges={isPartitioned ? "rounded" : "none"}
              className={cn(
                resolveCols(
                  "grid-cols-[minmax(0,1fr)] sm:grid-cols-2 lg:grid-cols-3"
                ),
                !isPartitioned && gridGapClass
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
                      !isPartitioned && "rounded-2xl border border-border"
                    )}
                  >
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-foreground">
                          {axis.label}
                        </span>
                        <code className="max-w-36 truncate rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
                          {displayValue}
                        </code>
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
            </Grid>

            <Alert>
              <InfoIcon />
              <AlertTitle>Explicit pins stay intact</AlertTitle>
              <AlertDescription>
                Changing a global axis updates unpinned defaults without
                resetting your Explicit Pins or scoped overrides.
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
                        <span className="text-xs text-muted-foreground">
                          {band.owner}
                        </span>
                      </ItemActions>
                    </Item>
                  )
                })}
              </div>

              {activeCascadeBand && (
                <div className="flex min-w-0 flex-col gap-5 lg:border-s lg:border-border/70 lg:ps-6">
                  <div
                    data-testid="cascade-layer-detail"
                    className="flex flex-col gap-3.5"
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
                      <span className="text-xs text-muted-foreground tabular-nums">
                        Layer {activeCascadeBand.priority} of{" "}
                        {CSS_CASCADE_LAYERS.length}
                      </span>
                    </div>

                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {activeCascadeBand.summary}
                    </p>

                    <div className="flex flex-col gap-1 border-t border-border/70 pt-3">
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
                      <pre
                        tabIndex={0}
                        className="overflow-x-auto rounded-xl border border-border bg-muted p-3 font-mono text-xs text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                      >
                        <code>{activeCascadeBand.exampleRule}</code>
                      </pre>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 border-t border-border/70 pt-4">
                    <div className="flex items-center gap-2">
                      <LayersIcon
                        aria-hidden="true"
                        className="size-4 text-muted-foreground"
                      />
                      <h3 className="font-heading text-sm font-medium text-foreground">
                        Zero-!important cascade isolation
                      </h3>
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Non-inheriting{" "}
                      <code className="font-mono text-foreground">
                        @property
                      </code>{" "}
                      pipes keep scoped values from leaking into nested slots,
                      while layered rules let Tailwind utilities and unlayered
                      CSS win cleanly.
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
