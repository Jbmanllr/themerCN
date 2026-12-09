"use client"

// Adapted from tweakcn (Apache-2.0, github.com/jnsahaj/tweakcn @ a3b47b37); modified for themercn.
//
// The colour list: search, one ControlSection per group, and one memoised
// ColorPicker per token.
//
// Store access is narrow: the current mode's colour token map (stable until a
// token changes) and UI search state. Every write is the store's `updateColor`
// action, so the change handler is stable and pickers' debounces survive
// re-renders.
//
// Host extra colours (ThemerConfig.extraColors) follow the built-in groups.
// An extra the theme does not set shows the host's computed value (read from
// <html> through the shared root observer as the theme applies or removes
// variables); editing it writes it into the theme.

import * as React from "react"
import { Search, X } from "lucide-react"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@workspace/ui/components/input-group"
import { ColorPicker } from "./color-picker"
import { ControlSection } from "./control-section"
import { useRootComputedStyle } from "../../hooks/html-attribute-observer"
import { useEditorStore } from "../../stores/editor-store"
import { useThemerUIStore } from "../../stores/themer-ui-store"
import {
  filterColorGroups,
  getColorListGroups,
  getColorSectionId,
} from "../../utils/color-groups"
import { getExtraColorKeys } from "../../config/extra-colors"
import type { ThemeColorTokens } from "../../types"
import { resolveEffectiveColor } from "../../utils/effective-color"

const NO_HOST_VALUES: Readonly<Record<string, string>> = {}

function sameValues(
  a: Readonly<Record<string, string>>,
  b: Readonly<Record<string, string>>
): boolean {
  const keys = Object.keys(a)
  return (
    keys.length === Object.keys(b).length && keys.every((k) => a[k] === b[k])
  )
}

/**
 * The page's computed value of each extra colour the current theme leaves
 * unset, read through the shared `<html>` observer. When all extra colours are
 * set (or none are registered), attaches no listener and performs no layout
 * read.
 */
function useHostExtraColorValues(
  extraKeys: readonly string[],
  styles: ThemeColorTokens
): Readonly<Record<string, string>> {
  const unsetKey = extraKeys.filter((key) => !styles[key]?.trim()).join("\0")
  const unsetKeys = React.useMemo(
    () => (unsetKey ? unsetKey.split("\0") : []),
    [unsetKey]
  )
  const select = React.useCallback(
    (computed: CSSStyleDeclaration) => {
      const next: Record<string, string> = {}
      for (const key of unsetKeys) {
        next[key] = computed.getPropertyValue(`--${key}`).trim()
      }
      return next
    },
    [unsetKeys]
  )

  return useRootComputedStyle({
    select,
    fallback: NO_HOST_VALUES,
    equals: sameValues,
    enabled: unsetKeys.length > 0,
  })
}

/**
 * The Colors panel body: a search box and one ControlSection
 * per colour group, built-in groups first, then the host's extra groups.
 * A search match opens its section without changing the stored layout.
 */
