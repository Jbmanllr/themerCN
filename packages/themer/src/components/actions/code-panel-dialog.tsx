"use client"

// Theme Code dialog:
// - Compact / lossless Base62 Share Code bar with honest fidelity badge.
// - Universal custom registry install command (`shadcn@latest add ./<slug>.json`)
//   that works for EVERY Theme (Flagship, customized, Host, or tweakcn Preset)
//   with Copy and Download actions.
// - 4 Tailwind v4-only tabs: `globals.css` (Full & Minimal Diff),
//   `registry-item.json` (Local Primitives toggle + `cssTargetDir` selector),
//   `layout.tsx` (Next.js App Router), and `DTCG 2025.10` (`tokens.json` +
//   `themer.resolver.json` with Download both).
//
// Performance contract (ADR 0002):
// - CodePanelDialogBody mounts inside DialogContent only while open.
// - Active tab output is computed lazily so the default `globals.css` tab
//   runs ZERO `JSON.stringify` and ZERO `isDeepEqual` calls when mounted
//   during `store-action.count.test.tsx`.

import * as React from "react"
import { Check, Copy, Download } from "lucide-react"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Checkbox } from "@workspace/ui/components/checkbox"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"
import { Field, FieldLabel } from "@workspace/ui/components/field"
import {
  Select,
  SelectContent,
  SelectGroup,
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
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"
import { useShallow } from "zustand/react/shallow"
import { getExtraColorKeys } from "../../config/extra-colors"
import {
  isColorFormat,
  isCssExportMode,
  isOneOf,
  isPackageManager,
} from "../../config/settings"
import { useIsOnPreset } from "../../hooks/use-editor-selectors"
import { useCachedFontCatalog } from "../../hooks/use-font-search"
import { CopyButton as SharedCopyButton } from "../ui/copy-button"
import { useEditorStore } from "../../stores/editor-store"
import { usePreferencesStore } from "../../stores/preferences-store"
import type { PackageManager } from "../../types"
import { PACKAGE_MANAGERS } from "../../types/editor"
import { COLOR_FORMATS } from "../../types/theme"
import { generateDtcgExport } from "../../utils/dtcg-generator"
import {
  generateRegistryItem,
  getRegistryInstallCommand,
  shouldDefaultIncludePrimitives,
  toThemeSlug,
  type RegistryCssTargetDir,
} from "../../utils/registry-item-generator"
import { encodeShareCode, type EncodedShareCode } from "../../utils/share-code"
import { singleToggleProps } from "../../utils/single-toggle"
import {
  generateLayoutCode,
  generateThemeCss,
} from "../../utils/theme-generator"

interface CodePanelDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const CODE_TABS = [
  "globals.css",
  "registry-item.json",
  "layout.tsx",
  "dtcg",
] as const
type CodeTab = (typeof CODE_TABS)[number]
const isCodeTab = isOneOf(CODE_TABS)

const DTCG_FILES = ["tokens", "resolver"] as const
type DtcgFile = (typeof DTCG_FILES)[number]
const isDtcgFile = isOneOf(DTCG_FILES)

const CSS_TARGET_DIRS = ["app", "", "styles"] as const
const isCssTargetDir = isOneOf(CSS_TARGET_DIRS)

const CSS_TARGET_DIR_LABELS: Readonly<Record<RegistryCssTargetDir, string>> = {
  app: "app/ (Next.js)",
  "": "src/ (Vite)",
  styles: "styles/",
}

const CODE_TOKEN_REGEX =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|--[A-Za-z0-9-]+|@[A-Za-z-]+|\b(?:children|className|const|default|export|false|from|function|import|interface|null|return|subsets|true|type|variable|weight)\b|\b\d+(?:\.\d+)?(?:%|px|rem|em|ms|s)?\b)/g

