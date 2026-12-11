import type { Metadata } from "next"

import { AnatomyInspector } from "@/components/concepts/anatomy-inspector"

export const metadata: Metadata = {
  title: "Layout",
  description:
    "Live layout inspector showing Section, Container, stacked Grid, Cell patterns, GridMark, and ItemGroup.",
}

export default function ConceptsAnatomyPage() {
  return <AnatomyInspector />
}
