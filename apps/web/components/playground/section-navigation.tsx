"use client"

import {
  CompassIcon,
  LayersIcon,
  PanelLeftIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
} from "lucide-react"
import { useId, useState } from "react"

import { useCanvasLayout } from "@/components/playground/canvas-layout-context"
import { ComponentSlot } from "@/components/playground/component-slot"
import { ShowcaseColumn } from "@/components/playground/playground-section"
import { AppSidebar, useAppShell } from "@/components/primitives/app-sidebar"
import {
  isShellSidebarCollapsible,
  isShellSidebarVariant,
  type PlaygroundFilterResult,
  type ShellSidebarCollapsible,
  type ShellSidebarVariant,
} from "@/lib/design-system"
import { Badge } from "@workspace/ui/components/badge"
import {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@workspace/ui/components/breadcrumb"
import { Button } from "@workspace/ui/components/button"
import { Label } from "@workspace/ui/components/label"
import {
  Menubar,
  MenubarCheckboxItem,
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarSeparator,
  MenubarShortcut,
  MenubarTrigger,
} from "@workspace/ui/components/menubar"
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
  navigationMenuTriggerStyle,
} from "@workspace/ui/components/navigation-menu"
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@workspace/ui/components/pagination"
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@workspace/ui/components/resizable"
import { ScrollArea } from "@workspace/ui/components/scroll-area"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import { Separator } from "@workspace/ui/components/separator"
import {
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  useSidebar,
} from "@workspace/ui/components/sidebar"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/tabs"
import { cn } from "@workspace/ui/lib/utils"

const SCROLL_TOKENS = [
  "--background",
  "--foreground",
  "--card",
  "--popover",
  "--primary",
  "--secondary",
  "--muted",
  "--accent",
  "--destructive",
  "--border",
  "--surface-tray",
  "--surface-well",
  "--surface-floating",
  "--border-subtle",
  "--radius-outer",
  "--radius-inner",
] as const

const SHELL_VARIANT_OPTIONS: readonly {
  readonly value: ShellSidebarVariant
  readonly label: string
}[] = [
  { value: "sidebar", label: "Sidebar" },
  { value: "floating", label: "Floating" },
  { value: "inset", label: "Inset" },
]

const SHELL_COLLAPSIBLE_OPTIONS: readonly {
  readonly value: ShellSidebarCollapsible
  readonly label: string
}[] = [
  { value: "icon", label: "Icon rail" },
  { value: "offcanvas", label: "Offcanvas" },
]

const EMBEDDED_SIDEBAR_ITEMS: readonly {
  label: string
  Icon: typeof LayersIcon
  active?: boolean
  badge?: string
}[] = [
  { label: "Framing", Icon: LayersIcon, active: true, badge: "8" },
  { label: "AI Workspace", Icon: SparklesIcon, badge: "8" },
  { label: "Design Axes", Icon: SlidersHorizontalIcon, badge: "10" },
  { label: "Navigation", Icon: CompassIcon },
]

