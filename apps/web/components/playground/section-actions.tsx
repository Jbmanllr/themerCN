"use client"

import {
  BoldIcon,
  ItalicIcon,
  MinusIcon,
  PlusIcon,
  SparklesIcon,
  UnderlineIcon,
} from "lucide-react"
import { useState } from "react"

import { useCanvasLayout } from "@/components/playground/canvas-layout-context"
import { ComponentSlot } from "@/components/playground/component-slot"
import type { PlaygroundFilterResult } from "@/lib/design-system"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  ButtonGroup,
  ButtonGroupSeparator,
  ButtonGroupText,
} from "@workspace/ui/components/button-group"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import { Kbd, KbdGroup } from "@workspace/ui/components/kbd"
import { Separator } from "@workspace/ui/components/separator"
import { Spinner } from "@workspace/ui/components/spinner"
import { Toggle } from "@workspace/ui/components/toggle"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"
import { cn } from "@workspace/ui/lib/utils"

export function SectionActions({ filter }: { filter: PlaygroundFilterResult }) {
  const { gridGapClass, resolveCols } = useCanvasLayout()
  const [stepCount, setStepCount] = useState(4)

  return (
    <div
      className={cn(
        "grid",
        gridGapClass,
        resolveCols("grid-cols-[minmax(0,1fr)] lg:grid-cols-2")
      )}
    >
      <ComponentSlot slug="button" filter={filter}>
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Buttons &amp; Interactive States</CardTitle>
            <CardDescription>
              All six button variants, four sizes, icon actions, and a reference
              strip of interactive states.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <p className="text-xs font-medium text-muted-foreground">
                Variants
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Button>Default</Button>
                <Button variant="secondary">Secondary</Button>
                <Button variant="outline">Outline</Button>
                <Button variant="ghost">Ghost</Button>
                <Button variant="destructive">Destructive</Button>
                <Button variant="link">Link action</Button>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <p className="text-xs font-medium text-muted-foreground">Sizes</p>
              <div className="flex flex-wrap items-center gap-2">
                <Button size="xs">Extra small</Button>
                <Button size="sm">Small</Button>
                <Button>Default</Button>
                <Button size="lg">Large</Button>
                <Button size="icon" aria-label="Harmonize theme">
                  <SparklesIcon />
                </Button>
              </div>
            </div>

            <Separator />

            <div className="flex flex-col gap-2">
              <p className="text-xs font-medium text-muted-foreground">
                Interactive states
              </p>
              <div
                data-static-state-strip=""
                className="flex flex-wrap items-center gap-2"
              >
                <Button size="sm">Default</Button>
                <Button size="sm" data-static-state="hover">
                  Hover
                </Button>
                <Button size="sm" data-static-state="active">
                  Active
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  data-static-state="focus"
                  data-focus-visible=""
                >
                  Focus ring
                </Button>
                <Toggle size="sm" variant="outline" defaultPressed>
                  Selected
                </Toggle>
                <Button size="sm" variant="destructive">
                  Destructive
                </Button>
                <Button size="sm" variant="outline" disabled>
                  <Spinner data-icon="inline-start" aria-hidden />
                  Loading
                </Button>
                <Button size="sm" disabled>
                  Disabled
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </ComponentSlot>

      <Card className="min-w-0">
        <CardHeader>
          <CardTitle>Button Groups, Toggles &amp; Shortcuts</CardTitle>
          <CardDescription>
            Joined action groups, stateful press toggles, segmented toggle bars,
            and keyboard shortcut chords.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <ComponentSlot slug="button-group" filter={filter}>
            <div className="flex flex-col gap-2">
              <p className="text-xs font-medium text-muted-foreground">
                Joined groups
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <ButtonGroup aria-label="Grid scale steps">
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label="Decrease steps"
                    onClick={() => setStepCount((n) => Math.max(1, n - 1))}
                  >
                    <MinusIcon />
                  </Button>
                  <ButtonGroupText>
                    <span className="tabular-nums">{stepCount}</span> px pad
                  </ButtonGroupText>
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label="Increase steps"
                    onClick={() => setStepCount((n) => Math.min(12, n + 1))}
                  >
                    <PlusIcon />
                  </Button>
                </ButtonGroup>

                <ButtonGroup aria-label="Publish theme">
                  <Button>Export CSS</Button>
                  <ButtonGroupSeparator />
                  <Button>Registry</Button>
                </ButtonGroup>
              </div>
            </div>
          </ComponentSlot>

          <Separator />

          <div className="flex flex-col gap-2">
            <p className="text-xs font-medium text-muted-foreground">
              Toggles &amp; toggle groups
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <ComponentSlot slug="toggle" filter={filter}>
                <div className="flex flex-wrap items-center gap-2">
                  <Toggle aria-label="Bold">
                    <BoldIcon />
                  </Toggle>
                  <Toggle aria-label="Italic" defaultPressed>
                    <ItalicIcon />
                  </Toggle>
                  <Toggle variant="outline" defaultPressed>
                    Concentric
                  </Toggle>
                  <Toggle variant="outline" disabled>
                    Locked
                  </Toggle>
                </div>
              </ComponentSlot>

              <ComponentSlot slug="toggle-group" filter={filter}>
                <ToggleGroup
                  multiple
                  defaultValue={["bold"]}
                  variant="outline"
                  spacing={0}
                  aria-label="Formatting toggles"
                >
                  <ToggleGroupItem value="bold" aria-label="Bold">
                    <BoldIcon />
                  </ToggleGroupItem>
                  <ToggleGroupItem value="italic" aria-label="Italic">
                    <ItalicIcon />
                  </ToggleGroupItem>
                  <ToggleGroupItem value="underline" aria-label="Underline">
                    <UnderlineIcon />
                  </ToggleGroupItem>
                </ToggleGroup>
              </ComponentSlot>
            </div>
          </div>

          <Separator />

          <ComponentSlot slug="kbd" filter={filter}>
            <div className="flex flex-col gap-2">
              <p className="text-xs font-medium text-muted-foreground">
                Keyboard shortcuts
              </p>
              <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  Open Themer
                  <KbdGroup>
                    <Kbd>Ctrl</Kbd>
                    <Kbd>Shift</Kbd>
                    <Kbd>E</Kbd>
                  </KbdGroup>
                </span>
                <span className="flex items-center gap-1.5">
                  Command
                  <KbdGroup>
                    <Kbd>⌘</Kbd>
                    <Kbd>K</Kbd>
                  </KbdGroup>
                </span>
                <span className="flex items-center gap-1.5">
                  Sidebar
                  <KbdGroup>
                    <Kbd>⌘</Kbd>
                    <Kbd>B</Kbd>
                  </KbdGroup>
                </span>
                <Badge variant="outline">Esc to dismiss</Badge>
              </div>
            </div>
          </ComponentSlot>
        </CardContent>
      </Card>
    </div>
  )
}
