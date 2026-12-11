import type { Metadata } from "next"

import { GridLab } from "@/components/concepts/grid-lab"

export const metadata: Metadata = {
  title: "2D Grid & Marks",
  description:
    "Focused Level 2 2D Grid lab for interior rules, outer edges, 0-JS GridMark pins, and opt-in GridVertices.",
}

export default function GridConceptPage() {
  return <GridLab />
}
