"use client"

// The editor's copy-to-clipboard button (the palette preview's per-colour
// copy). It names itself for assistive technology and reports the copy
// through its label and a "Copied!" tooltip.
//
// Contract: the click never reaches a clickable parent (stopPropagation); the
// caller's `onClick` runs only after the text reached the clipboard (when the
// Clipboard API is missing or refuses, it does not run and the button stays
// idle); the copied label overrides a caller's `aria-label` while the
// feedback shows (copy-button.test.tsx).

import * as React from "react"
import { Button } from "@workspace/ui/components/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip"
import { useCopyFeedback } from "../../hooks/use-copy-feedback"

const COPIED_FEEDBACK_MS = 3000

type ButtonClickEvent = Parameters<
  NonNullable<React.ComponentProps<typeof Button>["onClick"]>
>[0]

interface CopyButtonProps extends Omit<
  React.ComponentProps<typeof Button>,
  "children"
> {
  textToCopy: string
  /** Accessible label while copied feedback is active (defaults to `"Copied to clipboard"`). */
  copiedAriaLabel?: string
  /** Whether to wrap the button in a `"Copied!"` feedback tooltip (defaults to `true`). */
  showTooltip?: boolean
  /** Custom children or render function receiving `{ copied }`. Defaults to `"Copy"` / `"Copied"`. */
  children?:
    React.ReactNode | ((state: { readonly copied: boolean }) => React.ReactNode)
}

export function CopyButton({
  textToCopy,
  copiedAriaLabel = "Copied to clipboard",
  showTooltip = true,
  className,
  children,
  onClick,
  "aria-label": ariaLabel,
  ...buttonProps
}: CopyButtonProps) {
  const [copied, copy] = useCopyFeedback(COPIED_FEEDBACK_MS)

  const handleCopy = React.useCallback(
    async (event: ButtonClickEvent) => {
      event.stopPropagation()
      if (await copy(textToCopy)) onClick?.(event)
    },
    [copy, textToCopy, onClick]
  )

  const content =
    typeof children === "function"
      ? children({ copied })
      : (children ?? (copied ? "Copied" : "Copy"))

  // The label goes after the spread: a caller's aria-label names the idle
  // button, and the copied state still reaches assistive tech.
  const button = (
    <Button
      type="button"
      onClick={handleCopy}
      variant="outline"
      size="sm"
      className={className}
      {...buttonProps}
      aria-label={copied ? copiedAriaLabel : (ariaLabel ?? "Copy to clipboard")}
    >
      {content}
    </Button>
  )

  if (!showTooltip) return button

  // The tooltip is controlled by `copied` alone (the no-op onOpenChange
  // drops hover and focus), so it appears only as copy feedback.
  return (
    <Tooltip open={copied} onOpenChange={() => {}}>
      <TooltipTrigger render={button}></TooltipTrigger>
      <TooltipContent>
        <p>Copied!</p>
      </TooltipContent>
    </Tooltip>
  )
}
