"use client"

// 10-family directory view (`FamilyBrowserView`) and compact 32px footer strip
// (`FamilyOverrideFooter`) for the Contextual Scope Drawer.

import { ArrowLeft, ChevronRight, Layers, RotateCcw } from "lucide-react"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  selectComponentOverrides,
  selectFamilyOverrides,
} from "../../selectors/editor-selectors"
import { useEditorStore } from "../../stores/editor-store"
import { useThemerUIStore } from "../../stores/themer-ui-store"
import {
  COMPONENT_FAMILIES,
  COMPONENT_FAMILY_IDS,
} from "../../types/slot-registry"
import {
  countFamilyChildOverrides,
  countFamilyOverrides,
  countTotalScopeOverrides,
} from "./family-override-schema"

interface FamilyBrowserViewProps {
  backLabel: "Global" | "Back"
  onBack: () => void
}

/** 10-family Contextual Drawer directory ("Browse 10") with per-family counts & Reset All. */
export function FamilyBrowserView({
  backLabel,
  onBack,
}: FamilyBrowserViewProps) {
  const familyOverrides = useEditorStore(selectFamilyOverrides)
  const componentOverrides = useEditorStore(selectComponentOverrides)
  const resetAllScopeOverrides = useEditorStore(
    (state) => state.resetAllScopeOverrides
  )
  const openFamilyDrawer = useThemerUIStore((state) => state.openFamilyDrawer)
  const totalScopeOverrides = countTotalScopeOverrides(
    familyOverrides,
    componentOverrides
  )

  return (
    <div
      className="flex min-h-0 flex-1 flex-col"
      data-testid="themer-family-browser"
    >
      <div className="flex shrink-0 items-center justify-between gap-2 border-b bg-muted/40 px-3 py-2.5">
        <Button
          variant="ghost"
          size="xs"
          data-testid="themer-family-browser-back"
          onClick={onBack}
        >
          <ArrowLeft data-icon="inline-start" aria-hidden />
          {backLabel}
        </Button>
        <Button
          variant="outline"
          size="xs"
          data-testid="themer-family-reset-all"
          disabled={totalScopeOverrides === 0}
          onClick={resetAllScopeOverrides}
        >
          <RotateCcw data-icon="inline-start" aria-hidden />
          Reset all
        </Button>
      </div>

      <div className="shrink-0 px-3 pt-2.5 pb-1.5">
        <h3 className="text-sm font-semibold text-foreground">
          Component Families
        </h3>
        <p className="text-2xs text-muted-foreground">
          All 10 families inherit Global tokens until overridden.
        </p>
      </div>

      <div
        className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto overscroll-contain p-3 pt-1"
        data-lenis-prevent
      >
        {COMPONENT_FAMILY_IDS.map((familyId) => {
          const def = COMPONENT_FAMILIES[familyId]
          const count =
            countFamilyOverrides(familyOverrides, familyId) +
            countFamilyChildOverrides(componentOverrides, familyId)
          return (
            <Button
              key={familyId}
              variant="outline"
              size="lg"
              data-testid={`themer-family-browse-${familyId}`}
              onClick={() => openFamilyDrawer(familyId)}
              className="w-full justify-between"
            >
              <span className="flex min-w-0 flex-col items-start text-start leading-tight">
                <span className="truncate text-xs font-medium">
                  {def.label}
                </span>
                <span className="text-2xs truncate font-normal text-muted-foreground">
                  {def.components.slice(0, 4).join(", ")}
                  {def.components.length > 4 ? "…" : ""}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-1.5">
                {count > 0 ? (
                  <Badge variant="default">
                    <span className="tabular-nums">{count}</span>
                  </Badge>
                ) : (
                  <Badge variant="secondary">Inherits</Badge>
                )}
                <ChevronRight data-icon="inline-end" aria-hidden />
              </span>
            </Button>
          )
        })}
      </div>
    </div>
  )
}

/** Compact 32px summary strip at the bottom of ExpandedContent and MobileDrawer. */
export function FamilyOverrideFooter() {
  const familyOverrides = useEditorStore(selectFamilyOverrides)
  const componentOverrides = useEditorStore(selectComponentOverrides)
  const openFamilyBrowser = useThemerUIStore((state) => state.openFamilyBrowser)
  const totalOverrides = countTotalScopeOverrides(
    familyOverrides,
    componentOverrides
  )

  return (
    <div
      className="flex h-8 shrink-0 items-center justify-between gap-2 border-t bg-muted/40 px-2.5"
      data-testid="themer-family-footer"
    >
      <span className="text-2xs flex min-w-0 items-center gap-1.5 truncate text-muted-foreground">
        <Layers aria-hidden className="size-3 shrink-0" />
        <span className="truncate tabular-nums">
          {totalOverrides > 0
            ? `${totalOverrides} ${totalOverrides === 1 ? "override" : "overrides"} active`
            : "All 10 families inherit Global"}
        </span>
      </span>
      <Button
        variant="ghost"
        size="xs"
        data-testid="themer-family-browse-trigger"
        onClick={openFamilyBrowser}
      >
        Browse 10
        <ChevronRight data-icon="inline-end" aria-hidden />
      </Button>
    </div>
  )
}
