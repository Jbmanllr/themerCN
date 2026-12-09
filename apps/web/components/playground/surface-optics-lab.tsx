"use client"

import { RotateCcwIcon } from "lucide-react"
import { useState } from "react"

import { Well } from "@/components/primitives/well"
import {
  BEVEL_OPTIONS,
  CONTOUR_OPTIONS,
  CORNER_SHAPE_OPTIONS,
  DEFAULT_SURFACE_OPTICS,
  FIELD_FILL_OPTIONS,
  INITIAL_SURFACE_OPTICS,
  MATERIAL_OPTIONS,
  formatSurfaceOpticsAttrs,
  isControlBevel,
  isCornerShape,
  isDefaultSurfaceOptics,
  isFieldFill,
  isSurfaceContour,
  isSurfaceMaterial,
  type SurfaceOpticsState,
} from "@/lib/framing-catalog"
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
import { Field, FieldGroup, FieldLabel } from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"

export function SurfaceOpticsLab() {
  const [optics, setOptics] = useState<SurfaceOpticsState>(
    INITIAL_SURFACE_OPTICS
  )

  const atDefault = isDefaultSurfaceOptics(optics)
  const appliedAttrs = formatSurfaceOpticsAttrs(optics)

  return (
    <div
      data-testid="surface-optics-lab"
      className="flex flex-col gap-6 rounded-2xl border border-border bg-card/50 p-5 sm:p-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h3 className="font-heading text-base font-medium tracking-tight">
            Local Surface Optics
          </h3>
          <p className="max-w-3xl text-sm text-muted-foreground">
            Exercise four local Class B surface opt-ins (Material, Contour,
            Bevel, Corner Shape) plus scoped Field Fill directly on an isolated
            specimen without changing global page tokens — the fifth Class B
            opt-in (<code className="font-mono">data-ui-mode</code>) lives in
            Live Mode Islands below.
          </p>
        </div>
        <Button
          size="xs"
          variant="outline"
          disabled={atDefault}
          onClick={() => setOptics(DEFAULT_SURFACE_OPTICS)}
        >
          <RotateCcwIcon data-icon="inline-start" />
          Reset local optics
        </Button>
      </div>

      {/* Controls + Live Local Preview */}
      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="flex flex-col gap-4 lg:col-span-5">
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-foreground">
              Material
            </span>
            <ToggleGroup
              aria-label="Specimen optical transmission"
              variant="outline"
              size="sm"
              spacing={1}
              className="flex w-full flex-wrap"
              value={[optics.material]}
              onValueChange={(next) => {
                const picked = next[0]
                if (isSurfaceMaterial(picked)) {
                  setOptics((prev) => ({ ...prev, material: picked }))
                }
              }}
            >
              {MATERIAL_OPTIONS.map((option) => (
                <ToggleGroupItem key={option.value} value={option.value}>
                  {option.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-foreground">
              Surface Contour
            </span>
            <ToggleGroup
              aria-label="Specimen face curvature"
              variant="outline"
              size="sm"
              spacing={1}
              className="flex w-full flex-wrap"
              value={[optics.contour]}
              onValueChange={(next) => {
                const picked = next[0]
                if (isSurfaceContour(picked)) {
                  setOptics((prev) => ({ ...prev, contour: picked }))
                }
              }}
            >
              {CONTOUR_OPTIONS.map((option) => (
                <ToggleGroupItem key={option.value} value={option.value}>
                  {option.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-foreground">
              Control Bevel
            </span>
            <ToggleGroup
              aria-label="Specimen control bevel"
              variant="outline"
              size="sm"
              spacing={1}
              className="flex w-full flex-wrap"
              value={[optics.bevel]}
              onValueChange={(next) => {
                const picked = next[0]
                if (isControlBevel(picked)) {
                  setOptics((prev) => ({ ...prev, bevel: picked }))
                }
              }}
            >
              {BEVEL_OPTIONS.map((option) => (
                <ToggleGroupItem key={option.value} value={option.value}>
                  {option.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-foreground">
              Corner Shape
            </span>
            <ToggleGroup
              aria-label="Specimen corner geometry"
              variant="outline"
              size="sm"
              spacing={1}
              className="flex w-full flex-wrap"
              value={[optics.cornerShape]}
              onValueChange={(next) => {
                const picked = next[0]
                if (isCornerShape(picked)) {
                  setOptics((prev) => ({ ...prev, cornerShape: picked }))
                }
              }}
            >
              {CORNER_SHAPE_OPTIONS.map((option) => (
                <ToggleGroupItem key={option.value} value={option.value}>
                  {option.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-foreground">
              Field Fill
            </span>
            <ToggleGroup
              aria-label="Specimen field treatment"
              variant="outline"
              size="sm"
              spacing={1}
              className="flex w-full flex-wrap"
              value={[optics.fieldFill]}
              onValueChange={(next) => {
                const picked = next[0]
                if (isFieldFill(picked)) {
                  setOptics((prev) => ({ ...prev, fieldFill: picked }))
                }
              }}
            >
              {FIELD_FILL_OPTIONS.map((option) => (
                <ToggleGroupItem key={option.value} value={option.value}>
                  {option.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        </div>

        {/* Local Preview Stage with soft backdrop so frosted and liquid-glass read clearly */}
        <div
          data-testid="surface-optics-stage"
          data-ui-field-fill={optics.fieldFill}
          className="relative flex flex-col gap-4 overflow-hidden rounded-2xl border border-border bg-muted/50 p-5 sm:p-6 lg:col-span-7"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute start-6 -top-12 size-44 rounded-full bg-primary/15 blur-2xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute end-6 -bottom-12 size-48 rounded-full bg-accent/40 blur-2xl"
          />

          <div className="relative z-10 flex flex-col gap-4">
            <Card
              size="sm"
              data-ui-material={optics.material}
              data-ui-contour={optics.contour}
              data-ui-corner-shape={optics.cornerShape}
            >
              <CardHeader>
                <CardTitle>Scoped Optics Specimen</CardTitle>
                <CardDescription>
                  Surface material, contour, bevel, corner shape, and field fill
                  stay local to this card and its controls.
                </CardDescription>
                <CardAction>
                  <Badge variant="outline">Class B</Badge>
                </CardAction>
              </CardHeader>

              <CardContent className="flex flex-col gap-4">
                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor="optics-lab-token-input">
                      Surface preset tag
                    </FieldLabel>
                    <Input
                      id="optics-lab-token-input"
                      data-ui-corner-shape={optics.cornerShape}
                      defaultValue="clean-surface-v2"
                      readOnly
                    />
                  </Field>
                </FieldGroup>

                <Well size="sm" data-ui-corner-shape={optics.cornerShape}>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-foreground">
                      Sunken cavity readout
                    </span>
                    <span className="font-mono text-muted-foreground">
                      data-depth=&quot;sunken&quot;
                    </span>
                  </div>
                </Well>
              </CardContent>

              <CardFooter className="flex-wrap justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    data-ui-bevel={optics.bevel}
                    data-ui-corner-shape={optics.cornerShape}
                  >
                    Primary
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    data-ui-bevel={optics.bevel}
                    data-ui-corner-shape={optics.cornerShape}
                  >
                    Secondary
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    data-ui-bevel={optics.bevel}
                    data-ui-corner-shape={optics.cornerShape}
                  >
                    Outline
                  </Button>
                </div>
                <span className="text-xs text-muted-foreground">
                  Zero html mutation
                </span>
              </CardFooter>
            </Card>

            {/* Live pill readout of exact local data-ui-* attributes */}
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-border bg-background/80 px-3 py-2">
              <span className="text-xs font-medium text-muted-foreground">
                Active local attrs:
              </span>
              {appliedAttrs.map((attr) => (
                <code
                  key={attr}
                  className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground"
                >
                  {attr}
                </code>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
