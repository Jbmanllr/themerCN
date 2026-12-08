"use client"

// Theme Code dialog: the registry install command (only for an unmodified
// tweakcn catalogue theme, the only themes tweakcn's registry serves) and the
// generated index.css / tailwind.config.ts / layout.tsx.
//
// ThemerDialogs (themer-dialogs.tsx) owns it and keeps the Dialog shell
// mounted; CodePanelDialogBody mounts inside DialogContent only while open so
// the three exports compute only when shown. Copy feedback is useCopyFeedback
// (hooks/use-copy-feedback.ts), one per copy button. Code colours use theme
// token roles (muted, chart-*) rather than a fixed palette, so the block
// follows the host theme.

import * as React from "react"
import { Check, Copy } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"
import { Button } from "@workspace/ui/components/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/tabs"
import { useShallow } from "zustand/react/shallow"
import { isTweakcnPreset } from "../../config/presets"
import { useEditorStore } from "../../stores/editor-store"
import { usePreferencesStore } from "../../stores/preferences-store"
import { useIsOnPreset } from "../../hooks/use-editor-selectors"
import {
  generateLayoutCode,
  generateTailwindConfigCode,
  generateThemeCode,
} from "../../utils/theme-generator"
import { getExtraColorKeys } from "../../config/extra-colors"
import {
  COLOR_FORMATS_BY_TAILWIND,
  isColorFormat,
  isOneOf,
  isPackageManager,
  isTailwindVersion,
  resolveColorFormatForTailwind,
} from "../../config/settings"
import { useCopyFeedback } from "../../hooks/use-copy-feedback"
import type { PackageManager, TailwindVersion } from "../../types"
import { PACKAGE_MANAGERS } from "../../types/editor"

interface CodePanelDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const CODE_TABS = ["index.css", "tailwind.config.ts", "layout.tsx"] as const
type CodeTab = (typeof CODE_TABS)[number]
const isCodeTab = isOneOf(CODE_TABS)

const CODE_TOKEN_REGEX =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|--[A-Za-z0-9-]+|@[A-Za-z-]+|\b(?:children|className|colors|const|darkMode|default|description|export|extend|from|function|import|interface|module|return|subsets|theme|title|type|variable)\b|\b\d+(?:\.\d+)?(?:%|px|rem|em)?\b)/g

function getRegistryCommand(
  packageManager: PackageManager,
  id: string
): string {
  const url = `https://tweakcn.com/r/themes/${id}.json`

  switch (packageManager) {
    case "pnpm":
      return `pnpm dlx shadcn@latest add ${url}`
    case "npm":
      return `npx shadcn@latest add ${url}`
    case "yarn":
      return `yarn dlx shadcn@latest add ${url}`
    case "bun":
      return `bunx shadcn@latest add ${url}`
  }
}

