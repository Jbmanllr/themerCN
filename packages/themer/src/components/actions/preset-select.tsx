"use client"

// Adapted from tweakcn (Apache-2.0, github.com/jnsahaj/tweakcn @ a3b47b37); modified for themercn.
//
// Linear Studio composable Preset picker:
// - Single 44-48px trigger row when all 5 domains are unlocked (zero vertical tax).
// - Conditional slim active-scope strip beneath the row whenever a partial
//   `ApplyScope` mask is active, with 1-click `Full theme` reset.
// - Popover offers three 1-click scope shortcuts (`Apply full theme`,
//   `Apply colors & type`, `Apply framing & finish`), a folded `Custom scope…`
//   5-domain lock row (never empty), and a 1-click `Keep Framing & Finish`
//   toggle beside the Classic Catalog group.
// - Click, Enter, Shuffle, and closed-popover prev/next arrows all commit
//   through `applyThemePreset(id, applyScope)` in 1 undo step.
// - Hover (~60ms debounced) and keyboard focus (immediate) audition candidates
//   live via `useTransientThemePreview` (`previewThemeState`), clearing cleanly
//   on mouseleave, blur, Escape, popover close, commit, or editor close.

import * as React from "react"
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Lock,
  LockOpen,
  Shuffle,
  X,
} from "lucide-react"
import { useShallow } from "zustand/react/shallow"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@workspace/ui/components/command"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/popover"
import { Separator } from "@workspace/ui/components/separator"
import {
  getPresetGroups,
  getPresetIds,
  getPresetLabel,
  getPresetMeta,
  resolvePreset,
  type PresetGroup,
} from "../../config/presets"
import { getPaletteMeta } from "../../config/palettes"
import { useColorMode } from "../../hooks/use-color-mode"
import { useIsOnPreset } from "../../hooks/use-editor-selectors"
import { useTransientThemePreview } from "../../hooks/use-transient-theme-preview"
import {
  selectAppliedMix,
  selectApplyThemePreset,
  selectPresetId,
} from "../../selectors/editor-selectors"
import { reduceScopedPreset, useEditorStore } from "../../stores/editor-store"
import { useThemerUIStore } from "../../stores/themer-ui-store"
import type { ApplyScope, ThemeDomain, ThemeMode } from "../../types"
import {
  APPLY_SCOPE_FULL,
  APPLY_SCOPE_SURFACE_ARCHITECTURE,
  APPLY_SCOPE_VISUAL_IDENTITY,
  THEME_DOMAINS,
  isFullApplyScope,
} from "../../types/design-axes"
import {
  cyclePresetId,
  filterPresetGroups,
  formatPresetTriggerLabel,
  isPresetNew,
  pickRandomPresetId,
} from "./preset-list"
import { ActionButton } from "../ui/action-button"

const PRESET_SWATCH_KEYS = ["primary", "accent", "secondary", "border"] as const

const DOMAIN_SHORT_LABELS: Readonly<Record<ThemeDomain, string>> = {
  color: "Color",
  typography: "Type",
  framing: "Framing",
  finish: "Finish",
  interaction: "Motion",
}

function sameApplyScope(a: ApplyScope, b: ApplyScope): boolean {
  return (
    a.length === b.length && a.every((domain, index) => domain === b[index])
  )
}

function formatScopeSummary(scope: ApplyScope): string {
  if (isFullApplyScope(scope)) return "Full theme"
  if (sameApplyScope(scope, APPLY_SCOPE_VISUAL_IDENTITY)) {
    return "Colors & Type"
  }
  if (sameApplyScope(scope, APPLY_SCOPE_SURFACE_ARCHITECTURE)) {
    return "Framing & Finish"
  }
  return scope.map((domain) => DOMAIN_SHORT_LABELS[domain]).join(" · ")
}

function formatMixTooltip(
  presetId: string | null,
  appliedMix: Partial<Record<ThemeDomain, string>> | undefined
): string | undefined {
  if (!appliedMix || Object.keys(appliedMix).length === 0) return undefined
  const baseLabel = presetId ? getPresetLabel(presetId) : "Custom"
  const parts: string[] = []
  for (const domain of THEME_DOMAINS) {
    const source = appliedMix[domain]
    if (!source) continue
    const sourceLabel =
      domain === "color"
        ? (getPaletteMeta(source)?.label ?? getPresetLabel(source))
        : getPresetLabel(source)
    parts.push(`${DOMAIN_SHORT_LABELS[domain]}: ${sourceLabel}`)
  }
  parts.push(`Base: ${baseLabel}`)
  return `Custom mix — ${parts.join(" · ")}`
}

