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
  getCanvasGridGapClass,
  getCanvasWidthClass,
  isCanvasLayoutCustomized,
  resolveGridColsClass,
  type CanvasGridColumns,
  type CanvasGridGap,
  type CanvasGridMode,
  type CanvasLayoutState,
  type CanvasWidthOption,
  type SectionFramingControl,
  type SectionFramingSelectValue,
  type SectionSizeOption,
} from "@/lib/canvas-layout"

export interface CanvasLayoutContextValue extends CanvasLayoutState {
  readonly gridGapClass: string
  readonly canvasWidthClass: string
  readonly isCustomized: boolean
  readonly resolveCols: (autoClass: string) => string
  readonly setSectionFraming: (next: SectionFramingControl) => void
  readonly setSectionOverride: (
    sectionId: string,
    next: SectionFramingSelectValue
  ) => void
  readonly setSectionSize: (next: SectionSizeOption) => void
  readonly setGridVariant: (next: CanvasGridMode) => void
  readonly setGridMarks: (next: boolean) => void
  readonly setGridGap: (next: CanvasGridGap) => void
  readonly setGridCols: (next: CanvasGridColumns) => void
  readonly setCanvasWidth: (next: CanvasWidthOption) => void
  readonly resetCanvasLayout: () => void
}

const noop = () => {}

const DEFAULT_CONTEXT_VALUE: CanvasLayoutContextValue = {
  ...DEFAULT_CANVAS_LAYOUT,
  gridGapClass: getCanvasGridGapClass(DEFAULT_CANVAS_LAYOUT.gridGap),
  canvasWidthClass: getCanvasWidthClass(DEFAULT_CANVAS_LAYOUT.canvasWidth),
  isCustomized: false,
  resolveCols: (autoClass) =>
    resolveGridColsClass(DEFAULT_CANVAS_LAYOUT.gridCols, autoClass),
  setSectionFraming: noop,
  setSectionOverride: noop,
  setSectionSize: noop,
  setGridVariant: noop,
  setGridMarks: noop,
  setGridGap: noop,
  setGridCols: noop,
  setCanvasWidth: noop,
  resetCanvasLayout: noop,
}

const CanvasLayoutContext = createContext<CanvasLayoutContextValue>(
  DEFAULT_CONTEXT_VALUE
)

/**
 * Provides live full-screen Canvas & Section Studio layout state (Section
 * Framing, per-section overrides, Section Size, BentoGrid mode/marks, Grid
 * Spacing, Column density, and Canvas Width) across every Playground section.
 */
export function CanvasLayoutProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<CanvasLayoutState>(DEFAULT_CANVAS_LAYOUT)

  const setSectionFraming = useCallback(
    (sectionFraming: SectionFramingControl) => {
      setState((prev) => ({ ...prev, sectionFraming }))
    },
    []
  )

  const setSectionOverride = useCallback(
    (sectionId: string, next: SectionFramingSelectValue) => {
      setState((prev) => {
        if (next === "follow") {
          if (!Object.hasOwn(prev.sectionOverrides, sectionId)) return prev
          const updated = { ...prev.sectionOverrides }
          delete updated[sectionId]
          return { ...prev, sectionOverrides: updated }
        }
        return {
          ...prev,
          sectionOverrides: { ...prev.sectionOverrides, [sectionId]: next },
        }
      })
    },
    []
  )

  const setSectionSize = useCallback((sectionSize: SectionSizeOption) => {
    setState((prev) => ({ ...prev, sectionSize }))
  }, [])

  const setGridVariant = useCallback((gridVariant: CanvasGridMode) => {
    setState((prev) => ({ ...prev, gridVariant }))
  }, [])

  const setGridMarks = useCallback((gridMarks: boolean) => {
    setState((prev) => ({ ...prev, gridMarks }))
  }, [])

  const setGridGap = useCallback((gridGap: CanvasGridGap) => {
    setState((prev) => ({ ...prev, gridGap }))
  }, [])

  const setGridCols = useCallback((gridCols: CanvasGridColumns) => {
    setState((prev) => ({ ...prev, gridCols }))
  }, [])

  const setCanvasWidth = useCallback((canvasWidth: CanvasWidthOption) => {
    setState((prev) => ({ ...prev, canvasWidth }))
  }, [])

  const resetCanvasLayout = useCallback(() => {
    setState(DEFAULT_CANVAS_LAYOUT)
  }, [])

  const value = useMemo<CanvasLayoutContextValue>(
    () => ({
      ...state,
      gridGapClass: getCanvasGridGapClass(state.gridGap),
      canvasWidthClass: getCanvasWidthClass(state.canvasWidth),
      isCustomized: isCanvasLayoutCustomized(state),
      resolveCols: (autoClass: string) =>
        resolveGridColsClass(state.gridCols, autoClass),
      setSectionFraming,
      setSectionOverride,
      setSectionSize,
      setGridVariant,
      setGridMarks,
      setGridGap,
      setGridCols,
      setCanvasWidth,
      resetCanvasLayout,
    }),
    [
      state,
      setSectionFraming,
      setSectionOverride,
      setSectionSize,
      setGridVariant,
      setGridMarks,
      setGridGap,
      setGridCols,
      setCanvasWidth,
      resetCanvasLayout,
    ]
  )

  return <CanvasLayoutContext value={value}>{children}</CanvasLayoutContext>
}

/**
 * Reads the active Canvas & Section Studio layout state. Safely returns
 * defaults when rendered standalone in unit tests.
 */
export function useCanvasLayout(): CanvasLayoutContextValue {
  return useContext(CanvasLayoutContext)
}
