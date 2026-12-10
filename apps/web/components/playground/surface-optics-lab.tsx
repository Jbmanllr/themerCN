"use client"

import { RotateCcwIcon } from "lucide-react"
import { useId, useState } from "react"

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
  type SurfaceOpticOption,
  type SurfaceOpticsState,
} from "@/lib/framing-catalog"
import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import { Field, FieldGroup, FieldLabel } from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
import { Label } from "@workspace/ui/components/label"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"

interface OpticSelectFieldProps<T extends string> {
  readonly id: string
  readonly label: string
  readonly ariaLabel: string
  readonly value: T
  readonly options: readonly SurfaceOpticOption<T>[]
  readonly onValueChange: (value: string | null) => void
}

function OpticSelectField<T extends string>({
  id,
  label,
  ariaLabel,
  value,
  options,
  onValueChange,
}: OpticSelectFieldProps<T>) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select items={options} value={value} onValueChange={onValueChange}>
        <SelectTrigger
          id={id}
          size="sm"
          aria-label={ariaLabel}
          className="w-full"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>
          <SelectGroup>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  )
}

export function SurfaceOpticsLab() {
  const [optics, setOptics] = useState<SurfaceOpticsState>(
    INITIAL_SURFACE_OPTICS
  )
  const idPrefix = useId()

  const atDefault = isDefaultSurfaceOptics(optics)
  const appliedAttrs = formatSurfaceOpticsAttrs(optics)

  return (
    <div
      data-testid="surface-optics-lab"
      className="flex min-w-0 flex-col gap-5"
    >
      {/* Controls strip */}
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">
            Scoped overrides apply only to the specimen below without touching{" "}
            <code className="font-mono text-foreground">&lt;html&gt;</code>.
          </p>
          <Button
            type="button"
            size="xs"
            variant="outline"
            disabled={atDefault}
            onClick={() => setOptics(DEFAULT_SURFACE_OPTICS)}
          >
            <RotateCcwIcon data-icon="inline-start" />
            Reset local optics
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <OpticSelectField
            id={`${idPrefix}-material`}
            label="Material"
            ariaLabel="Specimen optical transmission"
            value={optics.material}
            options={MATERIAL_OPTIONS}
            onValueChange={(next) => {
              if (isSurfaceMaterial(next)) {
                setOptics((prev) => ({ ...prev, material: next }))
              }
            }}
          />

          <OpticSelectField
            id={`${idPrefix}-contour`}
            label="Surface Contour"
            ariaLabel="Specimen face curvature"
            value={optics.contour}
            options={CONTOUR_OPTIONS}
            onValueChange={(next) => {
              if (isSurfaceContour(next)) {
                setOptics((prev) => ({ ...prev, contour: next }))
              }
            }}
          />

          <OpticSelectField
            id={`${idPrefix}-bevel`}
            label="Control Bevel"
            ariaLabel="Specimen control bevel"
            value={optics.bevel}
            options={BEVEL_OPTIONS}
            onValueChange={(next) => {
              if (isControlBevel(next)) {
                setOptics((prev) => ({ ...prev, bevel: next }))
              }
            }}
          />

          <OpticSelectField
            id={`${idPrefix}-corner-shape`}
            label="Corner Shape"
            ariaLabel="Specimen corner geometry"
            value={optics.cornerShape}
            options={CORNER_SHAPE_OPTIONS}
            onValueChange={(next) => {
              if (isCornerShape(next)) {
                setOptics((prev) => ({ ...prev, cornerShape: next }))
              }
            }}
          />

          <OpticSelectField
            id={`${idPrefix}-field-fill`}
            label="Field Fill"
            ariaLabel="Specimen field treatment"
            value={optics.fieldFill}
            options={FIELD_FILL_OPTIONS}
            onValueChange={(next) => {
              if (isFieldFill(next)) {
                setOptics((prev) => ({ ...prev, fieldFill: next }))
              }
            }}
          />
        </div>
      </div>

      {/* Local Preview Stage with soft backdrop so frosted and liquid-glass read clearly */}
      <div
        data-testid="surface-optics-stage"
        data-ui-field-fill={optics.fieldFill}
        className="relative flex flex-col gap-4 overflow-hidden rounded-2xl border border-border bg-muted/50 p-5 sm:p-6"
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
                Material, contour, bevel, corners, and field fill stay local to
                this card.
              </CardDescription>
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
                    Recessed well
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
                  type="button"
                  size="sm"
                  data-ui-bevel={optics.bevel}
                  data-ui-corner-shape={optics.cornerShape}
                >
                  Primary
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  data-ui-bevel={optics.bevel}
                  data-ui-corner-shape={optics.cornerShape}
                >
                  Secondary
                </Button>
                <Button
                  type="button"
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

          {/* Live readout of active local data-ui-* attributes */}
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
  )
}
