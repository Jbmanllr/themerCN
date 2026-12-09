"use client"

import { ArrowUpDownIcon } from "lucide-react"
import { useState } from "react"
import { Bar, BarChart, CartesianGrid, XAxis } from "recharts"

import { useCanvasLayout } from "@/components/playground/canvas-layout-context"
import { ComponentSlot } from "@/components/playground/component-slot"
import {
  AdaptiveSectionSlots,
  SectionFramingSelect,
  resolveEffectiveSectionFraming,
} from "@/components/playground/playground-section"
import {
  Section,
  SectionAction,
  SectionBody,
  SectionDescription,
  SectionFooter,
  SectionHeader,
  SectionTitle,
} from "@/components/primitives/section"
import type { PlaygroundFilterResult } from "@/lib/design-system"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Calendar } from "@workspace/ui/components/calendar"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@workspace/ui/components/chart"
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table"
import { calendarLabels } from "@workspace/ui/lib/calendar-labels"
import { cn } from "@workspace/ui/lib/utils"

interface ContrastRow {
  readonly pair: string
  readonly role: string
  readonly wcag: number
  readonly apca: string
  readonly status: "AAA" | "AA"
}

const CONTRAST_ROWS: readonly ContrastRow[] = [
  {
    pair: "foreground / background",
    role: "Canvas text",
    wcag: 14.9,
    apca: "+97 Lc",
    status: "AAA",
  },
  {
    pair: "primary-foreground / primary",
    role: "Primary button",
    wcag: 15.1,
    apca: "-98 Lc",
    status: "AAA",
  },
  {
    pair: "muted-foreground / card",
    role: "Secondary copy",
    wcag: 6.4,
    apca: "+68 Lc",
    status: "AA",
  },
  {
    pair: "destructive / background",
    role: "Error callout",
    wcag: 5.3,
    apca: "+61 Lc",
    status: "AA",
  },
  {
    pair: "accent-foreground / accent",
    role: "Highlighted chip",
    wcag: 7.4,
    apca: "+74 Lc",
    status: "AAA",
  },
] as const

interface TelemetryPoint {
  preset: string
  contrast: number
  weight: number
  darkDelta: number
}

const TELEMETRY_DATA: TelemetryPoint[] = [
  { preset: "Clean", contrast: 94, weight: 30, darkDelta: 78 },
  { preset: "Classic", contrast: 92, weight: 46, darkDelta: 82 },
  { preset: "Editorial", contrast: 91, weight: 34, darkDelta: 80 },
  { preset: "Cockpit", contrast: 95, weight: 42, darkDelta: 86 },
  { preset: "Luminous", contrast: 89, weight: 64, darkDelta: 76 },
  { preset: "Ink", contrast: 100, weight: 74, darkDelta: 96 },
]

const TELEMETRY_CONFIG = {
  contrast: { label: "Contrast Score", color: "var(--chart-1)" },
  weight: { label: "Visual Weight", color: "var(--chart-2)" },
  darkDelta: { label: "Dark Elevation", color: "var(--chart-3)" },
} satisfies ChartConfig

// Deterministic month so visual snapshots never drift by wall clock.
const AUDIT_MONTH = new Date(2026, 9, 1)

