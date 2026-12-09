"use client"

import {
  CompassIcon,
  LayersIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
} from "lucide-react"
import { useState } from "react"

import { ComponentSlot } from "@/components/playground/component-slot"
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
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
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
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
} from "@workspace/ui/components/sidebar"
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
  "--surface-hairline",
  "--radius-outer",
  "--radius-inner",
] as const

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
  const [pageNumber, setPageNumber] = useState(2)
  const activeShell = useAppShell()
  const shellReadout =
    activeShell === "auto"
      ? `Auto (Host: ${sidebarVariant})`
      : `data-ui-shell: ${activeShell}`

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>
            Tabs, Breadcrumb, Menubar, NavigationMenu &amp; Pagination
          </CardTitle>
          <CardDescription>
            Every navigation primitive reading active radius, inset-shadow tab
            indicator, and overlay flyout tokens.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <ComponentSlot slug="tabs" filter={filter}>
            <div className="flex flex-col gap-4">
              <Tabs defaultValue="layers">
                <TabsList>
                  <TabsTrigger value="layers">3-Layer Model</TabsTrigger>
                  <TabsTrigger value="bridge">CSS Bridge</TabsTrigger>
                  <TabsTrigger value="locked" disabled>
                    Legacy v3
                  </TabsTrigger>
                </TabsList>
                <TabsContent value="layers">
                  <p className="text-sm text-muted-foreground">
                    Layer 1 tokens, Layer 2 Design Axes, and Layer 3 sparse
                    Family Overrides derive via pure CSS variables.
                  </p>
                </TabsContent>
                <TabsContent value="bridge">
                  <p className="text-sm text-muted-foreground">
                    Zero-<code>[class*=]</code>{" "}
                    <code>@layer themer-bridge</code> and Tier A variable
                    cascades let consumer utilities override stock rules
                    naturally.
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
                    Normative 4.5:1 text and 3:1 SC 1.4.11 non-text enforcement.
                  </p>
                </TabsContent>
                <TabsContent value="apca">
                  <p className="text-sm text-muted-foreground">
                    Signed Lc perceptual polarity shown beside WCAG ratios.
                  </p>
                </TabsContent>
              </Tabs>
            </div>
          </ComponentSlot>

          <ComponentSlot slug="breadcrumb" filter={filter}>
            <Breadcrumb>
              <BreadcrumbList>
                <BreadcrumbItem>
                  <BreadcrumbLink href="#sec-framing">
                    Playground
                  </BreadcrumbLink>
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
                  <BreadcrumbPage>Curated Canvas</BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
          </ComponentSlot>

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
                            <span className="font-medium">CSS Bridge</span>
                            <span className="text-muted-foreground">
                              Zero edits to packages/ui
                            </span>
                          </NavigationMenuLink>
                        </li>
                        <li>
                          <NavigationMenuLink href="#sec-ai">
                            <span className="font-medium">AI Workspace</span>
                            <span className="text-muted-foreground">
                              8 conversational primitives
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
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            App Shell Sidebar, Resizable Split &amp; ScrollArea
          </CardTitle>
          <CardDescription>
            Live controls drive the real Sidebar wrapping this page alongside an
            embedded static specimen, draggable Resizable split pane, and
            ScrollArea.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <ComponentSlot slug="sidebar" filter={filter}>
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-muted-foreground">
                    Live Shell Variant
                  </span>
                  <ToggleGroup
                    variant="outline"
                    spacing={0}
                    value={[sidebarVariant]}
                    onValueChange={(next) => {
                      const picked = next[0]
                      if (isShellSidebarVariant(picked)) {
                        onSidebarVariantChange(picked)
                      }
                    }}
                    aria-label="Live shell sidebar variant"
                  >
                    <ToggleGroupItem value="sidebar">Sidebar</ToggleGroupItem>
                    <ToggleGroupItem value="floating">Floating</ToggleGroupItem>
                    <ToggleGroupItem value="inset">Inset</ToggleGroupItem>
                  </ToggleGroup>
                </div>

                <div className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-muted-foreground">
                    Collapse Behavior (⌘B)
                  </span>
                  <ToggleGroup
                    variant="outline"
                    spacing={0}
                    value={[sidebarCollapsible]}
                    onValueChange={(next) => {
                      const picked = next[0]
                      if (isShellSidebarCollapsible(picked)) {
                        onSidebarCollapsibleChange(picked)
                      }
                    }}
                    aria-label="Live shell sidebar collapse mode"
                  >
                    <ToggleGroupItem value="icon">Icon rail</ToggleGroupItem>
                    <ToggleGroupItem value="offcanvas">
                      Offcanvas
                    </ToggleGroupItem>
                  </ToggleGroup>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-muted-foreground">
                    Active App Shell
                  </span>
                  <Badge
                    variant="outline"
                    data-testid="section-nav-shell-badge"
                  >
                    {shellReadout}
                  </Badge>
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
                          Shell Specimen ({shellReadout})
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

          <div className="grid gap-4 sm:grid-cols-2">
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
        </CardContent>
      </Card>
    </div>
  )
}
