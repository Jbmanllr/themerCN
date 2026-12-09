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
 * Unified flagship Live Theme Island showcase replacing the duplicated
 * Split L/D specimen. Renders the ambient live canvas alongside an
 * always-visible `[data-ui-mode="dark"]` theme island with a nested
 * `[data-ui-mode="light"]` card and portalled Popover/Select controls bound
 * to `<PortalContainerContext>` (`[data-island-portals]`).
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
      className="flex flex-col gap-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <h2
            id="live-theme-island-heading"
            className="font-heading text-base font-medium"
          >
            Live Theme Island · Simultaneous Light &amp; Dark Proof
          </h2>
          <p className="text-xs text-muted-foreground">
            Ambient canvas beside an always-visible{" "}
            <code className="font-mono">[data-ui-mode=&quot;dark&quot;]</code>{" "}
            island with portalled overlays and a nested{" "}
            <code className="font-mono">[data-ui-mode=&quot;light&quot;]</code>{" "}
            card powered by the single{" "}
            <code className="font-mono">(0,2,0)</code> managed token sheet.
          </p>
        </div>
        <Badge variant="outline">
          <LayersIcon data-icon="inline-start" />
          [data-ui-mode] · 0 inline writes
        </Badge>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Ambient canvas half: inherits active document mode live */}
        <div
          data-testid="playground-ambient-canvas"
          className="flex min-w-0 flex-col gap-4 rounded-3xl border border-border bg-background p-5 text-foreground"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <SunIcon aria-hidden="true" className="size-3.5" />
              Live ambient canvas
            </span>
            <Badge variant="secondary">Inherits &lt;html&gt;</Badge>
          </div>

          <Card size="sm">
            <CardSurface>
              <CardHeader>
                <CardTitle>Ambient Host Surface</CardTitle>
                <CardDescription>
                  Follows active Color mode, Finish, and Framing live with zero
                  mode-toggle inline writes.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm">Primary</Button>
                  <Button size="sm" variant="secondary">
                    Secondary
                  </Button>
                  <Button size="sm" variant="outline">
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
                  <p className="text-xs font-medium">Recessed Well</p>
                  <p className="text-xs text-muted-foreground">
                    Rebinds{" "}
                    <code className="font-mono">--ui-surface-current</code> to{" "}
                    <code className="font-mono">--surface-well</code>.
                  </p>
                </Well>
                <Alert variant="destructive">
                  <CircleAlertIcon />
                  <AlertTitle>Destructive contrast check</AlertTitle>
                  <AlertDescription>
                    Verifies foreground legibility on tinted destructive
                    surfaces.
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

        {/* Always-visible localized dark theme island + nested light card + portalled overlays */}
        <div
          data-ui-mode="dark"
          data-testid="playground-dark-island"
          className="flex min-w-0 flex-col gap-4 rounded-3xl border border-border bg-background p-5 text-foreground"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <MoonIcon aria-hidden="true" className="size-3.5" />
              Localized dark island
            </span>
            <Badge variant="outline">data-ui-mode=&quot;dark&quot;</Badge>
          </div>

          <PortalContainerContext value={islandPortals}>
            <Card size="sm">
              <CardSurface>
                <CardHeader>
                  <CardTitle>Dark Island Surface</CardTitle>
                  <CardDescription>
                    Updates simultaneously when dark tokens change while popups
                    portal inside{" "}
                    <code className="font-mono">[data-island-portals]</code>.
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm">Primary</Button>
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
                            Mounted via PortalContainerContext inside
                            [data-island-portals] so dark tokens apply live.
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
                    <AlertTitle>Arbitrary-depth dark island</AlertTitle>
                    <AlertDescription>
                      Portalled Popover and Select inherit dark island tokens
                      via PortalContainerContext.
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

          {/* Nested light card inside dark island: sits outside the dark island's PortalContainerContext so light popups do not inherit dark island tokens */}
          <div
            data-ui-mode="light"
            data-testid="playground-nested-light-island"
            className="flex flex-col gap-3 rounded-2xl border border-border bg-background p-4 text-foreground"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <SunIcon aria-hidden="true" className="size-3.5" />
                Nested light card inside dark island
              </span>
              <Badge variant="outline">data-ui-mode=&quot;light&quot;</Badge>
            </div>

            <Card size="sm">
              <CardContent className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm">Light Primary</Button>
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
