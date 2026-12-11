import type { Metadata } from "next"

import { ItemsFramingLab } from "@/components/concepts/items-framing-lab"

export const metadata: Metadata = {
  title: "Items & Card Framing",
  description:
    "Focused lab for transversal packages/ui primitives (ItemGroup, Table, Accordion) and Container Framing.",
}

export default function ItemsFramingConceptPage() {
  return <ItemsFramingLab />
}
