"use client"

// Panel 1 — Visual Color Palette Swatch Grid (all 53 built-in + Host palettes,
// 4-column mood-tabbed, zero duplicate arrow bar) + compact 1-click Brand
// Accent OKLCH seed row directly beneath.
//
// Contract:
// - Clicking any palette tile commits D1-only (`applyColorPalette`) in 1 undo.
// - Hovering (~60ms debounced) or keyboard-focusing (immediate) auditions the
//   palette live via EditorStore's unified `previewThemeState` seam (0 history,
//   0 storage writes), clearing cleanly on mouseleave, blur, Escape, or commit.
// - Brand Accent swatches and custom color input commit via `applyBrandAccent`
//   (single-undo WCAG AA >= 4.5:1 primary/ring/sidebar derivation).
// - Uses scoped CSS custom properties (`bg-(--swatch)`) so `@shadcn/lint`
//   stays strictly clean with zero inline style violations.

import * as React from "react"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"
import { cn } from "@workspace/ui/lib/utils"
import { defaultHSLAdjustments } from "../../config/defaults"
import {
  getPaletteIds,
  getPaletteMeta,
  resolveColorPalette,
} from "../../config/palettes"
import { isOneOf } from "../../config/settings"
import { useColorMode } from "../../hooks/use-color-mode"
import { useTransientThemePreview } from "../../hooks/use-transient-theme-preview"
import { useEditorStore } from "../../stores/editor-store"
import type { ThemeState } from "../../types"
import { isValidColor } from "../../utils/color-converter"
import { singleToggleProps } from "../../utils/single-toggle"

const PALETTE_MOODS = [
  "all",
  "curated",
  "warm",
  "cool",
  "vivid",
  "neutral",
] as const
type PaletteMood = (typeof PALETTE_MOODS)[number]
const isPaletteMood = isOneOf(PALETTE_MOODS)

const PALETTE_MOOD_BY_ID: Readonly<
  Record<string, Exclude<PaletteMood, "all">>
> = {
  // Curated (10)
  clean: "curated",
  classic: "curated",
  editorial: "curated",
  cockpit: "curated",
  luminous: "curated",
  tactile: "curated",
  ink: "curated",
  "shadcn-neutral": "curated",
  "shadcn-elevated": "curated",
  sera: "curated",
  // Neutral (5)
  default: "neutral",
  graphite: "neutral",
  mono: "neutral",
  notebook: "neutral",
  vercel: "neutral",
  // Warm (12)
  "amber-minimal": "warm",
  caffeine: "warm",
  claude: "warm",
  darkmatter: "warm",
  "doom-64": "warm",
  "elegant-luxury": "warm",
  "mocha-mousse": "warm",
  "neo-brutalism": "warm",
  "solar-dusk": "warm",
  "sunset-horizon": "warm",
  tangerine: "warm",
  "vintage-paper": "warm",
  // Cool (11)
  "clean-slate": "cool",
  "kodama-grove": "cool",
  "modern-minimal": "cool",
  nature: "cool",
  "northern-lights": "cool",
  "ocean-breeze": "cool",
  perpetuity: "cool",
  "sage-garden": "cool",
  "starry-night": "cool",
  supabase: "cool",
  twitter: "cool",
  // Vivid (15)
  "amethyst-haze": "vivid",
  "bold-tech": "vivid",
  bubblegum: "vivid",
  candyland: "vivid",
  catppuccin: "vivid",
  claymorphism: "vivid",
  "cosmic-night": "vivid",
  cyberpunk: "vivid",
  "midnight-bloom": "vivid",
  "pastel-dreams": "vivid",
  "quantum-rose": "vivid",
  "retro-arcade": "vivid",
  "soft-pop": "vivid",
  "t3-chat": "vivid",
  "violet-bloom": "vivid",
}

const BRAND_ACCENT_SEEDS = [
  { id: "indigo", label: "Indigo", value: "#4f46e5" },
  { id: "blue", label: "Blue", value: "#2563eb" },
  { id: "teal", label: "Teal", value: "#0d9488" },
  { id: "emerald", label: "Emerald", value: "#059669" },
  { id: "amber", label: "Amber", value: "#d97706" },
  { id: "rose", label: "Rose", value: "#e11d48" },
  { id: "violet", label: "Violet", value: "#7c3aed" },
  { id: "slate", label: "Ink", value: "#18181b" },
] as const