function ColorBox({ color }: { color: string }) {
  return (
    <div
      data-testid="theme-color-swatch"
      className="size-3 rounded-sm border border-muted bg-(--swatch)"
      style={{ "--swatch": color } as React.CSSProperties}
    />
  )
}

function ThemeColors({ colors }: { colors: readonly string[] }) {
  return (
    <div data-testid="theme-colors" className="flex gap-0.5">
      {colors.map((color, index) => (
        // react-doctor-disable-next-line react-doctor/no-array-index-as-key -- four fixed swatch slots in PRESET_SWATCH_KEYS order that never reorder or filter; two slots can share a colour, so the slot index is the identity
        <ColorBox key={`${color}-${index}`} color={color} />
      ))}
    </div>
  )
}

function getPresetSwatchColors(presetId: string, mode: ThemeMode): string[] {
  const styles = resolvePreset(presetId).color[mode]
  return PRESET_SWATCH_KEYS.map((key) => styles[key] ?? "transparent")
}

function CycleButton({
  direction,
  scope,
  onClick,
}: {
  direction: "prev" | "next"
  scope: ApplyScope
  onClick: () => void
}) {
  const baseLabel = direction === "prev" ? "Previous theme" : "Next theme"
  const label = isFullApplyScope(scope)
    ? baseLabel
    : `${baseLabel} (${formatScopeSummary(scope)})`
  return (
    <ActionButton
      label={label}
      data-testid={
        direction === "prev" ? "themer-preset-previous" : "themer-preset-next"
      }
      onClick={onClick}
    >
      {direction === "prev" ? <ArrowLeft /> : <ArrowRight />}
    </ActionButton>
  )
}

