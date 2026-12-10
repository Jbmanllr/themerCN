"use client"

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react"

import {
  DEFAULT_CANVAS_LAYOUT,
  applyPanelOverride,
  getCanvasGridGapClass,
  isCanvasLayoutCustomized,
  resolveGridColsClass,
  type CanvasGridColumns,
  type CanvasGridGap,
  type CanvasGridMode,
  type CanvasLayoutState,
  type CornerMarksOption,
  type PageRailWidthOption,
  type PageSectionRhythmOption,
  type PanelFramingControl,
  type PanelFramingSelectValue,
  type PanelSizeOption,
  type SectionGuideOption,
} from "@/lib/canvas-layout"

export interface CanvasLayoutContextValue extends CanvasLayoutState {
  readonly gridGapClass: string
  readonly isCustomized: boolean
  readonly resolveCols: (autoClass: string) => string
  readonly setRailGuide: (next: SectionGuideOption) => void
  readonly setRailMarks: (next: CornerMarksOption) => void
  readonly setRailWidth: (next: PageRailWidthOption) => void
  readonly setSectionRhythm: (next: PageSectionRhythmOption) => void
  readonly setPanelFraming: (next: PanelFramingControl) => void
  readonly setPanelOverride: (
    panelId: string,
    next: PanelFramingSelectValue
  ) => void
  readonly setPanelSize: (next: PanelSizeOption) => void
  readonly setGridVariant: (next: CanvasGridMode) => void
  readonly setGridFlush: (next: boolean) => void
  readonly setGridMarks: (next: CornerMarksOption) => void
  readonly setGridGap: (next: CanvasGridGap) => void
  readonly setGridCols: (next: CanvasGridColumns) => void
  readonly resetCanvasLayout: () => void
}

const noop = () => {}

const DEFAULT_CONTEXT_VALUE: CanvasLayoutContextValue = {
  ...DEFAULT_CANVAS_LAYOUT,
  gridGapClass: getCanvasGridGapClass(DEFAULT_CANVAS_LAYOUT.gridGap),
  isCustomized: false,
  resolveCols: (autoClass) =>
    resolveGridColsClass(DEFAULT_CANVAS_LAYOUT.gridCols, autoClass),
  setRailGuide: noop,
  setRailMarks: noop,
  setRailWidth: noop,
  setSectionRhythm: noop,
  setPanelFraming: noop,
  setPanelOverride: noop,
  setPanelSize: noop,
  setGridVariant: noop,
  setGridFlush: noop,
  setGridMarks: noop,
  setGridGap: noop,
  setGridCols: noop,
  resetCanvasLayout: noop,
}

const CanvasLayoutContext = createContext<CanvasLayoutContextValue>(
  DEFAULT_CONTEXT_VALUE
)

/**
 * Provides live editorial Page Sections (`SectionRail` style, rail width,
 * vertical rhythm), Meso Panel Framing (`Panel` / `PanelSurface` overrides and
 * size), and BentoGrid controls across every Playground band.
 */
export function CanvasLayoutProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<CanvasLayoutState>(DEFAULT_CANVAS_LAYOUT)

  const setRailGuide = useCallback((railGuide: SectionGuideOption) => {
    setState((prev) => ({ ...prev, railGuide }))
  }, [])

  const setRailMarks = useCallback((railMarks: CornerMarksOption) => {
    setState((prev) => ({ ...prev, railMarks }))
  }, [])

  const setRailWidth = useCallback((railWidth: PageRailWidthOption) => {
    setState((prev) => ({ ...prev, railWidth }))
  }, [])

  const setSectionRhythm = useCallback(
    (sectionRhythm: PageSectionRhythmOption) => {
      setState((prev) => ({ ...prev, sectionRhythm }))
    },
    []
  )

  const setPanelFraming = useCallback((panelFraming: PanelFramingControl) => {
    setState((prev) => ({ ...prev, panelFraming }))
  }, [])

  const setPanelOverride = useCallback(
    (panelId: string, next: PanelFramingSelectValue) => {
      setState((prev) => ({
        ...prev,
        panelOverrides: applyPanelOverride(prev.panelOverrides, panelId, next),
      }))
    },
    []
  )

  const setPanelSize = useCallback((panelSize: PanelSizeOption) => {
    setState((prev) => ({ ...prev, panelSize }))
  }, [])

  const setGridVariant = useCallback((gridVariant: CanvasGridMode) => {
    setState((prev) => ({ ...prev, gridVariant }))
  }, [])

  const setGridFlush = useCallback((gridFlush: boolean) => {
    setState((prev) => ({ ...prev, gridFlush }))
  }, [])

  const setGridMarks = useCallback((gridMarks: CornerMarksOption) => {
    setState((prev) => ({ ...prev, gridMarks }))
  }, [])

  const setGridGap = useCallback((gridGap: CanvasGridGap) => {
    setState((prev) => ({ ...prev, gridGap }))
  }, [])

  const setGridCols = useCallback((gridCols: CanvasGridColumns) => {
    setState((prev) => ({ ...prev, gridCols }))
  }, [])

  const resetCanvasLayout = useCallback(() => {
    setState(DEFAULT_CANVAS_LAYOUT)
  }, [])

  const value = useMemo<CanvasLayoutContextValue>(
    () => ({
      ...state,
      gridGapClass: getCanvasGridGapClass(state.gridGap),
      isCustomized: isCanvasLayoutCustomized(state),
      resolveCols: (autoClass: string) =>
        resolveGridColsClass(state.gridCols, autoClass),
      setRailGuide,
      setRailMarks,
      setRailWidth,
      setSectionRhythm,
      setPanelFraming,
      setPanelOverride,
      setPanelSize,
      setGridVariant,
      setGridFlush,
      setGridMarks,
      setGridGap,
      setGridCols,
      resetCanvasLayout,
    }),
    [
      state,
      setRailGuide,
      setRailMarks,
      setRailWidth,
      setSectionRhythm,
      setPanelFraming,
      setPanelOverride,
      setPanelSize,
      setGridVariant,
      setGridFlush,
      setGridMarks,
      setGridGap,
      setGridCols,
      resetCanvasLayout,
    ]
  )

  return <CanvasLayoutContext value={value}>{children}</CanvasLayoutContext>
}

/**
 * Reads the active Playground Page Sections, Panel Framing, and BentoGrid
 * layout state. Safely returns defaults when rendered standalone in unit tests.
 */
export function useCanvasLayout(): CanvasLayoutContextValue {
  return useContext(CanvasLayoutContext)
}