export function ColorControls() {
  const currentMode = useEditorStore((state) => state.themeState.currentMode)
  const colorDomain = useEditorStore((state) => state.themeState.color)
  const currentStyles = colorDomain[currentMode]
  const updateColor = useEditorStore((state) => state.updateColor)
  const unbindSyncedSidebar = useEditorStore(
    (state) => state.unbindSyncedSidebar
  )
  const search = useThemerUIStore((state) => state.colorSearch)
  const setSearch = useThemerUIStore((state) => state.setColorSearch)
  const regionPolarity = colorDomain.regionPolarity
  const isSyncedSidebar = regionPolarity === "synced-sidebar"
  const isInvertedLightSidebar =
    currentMode === "light" && regionPolarity === "inverted-sidebar"
  const isInvertedLightOverlays =
    currentMode === "light" && regionPolarity === "inverted-overlays"
  const editContext = `${currentMode}:${regionPolarity}`

  const handleColorChange = React.useCallback(
    (value: string, name: string) => {
      const current = useEditorStore.getState().themeState
      const { ownerMode } = resolveEffectiveColor(
        {
          color: {
            ...current.color,
            regionPolarity,
          },
        },
        currentMode,
        name
      )
      updateColor(name, value, ownerMode)
    },
    [currentMode, regionPolarity, updateColor]
  )

  const isSearching = search.trim() !== ""
  // Built-in plus host groups; the identity only changes with the host's
  // registration, so the memo stays valid across edits.
  const allGroups = getColorListGroups()
  const groups = React.useMemo(
    () => filterColorGroups(search, allGroups),
    [search, allGroups]
  )
  const hostValues = useHostExtraColorValues(getExtraColorKeys(), currentStyles)

  return (
    <div className="space-y-1">
      <InputGroup className="mb-3">
        <InputGroupAddon>
          <Search aria-hidden />
        </InputGroupAddon>
        <InputGroupInput
          type="text"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search colors..."
          aria-label="Search colors"
        />
        {search ? (
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              size="icon-xs"
              aria-label="Clear search"
              onClick={() => setSearch("")}
            >
              <X aria-hidden />
            </InputGroupButton>
          </InputGroupAddon>
        ) : null}
      </InputGroup>

      {groups.length === 0 ? (
        <p className="py-8 text-center text-xs text-muted-foreground">
          No colors found
        </p>
      ) : null}

      {groups.map((group) => {
        const isSidebarGroup = group.title === "Sidebar"
        const isBaseGroup = group.title === "Base"
        const headerAction =
          isSidebarGroup && isSyncedSidebar ? (
            <Badge variant="secondary">Synced</Badge>
          ) : isSidebarGroup && isInvertedLightSidebar ? (
            <Badge variant="outline">Dark</Badge>
          ) : undefined

        return (
          <ControlSection
            key={group.title}
            id={getColorSectionId(group)}
            title={group.title}
            description={group.description}
            forceOpen={isSearching}
            keepMounted
            headerAction={headerAction}
          >
            {isSidebarGroup && isSyncedSidebar ? (
              <div
                data-testid="themer-sidebar-synced-banner"
                className="mb-3 flex items-center justify-between gap-2 rounded-md border bg-muted/40 px-2.5 py-1.5 text-xs text-muted-foreground"
              >
                <span>Synced with canvas · editing auto-unbinds</span>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  data-testid="themer-sidebar-unbind"
                  onClick={() => unbindSyncedSidebar()}
                >
                  Unbind
                </Button>
              </div>
            ) : null}

            {isSidebarGroup && isInvertedLightSidebar ? (
              <div
                data-testid="themer-sidebar-inverted-indicator"
                className="mb-3 rounded-md border bg-muted/40 px-2.5 py-1.5 text-xs text-muted-foreground"
              >
                Showing Dark sidebar
              </div>
            ) : null}

            {isBaseGroup && isInvertedLightOverlays ? (
              <div
                data-testid="themer-overlays-inverted-indicator"
                className="mb-3 rounded-md border bg-muted/40 px-2.5 py-1.5 text-xs text-muted-foreground"
              >
                Showing Dark popover
              </div>
            ) : null}

            {group.colors.map(({ key, label }) => {
              const isDarkOverlayToken =
                isInvertedLightOverlays &&
                (key === "popover" || key === "popover-foreground")
              return (
                <ColorPicker
                  key={key}
                  name={key}
                  label={label}
                  badge={
                    isSidebarGroup && isSyncedSidebar
                      ? "Synced"
                      : isDarkOverlayToken
                        ? "Dark"
                        : undefined
                  }
                  color={
                    resolveEffectiveColor(
                      { color: colorDomain },
                      currentMode,
                      key
                    ).value ||
                    hostValues[key] ||
                    ""
                  }
                  editContext={editContext}
                  onChange={handleColorChange}
                />
              )
            })}
          </ControlSection>
        )
      })}
    </div>
  )
}