export function PresetSelect({
  side = "bottom",
}: {
  side?: "top" | "bottom"
} = {}) {
  const value = useEditorStore(selectPresetId)
  const appliedMix = useEditorStore(selectAppliedMix)
  const onChange = useEditorStore(selectApplyThemePreset)
  const applyScope = useThemerUIStore((state) => state.applyScope)
  const setApplyScope = useThemerUIStore((state) => state.setApplyScope)
  const toggleApplyDomain = useThemerUIStore((state) => state.toggleApplyDomain)
  const [open, setOpen] = React.useState(false)
  const [searchValue, setSearchValue] = React.useState("")
  const presetGroups = getPresetGroups()
  const presetIds = getPresetIds()
  // The colour mode itself, as the mode controls read it: the store's mode
  // follows it one commit later (ThemerProvider).
  const currentMode = useColorMode().mode
  const hasUnsavedChanges = !useIsOnPreset()
  const selectedSwatchColors = useEditorStore(
    useShallow((state) => {
      const styles = state.themeState.color[currentMode]
      return PRESET_SWATCH_KEYS.map((key) => styles[key] ?? "transparent")
    })
  )
  const filteredGroups = React.useMemo(
    () => filterPresetGroups(presetGroups, searchValue, getPresetLabel),
    [presetGroups, searchValue]
  )
  const filteredPresetIds = React.useMemo(
    () =>
      filteredGroups === presetGroups
        ? presetIds
        : filteredGroups.flatMap((group) => group.presetIds),
    [filteredGroups, presetGroups, presetIds]
  )

  const isFullScope = isFullApplyScope(applyScope)
  const isMix = appliedMix !== undefined && Object.keys(appliedMix).length > 0
  const mixTooltip = formatMixTooltip(value, appliedMix)

  // Cycle anchor follows the lead unlocked domain's active source when remixed.
  const leadDomain = applyScope[0] ?? "color"
  const cycleAnchorId = appliedMix?.[leadDomain] ?? value ?? undefined

  const handleCycle = (direction: "prev" | "next") => {
    const presetId = cyclePresetId(filteredPresetIds, cycleAnchorId, direction)
    if (presetId) onChange(presetId, applyScope)
  }

  const handleShuffle = () => {
    const presetId = pickRandomPresetId(filteredPresetIds, cycleAnchorId)
    if (presetId) onChange(presetId, applyScope)
  }

  const handleOpenChange = React.useCallback((nextOpen: boolean) => {
    if (!nextOpen) {
      useEditorStore.getState().setPreviewThemeState(null)
      setSearchValue("")
    }
    setOpen(nextOpen)
  }, [])

  const triggerText = isMix
    ? "Custom mix"
    : value === null
      ? "Custom"
      : formatPresetTriggerLabel(getPresetLabel(value), hasUnsavedChanges)

  return (
    <div
      data-testid="themer-preset-control"
      className="flex w-full min-w-0 flex-col"
    >
      <div className="flex w-full min-w-0 items-center">
        <Popover open={open} onOpenChange={handleOpenChange}>
          <PopoverTrigger
            render={
              <Button
                data-testid="themer-preset-trigger"
                variant="ghost"
                role="combobox"
                aria-label="Theme preset"
                title={mixTooltip}
                className="group relative min-w-0 flex-1 justify-between"
              />
            }
          >
            <div className="flex w-full items-center gap-2 overflow-hidden">
              <ThemeColors colors={selectedSwatchColors} />
              <span className="truncate text-start text-sm font-medium capitalize">
                {triggerText}
              </span>
              {isMix ? (
                <Badge variant="secondary" className="shrink-0">
                  Mix
                </Badge>
              ) : null}
            </div>
            <ChevronDown />
          </PopoverTrigger>
          <PopoverContent
            className="max-h-(--available-height) w-(--anchor-width) max-w-[calc(100vw-1rem)] min-w-72 gap-0 overflow-hidden p-0"
            align="start"
            side={side}
          >
            <PresetPickerContent
              value={value}
              isMix={isMix}
              currentMode={currentMode}
              applyScope={applyScope}
              onSetApplyScope={setApplyScope}
              onToggleApplyDomain={toggleApplyDomain}
              searchValue={searchValue}
              onSearchValueChange={setSearchValue}
              filteredGroups={filteredGroups}
              filteredPresetCount={filteredPresetIds.length}
              onShuffle={handleShuffle}
              onSelect={(presetId) => {
                onChange(presetId, applyScope)
                setSearchValue("")
                setOpen(false)
              }}
            />
          </PopoverContent>
        </Popover>

        <Separator orientation="vertical" className="mx-1 h-6.5" />
        <CycleButton
          direction="prev"
          scope={applyScope}
          onClick={() => handleCycle("prev")}
        />
        <Separator orientation="vertical" className="mx-1 h-6.5" />
        <CycleButton
          direction="next"
          scope={applyScope}
          onClick={() => handleCycle("next")}
        />
      </div>

      {!isFullScope ? (
        <div
          data-testid="themer-preset-scope-strip"
          className="flex h-6.5 items-center justify-between gap-2 border-t bg-muted/40 px-2 text-xs text-muted-foreground"
        >
          <span className="truncate">
            <span className="font-medium text-foreground">Scope:</span>{" "}
            {formatScopeSummary(applyScope)}
          </span>
          <Button
            type="button"
            variant="link"
            size="xs"
            data-testid="themer-preset-scope-reset"
            aria-label="Reset apply scope to full theme"
            onClick={() => setApplyScope(APPLY_SCOPE_FULL)}
          >
            <span>Full theme</span>
            <X data-icon="inline-end" aria-hidden />
          </Button>
        </div>
      ) : null}
    </div>
  )
}