export function SectionData({ filter }: { filter: PlaygroundFilterResult }) {
  const {
    gridGapClass,
    resolveCols,
    sectionFraming,
    sectionOverrides,
    sectionSize,
  } = useCanvasLayout()
  const effectiveTableFraming = resolveEffectiveSectionFraming(
    sectionFraming,
    Object.hasOwn(sectionOverrides, "sec-data")
      ? sectionOverrides["sec-data"]
      : undefined
  )
  const [sortDesc, setSortDesc] = useState(true)
  const [range, setRange] = useState<
    { from: Date | undefined; to?: Date | undefined } | undefined
  >({
    from: new Date(2026, 9, 6),
    to: new Date(2026, 9, 12),
  })

  const sortedRows = [...CONTRAST_ROWS].sort((a, b) =>
    sortDesc ? b.wcag - a.wcag : a.wcag - b.wcag
  )

  return (
    <div className={cn("flex min-w-0 flex-col", gridGapClass)}>
      <ComponentSlot slug="table" filter={filter}>
        <Section
          data-testid="playground-section-table"
          size={sectionSize}
          framing={
            effectiveTableFraming !== undefined
              ? { base: effectiveTableFraming }
              : undefined
          }
          className="min-w-0"
        >
          <AdaptiveSectionSlots
            composition={effectiveTableFraming}
            header={
              <SectionHeader>
                <SectionTitle>Contrast Audit Table</SectionTitle>
                <SectionDescription>
                  Sortable WCAG 2.2 contrast ratios and advisory APCA lightness
                  values with tabular numerals.
                </SectionDescription>
                <SectionAction>
                  <SectionFramingSelect
                    sectionId="sec-data"
                    label="Data & Schedules"
                  />
                </SectionAction>
              </SectionHeader>
            }
            body={
              <SectionBody>
                <Table>
                  <TableCaption>
                    Clean Flagship Preset baseline contrast audit (light mode).
                  </TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Token Pair</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead className="text-end">
                        <Button
                          size="xs"
                          variant="ghost"
                          onClick={() => setSortDesc((prev) => !prev)}
                        >
                          WCAG Ratio
                          <ArrowUpDownIcon data-icon="inline-end" />
                        </Button>
                      </TableHead>
                      <TableHead className="text-end">APCA (Beta)</TableHead>
                      <TableHead className="text-end">Grade</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sortedRows.map((row) => (
                      <TableRow key={row.pair}>
                        <TableCell className="font-mono text-xs">
                          {row.pair}
                        </TableCell>
                        <TableCell>{row.role}</TableCell>
                        <TableCell className="text-end font-mono tabular-nums">
                          {row.wcag.toFixed(1)}:1
                        </TableCell>
                        <TableCell className="text-end font-mono tabular-nums">
                          {row.apca}
                        </TableCell>
                        <TableCell className="text-end">
                          <Badge
                            variant={
                              row.status === "AAA" ? "default" : "secondary"
                            }
                          >
                            {row.status}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                  <TableFooter>
                    <TableRow>
                      <TableCell colSpan={2}>
                        Summary (5 audited pairs)
                      </TableCell>
                      <TableCell className="text-end font-mono tabular-nums">
                        min 5.3:1
                      </TableCell>
                      <TableCell className="text-end font-mono tabular-nums">
                        min 61 Lc
                      </TableCell>
                      <TableCell className="text-end">5 / 5 pass</TableCell>
                    </TableRow>
                  </TableFooter>
                </Table>
              </SectionBody>
            }
            footer={
              <SectionFooter className="justify-between text-xs text-muted-foreground">
                <span>Rendered inside a semantic Section container</span>
                <Badge variant="outline">5 / 5 AA &amp; AAA</Badge>
              </SectionFooter>
            }
          />
        </Section>
      </ComponentSlot>

      <div
        className={cn(
          "grid items-start",
          gridGapClass,
          resolveCols(
            "grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1.4fr)_auto]"
          )
        )}
      >
        <ComponentSlot slug="chart" filter={filter}>
          <Card className="min-w-0">
            <CardHeader>
              <CardTitle>Preset Telemetry</CardTitle>
              <CardDescription>
                Multi-series bar chart mapped directly to the active Theme chart
                color tokens.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ChartContainer
                config={TELEMETRY_CONFIG}
                className="aspect-video w-full"
              >
                <BarChart data={TELEMETRY_DATA} accessibilityLayer>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="preset" tickLine={false} axisLine={false} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <ChartLegend content={<ChartLegendContent />} />
                  <Bar
                    dataKey="contrast"
                    fill="var(--color-contrast)"
                    radius={6}
                  />
                  <Bar dataKey="weight" fill="var(--color-weight)" radius={6} />
                  <Bar
                    dataKey="darkDelta"
                    fill="var(--color-darkDelta)"
                    radius={6}
                  />
                </BarChart>
              </ChartContainer>
            </CardContent>
          </Card>
        </ComponentSlot>

        <ComponentSlot slug="calendar" filter={filter}>
          <Card className="min-w-0">
            <CardHeader>
              <CardTitle>Release Schedule</CardTitle>
              <CardDescription>
                Interactive date-range calendar with consistent locale labels.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex justify-center">
              <div className="w-fit max-w-full overflow-x-auto rounded-2xl border border-border">
                <Calendar
                  labels={calendarLabels}
                  mode="range"
                  defaultMonth={AUDIT_MONTH}
                  selected={range}
                  onSelect={setRange}
                />
              </div>
            </CardContent>
          </Card>
        </ComponentSlot>
      </div>
    </div>
  )
}
