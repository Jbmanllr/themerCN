"use client"

// Shadow parameters. Colour and opacity are per mode (a dark theme needs its
// own shadow colour and opacity); blur, spread and offsets default to shared
// values while supporting per-mode overrides through `updateShadow` (with
// `syncShadowGeometry` unifying diverged mode geometry). The preview uses the
// computed `shadow` value from getModeShadowMap, i.e. exactly what the theme
// exports for this mode, memoised on the current mode and its six shadow inputs.

import * as React from "react"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { SliderWithInput } from "./slider-with-input"
import { ColorPicker } from "./color-picker"
import { selectCurrentMode } from "../../selectors/editor-selectors"
import { useEditorStore } from "../../stores/editor-store"
import { CONTROL_RANGES } from "../../config/constants"
import {
  getModeShadowMap,
  getShadowParams,
  resolveModeShadowInputs,
} from "../../utils/shadows"

type ShadowLengthKey =
  "shadow-blur" | "shadow-spread" | "shadow-offset-x" | "shadow-offset-y"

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
  const shadows = useEditorStore((state) => state.themeState.finish.shadows)
  // Derived in render from the current mode and custom shadows, not in a
  // selector: a set that changes no shadow input parses nothing.
  const previewShadow = React.useMemo(
    () => getModeShadowMap(shadows, currentMode).shadow,
    [shadows, currentMode]
  )
  const updateShadowParam = useEditorStore((state) => state.updateShadowParam)
  const syncShadowGeometryModes = useEditorStore(
    (state) => state.syncShadowGeometryModes
  )

  const handleColorChange = React.useCallback(
    (value: string) => updateShadowParam("shadow-color", value, currentMode),
    [currentMode, updateShadowParam]
  )

  const params = getShadowParams(shadows, currentMode)
  const lightResolved = resolveModeShadowInputs(shadows, "light")
  const darkResolved = resolveModeShadowInputs(shadows, "dark")
  const divergedGeometryKeys = SHADOW_LENGTH_CONTROLS.filter(
    ({ param }) => lightResolved[param].trim() !== darkResolved[param].trim()
  )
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

      {divergedGeometryKeys.length > 0 ? (
        <div
          data-testid="themer-shadow-mode-diverged"
          className="flex items-center justify-between gap-2 rounded-md border bg-muted/40 px-2.5 py-1.5 text-xs"
        >
          <span className="text-muted-foreground">
            <Badge variant="outline" className="me-1.5">
              Mode override
            </Badge>
            {divergedGeometryKeys.map((k) => k.label).join(", ")} differs
          </span>
          <Button
            type="button"
            variant="outline"
            size="xs"
            data-testid="themer-shadow-sync-modes"
            onClick={syncShadowGeometryModes}
          >
            Sync modes
          </Button>
        </div>
      ) : null}

      <ColorPicker
        name="shadow-color"
        label="Shadow Color"
        color={params.color}
        editContext={currentMode}
        onChange={handleColorChange}
      />

      <SliderWithInput
        label="Opacity"
        value={params.opacity}
        onChange={(value) =>
          updateShadowParam("shadow-opacity", value.toString())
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
              updateShadowParam(key, `${value}${range.unit}`)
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