function buildPalettePreview(
  current: ThemeState,
  paletteId: string
): ThemeState {
  const palette = resolveColorPalette(paletteId)
  return {
    ...current,
    color: {
      paletteId: palette.paletteId,
      light: palette.light,
      dark: palette.dark,
      neutralTint: palette.neutralTint,
      contrastLevel: palette.contrastLevel,
      accentChroma: palette.accentChroma,
      regionPolarity: current.color.regionPolarity,
      hslAdjustments: defaultHSLAdjustments,
    },
  }
}

function moodOfPalette(paletteId: string): Exclude<PaletteMood, "all"> {
  const mapped = PALETTE_MOOD_BY_ID[paletteId]
  if (mapped) return mapped
  // Host-registered custom palettes surface under Curated as well as All.
  return "curated"
}

export function ColorPaletteGrid() {
  const activePaletteId = useEditorStore(
    (state) => state.themeState.color.paletteId
  )
  const applyColorPalette = useEditorStore((state) => state.applyColorPalette)
  const applyBrandAccent = useEditorStore((state) => state.applyBrandAccent)
  const currentMode = useColorMode().mode
  const [mood, setMood] = React.useState<PaletteMood>("all")
  const [customSeed, setCustomSeed] = React.useState("")
  const { scheduleHoverPreview, showFocusPreview, clearPreview } =
    useTransientThemePreview()

  const allPaletteIds = getPaletteIds()
  const filteredPaletteIds = React.useMemo(() => {
    if (mood === "all") return allPaletteIds
    return allPaletteIds.filter((id) => moodOfPalette(id) === mood)
  }, [allPaletteIds, mood])

  const activeLabel = activePaletteId
    ? (getPaletteMeta(activePaletteId)?.label ?? activePaletteId)
    : "Custom"

  const trimmedSeed = customSeed.trim()
  const canApplyCustomSeed = trimmedSeed !== "" && isValidColor(trimmedSeed)
  const isCustomSeedInvalid = trimmedSeed !== "" && !canApplyCustomSeed

  const handleApplyCustomSeed = React.useCallback(
    (event?: React.FormEvent) => {
      event?.preventDefault()
      if (!canApplyCustomSeed) return
      applyBrandAccent(trimmedSeed)
      setCustomSeed("")
    },
    [applyBrandAccent, canApplyCustomSeed, trimmedSeed]
  )

  const handleGridKeyDown = React.useCallback(
    (event: React.KeyboardEvent) => {
      if (event.key === "Escape") clearPreview()
    },
    [clearPreview]
  )

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2" data-testid="themer-palette-section">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-foreground">
            Color Palette
          </span>
          <Badge variant="secondary" className="max-w-44">
            <span className="truncate">{activeLabel}</span>
          </Badge>
        </div>

        <ToggleGroup
          aria-label="Palette mood filter"
          variant="outline"
          size="sm"
          spacing={1}
          className="flex w-full flex-wrap"
          {...singleToggleProps({
            value: mood,
            guard: isPaletteMood,
            onValueChange: setMood,
          })}
        >
          <ToggleGroupItem value="all" data-testid="themer-palette-mood-all">
            <span className="text-xs tabular-nums">
              All ({allPaletteIds.length})
            </span>
          </ToggleGroupItem>
          <ToggleGroupItem
            value="curated"
            data-testid="themer-palette-mood-curated"
          >
            <span className="text-xs">Curated</span>
          </ToggleGroupItem>
          <ToggleGroupItem value="warm" data-testid="themer-palette-mood-warm">
            <span className="text-xs">Warm</span>
          </ToggleGroupItem>
          <ToggleGroupItem value="cool" data-testid="themer-palette-mood-cool">
            <span className="text-xs">Cool</span>
          </ToggleGroupItem>
          <ToggleGroupItem
            value="vivid"
            data-testid="themer-palette-mood-vivid"
          >
            <span className="text-xs">Vivid</span>
          </ToggleGroupItem>
          <ToggleGroupItem
            value="neutral"
            data-testid="themer-palette-mood-neutral"
          >
            <span className="text-xs">Neutral</span>
          </ToggleGroupItem>
        </ToggleGroup>

        <div
          data-testid="themer-palette-grid"
          onMouseLeave={clearPreview}
          onKeyDown={handleGridKeyDown}
          className="grid max-h-52 grid-cols-4 gap-1.5 overflow-y-auto pe-0.5"
        >
          {filteredPaletteIds.map((paletteId) => {
            const meta = getPaletteMeta(paletteId)
            const label = meta?.label ?? paletteId
            const resolved = resolveColorPalette(paletteId)[currentMode]
            const isActive = activePaletteId === paletteId
            return (
              <button
                key={paletteId}
                type="button"
                aria-pressed={isActive}
                title={`${label} (Colors only — preserves geometry)`}
                data-testid={`themer-palette-swatch-${paletteId}`}
                onMouseEnter={(event) =>
                  scheduleHoverPreview(
                    () =>
                      buildPalettePreview(
                        useEditorStore.getState().themeState,
                        paletteId
                      ),
                    event
                  )
                }
                onFocus={() =>
                  showFocusPreview(() =>
                    buildPalettePreview(
                      useEditorStore.getState().themeState,
                      paletteId
                    )
                  )
                }
                onBlur={clearPreview}
                onClick={() => {
                  clearPreview()
                  applyColorPalette(paletteId)
                }}
                className={cn(
                  "flex min-w-0 cursor-pointer flex-col gap-1 rounded-md border bg-background p-1 text-start transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  isActive && "border-primary ring-1 ring-primary"
                )}
              >
                <span className="flex h-3.5 w-full overflow-hidden rounded-xs border border-border/60">
                  <span
                    className="flex-1 bg-(--swatch)"
                    style={
                      { "--swatch": resolved.background } as React.CSSProperties
                    }
                  />
                  <span
                    className="flex-1 bg-(--swatch)"
                    style={
                      { "--swatch": resolved.primary } as React.CSSProperties
                    }
                  />
                  <span
                    className="flex-1 bg-(--swatch)"
                    style={
                      { "--swatch": resolved.accent } as React.CSSProperties
                    }
                  />
                  <span
                    className="flex-1 bg-(--swatch)"
                    style={
                      { "--swatch": resolved.secondary } as React.CSSProperties
                    }
                  />
                </span>
                <span className="text-2xs w-full truncate leading-tight font-medium text-foreground">
                  {label}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      <div
        data-testid="themer-brand-accent-row"
        className="flex flex-col gap-1.5 rounded-lg border bg-muted/20 p-2"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-foreground">
            Brand Accent
          </span>
          <span className="text-2xs text-muted-foreground">
            WCAG AA · Light &amp; Dark
          </span>
        </div>

        <div className="flex items-center justify-between gap-1">
          {BRAND_ACCENT_SEEDS.map((seed) => (
            <button
              key={seed.id}
              type="button"
              aria-label={`Apply ${seed.label} brand accent`}
              title={`${seed.label} (${seed.value})`}
              data-testid={`themer-brand-accent-swatch-${seed.id}`}
              onClick={() => applyBrandAccent(seed.value)}
              className="size-6 shrink-0 cursor-pointer rounded-full border border-border bg-(--swatch) transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              style={{ "--swatch": seed.value } as React.CSSProperties}
            />
          ))}
        </div>

        <form
          onSubmit={handleApplyCustomSeed}
          className="flex items-center gap-1.5"
        >
          <Input
            type="text"
            value={customSeed}
            onChange={(event) => setCustomSeed(event.target.value)}
            placeholder="Custom #hex or oklch(...)"
            aria-label="Custom brand accent"
            aria-invalid={isCustomSeedInvalid || undefined}
            data-testid="themer-brand-accent-input"
            spellCheck={false}
            autoComplete="off"
            className="h-7 flex-1 text-xs"
          />
          <Button
            type="submit"
            variant="outline"
            size="xs"
            disabled={!canApplyCustomSeed}
            data-testid="themer-brand-accent-apply"
          >
            Apply
          </Button>
        </form>
      </div>
    </div>
  )
}
