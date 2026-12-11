"use client"

import { useId, useState } from "react"

import { useCanvasLayout } from "@/components/playground/canvas-layout-context"
import { Cell, Grid, GridMark } from "@/components/primitives/grid"
import { GridVertices } from "@/components/primitives/grid-vertices"
import { Marks } from "@/components/primitives/marks"
import {
  Container,
  Section,
  SectionAction,
  SectionDescription,
  SectionEyebrow,
  SectionHeader,
  SectionTitle,
} from "@/components/primitives/section"
import {
  CANVAS_GRID_EDGES_OPTIONS,
  CANVAS_GRID_RULES_OPTIONS,
  CORNER_MARKS_OPTIONS,
  RULE_STYLE_CLASS,
  RULE_STYLE_OPTIONS,
  isCanvasGridEdges,
  isCanvasGridRules,
  isCornerMarksOption,
  isRuleStyleOption,
  type CanvasGridEdges,
  type CanvasGridRules,
  type CornerMarksOption,
  type RuleStyleOption,
} from "@/lib/canvas-layout"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@workspace/ui/components/accordion"
import { Badge } from "@workspace/ui/components/badge"
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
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
import { Switch } from "@workspace/ui/components/switch"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table"
import { cn } from "@workspace/ui/lib/utils"

export function SectionLayoutAtlas() {
  const idPrefix = useId()
  const { containerWidth, sectionRhythm } = useCanvasLayout()
  const [rules, setRules] = useState<CanvasGridRules>("rows cols")
  const [edges, setEdges] = useState<CanvasGridEdges>("all")
  const [marks, setMarks] = useState<CornerMarksOption>("crosshair")
  const [ruleStyle, setRuleStyle] = useState<RuleStyleOption>("solid")
  const [exactVertices, setExactVertices] = useState(false)

  const activeVertices = exactVertices && marks !== "none"
  const ruleClass = RULE_STYLE_CLASS[ruleStyle]

  return (
    <Section
      as="section"
      id="sec-layout-atlas"
      aria-labelledby="sec-layout-atlas-heading"
      tone="default"
      space={sectionRhythm}
      className="scroll-mt-14"
    >
      <Container
        width={containerWidth}
        className={cn("flex flex-col gap-10", ruleClass)}
      >
        <SectionHeader>
          <SectionEyebrow>
            Architecture 04C · Grid &amp; Tokens Atlas
          </SectionEyebrow>
          <SectionTitle as="h2" id="sec-layout-atlas-heading">
            Stacked Grids, Marks &amp; Transversal Primitives
          </SectionTitle>
          <SectionDescription>
            One 0-JS CSS Grid engine powers stacked page bands, 2D bento grids,
            hatched/dotted filler cells, corner marks, and untouched shadcn/ui
            components through shared{" "}
            <code className="font-mono text-xs">--rule-*</code> tokens.
          </SectionDescription>
          <SectionAction>
            <Badge variant="outline">3 Primitives · 0-JS Default</Badge>
          </SectionAction>
        </SectionHeader>

        {/* Controls */}
        <div
          data-testid="atlas-grid-partition-sandbox"
          className="flex flex-wrap items-end gap-4"
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${idPrefix}-rules`}>Rules</Label>
            <Select
              items={CANVAS_GRID_RULES_OPTIONS}
              value={rules}
              onValueChange={(v) => {
                if (isCanvasGridRules(v)) setRules(v)
              }}
            >
              <SelectTrigger
                id={`${idPrefix}-rules`}
                size="sm"
                aria-label="Atlas grid rules"
                className="w-44"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false}>
                <SelectGroup>
                  {CANVAS_GRID_RULES_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${idPrefix}-edges`}>Edges</Label>
            <Select
              items={CANVAS_GRID_EDGES_OPTIONS}
              value={edges}
              onValueChange={(v) => {
                if (isCanvasGridEdges(v)) setEdges(v)
              }}
            >
              <SelectTrigger
                id={`${idPrefix}-edges`}
                size="sm"
                aria-label="Atlas grid edges"
                className="w-32"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false}>
                <SelectGroup>
                  {CANVAS_GRID_EDGES_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${idPrefix}-marks`}>Corner marks</Label>
            <Select
              items={CORNER_MARKS_OPTIONS}
              value={marks}
              onValueChange={(v) => {
                if (isCornerMarksOption(v)) setMarks(v)
              }}
            >
              <SelectTrigger
                id={`${idPrefix}-marks`}
                size="sm"
                aria-label="Atlas corner marks"
                className="w-32"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false}>
                <SelectGroup>
                  {CORNER_MARKS_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${idPrefix}-style`}>Rule style</Label>
            <Select
              items={RULE_STYLE_OPTIONS}
              value={ruleStyle}
              onValueChange={(v) => {
                if (isRuleStyleOption(v)) setRuleStyle(v)
              }}
            >
              <SelectTrigger
                id={`${idPrefix}-style`}
                size="sm"
                aria-label="Atlas rule style"
                className="w-28"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false}>
                <SelectGroup>
                  {RULE_STYLE_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>

          <div className="flex h-8 items-center gap-2">
            <Switch
              id={`${idPrefix}-vertices`}
              size="sm"
              checked={activeVertices}
              disabled={marks === "none"}
              onCheckedChange={setExactVertices}
            />
            <Label htmlFor={`${idPrefix}-vertices`}>
              Exact vertices (&lt;GridVertices /&gt;)
            </Label>
          </div>
        </div>

        {/* 1. Stacked Grids + Pattern Break + GridMark */}
        <div data-testid="atlas-stacked-grids" className="flex flex-col">
          <Grid columns={1} edges="all" marks={marks}>
            <Cell className="flex flex-wrap items-center justify-between gap-2 bg-card/60">
              <span className="text-sm font-medium">
                Stacked Header Grid (columns=1)
              </span>
              <code className="font-mono text-xs text-muted-foreground">
                1px collapsed seam with Grid below
              </code>
            </Cell>
          </Grid>

          <Grid
            columns={3}
            rules={rules}
            edges={edges}
            marks={marks}
            markOverlay={activeVertices ? <GridVertices /> : undefined}
            className="[--cols:1] md:[--cols:3]"
          >
            <GridMark col={2} row={2} />
            <GridMark col={3} row={2} finish="dots" />
            <Cell span={2} className="bg-card/40">
              <p className="text-sm font-medium">Spanning Cell (span=2)</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Clamps safely to 1 column on narrow screens.
              </p>
            </Cell>
            <Cell className="bg-card/40">
              <p className="text-sm font-medium">Explicit GridMark</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Pure-CSS crosshair &amp; dot pinned onto (2,2) and (3,2).
              </p>
            </Cell>
            <Cell className="bg-card/30">
              <p className="text-xs font-medium">Auto-flow 01</p>
            </Cell>
            <Cell className="bg-card/30">
              <p className="text-xs font-medium">Auto-flow 02</p>
            </Cell>
            <Cell pattern="dotted" padded={false} className="min-h-20" />
          </Grid>

          <Grid columns={1} edges="all" marks={marks}>
            <Cell pattern="hatched" padded={false} className="h-10" />
          </Grid>
        </div>

        {/* 2. Standalone Marks */}
        <div
          data-testid="atlas-standalone-marks"
          className="grid grid-cols-1 gap-6 md:grid-cols-2"
        >
          <Marks finish={marks === "none" ? "crosshair" : marks}>
            <Card size="sm">
              <CardHeader>
                <CardTitle>Standalone &lt;Marks&gt;</CardTitle>
                <CardDescription>
                  Wrap any single Card or Panel to add 4-corner marks with zero
                  JS.
                </CardDescription>
              </CardHeader>
            </Card>
          </Marks>

          <Marks finish="brackets">
            <Card size="sm">
              <CardHeader>
                <CardTitle>Brackets Finish</CardTitle>
                <CardDescription>
                  Inherits --mark-size, --mark-width, and --mark-color live.
                </CardDescription>
              </CardHeader>
            </Card>
          </Marks>
        </div>

        {/* 3. Transversal Vendored Primitives */}
        <div
          data-testid="atlas-vendored-partitions"
          className="grid grid-cols-1 gap-6 md:grid-cols-3"
        >
          <ItemGroup
            data-testid="atlas-item-group-1d"
            data-rules="rows"
            data-edges="rounded"
          >
            <Item role="listitem" size="xs">
              <ItemContent>
                <ItemTitle>ItemGroup</ItemTitle>
                <ItemDescription>data-rules=&quot;rows&quot;</ItemDescription>
              </ItemContent>
              <ItemActions>
                <Badge variant="secondary">CSS</Badge>
              </ItemActions>
            </Item>
            <Item role="listitem" size="xs">
              <ItemContent>
                <ItemTitle>Untouched packages/ui</ItemTitle>
                <ItemDescription>Follows --rule-style live</ItemDescription>
              </ItemContent>
            </Item>
          </ItemGroup>

          <Table
            data-testid="atlas-table-partition"
            data-rules="rows cols"
            data-edges="rounded"
          >
            <TableHeader>
              <TableRow>
                <TableHead>Token</TableHead>
                <TableHead>Style</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell className="font-mono text-xs">
                  --rule-style
                </TableCell>
                <TableCell className="font-mono text-xs">{ruleStyle}</TableCell>
              </TableRow>
              <TableRow>
                <TableCell className="font-mono text-xs">
                  --rule-width
                </TableCell>
                <TableCell className="font-mono text-xs">1px</TableCell>
              </TableRow>
            </TableBody>
          </Table>

          <Accordion
            data-testid="atlas-accordion-partition"
            defaultValue={["item-1"]}
            data-rules="rows"
            data-edges="rounded"
          >
            <AccordionItem value="item-1">
              <AccordionTrigger>Accordion rows</AccordionTrigger>
              <AccordionContent>
                Reads the exact same --rule-* variables via CSS Bridge.
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="item-2">
              <AccordionTrigger>Zero component forks</AccordionTrigger>
              <AccordionContent>
                Safe for future shadcn CLI upgrades.
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>
      </Container>
    </Section>
  )
}