/** Mounted only inside PopoverContent so closed pickers build zero preset rows. */
function PresetPickerContent({
  value,
  isMix,
  currentMode,
  applyScope,
  onSetApplyScope,
  onToggleApplyDomain,
  searchValue,
  onSearchValueChange,
  filteredGroups,
  filteredPresetCount,
  onShuffle,
  onSelect,
}: {
  value: string | null
  isMix: boolean
  currentMode: ThemeMode
  applyScope: ApplyScope
  onSetApplyScope: (scope: ApplyScope) => void
  onToggleApplyDomain: (domain: ThemeDomain) => void
  searchValue: string
  onSearchValueChange: (value: string) => void
  filteredGroups: readonly PresetGroup[]
  filteredPresetCount: number
  onShuffle: () => void
  onSelect: (presetId: string) => void
}) {
  const [customScopeOpen, setCustomScopeOpen] = React.useState(false)
  const keyboardNavRef = React.useRef(false)
  const {
    scheduleHoverPreview,
    recordHoverPoint,
    showFocusPreview,
    clearPreview,
    dismissPreview,
  } = useTransientThemePreview({ suppressOnUnmount: true })

  const themeCount = `${filteredPresetCount} ${
    filteredPresetCount === 1 ? "theme" : "themes"
  }`
  const isFull = isFullApplyScope(applyScope)
  const isVisualIdentity = sameApplyScope(
    applyScope,
    APPLY_SCOPE_VISUAL_IDENTITY
  )
  const isSurfaceArch = sameApplyScope(
    applyScope,
    APPLY_SCOPE_SURFACE_ARCHITECTURE
  )

  const buildScopedPreview = React.useCallback(
    (presetId: string) =>
      reduceScopedPreset(
        useEditorStore.getState().themeState,
        presetId,
        applyScope
      ),
    [applyScope]
  )

  const handleCommandKeyDown = React.useCallback(
    (event: React.KeyboardEvent) => {
      if (event.key === "Escape") {
        keyboardNavRef.current = false
        dismissPreview()
        return
      }
      if (
        event.key === "ArrowDown" ||
        event.key === "ArrowUp" ||
        event.key === "Home" ||
        event.key === "End"
      ) {
        keyboardNavRef.current = true
      }
    },
    [dismissPreview]
  )

  const { commandValueToPresetId, firstCmdValue } = React.useMemo(() => {
    const map = new Map<string, string>()
    let first = ""
    for (const group of filteredGroups) {
      for (const presetId of group.presetIds) {
        const preset = getPresetMeta(presetId)
        if (!preset) continue
        const cmdVal = `${presetId} ${preset.label}`.trim()
        if (!first) first = cmdVal
        map.set(cmdVal.toLowerCase(), presetId)
      }
    }
    return { commandValueToPresetId: map, firstCmdValue: first }
  }, [filteredGroups])

  const [activeCmdValue, setActiveCmdValue] = React.useState("")
  const effectiveCmdValue =
    activeCmdValue &&
    commandValueToPresetId.has(activeCmdValue.trim().toLowerCase())
      ? activeCmdValue
      : firstCmdValue

  const handleActiveValueChange = React.useCallback(
    (cmdValue: string) => {
      setActiveCmdValue(cmdValue)
      if (!keyboardNavRef.current) return
      keyboardNavRef.current = false
      const presetId = commandValueToPresetId.get(cmdValue.trim().toLowerCase())
      if (presetId) {
        showFocusPreview(() => buildScopedPreview(presetId))
      }
    },
    [buildScopedPreview, commandValueToPresetId, showFocusPreview]
  )

  const handleSearchValueChange = React.useCallback(
    (next: string) => {
      keyboardNavRef.current = false
      clearPreview()
      onSearchValueChange(next)
    },
    [clearPreview, onSearchValueChange]
  )

  return (
    <div
      onMouseMove={recordHoverPoint}
      className="flex max-h-(--available-height) w-full flex-col overflow-hidden"
    >
      <div
        data-testid="themer-preset-scope-controls"
        className="flex shrink-0 flex-col gap-1.5 border-b bg-muted/30 p-2"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-2xs font-medium tracking-wide text-muted-foreground uppercase">
            Apply scope
          </span>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            data-testid="themer-scope-custom-toggle"
            aria-expanded={customScopeOpen}
            onClick={() => setCustomScopeOpen((prev) => !prev)}
          >
            Custom scope…
          </Button>
        </div>

        <div className="grid grid-cols-3 gap-1">
          <Button
            type="button"
            variant={isFull ? "secondary" : "outline"}
            size="xs"
            aria-pressed={isFull}
            data-testid="themer-scope-full"
            onClick={() => onSetApplyScope(APPLY_SCOPE_FULL)}
            className="min-w-0"
          >
            <span className="truncate">Full theme</span>
          </Button>
          <Button
            type="button"
            variant={isVisualIdentity ? "secondary" : "outline"}
            size="xs"
            aria-pressed={isVisualIdentity}
            data-testid="themer-scope-colors-type"
            onClick={() => onSetApplyScope(APPLY_SCOPE_VISUAL_IDENTITY)}
            className="min-w-0"
          >
            <span className="truncate">Colors &amp; type</span>
          </Button>
          <Button
            type="button"
            variant={isSurfaceArch ? "secondary" : "outline"}
            size="xs"
            aria-pressed={isSurfaceArch}
            data-testid="themer-scope-framing-finish"
            onClick={() => onSetApplyScope(APPLY_SCOPE_SURFACE_ARCHITECTURE)}
            className="min-w-0"
          >
            <span className="truncate">Framing &amp; finish</span>
          </Button>
        </div>

        {customScopeOpen ? (
          <div
            data-testid="themer-scope-custom-locks"
            className="flex flex-wrap items-center gap-1 pt-0.5"
          >
            {THEME_DOMAINS.map((domain) => {
              const unlocked = applyScope.includes(domain)
              const isLastUnlocked = unlocked && applyScope.length <= 1
              return (
                <Button
                  key={domain}
                  type="button"
                  variant={unlocked ? "secondary" : "outline"}
                  size="xs"
                  aria-pressed={unlocked}
                  disabled={isLastUnlocked}
                  data-testid={`themer-scope-domain-${domain}`}
                  title={
                    isLastUnlocked
                      ? "At least one domain must stay unlocked"
                      : unlocked
                        ? `Applying ${DOMAIN_SHORT_LABELS[domain]} — click to lock`
                        : `${DOMAIN_SHORT_LABELS[domain]} locked — click to apply`
                  }
                  onClick={() => onToggleApplyDomain(domain)}
                >
                  {unlocked ? (
                    <LockOpen data-icon="inline-start" aria-hidden />
                  ) : (
                    <Lock data-icon="inline-start" aria-hidden />
                  )}
                  <span>{DOMAIN_SHORT_LABELS[domain]}</span>
                </Button>
              )
            })}
          </div>
        ) : null}
      </div>

      <Command
        shouldFilter={false}
        value={effectiveCmdValue}
        onKeyDown={handleCommandKeyDown}
        onValueChange={handleActiveValueChange}
        className="min-h-0 w-full flex-1 overflow-hidden"
      >
        <CommandInput
          placeholder="Search themes..."
          value={searchValue}
          onValueChange={handleSearchValueChange}
          onBlur={clearPreview}
        />
        <div className="flex items-center justify-between px-3 py-1.5">
          <span
            className="text-sm text-muted-foreground"
            data-testid="themer-preset-count"
          >
            {themeCount}
          </span>
          <ActionButton
            label={
              isFull
                ? "Random theme"
                : `Random theme (${formatScopeSummary(applyScope)})`
            }
            size="icon-xs"
            data-testid="themer-preset-random"
            disabled={filteredPresetCount === 0}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.stopPropagation()
            }}
            onClick={() => {
              clearPreview()
              onShuffle()
            }}
          >
            <Shuffle />
          </ActionButton>
        </div>
        <Separator />
        <CommandList
          data-lenis-prevent
          onMouseLeave={clearPreview}
          className="max-h-[min(360px,calc(var(--available-height)-11rem))]"
        >
          {filteredPresetCount === 0 ? (
            <CommandEmpty>No theme found.</CommandEmpty>
          ) : (
            filteredGroups.map((group, groupIndex) => (
              <React.Fragment key={group.id}>
                {groupIndex > 0 ? <CommandSeparator /> : null}
                {group.id === "catalog" ? (
                  <div className="flex items-center justify-end px-2 pt-1.5">
                    <Button
                      type="button"
                      variant={isVisualIdentity ? "secondary" : "ghost"}
                      size="xs"
                      aria-pressed={isVisualIdentity}
                      data-testid="themer-keep-framing-toggle"
                      title="Toggle commit scope between Colors & Type and Full theme"
                      onKeyDown={(event) => {
                        if (event.key === "Enter") event.stopPropagation()
                      }}
                      onClick={() =>
                        onSetApplyScope(
                          isVisualIdentity
                            ? APPLY_SCOPE_FULL
                            : APPLY_SCOPE_VISUAL_IDENTITY
                        )
                      }
                    >
                      Keep Framing &amp; Finish
                    </Button>
                  </div>
                ) : null}
                <CommandGroup heading={group.label}>
                  {group.presetIds.map((presetId) => {
                    const preset = getPresetMeta(presetId)
                    if (!preset) return null
                    return (
                      <CommandItem
                        key={presetId}
                        value={`${presetId} ${preset.label}`}
                        data-checked={!isMix && value === presetId}
                        onMouseEnter={(event) => {
                          keyboardNavRef.current = false
                          scheduleHoverPreview(
                            () => buildScopedPreview(presetId),
                            event
                          )
                        }}
                        onFocus={() =>
                          showFocusPreview(() => buildScopedPreview(presetId))
                        }
                        onBlur={clearPreview}
                        onSelect={() => {
                          keyboardNavRef.current = false
                          dismissPreview()
                          onSelect(presetId)
                        }}
                        className="flex items-center gap-3 py-2.5"
                      >
                        <ThemeColors
                          colors={getPresetSwatchColors(presetId, currentMode)}
                        />
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          <span className="truncate text-sm font-medium capitalize">
                            {preset.label}
                          </span>
                          {isPresetNew(preset.createdAt) ? (
                            <Badge variant="secondary" className="h-4">
                              New
                            </Badge>
                          ) : null}
                        </div>
                      </CommandItem>
                    )
                  })}
                </CommandGroup>
              </React.Fragment>
            ))
          )}
        </CommandList>
      </Command>
    </div>
  )
}