export function SectionNavigation({
  filter,
  sidebarVariant,
  onSidebarVariantChange,
  sidebarCollapsible,
  onSidebarCollapsibleChange,
}: {
  filter: PlaygroundFilterResult
  sidebarVariant: ShellSidebarVariant
  onSidebarVariantChange: (next: ShellSidebarVariant) => void
  sidebarCollapsible: ShellSidebarCollapsible
  onSidebarCollapsibleChange: (next: ShellSidebarCollapsible) => void
}) {
  const { gridGapClass, resolveCols } = useCanvasLayout()
  const { toggleSidebar } = useSidebar()
  const [pageNumber, setPageNumber] = useState(2)
  const idPrefix = useId()
  const variantSelectId = `${idPrefix}-shell-variant`
  const collapsibleSelectId = `${idPrefix}-shell-collapsible`
  const activeShell = useAppShell()
  const shellReadout =
    activeShell === "auto"
      ? `Auto (Host: ${sidebarVariant})`
      : `data-ui-shell: ${activeShell}`

  return (
    <div
      className={cn(
        "grid",
        gridGapClass,
        resolveCols("grid-cols-[minmax(0,1fr)] lg:grid-cols-2")
      )}
    >
      <ShowcaseColumn
        title="Navigation Controls"
        description="Tabs, breadcrumbs, command menubar, flyout navigation menu, and interactive pagination."
      >
        <ComponentSlot slug="tabs" filter={filter}>
          <div className="flex flex-col gap-4">
            <Tabs defaultValue="layers">
              <TabsList>
                <TabsTrigger value="layers">Three-Layer Model</TabsTrigger>
                <TabsTrigger value="bridge">CSS Bridge</TabsTrigger>
                <TabsTrigger value="locked" disabled>
                  Legacy v3
                </TabsTrigger>
              </TabsList>
              <TabsContent value="layers">
                <p className="text-sm text-muted-foreground">
                  Base tokens, orthogonal Design Axes, and scoped overrides
                  derive automatically through CSS variables.
                </p>
              </TabsContent>
              <TabsContent value="bridge">
                <p className="text-sm text-muted-foreground">
                  Layered bridge rules style untouched stock components while
                  letting your own Tailwind utilities win naturally.
                </p>
              </TabsContent>
            </Tabs>

            <Tabs defaultValue="aa">
              <TabsList variant="line">
                <TabsTrigger value="aa">WCAG 2.2 AA</TabsTrigger>
                <TabsTrigger value="apca">APCA Advisory</TabsTrigger>
              </TabsList>
              <TabsContent value="aa">
                <p className="text-sm text-muted-foreground">
                  Checks text contrast at 4.5:1 and non-text UI boundaries at
                  3:1 across light and dark modes.
                </p>
              </TabsContent>
              <TabsContent value="apca">
                <p className="text-sm text-muted-foreground">
                  Displays perceptual lightness contrast alongside standard WCAG
                  ratios.
                </p>
              </TabsContent>
            </Tabs>
          </div>
        </ComponentSlot>

        <Separator />

        <ComponentSlot slug="breadcrumb" filter={filter}>
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbLink href="#sec-framing">Playground</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbEllipsis />
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbLink href="#sec-nav">Navigation</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>Components</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        </ComponentSlot>

        <Separator />

        <div className="flex flex-wrap items-center gap-4">
          <ComponentSlot slug="menubar" filter={filter}>
            <Menubar>
              <MenubarMenu>
                <MenubarTrigger>Theme</MenubarTrigger>
                <MenubarContent>
                  <MenubarItem>
                    Open Themer <MenubarShortcut>⌃⇧E</MenubarShortcut>
                  </MenubarItem>
                  <MenubarItem>
                    Command Palette <MenubarShortcut>⌘K</MenubarShortcut>
                  </MenubarItem>
                  <MenubarSeparator />
                  <MenubarItem disabled>Export Tailwind v3</MenubarItem>
                </MenubarContent>
              </MenubarMenu>
              <MenubarMenu>
                <MenubarTrigger>View</MenubarTrigger>
                <MenubarContent>
                  <MenubarCheckboxItem defaultChecked>
                    Show tabular numerals
                  </MenubarCheckboxItem>
                  <MenubarCheckboxItem>
                    Show registration marks
                  </MenubarCheckboxItem>
                </MenubarContent>
              </MenubarMenu>
            </Menubar>
          </ComponentSlot>

          <ComponentSlot slug="navigation-menu" filter={filter}>
            <NavigationMenu>
              <NavigationMenuList>
                <NavigationMenuItem>
                  <NavigationMenuTrigger>Architecture</NavigationMenuTrigger>
                  <NavigationMenuContent>
                    <ul className="grid w-64 gap-1 p-1">
                      <li>
                        <NavigationMenuLink href="#sec-framing">
                          <span className="font-medium">Container Framing</span>
                          <span className="text-muted-foreground">
                            Interactive composer and recipes
                          </span>
                        </NavigationMenuLink>
                      </li>
                      <li>
                        <NavigationMenuLink href="#sec-ai">
                          <span className="font-medium">AI Workspace</span>
                          <span className="text-muted-foreground">
                            Eight conversational primitives
                          </span>
                        </NavigationMenuLink>
                      </li>
                    </ul>
                  </NavigationMenuContent>
                </NavigationMenuItem>
                <NavigationMenuItem>
                  <NavigationMenuLink
                    href="#sec-overlays"
                    className={navigationMenuTriggerStyle()}
                  >
                    Portals
                  </NavigationMenuLink>
                </NavigationMenuItem>
              </NavigationMenuList>
            </NavigationMenu>
          </ComponentSlot>
        </div>

        <Separator />

        <ComponentSlot slug="pagination" filter={filter}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Pagination className="mx-0 w-auto justify-start">
              <PaginationContent>
                <PaginationItem>
                  <PaginationPrevious
                    href="#sec-nav"
                    onClick={(event) => {
                      event.preventDefault()
                      setPageNumber((prev) => Math.max(1, prev - 1))
                    }}
                  />
                </PaginationItem>
                {[1, 2, 3].map((num) => (
                  <PaginationItem key={num}>
                    <PaginationLink
                      href="#sec-nav"
                      isActive={pageNumber === num}
                      onClick={(event) => {
                        event.preventDefault()
                        setPageNumber(num)
                      }}
                    >
                      {num}
                    </PaginationLink>
                  </PaginationItem>
                ))}
                <PaginationItem>
                  <PaginationEllipsis />
                </PaginationItem>
                <PaginationItem>
                  <PaginationNext
                    href="#sec-nav"
                    onClick={(event) => {
                      event.preventDefault()
                      setPageNumber((prev) => Math.min(3, prev + 1))
                    }}
                  />
                </PaginationItem>
              </PaginationContent>
            </Pagination>
            <Badge variant="outline">
              <span className="tabular-nums">Page {pageNumber} / 3</span>
            </Badge>
          </div>
        </ComponentSlot>
      </ShowcaseColumn>

      <ShowcaseColumn
        title="App Shell, Resizable Split & Scroll Area"
        description="Control the live Macro App Shell wrapping this page and preview how docked, floating, and inset chrome behave in sync."
        divided
      >
        <ComponentSlot slug="sidebar" filter={filter}>
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-3 border-y border-border/70 py-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium">
                    Macro App Shell Switcher
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Drives both the page sidebar and the embedded preview below.
                    Setting App Shell in the Themer overrides Auto.
                  </span>
                </div>
                <Badge variant="outline" data-testid="section-nav-shell-badge">
                  {shellReadout}
                </Badge>
              </div>

              <div className="flex flex-wrap items-end gap-3">
                <div className="flex min-w-0 flex-col gap-1.5">
                  <Label htmlFor={variantSelectId}>Host shell variant</Label>
                  <Select
                    items={SHELL_VARIANT_OPTIONS}
                    value={sidebarVariant}
                    onValueChange={(next) => {
                      if (isShellSidebarVariant(next)) {
                        onSidebarVariantChange(next)
                      }
                    }}
                  >
                    <SelectTrigger
                      id={variantSelectId}
                      size="sm"
                      aria-label="Host shell variant"
                      className="w-32"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent alignItemWithTrigger={false}>
                      <SelectGroup>
                        {SHELL_VARIANT_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex min-w-0 flex-col gap-1.5">
                  <Label htmlFor={collapsibleSelectId}>
                    Collapse mode (⌘B)
                  </Label>
                  <Select
                    items={SHELL_COLLAPSIBLE_OPTIONS}
                    value={sidebarCollapsible}
                    onValueChange={(next) => {
                      if (isShellSidebarCollapsible(next)) {
                        onSidebarCollapsibleChange(next)
                      }
                    }}
                  >
                    <SelectTrigger
                      id={collapsibleSelectId}
                      size="sm"
                      aria-label="Collapse mode (⌘B)"
                      className="w-32"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent alignItemWithTrigger={false}>
                      <SelectGroup>
                        {SHELL_COLLAPSIBLE_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-muted-foreground">
                    Page sidebar
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    type="button"
                    data-testid="section-nav-toggle-app-shell"
                    onClick={toggleSidebar}
                  >
                    <PanelLeftIcon data-icon="inline-start" />
                    Toggle Page App Shell (⌘B)
                  </Button>
                </div>
              </div>
            </div>

            <SidebarProvider className="min-h-0" keyboardShortcut={false}>
              <div className="w-full overflow-hidden rounded-2xl border border-border">
                <AppSidebar
                  collapsible="none"
                  variant={sidebarVariant}
                  data-testid="section-nav-app-sidebar"
                  className="h-44 w-full"
                >
                  <SidebarContent>
                    <SidebarGroup>
                      <SidebarGroupLabel>
                        App Shell Preview ({shellReadout})
                      </SidebarGroupLabel>
                      <SidebarGroupContent>
                        <SidebarMenu>
                          {EMBEDDED_SIDEBAR_ITEMS.map(
                            ({ label, Icon, active, badge }) => (
                              <SidebarMenuItem key={label}>
                                <SidebarMenuButton isActive={active}>
                                  <Icon />
                                  <span>{label}</span>
                                </SidebarMenuButton>
                                {badge && (
                                  <SidebarMenuBadge>{badge}</SidebarMenuBadge>
                                )}
                              </SidebarMenuItem>
                            )
                          )}
                        </SidebarMenu>
                      </SidebarGroupContent>
                    </SidebarGroup>
                  </SidebarContent>
                </AppSidebar>
              </div>
            </SidebarProvider>
          </div>
        </ComponentSlot>

        <Separator />

        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
          <ComponentSlot slug="resizable" filter={filter}>
            <div className="overflow-hidden rounded-2xl border border-border">
              <ResizablePanelGroup
                orientation="horizontal"
                className="min-h-36"
              >
                <ResizablePanel defaultSize="45%">
                  <div className="flex h-full flex-col items-center justify-center p-3 text-center">
                    <span className="text-xs font-medium">Tokens</span>
                    <span className="text-xs text-muted-foreground">
                      Drag handle
                    </span>
                  </div>
                </ResizablePanel>
                <ResizableHandle withHandle />
                <ResizablePanel defaultSize="55%">
                  <div className="flex h-full flex-col items-center justify-center p-3 text-center">
                    <span className="text-xs font-medium">Preview</span>
                    <span className="text-xs text-muted-foreground">
                      Live canvas
                    </span>
                  </div>
                </ResizablePanel>
              </ResizablePanelGroup>
            </div>
          </ComponentSlot>

          <ComponentSlot slug="scroll-area" filter={filter}>
            <div className="overflow-hidden rounded-2xl border border-border">
              <ScrollArea
                className="h-36"
                tabIndex={0}
                aria-label="Derived CSS tokens"
              >
                <ul className="flex flex-col gap-1.5 p-3 font-mono text-xs">
                  {SCROLL_TOKENS.map((token) => (
                    <li key={token} className="text-muted-foreground">
                      {token}
                    </li>
                  ))}
                </ul>
              </ScrollArea>
            </div>
          </ComponentSlot>
        </div>
      </ShowcaseColumn>
    </div>
  )
}
