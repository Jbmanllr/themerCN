"use client"

import { CircleAlertIcon, MoonIcon, SunIcon } from "lucide-react"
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
import { PortalContainerContext } from "@workspace/ui/lib/portal-container"
import { cn } from "@workspace/ui/lib/utils"

type SpecimenMode = "light" | "dark"

const MODE_META = {
  light: { label: "Light specimen", Icon: SunIcon },
  dark: { label: "Dark specimen", Icon: MoonIcon },
} as const

function SpecimenHalf({
  mode,
  className,
}: {
  mode: SpecimenMode
  className?: string
}) {
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  const { label, Icon } = MODE_META[mode]

  return (
    <section
      aria-label={label}
      data-mode={mode}
      className={cn(
        "flex min-w-0 flex-col gap-4 bg-background p-5 text-foreground",
        className
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Icon aria-hidden="true" className="size-3.5" />
          {label}
        </span>
        <Badge variant="outline">{mode}</Badge>
      </div>
      <PortalContainerContext.Provider value={container}>
        <Card>
          <CardSurface>
            <CardHeader>
              <CardTitle>Law 4 Parity Probe</CardTitle>
              <CardDescription>
                Elevated card, buttons, field, sunken well, and destructive
                alert in {mode} mode.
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
                <Button size="sm" variant="destructive">
                  Destructive
                </Button>
              </div>
              <Input
                aria-label={`${label} token filter`}
                defaultValue="oklch(0.2393 0 0)"
                readOnly
              />
              <Well size="sm">
                <p className="text-xs font-medium">Recessed Well</p>
                <p className="text-xs text-muted-foreground">
                  Rebinds --ui-surface-current to --surface-well.
                </p>
              </Well>
              <Alert variant="destructive">
                <CircleAlertIcon />
                <AlertTitle>Destructive contrast check</AlertTitle>
                <AlertDescription>
                  Verifies text contrast on tinted destructive surfaces.
                </AlertDescription>
              </Alert>
            </CardContent>
          </CardSurface>
          <CardFooter className="justify-between">
            <span className="text-xs text-muted-foreground">
              Clean mode-scope
            </span>
            <Badge variant="secondary">AA verified</Badge>
          </CardFooter>
        </Card>
      </PortalContainerContext.Provider>
      <div ref={setContainer} data-specimen-portals="" />
    </section>
  )
}

/**
 * Opt-in Split L/D calibration strip rendering synchronized Light and Dark
 * specimens side by side via `data-mode="light|dark"` (app/clean.css).
 */
export function SpecimenSplitStrip() {
  return (
    <div
      data-testid="playground-split-specimen"
      className="grid overflow-hidden rounded-3xl border border-border lg:grid-cols-2"
    >
      <SpecimenHalf mode="light" />
      <SpecimenHalf
        mode="dark"
        className="border-t border-border lg:border-s lg:border-t-0"
      />
    </div>
  )
}
