"use client"

import { ArrowUpDownIcon } from "lucide-react"
import { useState } from "react"
import { Bar, BarChart, CartesianGrid, XAxis } from "recharts"

import { ComponentSlot } from "@/components/playground/component-slot"
import {
  Section,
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
    <div className="flex flex-col gap-6">
      <ComponentSlot slug="table" filter={filter}>
        <Section data-testid="playground-section-table">
          <SectionHeader>
            <SectionTitle>Token Contrast Audit Table</SectionTitle>
            <SectionDescription>
              Sortable WCAG 2.2 ratios and advisory APCA Lc values inside a
              semantic &lt;Section&gt; container with tabular numerals.
            </SectionDescription>
          </SectionHeader>
          <SectionBody>
            <Table>
              <TableCaption>
                Clean Flagship Preset baseline contrast audit (light mode).
              </TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead>Token Pair</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead className="text-right">
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={() => setSortDesc((prev) => !prev)}
                    >
                      WCAG Ratio
                      <ArrowUpDownIcon data-icon="inline-end" />
                    </Button>
                  </TableHead>
                  <TableHead className="text-right">APCA (Beta)</TableHead>
                  <TableHead className="text-right">Grade</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedRows.map((row) => (
                  <TableRow key={row.pair}>
                    <TableCell className="font-mono text-xs">
                      {row.pair}
                    </TableCell>
                    <TableCell>{row.role}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">
                      {row.wcag.toFixed(1)}:1
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">
                      {row.apca}
                    </TableCell>
                    <TableCell className="text-right">
                      <Badge
                        variant={row.status === "AAA" ? "default" : "secondary"}
                      >
                        {row.status}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell colSpan={2}>Summary (5 audited pairs)</TableCell>
                  <TableCell className="text-right font-mono tabular-nums">
                    min 5.3:1
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums">
                    min 61 Lc
                  </TableCell>
                  <TableCell className="text-right">5 / 5 pass</TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          </SectionBody>
          <SectionFooter className="justify-between text-xs text-muted-foreground">
            <span>Wrapped in &lt;Section&gt; (ADR 0004 Namespace 4)</span>
            <Badge variant="outline">5 / 5 AA &amp; AAA</Badge>
          </SectionFooter>
        </Section>
      </ComponentSlot>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.4fr)_auto]">
        <ComponentSlot slug="chart" filter={filter}>
          <Card>
            <CardHeader>
              <CardTitle>Flagship Telemetry Chart</CardTitle>
              <CardDescription>
                Multi-series Recharts BarChart bound directly to --chart-1,
                --chart-2, and --chart-3.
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
          <Card>
            <CardHeader>
              <CardTitle>Release Window Calendar</CardTitle>
              <CardDescription>
                Interactive date-range Calendar with pinned locale labels.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex justify-center">
              <div className="w-fit overflow-hidden rounded-2xl border border-border">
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