function downloadTextFile(filename: string, content: string, mimeType: string) {
  if (typeof URL.createObjectURL !== "function") return
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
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
  const isCustomized = !useIsOnPreset()
  const {
    colorFormat,
    cssExportMode,
    packageManager,
    setColorFormat,
    setCssExportMode,
    setPackageManager,
  } = usePreferencesStore(
    useShallow((state) => ({
      colorFormat: state.colorFormat,
      cssExportMode: state.cssExportMode,
      packageManager: state.packageManager,
      setColorFormat: state.setColorFormat,
      setCssExportMode: state.setCssExportMode,
      setPackageManager: state.setPackageManager,
    }))
  )

  const [activeTab, setActiveTab] = React.useState<CodeTab>("globals.css")
  const [dtcgFile, setDtcgFile] = React.useState<DtcgFile>("tokens")
  const [cssTargetDir, setCssTargetDir] =
    React.useState<RegistryCssTargetDir>("app")
  const [primitivesOverride, setPrimitivesOverride] = React.useState<
    boolean | null
  >(null)
  const primitivesCheckboxId = React.useId()

  const includePrimitives =
    primitivesOverride ?? shouldDefaultIncludePrimitives(themeState)

  const shareCode = React.useMemo(
    () => encodeShareCode(themeState),
    [themeState]
  )

  const registrySlug = toThemeSlug(themeState, isCustomized)
  const registryFilename = `${registrySlug}.json`
  const registryCommand = getRegistryInstallCommand(
    packageManager,
    registryFilename
  )

  const registryExport = React.useMemo(() => {
    if (activeTab !== "registry-item.json") return null
    return generateRegistryItem(themeState, {
      colorFormat,
      extraColorKeys: getExtraColorKeys(),
      isCustomized,
      cssTargetDir,
      includePrimitives,
    })
  }, [
    activeTab,
    themeState,
    colorFormat,
    isCustomized,
    cssTargetDir,
    includePrimitives,
  ])

  const dtcgExport = React.useMemo(() => {
    if (activeTab !== "dtcg") return null
    return generateDtcgExport(themeState, {
      extraColorKeys: getExtraColorKeys(),
      isCustomized,
    })
  }, [activeTab, themeState, isCustomized])

  const cachedFontCatalog = useCachedFontCatalog(activeTab === "layout.tsx")

  const activeCode = React.useMemo(() => {
    switch (activeTab) {
      case "globals.css":
        return generateThemeCss(themeState, {
          colorFormat,
          mode: cssExportMode,
          extraColorKeys: getExtraColorKeys(),
        })
      case "registry-item.json":
        return registryExport?.json ?? ""
      case "layout.tsx":
        return generateLayoutCode(
          themeState,
          cachedFontCatalog ? { fontCatalog: cachedFontCatalog } : undefined
        )
      case "dtcg":
        return dtcgFile === "tokens"
          ? (dtcgExport?.tokensJson ?? "")
          : (dtcgExport?.resolverJson ?? "")
    }
  }, [
    activeTab,
    themeState,
    colorFormat,
    cssExportMode,
    registryExport,
    cachedFontCatalog,
    dtcgExport,
    dtcgFile,
  ])

  const handleDownloadRegistry = React.useCallback(() => {
    const generated =
      registryExport ??
      generateRegistryItem(themeState, {
        colorFormat,
        extraColorKeys: getExtraColorKeys(),
        isCustomized,
        cssTargetDir,
        includePrimitives,
      })
    downloadTextFile(generated.filename, generated.json, "application/json")
  }, [
    registryExport,
    themeState,
    colorFormat,
    isCustomized,
    cssTargetDir,
    includePrimitives,
  ])

  const handleDownloadActive = React.useCallback(() => {
    switch (activeTab) {
      case "globals.css":
        downloadTextFile("globals.css", activeCode, "text/css")
        break
      case "registry-item.json":
        downloadTextFile(registryFilename, activeCode, "application/json")
        break
      case "layout.tsx":
        downloadTextFile("layout.tsx", activeCode, "text/plain")
        break
      case "dtcg":
        downloadTextFile(
          dtcgFile === "tokens" ? "tokens.json" : "themer.resolver.json",
          activeCode,
          "application/json"
        )
        break
    }
  }, [activeTab, activeCode, registryFilename, dtcgFile])

  const handleDownloadDtcgBoth = React.useCallback(() => {
    const generated =
      dtcgExport ??
      generateDtcgExport(themeState, {
        extraColorKeys: getExtraColorKeys(),
        isCustomized,
      })
    downloadTextFile("tokens.json", generated.tokensJson, "application/json")
    downloadTextFile(
      "themer.resolver.json",
      generated.resolverJson,
      "application/json"
    )
  }, [dtcgExport, themeState, isCustomized])

  return (
    <>
      <DialogHeader className="shrink-0 px-6 pt-6 pb-4">
        <DialogTitle className="text-2xl font-semibold tracking-normal">
          Theme Code
        </DialogTitle>
      </DialogHeader>

      <div className="flex min-h-0 flex-1 flex-col px-6 pb-6">
        <ShareCodeBar shareCode={shareCode} />

        <RegistryCommandPanel
          registryCommand={registryCommand}
          registryFilename={registryFilename}
          packageManager={packageManager}
          onPackageManagerChange={setPackageManager}
          onDownloadRegistry={handleDownloadRegistry}
        />

        <div className="mb-4 flex flex-none flex-wrap items-center gap-2">
          <Select
            value={colorFormat}
            onValueChange={(value) => {
              if (isColorFormat(value)) setColorFormat(value)
            }}
          >
            <SelectTrigger
              aria-label="Color format"
              className="min-w-24"
              data-testid="themer-code-format-select"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {COLOR_FORMATS.map((format) => (
                  <SelectItem key={format} value={format}>
                    {format}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>

          {activeTab === "globals.css" ? (
            <ToggleGroup
              variant="outline"
              size="sm"
              aria-label="CSS export mode"
              data-testid="themer-code-css-mode"
              {...singleToggleProps({
                value: cssExportMode,
                guard: isCssExportMode,
                onValueChange: setCssExportMode,
              })}
            >
              <ToggleGroupItem
                value="full"
                data-testid="themer-code-css-mode-full"
              >
                Full
              </ToggleGroupItem>
              <ToggleGroupItem
                value="minimal"
                data-testid="themer-code-css-mode-minimal"
              >
                Minimal Diff
              </ToggleGroupItem>
            </ToggleGroup>
          ) : null}

          {activeTab === "registry-item.json" ? (
            <>
              <Field orientation="horizontal" className="w-auto gap-2">
                <Checkbox
                  id={primitivesCheckboxId}
                  checked={includePrimitives}
                  onCheckedChange={(checked) =>
                    setPrimitivesOverride(Boolean(checked))
                  }
                  data-testid="themer-code-include-primitives"
                />
                <FieldLabel
                  htmlFor={primitivesCheckboxId}
                  className="whitespace-nowrap"
                >
                  Include 10 Local Primitives (frameProps, Page/Section, Panel,
                  CardSurface, AppSidebar, ItemBody, Grid/Cell, GridVertices,
                  Marks, Well)
                </FieldLabel>
              </Field>

              {registryExport?.needsPropertiesFile ? (
                <Select
                  value={cssTargetDir}
                  onValueChange={(value) => {
                    if (isCssTargetDir(value)) setCssTargetDir(value)
                  }}
                >
                  <SelectTrigger
                    aria-label="CSS target directory"
                    className="min-w-36"
                    data-testid="themer-code-css-target-dir"
                  >
                    <SelectValue>
                      {CSS_TARGET_DIR_LABELS[cssTargetDir]}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {CSS_TARGET_DIRS.map((dir) => (
                        <SelectItem key={dir || "root"} value={dir}>
                          {CSS_TARGET_DIR_LABELS[dir]}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              ) : null}
            </>
          ) : null}

          {activeTab === "dtcg" ? (
            <>
              <ToggleGroup
                variant="outline"
                size="sm"
                aria-label="DTCG file"
                data-testid="themer-code-dtcg-file"
                {...singleToggleProps({
                  value: dtcgFile,
                  guard: isDtcgFile,
                  onValueChange: setDtcgFile,
                })}
              >
                <ToggleGroupItem
                  value="tokens"
                  data-testid="themer-code-dtcg-file-tokens"
                >
                  tokens.json
                </ToggleGroupItem>
                <ToggleGroupItem
                  value="resolver"
                  data-testid="themer-code-dtcg-file-resolver"
                >
                  themer.resolver.json
                </ToggleGroupItem>
              </ToggleGroup>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDownloadDtcgBoth}
                data-testid="themer-code-dtcg-download-both"
              >
                <Download data-icon="inline-start" />
                <span>Download both</span>
              </Button>
            </>
          ) : null}
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border">
          <Tabs
            className="min-h-0 flex-1 overflow-hidden"
            onValueChange={(value) => {
              if (isCodeTab(value)) setActiveTab(value)
            }}
            value={activeTab}
          >
            <div
              data-testid="themer-code-tabs-header"
              className="flex flex-none flex-col gap-2 border-b bg-muted/50 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-4 sm:py-3"
            >
              <div className="max-w-full min-w-0 overflow-x-auto">
                <TabsList variant="line">
                  <TabsTrigger className="px-3" value="globals.css">
                    <span className="text-sm font-medium">globals.css</span>
                  </TabsTrigger>
                  <TabsTrigger className="px-3" value="registry-item.json">
                    <span className="text-sm font-medium">
                      registry-item.json
                    </span>
                  </TabsTrigger>
                  <TabsTrigger className="px-3" value="layout.tsx">
                    <span className="text-sm font-medium">
                      layout.tsx (Next.js)
                    </span>
                  </TabsTrigger>
                  <TabsTrigger className="px-3" value="dtcg">
                    <span className="text-sm font-medium">DTCG 2025.10</span>
                  </TabsTrigger>
                </TabsList>
              </div>

              <div className="flex shrink-0 items-center justify-end gap-2">
                <Button
                  type="button"
                  aria-label="Download code"
                  onClick={handleDownloadActive}
                  size="sm"
                  variant="outline"
                >
                  <Download data-icon="inline-start" />
                  <span>Download</span>
                </Button>

                <CopyButton
                  text={activeCode}
                  label="Copy code"
                  copiedLabel="Code copied"
                  showText
                  size="sm"
                  variant="outline"
                />
              </div>
            </div>

            <CodeTabPanel
              code={activeTab === "globals.css" ? activeCode : ""}
              language="css"
              value="globals.css"
            />
            <CodeTabPanel
              code={activeTab === "registry-item.json" ? activeCode : ""}
              language="json"
              value="registry-item.json"
            />
            <CodeTabPanel
              code={activeTab === "layout.tsx" ? activeCode : ""}
              language="tsx"
              value="layout.tsx"
            />
            <CodeTabPanel
              code={activeTab === "dtcg" ? activeCode : ""}
              language="json"
              value="dtcg"
            />
          </Tabs>
        </div>
      </div>
    </>
  )
}

function ShareCodeBar({ shareCode }: { shareCode: EncodedShareCode }) {
  const displayCode = shareCode.full ?? shareCode.compact
  const fidelityLabel =
    shareCode.fidelity === "exact"
      ? `Exact · ${shareCode.compact.length} chars`
      : shareCode.fidelity === "extended"
        ? "Full · lossless"
        : `Axes only · ${shareCode.excludedCount} custom overrides excluded`

  return (
    <div
      className="mb-3 flex flex-none flex-wrap items-center gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-xs"
      data-testid="themer-code-share-bar"
    >
      <span className="font-medium text-muted-foreground">Share code</span>
      <code className="max-w-xs truncate rounded bg-muted px-2 py-0.5 font-mono text-foreground">
        {displayCode}
      </code>
      <Badge
        variant={shareCode.fidelity === "axes-only" ? "outline" : "secondary"}
        data-testid="themer-code-share-fidelity"
      >
        {fidelityLabel}
      </Badge>

      {shareCode.fidelity === "axes-only" ? (
        <span className="text-muted-foreground">
          Export W3C DTCG 2025.10 for a lossless authored backup, or globals.css
          / registry-item.json for rendered tokens.
        </span>
      ) : null}

      <div className="ms-auto flex items-center gap-1.5">
        {shareCode.fidelity === "extended" ? (
          <CopyButton
            text={shareCode.compact}
            label="Copy compact axis code"
            copiedLabel="Compact axis code copied"
            textLabel={`Axis only (${shareCode.compact})`}
            showText
            size="sm"
            variant="ghost"
          />
        ) : null}
        <CopyButton
          text={displayCode}
          label="Copy share code"
          copiedLabel="Share code copied"
          showText
          size="sm"
          variant="outline"
        />
      </div>
    </div>
  )
}

function CopyButton({
  text,
  label,
  copiedLabel,
  textLabel = "Copy",
  showText = false,
  className,
  size,
  variant,
}: {
  text: string
  label: string
  copiedLabel: string
  textLabel?: string
  showText?: boolean
  className?: string
  size: React.ComponentProps<typeof Button>["size"]
  variant: React.ComponentProps<typeof Button>["variant"]
}) {
  return (
    <SharedCopyButton
      textToCopy={text}
      aria-label={label}
      copiedAriaLabel={copiedLabel}
      showTooltip={false}
      className={className}
      size={size}
      variant={variant}
    >
      {({ copied }) => {
        const Icon = copied ? Check : Copy
        return (
          <>
            <Icon data-icon={showText ? "inline-start" : undefined} />
            {showText ? <span>{copied ? "Copied" : textLabel}</span> : null}
          </>
        )
      }}
    </SharedCopyButton>
  )
}

/**
 * Universal custom registry install panel: package-manager tabs,
 * `<runner> shadcn@latest add ./<slug>.json`, Download JSON, and Copy command.
 */
function RegistryCommandPanel({
  registryCommand,
  registryFilename,
  packageManager,
  onPackageManagerChange,
  onDownloadRegistry,
}: {
  registryCommand: string
  registryFilename: string
  packageManager: PackageManager
  onPackageManagerChange: (packageManager: PackageManager) => void
  onDownloadRegistry: () => void
}) {
  return (
    <div className="mb-3 flex-none overflow-hidden rounded-lg border">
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

        <div className="ms-auto flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Download ${registryFilename}`}
            onClick={onDownloadRegistry}
            data-testid="themer-code-download-registry"
          >
            <Download data-icon="inline-start" />
            <span>{registryFilename}</span>
          </Button>
          <CopyButton
            text={registryCommand}
            label="Copy registry command"
            copiedLabel="Registry command copied"
            size="icon"
            variant="ghost"
          />
        </div>
      </div>
      <div className="flex h-11 items-center overflow-x-auto bg-muted/50 px-4 text-sm text-muted-foreground">
        <code className="font-mono whitespace-nowrap">{registryCommand}</code>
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
  language: "css" | "json" | "tsx"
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

const CodeBlock = React.memo(function CodeBlock({
  code,
  language,
}: {
  code: string
  language: "css" | "json" | "tsx"
}) {
  const highlighted = React.useMemo(() => renderHighlightedCode(code), [code])
  return (
    <pre
      className="m-0 min-h-full p-6 font-mono text-sm leading-7 whitespace-pre text-foreground"
      data-language={language}
    >
      <code>{highlighted}</code>
    </pre>
  )
})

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
