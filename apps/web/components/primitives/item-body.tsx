import type { ComponentProps } from "react"

import { cn } from "@workspace/ui/lib/utils"

export type ItemBodyProps = ComponentProps<"div">

/**
 * Opt-in Local Primitive (`data-frame-part="item-body"`, ADR 0004 Namespace 4)
 * wrapping `<ItemMedia>`, `<ItemContent>`, and `<ItemActions>` inside a locally
 * framed stock `<Item>`. Preserves horizontal `flex-wrap` alignment, adjacent
 * `<ItemContent>` sibling rules, and `group/item` descendant selectors while
 * allowing the outer framed `<Item>` to run vertical `Envelope × Caps` framing
 * across `<ItemHeader>`, `<ItemBody>`, and `<ItemFooter>`. Never declares
 * `container-type: inline-size`.
 */
export function ItemBody({ className, ...props }: ItemBodyProps) {
  return (
    <div
      data-frame-part="item-body"
      className={cn(
        "flex w-full flex-wrap items-center gap-3.5 group-data-[size=xs]/item:gap-2.5",
        className
      )}
      {...props}
    />
  )
}
