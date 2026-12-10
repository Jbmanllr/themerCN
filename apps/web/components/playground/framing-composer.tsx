"use client"

import { CheckIcon, CopyIcon, LayersIcon } from "lucide-react"
import { useEffect, useId, useRef, useState } from "react"

import { useCanvasLayout } from "@/components/playground/canvas-layout-context"
import { FramingTupleControls } from "@/components/playground/framing-tuple-controls"
import { CardSurface } from "@/components/primitives/card-surface"
import {
  FRAMING_PRESET_RECIPES,
  formatFrameTuple,
  frameProps,
  type FrameComposition,
} from "@/components/primitives/frame-props"
import { ItemBody } from "@/components/primitives/item-body"
import {
  Panel,
  PanelAction,
  PanelBody,
  PanelDescription,
  PanelFooter,
  PanelHeader,
  PanelSurface,
  PanelTitle,
} from "@/components/primitives/panel"
import {
  CONTAINER_FRAMINGS,
  type ContainerFramingId,
} from "@/lib/design-system"
import {
  formatFramePropsSnippet,
  getLegalCompositionIndex,
  isContainerFramingRecipeId,
  matchCanonicalRecipe,
  usesSurfaceWrapper,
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
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemFooter,
  ItemHeader,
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
import { toast } from "@workspace/ui/components/toast"
import { cn } from "@workspace/ui/lib/utils"

type PreviewWidthMode = "full" | "compact" | "narrow"

interface PreviewWidthOption {
  readonly value: PreviewWidthMode
  readonly label: string
  readonly hint: string
}

const PREVIEW_WIDTH_BY_MODE = {
  full: {
    value: "full",
    label: "Full",
    hint: "Unconstrained container width across all three specimens.",
    columnClass: "w-full min-w-0",
  },
  compact: {
    value: "compact",
    label: "Compact 320px",
    hint: "Triggers compact padding and wrapped footers at 320px.",
    columnClass: "w-full max-w-80 min-w-0",
  },
  narrow: {
    value: "narrow",
    label: "Narrow 260px",
    hint: "Stacks header actions and bars for narrow 260px containers.",
    columnClass: "w-full max-w-65 min-w-0",
  },
} as const satisfies Record<
  PreviewWidthMode,
  PreviewWidthOption & { readonly columnClass: string }
>

const PREVIEW_WIDTH_OPTIONS: readonly PreviewWidthOption[] = [
  PREVIEW_WIDTH_BY_MODE.full,
  PREVIEW_WIDTH_BY_MODE.compact,
  PREVIEW_WIDTH_BY_MODE.narrow,
] as const

const RECIPE_SELECT_ITEMS: readonly {
  readonly value: ContainerFramingId
  readonly label: string
}[] = CONTAINER_FRAMINGS.map((recipe) => ({
  value: recipe.id,
  label: recipe.label,
}))

const ASYMMETRIC_RECIPE_ITEM = {
  value: "asymmetric",
  label: "Asymmetric",
} as const

function isPreviewWidthMode(value: unknown): value is PreviewWidthMode {
  return value === "full" || value === "compact" || value === "narrow"
}

export interface FramingComposerProps {
  readonly composition: FrameComposition
  readonly onCompositionChange: (next: FrameComposition) => void
}

export function FramingComposer({
  composition,
  onCompositionChange,
}: FramingComposerProps) {
  const { gridGapClass, panelFraming, setPanelFraming } = useCanvasLayout()
  const [previewWidth, setPreviewWidth] = useState<PreviewWidthMode>("full")
  const [copied, setCopied] = useState(false)
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const idPrefix = useId()
  const recipeSelectId = `${idPrefix}-recipe`
  const widthSelectId = `${idPrefix}-width`

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current)
      }
    }
  }, [])

  const activeRecipe = matchCanonicalRecipe(composition)
  const compositionIndex = getLegalCompositionIndex(composition)
  const needsSurface = usesSurfaceWrapper(composition)
  const tuple = formatFrameTuple(composition)
  const isAppliedToPanels =
    panelFraming !== "global" && formatFrameTuple(panelFraming) === tuple
  const snippet = formatFramePropsSnippet(composition)
  const spreadSnippet = `{...${snippet}}`

  const headerIntegrated = needsSurface && composition.header === "integrated"
  const footerIntegrated = needsSurface && composition.footer === "integrated"

  const recipeItems =
    activeRecipe !== null
      ? RECIPE_SELECT_ITEMS
      : [...RECIPE_SELECT_ITEMS, ASYMMETRIC_RECIPE_ITEM]

  function handleApplyToPanels() {
    setPanelFraming(composition)
    toast.add({
      title: "Applied to Panels",
      description: `Panels across the Playground now use ${tuple}.`,
      type: "success",
    })
  }

  async function handleCopySnippet() {
    if (typeof navigator === "undefined" || !navigator.clipboard) {
      toast.add({
        title: "Clipboard unavailable",
        description: `Copy ${spreadSnippet} from the snippet bar.`,
        type: "info",
      })
      return
    }
    try {
      await navigator.clipboard.writeText(spreadSnippet)
      setCopied(true)
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current)
      }
      copyTimerRef.current = setTimeout(() => {
        setCopied(false)
        copyTimerRef.current = null
      }, 1800)
    } catch {
      toast.add({
        title: "Copy failed",
        description: `Unable to write to clipboard. Copy ${spreadSnippet} manually.`,
        type: "error",
      })
    }
  }

  const cardHeader = (
    <CardHeader>
      <CardTitle>Release Readiness</CardTitle>
      <CardDescription>Stock Card driven by live frameProps.</CardDescription>
      <CardAction>
        <Badge variant="secondary">v2.0</Badge>
      </CardAction>
    </CardHeader>
  )

  const cardBody = (
    <CardContent className="flex flex-col gap-2">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">Contrast audit</span>
        <span className="font-mono font-medium tabular-nums">29 / 29 AA</span>
      </div>
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">Legal tuple</span>
        <span className="font-mono font-medium tabular-nums">
          #{compositionIndex} of 50
        </span>
      </div>
    </CardContent>
  )

  const cardFooter = (
    <CardFooter className="justify-between gap-2">
      <span className="text-xs text-muted-foreground">Card container</span>
      <Button size="xs" variant="outline">
        Review
      </Button>
    </CardFooter>
  )

  const panelHeader = (
    <PanelHeader>
      <PanelTitle>Token Ledger</PanelTitle>
      <PanelDescription>
        Self-scoped &lt;Panel&gt; Local Primitive.
      </PanelDescription>
      <PanelAction>
        <Badge variant="secondary">Panel</Badge>
      </PanelAction>
    </PanelHeader>
  )

  const panelBody = (
    <PanelBody className="flex flex-col gap-2">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">Outer radius</span>
        <code className="font-mono text-foreground">--radius-outer</code>
      </div>
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">Inner radius</span>
        <code className="font-mono text-foreground">local calc()</code>
      </div>
    </PanelBody>
  )

  const panelFooter = (
    <PanelFooter className="justify-between gap-2">
      <span className="text-xs text-muted-foreground">Panel container</span>
      <Button size="xs" variant="outline">
        Inspect
      </Button>
    </PanelFooter>
  )

  const activeWidthMeta = PREVIEW_WIDTH_BY_MODE[previewWidth]
  const stageColumnClass = activeWidthMeta.columnClass

  return (
    <div data-testid="framing-composer" className="flex min-w-0 flex-col gap-5">
      {/* Preset & Preview Width Row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-4">
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor={recipeSelectId}>Named Recipe</Label>
            <Select
              items={recipeItems}
              value={activeRecipe ?? "asymmetric"}
              onValueChange={(next) => {
                if (isContainerFramingRecipeId(next)) {
                  onCompositionChange(FRAMING_PRESET_RECIPES[next])
                }
              }}
            >
              <SelectTrigger
                id={recipeSelectId}
                size="sm"
                aria-label="Named framing recipes"
                className="w-40"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false}>
                <SelectGroup>
                  {RECIPE_SELECT_ITEMS.map((recipe) => (
                    <SelectItem key={recipe.value} value={recipe.value}>
                      {recipe.label}
                    </SelectItem>
                  ))}
                  {activeRecipe === null && (
                    <SelectItem value="asymmetric" disabled>
                      Asymmetric
                    </SelectItem>
                  )}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>

          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor={widthSelectId}>Preview Width</Label>
            <Select
              items={PREVIEW_WIDTH_OPTIONS}
              value={previewWidth}
              onValueChange={(next) => {
                if (isPreviewWidthMode(next)) {
                  setPreviewWidth(next)
                }
              }}
            >
              <SelectTrigger
                id={widthSelectId}
                size="sm"
                aria-label="Container Width Preview"
                className="w-40"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false}>
                <SelectGroup>
                  {PREVIEW_WIDTH_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
        </div>

        <p className="text-xs text-muted-foreground tabular-nums">
          Tuple #{compositionIndex} of 50 ·{" "}
          {activeRecipe !== null ? `Recipe: ${activeRecipe}` : "Asymmetric"} ·{" "}
          {activeWidthMeta.hint}
        </p>
      </div>

      {/* 3-Slot Composer: Envelope, Header Cap, Footer Cap */}
      <FramingTupleControls
        composition={composition}
        onCompositionChange={onCompositionChange}
        ariaLabels={{
          envelope: "Outer Framing Envelope",
          header: "Header Cap",
          footer: "Footer Cap",
        }}
        detailed
      />

      {/* Live Output & Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-y border-border/70 py-3">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <code
            data-testid="framing-composer-tuple"
            className="rounded-md bg-muted px-2 py-0.5 font-mono text-foreground"
          >
            {tuple}
          </code>
          <span className="text-muted-foreground">
            {needsSurface
              ? "Wraps body in CardSurface / PanelSurface"
              : "Direct container slots"}
          </span>
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <code className="max-w-full font-mono text-xs break-all text-muted-foreground">
            {spreadSnippet}
          </code>
          <Button
            size="xs"
            variant="secondary"
            type="button"
            data-testid="composer-apply-to-panels"
            onClick={handleApplyToPanels}
          >
            {isAppliedToPanels ? (
              <CheckIcon data-icon="inline-start" />
            ) : (
              <LayersIcon data-icon="inline-start" />
            )}
            Apply to Panels
          </Button>
          <Button
            size="xs"
            variant="outline"
            type="button"
            onClick={() => void handleCopySnippet()}
          >
            {copied ? (
              <CheckIcon data-icon="inline-start" />
            ) : (
              <CopyIcon data-icon="inline-start" />
            )}
            {copied ? "Copied" : "Copy JSX"}
          </Button>
        </div>
      </div>

      {/* Live Multi-Container Stage: Card, Panel, Item */}
      <div
        className={cn(
          previewWidth === "full"
            ? "grid grid-cols-[minmax(0,1fr)] items-start lg:grid-cols-3"
            : "flex flex-wrap items-start justify-center",
          gridGapClass
        )}
      >
        {/* 1. Stock <Card> */}
        <div className={cn("flex flex-col gap-2", stageColumnClass)}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              &lt;Card&gt;
            </span>
            <span className="font-mono text-xs text-muted-foreground">
              @container/card
            </span>
          </div>
          <div
            className="@container/card w-full"
            {...frameProps({ base: composition })}
          >
            <Card size="sm">
              {needsSurface ? (
                <>
                  {!headerIntegrated && cardHeader}
                  <CardSurface>
                    {headerIntegrated && cardHeader}
                    {cardBody}
                    {footerIntegrated && cardFooter}
                  </CardSurface>
                  {!footerIntegrated && cardFooter}
                </>
              ) : (
                <>
                  {cardHeader}
                  {cardBody}
                  {cardFooter}
                </>
              )}
            </Card>
          </div>
        </div>

        {/* 2. Local Primitive <Panel> */}
        <div className={cn("flex flex-col gap-2", stageColumnClass)}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              &lt;Panel&gt;
            </span>
            <span className="font-mono text-xs text-muted-foreground">
              @container/panel
            </span>
          </div>
          <Panel size="sm" framing={{ base: composition }}>
            {needsSurface ? (
              <>
                {!headerIntegrated && panelHeader}
                <PanelSurface>
                  {headerIntegrated && panelHeader}
                  {panelBody}
                  {footerIntegrated && panelFooter}
                </PanelSurface>
                {!footerIntegrated && panelFooter}
              </>
            ) : (
              <>
                {panelHeader}
                {panelBody}
                {panelFooter}
              </>
            )}
          </Panel>
        </div>

        {/* 3. Stock <Item> + <ItemBody> */}
        <div className={cn("flex flex-col gap-2", stageColumnClass)}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              &lt;Item&gt; + &lt;ItemBody&gt;
            </span>
            <span className="font-mono text-xs text-muted-foreground">
              Self-scoped
            </span>
          </div>
          <Item
            variant="outline"
            size="sm"
            {...frameProps({ base: composition })}
          >
            <ItemHeader>
              <span className="text-xs font-medium text-muted-foreground">
                Structured row framing
              </span>
              <Badge variant="secondary">ItemBody</Badge>
            </ItemHeader>
            <ItemBody>
              <ItemMedia variant="icon">
                <LayersIcon />
              </ItemMedia>
              <ItemContent>
                <ItemTitle>Horizontal Row Intact</ItemTitle>
                <ItemDescription>
                  Keeps media, text, and actions aligned while outer slots
                  follow the active tuple.
                </ItemDescription>
              </ItemContent>
              <ItemActions>
                <Button size="xs" variant="outline">
                  Sync
                </Button>
              </ItemActions>
            </ItemBody>
            <ItemFooter>
              <span className="font-mono text-xs text-muted-foreground">
                {composition.envelope}
              </span>
              <Badge variant="outline">
                {composition.header} / {composition.footer}
              </Badge>
            </ItemFooter>
          </Item>
        </div>
      </div>
    </div>
  )
}
