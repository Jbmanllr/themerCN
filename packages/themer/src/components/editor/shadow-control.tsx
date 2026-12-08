"use client"

// Shadow parameters. Colour and opacity are per mode (a dark theme needs its
// own shadow colour and opacity); blur, spread and offsets are shared by both
// modes and go through updateCommonStyle. Every write is a functional store
// update. The preview uses the computed `shadow` value from getModeShadowMap,
// i.e. exactly what the theme exports for this mode, memoised on the current
// mode and its six shadow inputs.

import * as React from "react"
import { useShallow } from "zustand/react/shallow"
import { Badge } from "@workspace/ui/components/badge"
import { SliderWithInput } from "./slider-with-input"
import { ColorPicker } from "./color-picker"
import { selectCurrentMode } from "../../selectors/editor-selectors"
import { useEditorStore } from "../../stores/editor-store"
import { CONTROL_RANGES } from "../../config/constants"
import type { CommonStyleKey } from "../../types"
import { getModeShadowMap, getShadowParams } from "../../utils/shadows"

type ShadowLengthKey = Extract<
  CommonStyleKey,
  "shadow-blur" | "shadow-spread" | "shadow-offset-x" | "shadow-offset-y"
>

const SHADOW_LENGTH_CONTROLS: readonly {
  key: ShadowLengthKey
  label: string
  param: "blur" | "spread" | "offsetX" | "offsetY"
}[] = [
  { key: "shadow-blur", label: "Blur", param: "blur" },
  { key: "shadow-spread", label: "Spread", param: "spread" },
  { key: "shadow-offset-x", label: "Offset X", param: "offsetX" },
  { key: "shadow-offset-y", label: "Offset Y", param: "offsetY" },
]

export function ShadowControl() {
  const currentMode = useEditorStore(selectCurrentMode)
  const shadowStyles = useEditorStore(
    useShallow((state) => {
      const styles = state.themeState.styles[state.themeState.currentMode]
      return {
        "shadow-color": styles["shadow-color"],
        "shadow-opacity": styles["shadow-opacity"],
        "shadow-blur": styles["shadow-blur"],
        "shadow-spread": styles["shadow-spread"],
        "shadow-offset-x": styles["shadow-offset-x"],
        "shadow-offset-y": styles["shadow-offset-y"],
      }
    })
  )
  // Derived in render from the current mode and six inputs, not in a selector:
  // a set that changes no shadow input parses nothing.
  const previewShadow = React.useMemo(
    () => getModeShadowMap(shadowStyles, currentMode).shadow,
    [shadowStyles, currentMode]
  )
  const updateModeStyle = useEditorStore((state) => state.updateModeStyle)
  const updateCommonStyle = useEditorStore((state) => state.updateCommonStyle)

  const handleColorChange = React.useCallback(
    (value: string) => updateModeStyle("shadow-color", value),
    [updateModeStyle]
  )

  const params = getShadowParams(shadowStyles, currentMode)
  const opacityRange = CONTROL_RANGES["shadow-opacity"]

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">
          Color &amp; opacity vary per Color mode
        </span>
        <Badge variant="secondary">
          {currentMode === "dark" ? "Dark" : "Light"}
        </Badge>
      </div>

      <ColorPicker
        name="shadow-color"
        label="Shadow Color"
        color={params.color}
        onChange={handleColorChange}
      />

      <SliderWithInput
        label="Opacity"
        value={params.opacity}
        onChange={(value) =>
          updateModeStyle("shadow-opacity", value.toString())
        }
        min={opacityRange.min}
        max={opacityRange.max}
        step={opacityRange.step}
      />

      {SHADOW_LENGTH_CONTROLS.map(({ key, label, param }) => {
        const range = CONTROL_RANGES[key]
        return (
          <SliderWithInput
            key={key}
            label={label}
            value={params[param]}
            onChange={(value) =>
              updateCommonStyle(key, `${value}${range.unit}`)
            }
            min={range.min}
            max={range.max}
            step={range.step}
            unit={range.unit}
          />
        )
      })}

      <div className="pt-2">
        <div className="mb-2 text-xs text-muted-foreground">Preview</div>
        <div className="flex h-20 items-center justify-center rounded-lg border bg-card">
          <div
            className="h-12 w-24 rounded-md bg-background shadow-(shadow:--preview-shadow)"
            style={{ "--preview-shadow": previewShadow } as React.CSSProperties}
          />
        </div>
      </div>
    </div>
  )
}
