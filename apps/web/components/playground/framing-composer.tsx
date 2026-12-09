"use client"

import { CheckIcon, CopyIcon, LayersIcon, MonitorIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { useCanvasLayout } from "@/components/playground/canvas-layout-context"
import { CardSurface } from "@/components/primitives/card-surface"
import {
  ENVELOPE_COMPATIBLE_CAPS,
  FRAME_CAPS,
  FRAME_ENVELOPES,
  FRAMING_PRESET_RECIPES,
  coerceFrameComposition,
  formatFrameTuple,
  frameProps,
  type FrameComposition,
} from "@/components/primitives/frame-props"
import { ItemBody } from "@/components/primitives/item-body"
import {
  Section,
  SectionAction,
  SectionBody,
  SectionDescription,
  SectionFooter,
  SectionHeader,
  SectionSurface,
  SectionTitle,
} from "@/components/primitives/section"
import { CONTAINER_FRAMINGS } from "@/lib/design-system"
import {
  FRAME_CAP_BY_ID,
  FRAME_ENVELOPE_BY_ID,
  formatFramePropsSnippet,
  getLegalCompositionIndex,
  isCatalogFrameCap,
  isCatalogFrameEnvelope,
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
import { Separator } from "@workspace/ui/components/separator"
import { toast } from "@workspace/ui/components/toast"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"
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
    hint: "Unconstrained container width across all three containers.",
    columnClass: "w-full min-w-0",
  },
  compact: {
    value: "compact",
    label: "Compact 320px",
    hint: "Crosses the <= 22rem (352px) threshold for compact spacing and footer wrap.",
    columnClass: "w-full max-w-80 min-w-0",
  },
  narrow: {
    value: "narrow",
    label: "Narrow 260px",
    hint: "Crosses <= 18rem (288px) for stacked header actions and in-flow bars.",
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
  const { gridGapClass, sectionFraming, setSectionFraming } = useCanvasLayout()
  const [previewWidth, setPreviewWidth] = useState<PreviewWidthMode>("full")
  const [copied, setCopied] = useState(false)
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current)
      }
    }
  }, [])

  const compatibleCaps: readonly string[] =
    ENVELOPE_COMPATIBLE_CAPS[composition.envelope]
  const activeRecipe = matchCanonicalRecipe(composition)
  const compositionIndex = getLegalCompositionIndex(composition)
  const needsSurface = usesSurfaceWrapper(composition)
  const shouldWrapSurface =
    needsSurface &&
    (composition.envelope === "nested" || composition.envelope === "split")
  const tuple = formatFrameTuple(composition)
  const isAppliedToSections =
    sectionFraming !== "global" && formatFrameTuple(sectionFraming) === tuple
  const snippet = formatFramePropsSnippet(composition)
  const spreadSnippet = `{...${snippet}}`
  const activeEnvelopeMeta = FRAME_ENVELOPE_BY_ID[composition.envelope]
  const activeHeaderMeta = FRAME_CAP_BY_ID[composition.header]
  const activeFooterMeta = FRAME_CAP_BY_ID[composition.footer]

  const headerIntegrated =
    shouldWrapSurface && composition.header === "integrated"
  const footerIntegrated =
    shouldWrapSurface && composition.footer === "integrated"

  function handleApplyToPageSections() {
    setSectionFraming(composition)
    toast.add({
      title: "Applied to page sections",
      description: `Page sections now use ${tuple}.`,
      type: "success",
    })
  }

  async function handleCopySnippet() {
    if (typeof navigator === "undefined" || !navigator.clipboard) {
      toast.add({
        title: "Clipboard unavailable",
        description: `Copy ${spreadSnippet} from the wire output bar.`,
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

  const sectionHeader = (
    <SectionHeader>
      <SectionTitle>Token Ledger</SectionTitle>
      <SectionDescription>
        Self-scoped &lt;Section&gt; Local Primitive.
      </SectionDescription>
      <SectionAction>
        <Badge variant="secondary">Section</Badge>
      </SectionAction>
    </SectionHeader>
  )

  const sectionBody = (
    <SectionBody className="flex flex-col gap-2">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">Outer radius</span>
        <code className="font-mono text-foreground">--radius-outer</code>
      </div>
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">Inner radius</span>
        <code className="font-mono text-foreground">local calc()</code>
      </div>
    </SectionBody>
  )

  const sectionFooter = (
    <SectionFooter className="justify-between gap-2">
      <span className="text-xs text-muted-foreground">Section container</span>
      <Button size="xs" variant="outline">
        Inspect
      </Button>
    </SectionFooter>
  )

  const activeWidthMeta = PREVIEW_WIDTH_BY_MODE[previewWidth]
  const stageColumnClass = activeWidthMeta.columnClass

  return (
    <div
      data-testid="framing-composer"
      className="flex min-w-0 flex-col gap-6 rounded-2xl border border-border bg-card/50 p-5 sm:p-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h3 className="font-heading text-base font-medium tracking-tight">
            Interactive Container Framing Composer
          </h3>
          <p className="max-w-3xl text-sm text-muted-foreground">
            Combine 5 outer envelopes and 7 header/footer caps across all 50
            legal compositions and inspect how Card, Section, and Item respond
            together.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">
            <span className="tabular-nums">{compositionIndex}</span> / 50
          </Badge>
          <Badge variant="secondary">
            {activeRecipe !== null ? `Recipe: ${activeRecipe}` : "Asymmetric"}
          </Badge>
        </div>
      </div>

      {/* Named Recipes Quick-Pick */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-foreground">
            8 Named Recipes
          </span>
          <span className="text-xs text-muted-foreground">
            One-click presets or compose any custom tuple below
          </span>
        </div>
        <ToggleGroup
          aria-label="Named framing recipes"
          variant="outline"
          size="sm"
          spacing={1}
          className="flex w-full flex-wrap"
          value={activeRecipe !== null ? [activeRecipe] : []}
          onValueChange={(next) => {
            const picked = next[0]
            if (isContainerFramingRecipeId(picked)) {
              onCompositionChange(FRAMING_PRESET_RECIPES[picked])
            }
          }}
        >
          {CONTAINER_FRAMINGS.map((recipe) => (
            <ToggleGroupItem key={recipe.id} value={recipe.id}>
              {recipe.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      <Separator />

      {/* 3-Slot Composer: Envelope, Header Cap, Footer Cap */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-foreground">
              1. Envelope
            </span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {activeEnvelopeMeta.legalCount}{" "}
              {activeEnvelopeMeta.legalCount === 1 ? "tuple" : "tuples"}
            </span>
          </div>
          <ToggleGroup
            aria-label="Outer Framing Envelope"
            variant="outline"
            size="sm"
            spacing={1}
            className="flex w-full flex-wrap"
            value={[composition.envelope]}
            onValueChange={(next) => {
              const picked = next[0]
              if (isCatalogFrameEnvelope(picked)) {
                onCompositionChange(
                  coerceFrameComposition({
                    envelope: picked,
                    header: composition.header,
                    footer: composition.footer,
                  })
                )
              }
            }}
          >
            {FRAME_ENVELOPES.map((env) => (
              <ToggleGroupItem key={env} value={env}>
                {FRAME_ENVELOPE_BY_ID[env].label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <p className="text-xs text-muted-foreground">
            {activeEnvelopeMeta.description}
          </p>
        </div>

        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-foreground">
              2. Header Cap
            </span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {compatibleCaps.length} / {FRAME_CAPS.length} compatible
            </span>
          </div>
          <ToggleGroup
            aria-label="Header Cap"
            variant="outline"
            size="sm"
            spacing={1}
            className="flex w-full flex-wrap"
            value={[composition.header]}
            onValueChange={(next) => {
              const picked = next[0]
              if (isCatalogFrameCap(picked)) {
                onCompositionChange(
                  coerceFrameComposition({
                    envelope: composition.envelope,
                    header: picked,
                    footer: composition.footer,
                  })
                )
              }
            }}
          >
            {FRAME_CAPS.map((cap) => (
              <ToggleGroupItem
                key={cap}
                value={cap}
                disabled={!compatibleCaps.includes(cap)}
              >
                {FRAME_CAP_BY_ID[cap].label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <p className="text-xs text-muted-foreground">
            {activeHeaderMeta.description}
          </p>
        </div>

        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-foreground">
              3. Footer Cap
            </span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {compatibleCaps.length} / {FRAME_CAPS.length} compatible
            </span>
          </div>
          <ToggleGroup
            aria-label="Footer Cap"
            variant="outline"
            size="sm"
            spacing={1}
            className="flex w-full flex-wrap"
            value={[composition.footer]}
            onValueChange={(next) => {
              const picked = next[0]
              if (isCatalogFrameCap(picked)) {
                onCompositionChange(
                  coerceFrameComposition({
                    envelope: composition.envelope,
                    header: composition.header,
                    footer: picked,
                  })
                )
              }
            }}
          >
            {FRAME_CAPS.map((cap) => (
              <ToggleGroupItem
                key={cap}
                value={cap}
                disabled={!compatibleCaps.includes(cap)}
              >
                {FRAME_CAP_BY_ID[cap].label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <p className="text-xs text-muted-foreground">
            {activeFooterMeta.description}
          </p>
        </div>
      </div>

      {/* Container Width Switcher + Live Wire Output Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-muted/40 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
              <MonitorIcon className="size-3.5 text-muted-foreground" />
              Container Width
            </span>
            <ToggleGroup
              aria-label="Container Width Preview"
              variant="outline"
              size="sm"
              spacing={1}
              value={[previewWidth]}
              onValueChange={(next) => {
                const picked = next[0]
                if (isPreviewWidthMode(picked)) {
                  setPreviewWidth(picked)
                }
              }}
            >
              {PREVIEW_WIDTH_OPTIONS.map((option) => (
                <ToggleGroupItem key={option.value} value={option.value}>
                  {option.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          <span className="text-xs text-muted-foreground">
            {activeWidthMeta.hint}
          </span>
        </div>

        <Separator />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">
              data-ui-framing:
            </span>
            <code
              data-testid="framing-composer-tuple"
              className="rounded-md border border-border bg-background px-2 py-0.5 font-mono text-xs text-foreground"
            >
              {tuple}
            </code>
            <Badge variant="outline">
              {needsSurface ? "CardSurface / SectionSurface" : "Direct slots"}
            </Badge>
          </div>

          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <code className="max-w-full font-mono text-xs break-all text-muted-foreground">
              {spreadSnippet}
            </code>
            <Button
              size="xs"
              variant="secondary"
              type="button"
              data-testid="composer-apply-to-sections"
              onClick={handleApplyToPageSections}
            >
              {isAppliedToSections ? (
                <CheckIcon data-icon="inline-start" />
              ) : (
                <LayersIcon data-icon="inline-start" />
              )}
              Apply to Page Sections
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
      </div>

      {/* Live Multi-Container Stage: Card, Section, Item */}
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
              {shouldWrapSurface ? (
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

        {/* 2. Local Primitive <Section> */}
        <div className={cn("flex flex-col gap-2", stageColumnClass)}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              &lt;Section&gt;
            </span>
            <span className="font-mono text-xs text-muted-foreground">
              @container/section
            </span>
          </div>
          <Section size="sm" framing={{ base: composition }}>
            {shouldWrapSurface ? (
              <>
                {!headerIntegrated && sectionHeader}
                <SectionSurface>
                  {headerIntegrated && sectionHeader}
                  {sectionBody}
                  {footerIntegrated && sectionFooter}
                </SectionSurface>
                {!footerIntegrated && sectionFooter}
              </>
            ) : (
              <>
                {sectionHeader}
                {sectionBody}
                {sectionFooter}
              </>
            )}
          </Section>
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
                  Preserves media, title, and actions while outer slots follow
                  the active tuple.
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
