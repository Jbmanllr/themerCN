"use client"

// One colour token control: native swatch input, text input and the
// Tailwind palette popover. Memoised and given a stable `onChange(value,
// name)` by the list (one handler for every token), so editing one token
// re-renders only its picker and the debounce is never recreated mid-typing.
//
// Native and typed edits commit after COLOR_INPUT_DEBOUNCE_MS; a palette pick
// commits at once and drops the edit still pending. Text that is not a valid
// colour stays in the field (marked invalid) and is not written to the theme.
// The native input and the swatch show the valid draft (falling back to the
// stored value) so they follow a pick before the debounce commits it; the
// native input only understands #rrggbb, so it gets a hex conversion. The
// stored format is kept unless the user picks from the native input.

import * as React from "react"
import { Badge } from "@workspace/ui/components/badge"
import { Label } from "@workspace/ui/components/label"
import { Input } from "@workspace/ui/components/input"
import { cn } from "@workspace/ui/lib/utils"
import { useColorFocus } from "../../hooks/use-color-focus"
import { getHydrationGeneration } from "../../stores/hydrate"
import { debounce } from "../../utils/debounce"
import { isValidColor, toColorInputValue } from "../../utils/color-converter"
import { COLOR_INPUT_DEBOUNCE_MS } from "../../config/constants"
import { ColorSelectorPopover } from "./color-selector-popover"

interface ColorPickerProps {
  /** Token the picker edits; also its focus-registry name. */
  name: string
  label: string
  color: string
  /** Callback committing a valid colour edit. Captured at edit time so parent re-renders never flush mid-debounce. */
  onChange: (color: string, name: string) => void
  /**
   * Optional authoring context key (e.g. active Color mode or scope+mode).
   * Changing `editContext` or `color` externally cancels any pending debounce
   * so stale edits never fire into another mode or overwrite Undo/Reset.
   */
  editContext?: string
  disabled?: boolean
  /** Optional compact status badge shown beside the label (e.g. `"Synced"`). */
  badge?: string
}

export const ColorPicker = React.memo(function ColorPicker({
  name,
  label,
  color,
  onChange,
  editContext,
  disabled = false,
  badge,
}: ColorPickerProps) {
  // Draft text for immediate feedback, replaced by the stored colour on every
  // change of `color` or `editContext` (commit, undo, preset, reset, mode
  // switch). Tracked against the previous render's props (React's "adjust
  // state when a prop changes" pattern).
  const [textValue, setTextValue] = React.useState(color)
  const [previousColor, setPreviousColor] = React.useState(color)
  const [previousContext, setPreviousContext] = React.useState(editContext)
  if (color !== previousColor || editContext !== previousContext) {
    setPreviousColor(color)
    setPreviousContext(editContext)
    setTextValue(color)
  }
  const isInvalid = textValue.trim() !== "" && !isValidColor(textValue)
  const previewColor =
    !isInvalid && textValue.trim() !== "" ? textValue.trim() : color
  const { ref, isHighlighted } = useColorFocus(name)
  const id = React.useId()
  const swatchId = `${id}-swatch`
  const textId = `${id}-text`

  const originGenerationRef = React.useRef(getHydrationGeneration())

  // Keyed solely on `name` so parent re-renders that allocate a new `onChange`
  // closure never tear down and prematurely flush an in-flight edit. Each edit
  // passes its originating `onChange` callback into the debounce call.
  const debouncedCommit = React.useMemo(
    () =>
      debounce(
        (
          value: string,
          commit: (nextColor: string, tokenName: string) => void
        ) => {
          if (getHydrationGeneration() !== originGenerationRef.current) return
          commit(value, name)
        },
        COLOR_INPUT_DEBOUNCE_MS
      ),
    [name]
  )

  // Cancel any pending debounced edit synchronously on commit whenever the
  // stored colour or authoring context changes externally (Undo, Reset,
  // Preset, Mode switch, Region Polarity change).
  const lastExternalRef = React.useRef({ color, editContext })
  React.useLayoutEffect(() => {
    if (
      lastExternalRef.current.color !== color ||
      lastExternalRef.current.editContext !== editContext
    ) {
      lastExternalRef.current = { color, editContext }
      debouncedCommit.cancel()
    }
  }, [color, editContext, debouncedCommit])

  // A picker that unmounts mid-debounce within the same namespace (tab switch,
  // search, editor close) flushes the last valid value; when `storageNamespace`
  // switched, `ThemerApp`'s layout effect has already advanced
  // `hydrationGeneration`, so passive cleanup cancels instead of leaking an
  // outgoing edit into the incoming namespace.
  React.useEffect(
    () => () => {
      if (getHydrationGeneration() !== originGenerationRef.current) {
        debouncedCommit.cancel()
      } else {
        debouncedCommit.flush()
      }
    },
    [debouncedCommit]
  )

  const handleNativeChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value
    setTextValue(value)
    debouncedCommit(value, onChange)
  }

  const handleTextChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value
    setTextValue(value)
    if (isValidColor(value.trim())) debouncedCommit(value.trim(), onChange)
    else debouncedCommit.cancel()
  }

  const handlePaletteSelect = React.useCallback(
    (value: string) => {
      debouncedCommit.cancel()
      onChange(value, name)
    },
    [debouncedCommit, name, onChange]
  )

  return (
    <div
      ref={ref}
      data-color-picker={name}
      className={cn(
        "mb-4 flex flex-col gap-2 transition-all duration-300",
        isHighlighted &&
          "-m-1.5 mb-1.5 rounded-sm bg-border/50 p-1.5 ring-2 ring-primary"
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={textId} className="text-xs font-medium">
          {label}
        </Label>
        {badge ? <Badge variant="secondary">{badge}</Badge> : null}
      </div>

      <div className="relative flex items-center gap-1">
        <div
          data-color-swatch-preview=""
          className={cn(
            "relative flex size-8 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded border",
            disabled && "cursor-not-allowed opacity-50"
          )}
          style={{ backgroundColor: previewColor }}
        >
          <input
            type="color"
            id={swatchId}
            aria-label={`${label} colour swatch`}
            value={toColorInputValue(previewColor)}
            onChange={handleNativeChange}
            disabled={disabled}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
          />
        </div>

        <Input
          id={textId}
          type="text"
          value={textValue}
          onChange={handleTextChange}
          disabled={disabled}
          aria-invalid={isInvalid || undefined}
          spellCheck={false}
          autoComplete="off"
          className="h-8 flex-1 rounded text-sm"
          placeholder="Enter color (hex, rgb, oklch...)"
        />

        <ColorSelectorPopover
          currentColor={color}
          onChange={handlePaletteSelect}
          disabled={disabled}
        />
      </div>
    </div>
  )
})