export function CodePanelDialog({ open, onOpenChange }: CodePanelDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex h-[min(90dvh,64rem)] max-h-[90dvh] w-[min(calc(100vw-2rem),92rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[92rem]"
        data-testid="themer-theme-code-dialog"
      >
        <CodePanelDialogBody />
      </DialogContent>
    </Dialog>
  )
}

/** Mounted inside DialogContent so exports compute only while open. */
function CodePanelDialogBody() {
  const themeState = useEditorStore((state) => state.themeState)
  const hasUnsavedChanges = !useIsOnPreset()
  const { colorFormat, packageManager, setColorFormat, setPackageManager } =
    usePreferencesStore(
      useShallow((state) => ({
        colorFormat: state.colorFormat,
        packageManager: state.packageManager,
        setColorFormat: state.setColorFormat,
        setPackageManager: state.setPackageManager,
      }))
    )
  const [tailwindVersion, setTailwindVersion] =
    React.useState<TailwindVersion>("4")
  const effectiveColorFormat = resolveColorFormatForTailwind(
    tailwindVersion,
    colorFormat
  )

  const [activeTab, setActiveTab] = React.useState<CodeTab>("index.css")
  const visibleActiveTab =
    tailwindVersion === "3" || activeTab !== "tailwind.config.ts"
      ? activeTab
      : "index.css"

  const activeCode = React.useMemo(() => {
    switch (visibleActiveTab) {
      case "tailwind.config.ts":
        return generateTailwindConfigCode(
          themeState,
          effectiveColorFormat,
          getExtraColorKeys()
        )
      case "layout.tsx":
        return generateLayoutCode(themeState)
      case "index.css":
        return generateThemeCode(
          themeState,
          effectiveColorFormat,
          tailwindVersion,
          getExtraColorKeys()
        )
    }
  }, [visibleActiveTab, themeState, effectiveColorFormat, tailwindVersion])
  const colorFormats = COLOR_FORMATS_BY_TAILWIND[tailwindVersion]

  // tweakcn's registry serves its own catalogue only, and the published JSON
  // is the preset as shipped: an edited theme would install something else.
  const preset = themeState.preset
  const registryCommand =
    isTweakcnPreset(preset) && !hasUnsavedChanges
      ? getRegistryCommand(packageManager, preset)
      : null

  return (
    <>
      <DialogHeader className="shrink-0 px-6 pt-6 pb-4">
        <DialogTitle className="text-2xl font-semibold tracking-normal">
          Theme Code
        </DialogTitle>
      </DialogHeader>

      <div className="flex min-h-0 flex-1 flex-col px-6 pb-6">
        <RegistryCommandPanel
          registryCommand={registryCommand}
          packageManager={packageManager}
          onPackageManagerChange={setPackageManager}
        />

        <div className="mb-4 flex flex-none items-center gap-2">
          <Select
            value={tailwindVersion}
            onValueChange={(value) => {
              if (isTailwindVersion(value)) setTailwindVersion(value)
            }}
          >
            <SelectTrigger
              className="min-w-36"
              data-testid="themer-code-tailwind-select"
            >
              <SelectValue>
                {tailwindVersion === "4" ? "Tailwind v4" : "Tailwind v3"}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="3">Tailwind v3</SelectItem>
              <SelectItem value="4">Tailwind v4</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={effectiveColorFormat}
            onValueChange={(value) => {
              if (isColorFormat(value)) setColorFormat(value)
            }}
          >
            <SelectTrigger
              className="min-w-24"
              data-testid="themer-code-format-select"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {colorFormats.map((format) => (
                <SelectItem key={format} value={format}>
                  {format}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border">
          <Tabs
            className="min-h-0 flex-1 overflow-hidden"
            onValueChange={(value) => {
              if (isCodeTab(value)) setActiveTab(value)
            }}
            value={visibleActiveTab}
          >
            <div className="flex flex-none items-center justify-between gap-3 border-b bg-muted/50 px-4 py-3">
              <TabsList variant="line" className="h-8 p-0">
                <TabsTrigger className="h-7 px-4" value="index.css">
                  <span className="text-base font-medium">index.css</span>
                </TabsTrigger>
                {tailwindVersion === "3" ? (
                  <TabsTrigger className="h-7 px-4" value="tailwind.config.ts">
                    <span className="text-base font-medium">
                      tailwind.config.ts
                    </span>
                  </TabsTrigger>
                ) : null}
                <TabsTrigger className="h-7 px-4" value="layout.tsx">
                  <span className="text-base font-medium">
                    layout.tsx (Next.js)
                  </span>
                </TabsTrigger>
              </TabsList>

              <CopyButton
                text={activeCode}
                label="Copy code"
                copiedLabel="Code copied"
                showText
                size="sm"
                variant="outline"
              />
            </div>

            <CodeTabPanel
              code={visibleActiveTab === "index.css" ? activeCode : ""}
              language="css"
              value="index.css"
            />

            {tailwindVersion === "3" ? (
              <CodeTabPanel
                code={
                  visibleActiveTab === "tailwind.config.ts" ? activeCode : ""
                }
                language="typescript"
                value="tailwind.config.ts"
              />
            ) : null}

            <CodeTabPanel
              code={visibleActiveTab === "layout.tsx" ? activeCode : ""}
              language="tsx"
              value="layout.tsx"
            />
          </Tabs>
        </div>
      </div>
    </>
  )
}

function CopyButton({
  text,
  label,
  copiedLabel,
  showText = false,
  className,
  size,
  variant,
}: {
  text: string
  label: string
  copiedLabel: string
  showText?: boolean
  className?: string
  size: React.ComponentProps<typeof Button>["size"]
  variant: React.ComponentProps<typeof Button>["variant"]
}) {
  const [copied, copy] = useCopyFeedback()
  const Icon = copied ? Check : Copy

  return (
    <Button
      aria-label={copied ? copiedLabel : label}
      className={className}
      onClick={() => copy(text)}
      size={size}
      variant={variant}
    >
      <Icon data-icon={showText ? "inline-start" : undefined} />
      {showText ? <span>{copied ? "Copied" : "Copy"}</span> : null}
    </Button>
  )
}

/**
 * The registry install box: the package-manager tabs and, for an unedited
 * tweakcn theme, the install command with its own copy button.
 */
function RegistryCommandPanel({
  registryCommand,
  packageManager,
  onPackageManagerChange,
}: {
  registryCommand: string | null
  packageManager: PackageManager
  onPackageManagerChange: (packageManager: PackageManager) => void
}) {
  return (
    <div className="mb-4 flex-none overflow-hidden rounded-lg border">
      <div className="flex items-center gap-2 border-b px-2 py-1">
        <Tabs
          aria-label="Package manager"
          value={packageManager}
          onValueChange={(value) => {
            if (isPackageManager(value)) onPackageManagerChange(value)
          }}
        >
          <TabsList variant="line">
            {PACKAGE_MANAGERS.map((item) => (
              <TabsTrigger
                data-testid={`themer-code-package-${item}`}
                key={item}
                value={item}
              >
                {item}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        {registryCommand ? (
          <CopyButton
            text={registryCommand}
            label="Copy registry command"
            copiedLabel="Registry command copied"
            className="ms-auto"
            size="icon"
            variant="ghost"
          />
        ) : null}
      </div>
      <div className="flex h-12 items-center overflow-x-auto bg-muted/50 px-4 text-sm text-muted-foreground">
        {registryCommand ? (
          <code className="font-mono whitespace-nowrap">{registryCommand}</code>
        ) : (
          <span>
            The registry command is available for tweakcn themes without edits.
            Copy the code below instead.
          </span>
        )}
      </div>
    </div>
  )
}

function CodeTabPanel({
  code,
  language,
  value,
}: {
  code: string
  language: "css" | "typescript" | "tsx"
  value: CodeTab
}) {
  return (
    <TabsContent
      className="m-0 min-h-0 overflow-hidden"
      data-testid={`themer-code-tab-${value}`}
      value={value}
    >
      <div className="h-full min-h-0 overflow-auto bg-muted/40">
        <CodeBlock code={code} language={language} />
      </div>
    </TabsContent>
  )
}

function CodeBlock({
  code,
  language,
}: {
  code: string
  language: "css" | "typescript" | "tsx"
}) {
  return (
    <pre
      className="m-0 min-h-full p-6 font-mono text-sm leading-7 whitespace-pre text-foreground"
      data-language={language}
    >
      <code>{renderHighlightedCode(code)}</code>
    </pre>
  )
}

function renderHighlightedCode(code: string) {
  const parts: React.ReactNode[] = []
  let lastIndex = 0

  for (const match of code.matchAll(CODE_TOKEN_REGEX)) {
    const token = match[0]
    const index = match.index ?? 0

    if (index > lastIndex) {
      parts.push(code.slice(lastIndex, index))
    }

    parts.push(
      <span className={getTokenClassName(token)} key={`${index}-${token}`}>
        {token}
      </span>
    )
    lastIndex = index + token.length
  }

  if (lastIndex < code.length) {
    parts.push(code.slice(lastIndex))
  }

  return parts
}

// Token roles, not raw colours: comments recede, the rest take chart hues
// (chart-4 is skipped: it is a highlight colour with little contrast on a
// light background in several themes).
function getTokenClassName(token: string) {
  if (token.startsWith("//") || token.startsWith("/*"))
    return "text-muted-foreground"
  if (token.startsWith('"') || token.startsWith("'") || token.startsWith("`")) {
    return "text-chart-2"
  }
  if (token.startsWith("--")) return "text-chart-1"
  if (token.startsWith("@")) return "text-chart-3"
  if (/^\d/.test(token)) return "text-chart-5"
  return "text-primary"
}
