"use client"

import {
  CircleAlertIcon,
  InfoIcon,
  LayersIcon,
  MoonIcon,
  SunIcon,
} from "lucide-react"
import { useState } from "react"

import { CardSurface } from "@/components/primitives/card-surface"
import { Well } from "@/components/primitives/well"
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
  CardFooter,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import { Input } from "@workspace/ui/components/input"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@workspace/ui/components/popover"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import { PortalContainerContext } from "@workspace/ui/lib/portal-container"

const ISLAND_SELECT_ITEMS = [
  { label: "Dark island scope", value: "dark-island" },
  { label: "Nested light card", value: "nested-light" },
  { label: "Managed token sheet", value: "token-sheet" },
]

/**
 * Live Mode Islands showcase rendering the ambient document canvas alongside
 * an always-visible `[data-ui-mode="dark"]` island with portalled Popover and
 * Select overlays scoped via `<PortalContainerContext>` plus a nested
 * `[data-ui-mode="light"]` card.
 */
export function LiveThemeIsland() {
  const [islandPortals, setIslandPortals] = useState<HTMLDivElement | null>(
    null
  )

  return (
    <section
      id="live-theme-island"
      aria-labelledby="live-theme-island-heading"
      data-testid="playground-live-theme-island"
      className="flex scroll-mt-20 flex-col gap-4"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h3
            id="live-theme-island-heading"
            className="font-heading text-base font-medium"
          >
            Live Mode Islands
          </h3>
          <p className="max-w-3xl text-xs leading-relaxed text-muted-foreground">
            Compare the ambient page beside a localized{" "}
            <code className="font-mono text-foreground">
              [data-ui-mode=&quot;dark&quot;]
            </code>{" "}
            island and a nested{" "}
            <code className="font-mono text-foreground">
              [data-ui-mode=&quot;light&quot;]
            </code>{" "}
            Surface. Both light and dark tokens update simultaneously as you
            edit in the Themer.
          </p>
        </div>
        <Badge variant="outline">
          <LayersIcon data-icon="inline-start" />
          Dual-mode live tokens
        </Badge>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Ambient canvas half: inherits active document Color mode live */}
        <div
          data-testid="playground-ambient-canvas"
          className="flex min-w-0 flex-col gap-4 rounded-3xl border border-border bg-background p-5 text-foreground"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <SunIcon aria-hidden="true" className="size-3.5" />
              Ambient canvas
            </span>
            <Badge variant="secondary">Inherits &lt;html&gt;</Badge>
          </div>

          <Card size="sm">
            <CardSurface>
              <CardHeader>
                <CardTitle>Document Surface</CardTitle>
                <CardDescription>
                  Tracks the active Color mode, Finish profile, and Container
                  Framing live across every token.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" type="button">
                    Primary
                  </Button>
                  <Button size="sm" variant="secondary" type="button">
                    Secondary
                  </Button>
                  <Button size="sm" variant="outline" type="button">
                    Outline
                  </Button>
                  <Badge variant="secondary">Live tokens</Badge>
                </div>
                <Input
                  aria-label="Ambient canvas token probe"
                  defaultValue="--background · --primary · --card"
                  readOnly
                />
                <Well size="sm">
                  <p className="text-xs font-medium text-foreground">
                    Recessed Well
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Rebinds{" "}
                    <code className="font-mono">--ui-surface-current</code> to{" "}
                    <code className="font-mono">--surface-well</code> inside
                    sunken cavities.
                  </p>
                </Well>
                <Alert variant="destructive">
                  <CircleAlertIcon />
                  <AlertTitle>Destructive contrast</AlertTitle>
                  <AlertDescription>
                    Foreground text stays legible on tinted destructive surfaces
                    across both modes.
                  </AlertDescription>
                </Alert>
              </CardContent>
            </CardSurface>
            <CardFooter className="justify-between">
              <span className="text-xs text-muted-foreground">
                Ambient document mode
              </span>
              <Badge variant="outline">AA verified</Badge>
            </CardFooter>
          </Card>
        </div>

        {/* Always-visible localized dark island + portalled overlays + nested light card */}
        <div
          data-ui-mode="dark"
          data-testid="playground-dark-island"
          className="flex min-w-0 flex-col gap-4 rounded-3xl border border-border bg-background p-5 text-foreground"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <MoonIcon aria-hidden="true" className="size-3.5" />
              Dark Mode Island
            </span>
            <Badge variant="outline">data-ui-mode=&quot;dark&quot;</Badge>
          </div>

          <PortalContainerContext value={islandPortals}>
            <Card size="sm">
              <CardSurface>
                <CardHeader>
                  <CardTitle>Localized Dark Surface</CardTitle>
                  <CardDescription>
                    Follows dark Theme edits live while Popover and Select
                    portals mount inside{" "}
                    <code className="font-mono">[data-island-portals]</code>.
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" type="button">
                      Primary
                    </Button>
                    <Badge variant="secondary">Dark tokens</Badge>

                    <Popover>
                      <PopoverTrigger
                        render={
                          <Button
                            size="sm"
                            variant="outline"
                            data-testid="dark-island-popover-trigger"
                          />
                        }
                      >
                        Island Popover
                      </PopoverTrigger>
                      <PopoverContent data-testid="dark-island-popover-content">
                        <PopoverHeader>
                          <PopoverTitle>Portalled in dark island</PopoverTitle>
                          <PopoverDescription>
                            Mounted inside [data-island-portals] via
                            PortalContainerContext so dark island tokens apply
                            live.
                          </PopoverDescription>
                        </PopoverHeader>
                      </PopoverContent>
                    </Popover>

                    <Select
                      items={ISLAND_SELECT_ITEMS}
                      defaultValue="dark-island"
                    >
                      <SelectTrigger
                        size="sm"
                        aria-label="Dark island mode scope"
                        data-testid="dark-island-select-trigger"
                        className="w-44"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent data-testid="dark-island-select-content">
                        <SelectGroup>
                          {ISLAND_SELECT_ITEMS.map((item) => (
                            <SelectItem key={item.value} value={item.value}>
                              {item.label}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </div>

                  <Input
                    aria-label="Dark island token probe"
                    defaultValue='[data-ui-mode="dark"]'
                    readOnly
                  />

                  <Alert>
                    <InfoIcon />
                    <AlertTitle>Portal-safe dark scope</AlertTitle>
                    <AlertDescription>
                      Portalled Popover and Select popups inherit live dark
                      island variables through PortalContainerContext.
                    </AlertDescription>
                  </Alert>

                  <div
                    data-testid="dark-island-dark-variant-probe"
                    className="rounded-xl border border-border bg-muted px-3 py-1.5 text-xs text-foreground dark:border-ring dark:bg-accent dark:text-accent-foreground"
                  >
                    <code className="font-mono">dark:</code> variant active
                    inside dark island
                  </div>
                </CardContent>
              </CardSurface>
              <CardFooter className="justify-between">
                <span className="text-xs text-muted-foreground">
                  PortalContainerContext active
                </span>
                <Badge variant="outline">Dark mode</Badge>
              </CardFooter>
            </Card>
          </PortalContainerContext>

          {/* Nested light panel inside dark island: sits strictly outside the dark island's PortalContainerContext */}
          <div
            data-ui-mode="light"
            data-testid="playground-nested-light-island"
            className="flex flex-col gap-3 rounded-2xl border border-border bg-background p-4 text-foreground"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <SunIcon aria-hidden="true" className="size-3.5" />
                Nested Light Island
              </span>
              <Badge variant="outline">data-ui-mode=&quot;light&quot;</Badge>
            </div>

            <Card size="sm">
              <CardContent className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" type="button">
                    Light Primary
                  </Button>
                  <Badge variant="secondary">Light tokens</Badge>
                </div>
                <div
                  data-testid="nested-light-dark-variant-probe"
                  className="rounded-xl border border-border bg-muted px-3 py-1.5 text-xs text-foreground dark:border-ring dark:bg-accent dark:text-accent-foreground"
                >
                  <code className="font-mono">dark:</code> excluded in nested
                  light card
                </div>
              </CardContent>
            </Card>
          </div>

          <div
            ref={setIslandPortals}
            data-island-portals=""
            className="contents"
          />
        </div>
      </div>
    </section>
  )
}
