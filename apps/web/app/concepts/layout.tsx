import type { ReactNode } from "react"

import { ConceptShell } from "@/components/concepts/concept-shell"

export default function ConceptsLayout({
  children,
}: {
  readonly children: ReactNode
}) {
  return <ConceptShell>{children}</ConceptShell>
}
