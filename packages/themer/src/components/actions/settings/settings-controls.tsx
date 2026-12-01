"use client"

// Shared layout primitives for SettingsDialog tabs: a labelled row and a
// single-select non-deselecting segmented control built on @workspace/ui
// ToggleGroup.

import type * as React from "react"
import { Label } from "@workspace/ui/components/label"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"

export function SettingsRow({
  title,
  description,
  htmlFor,
  children,
}: {
  title: string
  description: string
  htmlFor?: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-0.5">
        {htmlFor ? (
          <Label htmlFor={htmlFor} className="text-sm font-medium">
            {title}
          </Label>
        ) : (
          <div className="text-sm font-medium">{title}</div>
        )}
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

export interface SegmentedOption<T extends string> {
  readonly value: T
  readonly label: React.ReactNode
  readonly testId?: string
}

/** Single-select ToggleGroup that ignores empty deselection clicks. */
export function SegmentedControl<T extends string>({
  ariaLabel,
  value,
  options,
  guard,
  onChange,
}: {
  ariaLabel: string
  value: T
  options: readonly SegmentedOption<T>[]
  guard: (candidate: unknown) => candidate is T
  onChange: (next: T) => void
}) {
  return (
    <ToggleGroup
      aria-label={ariaLabel}
      variant="outline"
      size="sm"
      spacing={0}
      value={[value]}
      onValueChange={(values) => {
        const next = values[0]
        if (guard(next)) onChange(next)
      }}
    >
      {options.map((option) => (
        <ToggleGroupItem
          key={option.value}
          value={option.value}
          data-testid={option.testId}
        >
          {option.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
