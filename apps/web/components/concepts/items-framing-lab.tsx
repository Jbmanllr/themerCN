"use client"

import { useId, useState } from "react"

import {
  CONCEPT_RULE_WIDTH_CLASS,
  CONCEPT_RULE_WIDTH_OPTIONS,
  ConceptCodeSection,
  ITEM_EDGES_OPTIONS,
  ITEM_RULES_OPTIONS,
  InlineSelect,
  PageInspectorBar,
  RULE_STYLE_CLASS,
  RULE_STYLE_OPTIONS,
  SpotlightOverlay,
  SpotlightTag,
  isConceptRuleWidth,
  isItemRules,
  isRuleStyleOption,
  useSpotlightInspector,
  type ConceptRuleWidth,
  type ConceptSelectOption,
  type ItemRules,
  type RuleStyleOption,
  type SpotlightLayerMeta,
} from "@/components/concepts/concept-controls"
import { CardSurface } from "@/components/primitives/card-surface"
import { frameProps } from "@/components/primitives/frame-props"
import {
  Container,
  Section,
  SectionDescription,
  SectionHeader,
  SectionTitle,
} from "@/components/primitives/section"
import { isCanvasGridEdges, type CanvasGridEdges } from "@/lib/canvas-layout"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@workspace/ui/components/accordion"
import { Badge } from "@workspace/ui/components/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table"
import { cn } from "@workspace/ui/lib/utils"

type ItemLayerId = "item" | "table" | "accordion" | "card"
type TableRules = "none" | "rows" | "rows cols"
type CardFramingMode =
  "stock" | "segmented" | "nested" | "detached" | "outboard"

const BY_ID: Readonly<Record<ItemLayerId, SpotlightLayerMeta<ItemLayerId>>> = {
  item: {
    id: "item",
    tag: "<ItemGroup>",
    summary: "Stock shadcn list styled with data-rules and data-edges.",
    tokens: "data-rules · data-edges · --rule-*",
    dotClass: "bg-sky-500",
    overlayClass: "ring-1 ring-inset ring-sky-500/55 bg-sky-500/8",
    badgeClass:
      "border-sky-500/40 bg-sky-500/15 text-sky-700 dark:text-sky-200",
  },
  table: {
    id: "table",
    tag: "<Table>",
    summary: "Stock shadcn table using the same line style and thickness.",
    tokens: "data-rules='rows|rows cols' · data-edges",
    dotClass: "bg-emerald-500",
    overlayClass: "ring-1 ring-inset ring-emerald-500/55 bg-emerald-500/8",
    badgeClass:
      "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-200",
  },
  accordion: {
    id: "accordion",
    tag: "<Accordion>",
    summary: "Stock shadcn accordion sharing the same row dividers.",
    tokens: "data-rules · data-edges · --rule-*",
    dotClass: "bg-amber-500",
    overlayClass: "ring-1 ring-inset ring-amber-500/60 bg-amber-500/10",
    badgeClass:
      "border-amber-500/45 bg-amber-500/15 text-amber-800 dark:text-amber-200",
  },
  card: {
    id: "card",
    tag: "<Card>",
    summary: "Stock shadcn card styled with different framing recipes.",
    tokens: "frameProps('segmented' | 'nested' | 'detached' | 'outboard')",
    dotClass: "bg-violet-500",
    overlayClass: "ring-1 ring-inset ring-violet-500/55 bg-violet-500/8",
    badgeClass:
      "border-violet-500/40 bg-violet-500/15 text-violet-700 dark:text-violet-200",
  },
}

const LAYERS: readonly SpotlightLayerMeta<ItemLayerId>[] = [
  BY_ID.item,
  BY_ID.table,
  BY_ID.accordion,
  BY_ID.card,
]

const TABLE_RULES_OPTIONS: readonly ConceptSelectOption<TableRules>[] = [
  { value: "none", label: "None" },
  { value: "rows", label: "Rows" },
  { value: "rows cols", label: "Rows + cols" },
]

