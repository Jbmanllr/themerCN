// Props helper for Base UI's single-select, non-deselecting ToggleGroup:
// wraps the value in `[value]`, validates emitted strings with a type guard,
// and ignores empty deselection clicks.

export function singleToggleProps<T extends string>({
  value,
  guard,
  onValueChange,
}: {
  value: T | undefined
  guard: (candidate: unknown) => candidate is T
  onValueChange: (next: T) => void
}): {
  value: string[]
  onValueChange: (values: string[]) => void
} {
  return {
    value: value !== undefined ? [value] : [],
    onValueChange: (values) => {
      const [next] = values
      if (next !== undefined && guard(next)) {
        onValueChange(next)
      }
    },
  }
}
