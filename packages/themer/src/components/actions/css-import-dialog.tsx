"use client"

// Adapted from tweakcn (Apache-2.0, github.com/jnsahaj/tweakcn @ a3b47b37); modified for themercn.
//
// Universal paste-to-import dialog accepting Tailwind v4/v3 `globals.css`,
// Base62 Share Codes (`b...` / `b....<delta>`), W3C DTCG 2025.10 JSON, and
// custom shadcn `registry-item.json`. Parsing happens on submit via
// `parseImportInput`, and applies all 5 Theme domains plus overrides atomically
// in one undo entry through `EditorStore.importThemeStyles`.

import * as React from "react"
import { AlertCircle, Check } from "lucide-react"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"
import { Field, FieldLabel } from "@workspace/ui/components/field"
import { Switch } from "@workspace/ui/components/switch"
import { Textarea } from "@workspace/ui/components/textarea"
import { defaultThemeState } from "../../config/defaults"
import { getExtraColorKeys } from "../../config/extra-colors"
import { resolveCustomShadowScale } from "../../config/theme-normalization"
import { useEditorStore } from "../../stores/editor-store"
import type { ThemeMode, ThemeState } from "../../types"
import { parseImportInput, type ParsedThemeCss } from "../../utils/parse-css"

interface CssImportDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

type ImportOutcome =
  | { kind: "empty"; warnings: string[] }
  | {
      kind: "imported"
      source: "css" | "share-code" | "registry-json" | "dtcg-json"
      light: number
      dark: number
      axes: number
      families: number
      components: number
      preset?: string
      shareCodeFidelity?: "exact" | "extended" | "axes-only"
      ignored: string[]
      warnings: string[]
    }

const COLOR_MAP_KEYS = new Set(["light", "dark"])

function countDefinedKeys(
  record: object | undefined,
  exclude?: ReadonlySet<string>
): number {
  if (!record) return 0
  let count = 0
  for (const [key, value] of Object.entries(record)) {
    if (exclude?.has(key)) continue
    if (value !== undefined) count += 1
  }
  return count
}

function summarize(parsed: ParsedThemeCss): ImportOutcome {
  const light = Object.keys(parsed.color?.light ?? {}).length
  const dark = Object.keys(parsed.color?.dark ?? {}).length
  const axes =
    countDefinedKeys(parsed.color, COLOR_MAP_KEYS) +
    countDefinedKeys(parsed.typography) +
    countDefinedKeys(parsed.framing) +
    countDefinedKeys(parsed.finish) +
    countDefinedKeys(parsed.interaction)
  const components = parsed.componentOverrides
    ? Object.keys(parsed.componentOverrides).length
    : 0
  const families = parsed.familyOverrides
    ? Object.keys(parsed.familyOverrides).length
    : 0

  if (
    light === 0 &&
    dark === 0 &&
    axes === 0 &&
    components === 0 &&
    families === 0
  ) {
    return { kind: "empty", warnings: parsed.warnings }
  }
  return {
    kind: "imported",
    source: parsed.source ?? "css",
    light,
    dark,
    axes,
    families,
    components,
    preset: parsed.presetId ?? undefined,
    shareCodeFidelity: parsed.shareCodeFidelity,
    ignored: parsed.ignored,
    warnings: parsed.warnings,
  }
}

function buildSnapshotFromParsed(
  parsed: ParsedThemeCss,
  currentMode: ThemeMode
): ThemeState {
  const shadows = parsed.finish.shadows
    ? resolveCustomShadowScale(parsed.finish.shadows)
    : undefined
  return {
    presetId: parsed.presetId !== undefined ? parsed.presetId : null,
    currentMode,
    ...(parsed.appliedMix ? { appliedMix: parsed.appliedMix } : {}),
    color: {
      ...defaultThemeState.color,
      ...parsed.color,
      light: {
        ...defaultThemeState.color.light,
        ...(parsed.color.light ?? {}),
      },
      dark: {
        ...defaultThemeState.color.dark,
        ...(parsed.color.dark ?? {}),
      },
      hslAdjustments:
        parsed.color.hslAdjustments ?? defaultThemeState.color.hslAdjustments,
    },
    typography: {
      ...defaultThemeState.typography,
      ...parsed.typography,
      fonts: {
        ...defaultThemeState.typography.fonts,
        ...(parsed.typography.fonts ?? {}),
      },
    },
    framing: {
      ...defaultThemeState.framing,
      ...parsed.framing,
    },
    finish: {
      ...defaultThemeState.finish,
      ...parsed.finish,
      shadows,
    },
    interaction: {
      ...defaultThemeState.interaction,
      ...parsed.interaction,
    },
    familyOverrides: parsed.familyOverrides,
    componentOverrides: parsed.componentOverrides,
  }
}

export function CssImportDialog({ open, onOpenChange }: CssImportDialogProps) {
  const [session, setSession] = React.useState(0)
  const [prevOpen, setPrevOpen] = React.useState(open)
  if (open !== prevOpen) {
    setPrevOpen(open)
    if (open) setSession((count) => count + 1)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-2xl"
        data-testid="themer-css-import-dialog"
      >
        <CssImportDialogBody key={session} />
      </DialogContent>
    </Dialog>
  )
}