const CARD_FRAMING_OPTIONS: readonly ConceptSelectOption<CardFramingMode>[] = [
  { value: "stock", label: "Default" },
  { value: "segmented", label: "Segmented" },
  { value: "nested", label: "Nested" },
  { value: "outboard", label: "Outboard" },
  { value: "detached", label: "Detached" },
]

function isTableRules(v: string | null): v is TableRules {
  return v === "none" || v === "rows" || v === "rows cols"
}
function isCardFramingMode(v: string | null): v is CardFramingMode {
  return (
    v === "stock" ||
    v === "segmented" ||
    v === "nested" ||
    v === "outboard" ||
    v === "detached"
  )
}

export function ItemsFramingLab() {
  const idPrefix = useId()
  const inspector = useSpotlightInspector<ItemLayerId>()
  const { isLit, hoverProps, overlayOpacity } = inspector

  const [rules, setRules] = useState<ItemRules>("rows")
  const [tableRules, setTableRules] = useState<TableRules>("rows cols")
  const [edges, setEdges] = useState<CanvasGridEdges>("rounded")
  const [ruleStyle, setRuleStyle] = useState<RuleStyleOption>("solid")
  const [ruleWidth, setRuleWidth] = useState<ConceptRuleWidth>("theme")
  const [cardFraming, setCardFraming] = useState<CardFramingMode>("segmented")

  const tokenClasses = cn(
    RULE_STYLE_CLASS[ruleStyle],
    CONCEPT_RULE_WIDTH_CLASS[ruleWidth]
  )
  const dataRules = rules !== "none" ? rules : undefined
  const dataTableRules = tableRules !== "none" ? tableRules : undefined
  const dataEdges = edges !== "none" ? edges : undefined
  const cardAttrs =
    cardFraming === "stock" ? undefined : frameProps(cardFraming)
  const usesCardSurface = cardFraming === "nested"

  const reset = () => {
    setRules("rows")
    setTableRules("rows cols")
    setEdges("rounded")
    setRuleStyle("solid")
    setRuleWidth("theme")
    setCardFraming("segmented")
    inspector.reset()
  }

  const cardBody = (
    <>
      <CardHeader>
        <CardTitle>Deployment</CardTitle>
        <CardDescription>Production build is live on main.</CardDescription>
      </CardHeader>
      <CardContent>
        <span className="font-mono text-xs text-muted-foreground">
          v0.1.0 · 2m ago
        </span>
      </CardContent>
    </>
  )

  const listAttrsStr = [
    dataRules ? `data-rules="${dataRules}"` : "",
    dataEdges ? `data-edges="${dataEdges}"` : "",
  ]
    .filter(Boolean)
    .join(" ")
  const tableAttrsStr = [
    dataTableRules ? `data-rules="${dataTableRules}"` : "",
    dataEdges ? `data-edges="${dataEdges}"` : "",
  ]
    .filter(Boolean)
    .join(" ")

  const code = [
    `import { ItemGroup, Item } from "@workspace/ui/components/item"`,
    `import { Table } from "@workspace/ui/components/table"`,
    `import { Accordion } from "@workspace/ui/components/accordion"`,
    `import { Card } from "@workspace/ui/components/card"`,
    cardFraming !== "stock"
      ? `import { frameProps } from "@/components/primitives/frame-props"`
      : null,
    usesCardSurface
      ? `import { CardSurface } from "@/components/primitives/card-surface"`
      : null,
    ``,
    `<div${tokenClasses ? ` className="${tokenClasses}"` : ""}>`,
    `  <ItemGroup${listAttrsStr ? ` ${listAttrsStr}` : ""}>...</ItemGroup>`,
    `  <Table${tableAttrsStr ? ` ${tableAttrsStr}` : ""}>...</Table>`,
    `  <Accordion${listAttrsStr ? ` ${listAttrsStr}` : ""}>...</Accordion>`,
    cardFraming === "stock"
      ? `  <Card>...</Card>`
      : usesCardSurface
        ? `  <div {...frameProps("${cardFraming}")}><Card><CardSurface>...</CardSurface></Card></div>`
        : `  <div {...frameProps("${cardFraming}")}><Card>...</Card></div>`,
    `</div>`,
  ]
    .filter((line): line is string => line !== null)
    .join("\n")

  return (
    <>
      <PageInspectorBar
        layers={LAYERS}
        inspector={inspector}
        onReset={reset}
        idleHint="Hover any chip or component below."
        controls={
          <>
            <InlineSelect
              id={`${idPrefix}-rules`}
              label="Dividers"
              ariaLabel="Items lab rules"
              value={rules}
              items={ITEM_RULES_OPTIONS}
              widthClass="w-24"
              onValueChange={(v) => {
                if (isItemRules(v)) setRules(v)
              }}
            />
            <InlineSelect
              id={`${idPrefix}-table-rules`}
              label="Table"
              ariaLabel="Items lab table rules"
              value={tableRules}
              items={TABLE_RULES_OPTIONS}
              widthClass="w-32"
              onValueChange={(v) => {
                if (isTableRules(v)) setTableRules(v)
              }}
            />
            <InlineSelect
              id={`${idPrefix}-edges`}
              label="Border"
              ariaLabel="Items lab edges"
              value={edges}
              items={ITEM_EDGES_OPTIONS}
              widthClass="w-28"
              onValueChange={(v) => {
                if (isCanvasGridEdges(v)) setEdges(v)
              }}
            />
            <InlineSelect
              id={`${idPrefix}-style`}
              label="Lines"
              ariaLabel="Items lab rule style"
              value={ruleStyle}
              items={RULE_STYLE_OPTIONS}
              widthClass="w-24"
              onValueChange={(v) => {
                if (isRuleStyleOption(v)) setRuleStyle(v)
              }}
            />
            <InlineSelect
              id={`${idPrefix}-width`}
              label="Thickness"
              ariaLabel="Items lab rule width"
              value={ruleWidth}
              items={CONCEPT_RULE_WIDTH_OPTIONS}
              widthClass="w-24"
              onValueChange={(v) => {
                if (isConceptRuleWidth(v)) setRuleWidth(v)
              }}
            />
            <InlineSelect
              id={`${idPrefix}-card`}
              label="Card"
              ariaLabel="Items lab card framing"
              value={cardFraming}
              items={CARD_FRAMING_OPTIONS}
              widthClass="w-32"
              onValueChange={(v) => {
                if (isCardFramingMode(v)) setCardFraming(v)
              }}
            />
          </>
        }
      />

      <Section
        as="section"
        tone="default"
        space="default"
        className={tokenClasses}
      >
        <Container width="default" className="flex flex-col gap-8">
          <SectionHeader>
            <SectionTitle as="h1">
              Items, Table, Accordion &amp; Card
            </SectionTitle>
            <SectionDescription>
              The same line tokens work across stock shadcn components without
              editing any component files.
            </SectionDescription>
          </SectionHeader>

          <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
            {/* ItemGroup */}
            <div
              {...hoverProps("item")}
              className="relative flex flex-col gap-2 rounded-xl p-2"
            >
              <SpotlightOverlay
                visible={isLit("item")}
                overlayClass={BY_ID.item.overlayClass}
                opacity={overlayOpacity}
              />
              <SpotlightTag
                visible={isLit("item")}
                label="<ItemGroup>"
                badgeClass={BY_ID.item.badgeClass}
                positionClass="top-1 end-2"
                opacity={overlayOpacity}
              />
              <span className="font-mono text-xs text-muted-foreground">
                ItemGroup
              </span>
              <ItemGroup data-rules={dataRules} data-edges={dataEdges}>
                <Item role="listitem" size="xs">
                  <ItemContent>
                    <ItemTitle>Billing &amp; Usage</ItemTitle>
                    <ItemDescription>Invoices and plan limits</ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <Badge variant="secondary">Active</Badge>
                  </ItemActions>
                </Item>
                <Item role="listitem" size="xs">
                  <ItemContent>
                    <ItemTitle>API Keys</ItemTitle>
                    <ItemDescription>Manage workspace tokens</ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <Badge variant="outline">3 keys</Badge>
                  </ItemActions>
                </Item>
              </ItemGroup>
            </div>

            {/* Card */}
            <div
              {...hoverProps("card")}
              className="relative flex flex-col gap-2 rounded-xl p-2"
            >
              <SpotlightOverlay
                visible={isLit("card")}
                overlayClass={BY_ID.card.overlayClass}
                opacity={overlayOpacity}
              />
              <SpotlightTag
                visible={isLit("card")}
                label={`<Card> · ${cardFraming}`}
                badgeClass={BY_ID.card.badgeClass}
                positionClass="top-1 end-2"
                opacity={overlayOpacity}
              />
              <span className="font-mono text-xs text-muted-foreground">
                Card ({cardFraming})
              </span>
              <div {...cardAttrs}>
                <Card size="sm">
                  {usesCardSurface ? (
                    <CardSurface>{cardBody}</CardSurface>
                  ) : (
                    cardBody
                  )}
                  <CardFooter className="justify-between">
                    <span className="text-xs text-muted-foreground">
                      us-east-1
                    </span>
                    <Badge variant="secondary">Healthy</Badge>
                  </CardFooter>
                </Card>
              </div>
            </div>

            {/* Table */}
            <div
              {...hoverProps("table")}
              className="relative flex flex-col gap-2 rounded-xl p-2"
            >
              <SpotlightOverlay
                visible={isLit("table")}
                overlayClass={BY_ID.table.overlayClass}
                opacity={overlayOpacity}
              />
              <SpotlightTag
                visible={isLit("table")}
                label="<Table>"
                badgeClass={BY_ID.table.badgeClass}
                positionClass="top-1 end-2"
                opacity={overlayOpacity}
              />
              <span className="font-mono text-xs text-muted-foreground">
                Table
              </span>
              <Table data-rules={dataTableRules} data-edges={dataEdges}>
                <TableHeader>
                  <TableRow>
                    <TableHead>Token</TableHead>
                    <TableHead>Value</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell className="font-mono text-xs">
                      --rule-style
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {ruleStyle}
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-mono text-xs">
                      --rule-width
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {ruleWidth === "theme" ? "1px" : ruleWidth}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>

            {/* Accordion */}
            <div
              {...hoverProps("accordion")}
              className="relative flex flex-col gap-2 rounded-xl p-2"
            >
              <SpotlightOverlay
                visible={isLit("accordion")}
                overlayClass={BY_ID.accordion.overlayClass}
                opacity={overlayOpacity}
              />
              <SpotlightTag
                visible={isLit("accordion")}
                label="<Accordion>"
                badgeClass={BY_ID.accordion.badgeClass}
                positionClass="top-1 end-2"
                opacity={overlayOpacity}
              />
              <span className="font-mono text-xs text-muted-foreground">
                Accordion
              </span>
              <div onClick={(event) => event.stopPropagation()}>
                <Accordion
                  defaultValue={["one"]}
                  data-rules={dataRules}
                  data-edges={dataEdges}
                >
                  <AccordionItem value="one">
                    <AccordionTrigger>
                      How do dividers stay in sync?
                    </AccordionTrigger>
                    <AccordionContent>
                      They read the same CSS variables as Grid.
                    </AccordionContent>
                  </AccordionItem>
                  <AccordionItem value="two">
                    <AccordionTrigger>
                      Does this edit packages/ui?
                    </AccordionTrigger>
                    <AccordionContent>
                      No. All styling lives in the CSS bridge.
                    </AccordionContent>
                  </AccordionItem>
                </Accordion>
              </div>
            </div>
          </div>
        </Container>
      </Section>

      <ConceptCodeSection
        title="Best-practice JSX"
        note="Pass data-rules and data-edges directly to stock shadcn components — zero edits to packages/ui."
        code={code}
      />
    </>
  )
}
