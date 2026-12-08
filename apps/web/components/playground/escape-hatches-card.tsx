"use client"

import { SparklesIcon } from "lucide-react"
import type { CSSProperties } from "react"

import {
  Section,
  SectionAction,
  SectionBody,
  SectionDescription,
  SectionHeader,
  SectionTitle,
} from "@/components/primitives/section"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"

const LANE_1_TOKEN_OVERRIDES = {
  "--card-radius": "2px",
  "--button-bg": "var(--accent)",
  "--button-fg": "var(--accent-foreground)",
} as CSSProperties

/**
 * Section 01 "Utility & Token Escape Hatches" proof card demonstrating all
 * three developer override lanes side-by-side against the active Theme with
 * zero `!important`:
 * - Lane 1: inline CSS custom property overrides (`--card-radius`, `--button-bg`)
 * - Lane 2: scoped unlayered author CSS rule (in `app/globals.css`)
 * - Lane 3: native Tailwind CSS v4 utilities (`md:shadow-xl`, `rounded-t-none`,
 *   `border-b-2`, and `<Button>` with `inline-start` icon padding preserved)
 */
export function EscapeHatchesCard() {
  return (
    <Section data-testid="playground-escape-hatches" size="sm">
      <SectionHeader>
        <SectionTitle>Utility &amp; Token Escape Hatches</SectionTitle>
        <SectionDescription>
          Three native developer override lanes winning against the active Theme
          and Tier-A-stripped CSS Bridge with zero{" "}
          <code className="font-mono">!important</code>.
        </SectionDescription>
        <SectionAction>
          <Badge variant="outline">0 !important</Badge>
        </SectionAction>
      </SectionHeader>

      <SectionBody>
        <div className="grid gap-4 lg:grid-cols-3">
          {/* Lane 1: Inline CSS custom property overrides */}
          <div
            data-testid="escape-hatch-lane-1"
            data-escape-hatch="inline-tokens"
            style={LANE_1_TOKEN_OVERRIDES}
            className="flex flex-col gap-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium">
                Lane 1 · Inline Tokens
              </span>
              <Badge variant="secondary">CSS vars</Badge>
            </div>
            <Card size="sm" data-testid="escape-lane-1-card">
              <CardHeader>
                <CardTitle>Scoped Token Override</CardTitle>
                <CardDescription>
                  Sets <code className="font-mono">--card-radius: 2px</code> and{" "}
                  <code className="font-mono">--button-bg</code> inline without
                  leaking to siblings.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button size="sm" data-testid="escape-lane-1-button">
                  Token Override
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* Lane 2: Unlayered author CSS rule (app/globals.css) */}
          <div
            data-testid="escape-hatch-lane-2"
            data-escape-hatch="unlayered-css"
            className="flex flex-col gap-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium">
                Lane 2 · Unlayered CSS
              </span>
              <Badge variant="secondary">Outside @layer</Badge>
            </div>
            <Card size="sm" data-testid="escape-lane-2-card">
              <CardHeader>
                <CardTitle>Author Stylesheet Rule</CardTitle>
                <CardDescription>
                  Unlayered selector in{" "}
                  <code className="font-mono">globals.css</code> natively
                  outranks layered bridge and utility rules.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Badge variant="outline">border: 2px dashed · 4px radius</Badge>
              </CardContent>
            </Card>
          </div>

          {/* Lane 3: Native Tailwind CSS v4 utilities winning with zero !important */}
          <div
            data-testid="escape-hatch-lane-3"
            data-escape-hatch="tailwind-utilities"
            className="flex flex-col gap-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium">
                Lane 3 · Tailwind v4 Utilities
              </span>
              <Badge variant="secondary">Native cascade</Badge>
            </div>
            <Card
              size="sm"
              data-testid="escape-lane-3-card"
              className="rounded-t-none border-b-2 md:shadow-xl"
            >
              <CardHeader>
                <CardTitle>Utility Cascade Proof</CardTitle>
                <CardDescription>
                  <code className="font-mono">md:shadow-xl</code>,{" "}
                  <code className="font-mono">rounded-t-none</code>,{" "}
                  <code className="font-mono">border-b-2</code>, and{" "}
                  <code className="font-mono">inline-start</code> icon spacing.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button size="sm" data-testid="escape-lane-3-icon-button">
                  <SparklesIcon data-icon="inline-start" />
                  Utility Override
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </SectionBody>
    </Section>
  )
}