/** Mounted inside DialogContent so closing naturally resets the form for next open. */
function CssImportDialogBody() {
  const [rawInput, setRawInput] = React.useState("")
  const [replace, setReplace] = React.useState(false)
  const [outcome, setOutcome] = React.useState<ImportOutcome | null>(null)
  const replaceId = React.useId()

  const handleSubmit = React.useCallback(
    (event: React.SubmitEvent<HTMLFormElement>) => {
      event.preventDefault()
      const parsed = parseImportInput(rawInput, {
        extraColorKeys: getExtraColorKeys(),
      })
      const next = summarize(parsed)
      if (next.kind === "imported") {
        const store = useEditorStore.getState()
        if (parsed.isSnapshot) {
          store.applyThemeSnapshot(
            buildSnapshotFromParsed(parsed, store.themeState.currentMode)
          )
        } else {
          store.importThemeStyles(
            {
              color: parsed.color,
              typography: parsed.typography,
              framing: parsed.framing,
              finish: parsed.finish,
              interaction: parsed.interaction,
              familyOverrides: parsed.familyOverrides,
              componentOverrides: parsed.componentOverrides,
              presetId: parsed.presetId,
              ...(parsed.appliedMix ? { appliedMix: parsed.appliedMix } : {}),
            },
            { replace }
          )
        }
      }
      setOutcome(next)
    },
    [rawInput, replace]
  )

  const handleChange = React.useCallback(
    (event: React.ChangeEvent<HTMLTextAreaElement>) => {
      setRawInput(event.target.value)
    },
    []
  )

  return (
    <form onSubmit={handleSubmit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Import CSS / Share Code</DialogTitle>
        <DialogDescription>
          Paste a Tailwind v4/v3 stylesheet (<code>globals.css</code>), a Share
          Code (<code>b...</code>), a custom <code>registry-item.json</code>, or
          W3C DTCG 2025.10 JSON (<code>tokens.json</code> /{" "}
          <code>themer.resolver.json</code>). Colours keep the format you paste.
        </DialogDescription>
      </DialogHeader>

      <Textarea
        value={rawInput}
        onChange={handleChange}
        placeholder={
          ":root {\n  --background: oklch(1 0 0);\n}\n\n.dark {\n  --background: oklch(0.145 0 0);\n}\n\n/* Or paste a Share Code (b...), registry-item.json, or W3C DTCG JSON */"
        }
        spellCheck={false}
        autoComplete="off"
        aria-label="CSS, Share Code, Registry JSON, or W3C DTCG JSON to import"
        data-testid="themer-css-import-input"
        className="field-sizing-fixed h-72 max-h-[50dvh] resize-none overflow-auto font-mono text-xs"
      />

      <Field orientation="horizontal">
        <Switch
          id={replaceId}
          checked={replace}
          onCheckedChange={setReplace}
          data-testid="themer-css-import-replace"
        />
        <FieldLabel htmlFor={replaceId}>
          Replace tokens not in this CSS
        </FieldLabel>
      </Field>

      {outcome?.kind === "empty" ? (
        <Alert variant="destructive" data-testid="themer-css-import-empty">
          <AlertCircle />
          <AlertTitle>Nothing to import</AlertTitle>
          <AlertDescription>
            No theme variables, Share Code, registry tokens, or W3C DTCG tokens
            found. Paste a CSS stylesheet with :root/.dark blocks, a Share Code,
            a registry-item.json, or W3C DTCG 2025.10 JSON.
          </AlertDescription>
        </Alert>
      ) : null}

      {outcome?.kind === "imported" ? (
        <Alert data-testid="themer-css-import-result">
          <Check />
          <AlertTitle>
            {outcome.source === "share-code"
              ? `Share code applied (${outcome.preset ?? "default"}, ${outcome.shareCodeFidelity ?? "exact"})`
              : outcome.source === "dtcg-json" && outcome.shareCodeFidelity
                ? `W3C DTCG theme applied (${outcome.preset ?? "default"}, ${outcome.shareCodeFidelity})`
                : `${outcome.light} light · ${outcome.dark} dark tokens${outcome.axes > 0 ? ` · ${outcome.axes} axes` : ""}${outcome.families > 0 ? ` · ${outcome.families} families` : ""}${outcome.components > 0 ? ` · ${outcome.components} components` : ""} imported, ${outcome.ignored.length} ignored`}
          </AlertTitle>
          {outcome.ignored.length > 0 ? (
            <AlertDescription>
              <span className="break-words">
                Ignored: {outcome.ignored.join(", ")}
              </span>
            </AlertDescription>
          ) : null}
        </Alert>
      ) : null}

      {outcome && outcome.warnings.length > 0 ? (
        <Alert data-testid="themer-css-import-warnings">
          <AlertCircle />
          <AlertTitle>Warnings</AlertTitle>
          <AlertDescription>
            <ul className="list-disc space-y-0.5 ps-4">
              {outcome.warnings.map((warning, index) => (
                <li key={`${index}-${warning}`} className="break-words">
                  {warning}
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      ) : null}

      <DialogFooter>
        <DialogClose render={<Button variant="outline" />}>
          {outcome?.kind === "imported" ? "Close" : "Cancel"}
        </DialogClose>
        <Button type="submit" disabled={rawInput.trim() === ""}>
          Import
        </Button>
      </DialogFooter>
    </form>
  )
}
