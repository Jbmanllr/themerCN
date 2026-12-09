"use client"

import {
  BellIcon,
  CommandIcon,
  CopyIcon,
  LayersIcon,
  LogOutIcon,
  SettingsIcon,
  SparklesIcon,
  Trash2Icon,
  UserIcon,
} from "lucide-react"
import { useEffect, useState } from "react"

import { ComponentSlot } from "@/components/playground/component-slot"
import type {
  PlaygroundFilterResult,
  PlaygroundSectionId,
} from "@/lib/design-system"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@workspace/ui/components/alert-dialog"
import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@workspace/ui/components/command"
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuTrigger,
} from "@workspace/ui/components/context-menu"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@workspace/ui/components/dialog"
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@workspace/ui/components/drawer"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu"
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@workspace/ui/components/hover-card"
import { Input } from "@workspace/ui/components/input"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@workspace/ui/components/popover"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@workspace/ui/components/sheet"
import { toast } from "@workspace/ui/components/toast"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip"

export function SectionOverlays({
  filter,
  onNavigate,
}: {
  filter: PlaygroundFilterResult
  onNavigate?: (targetId: PlaygroundSectionId | "live-theme-island") => void
}) {
  const [commandOpen, setCommandOpen] = useState(false)
  const [alertOpen, setAlertOpen] = useState(false)

  const handleCommandNavigate = (
    targetId: PlaygroundSectionId | "live-theme-island"
  ) => {
    setCommandOpen(false)
    onNavigate?.(targetId)
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA")
      ) {
        return
      }
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault()
        setCommandOpen((open) => !open)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  return (
    <TooltipProvider>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Modal &amp; Anchored Floating Portals</CardTitle>
            <CardDescription>
              All floating surfaces verify Z = +2 --surface-floating,
              --shadow-floating, and Law 2 sunken-portal blocking.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center gap-2">
              <ComponentSlot slug="dialog" filter={filter}>
                <Dialog>
                  <DialogTrigger render={<Button variant="outline" />}>
                    Open Dialog
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Export Theme Snapshot</DialogTitle>
                      <DialogDescription>
                        Confirm the registry slug for this Clean baseline
                        export.
                      </DialogDescription>
                    </DialogHeader>
                    <Input
                      aria-label="Registry item slug"
                      defaultValue="themer-clean"
                    />
                    <DialogFooter>
                      <DialogClose render={<Button variant="outline" />}>
                        Cancel
                      </DialogClose>
                      <DialogClose render={<Button />}>Confirm</DialogClose>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </ComponentSlot>

              <ComponentSlot slug="alert-dialog" filter={filter}>
                <AlertDialog open={alertOpen} onOpenChange={setAlertOpen}>
                  <AlertDialogTrigger render={<Button variant="destructive" />}>
                    Open AlertDialog
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>
                        Reset all Family Overrides?
                      </AlertDialogTitle>
                      <AlertDialogDescription>
                        Every Component Family will inherit global Theme tokens
                        immediately.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Keep overrides</AlertDialogCancel>
                      <AlertDialogAction onClick={() => setAlertOpen(false)}>
                        Reset overrides
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </ComponentSlot>

              <ComponentSlot slug="sheet" filter={filter}>
                <Sheet>
                  <SheetTrigger render={<Button variant="outline" />}>
                    Open Sheet
                  </SheetTrigger>
                  <SheetContent side="right">
                    <SheetHeader>
                      <SheetTitle>Token Inspector Sheet</SheetTitle>
                      <SheetDescription>
                        Edge-anchored sheet verifying floating backdrop and
                        border tokens.
                      </SheetDescription>
                    </SheetHeader>
                    <SheetFooter>
                      <SheetClose render={<Button />}>Close sheet</SheetClose>
                    </SheetFooter>
                  </SheetContent>
                </Sheet>
              </ComponentSlot>

              <ComponentSlot slug="drawer" filter={filter}>
                <Drawer>
                  <DrawerTrigger render={<Button variant="outline" />}>
                    Open Drawer
                  </DrawerTrigger>
                  <DrawerContent>
                    <DrawerHeader>
                      <DrawerTitle>Swipeable Surface Drawer</DrawerTitle>
                      <DrawerDescription>
                        Targets data-slot=&quot;drawer-popup&quot; in the CSS
                        Bridge.
                      </DrawerDescription>
                    </DrawerHeader>
                    <DrawerFooter>
                      <DrawerClose render={<Button />}>
                        Dismiss drawer
                      </DrawerClose>
                    </DrawerFooter>
                  </DrawerContent>
                </Drawer>
              </ComponentSlot>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <ComponentSlot slug="popover" filter={filter}>
                <Popover>
                  <PopoverTrigger render={<Button variant="outline" />}>
                    Open Popover
                  </PopoverTrigger>
                  <PopoverContent data-depth="sunken">
                    <PopoverHeader>
                      <PopoverTitle>Origin-Aware Popover</PopoverTitle>
                      <PopoverDescription>
                        Live Law 2 probe: carries data-depth=&quot;sunken&quot;,
                        yet --surface-floating and --shadow-floating win over
                        sunken well styling.
                      </PopoverDescription>
                    </PopoverHeader>
                  </PopoverContent>
                </Popover>
              </ComponentSlot>

              <ComponentSlot slug="hover-card" filter={filter}>
                <HoverCard>
                  <HoverCardTrigger
                    render={<Button variant="link">HoverCard · Clean</Button>}
                  />
                  <HoverCardContent>
                    <p className="text-sm font-medium">Clean Flagship Preset</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      0.5px hairline finish, unified framing, compact geometric
                      typography (W = 1.5).
                    </p>
                  </HoverCardContent>
                </HoverCard>
              </ComponentSlot>

              <ComponentSlot slug="tooltip" filter={filter}>
                <div className="flex items-center gap-2">
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Button
                          variant="outline"
                          size="icon"
                          aria-label="Inspect account"
                        />
                      }
                    >
                      <UserIcon />
                    </TooltipTrigger>
                    <TooltipContent>Account profile</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger render={<Button variant="outline" />}>
                      Tooltip target
                    </TooltipTrigger>
                    <TooltipContent side="bottom">
                      Skip-delay sibling tooltip
                    </TooltipContent>
                  </Tooltip>
                </div>
              </ComponentSlot>

              <ComponentSlot slug="dropdown-menu" filter={filter}>
                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button variant="outline" />}>
                    Open DropdownMenu
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-56">
                    <DropdownMenuGroup>
                      <DropdownMenuLabel>Theme Actions</DropdownMenuLabel>
                      <DropdownMenuItem>
                        <CopyIcon />
                        Copy Share Code
                        <DropdownMenuShortcut>⌘C</DropdownMenuShortcut>
                      </DropdownMenuItem>
                      <DropdownMenuItem>
                        <SettingsIcon />
                        Themer Settings
                      </DropdownMenuItem>
                      <DropdownMenuCheckboxItem defaultChecked>
                        Guardrails live badge
                      </DropdownMenuCheckboxItem>
                    </DropdownMenuGroup>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive">
                      <LogOutIcon />
                      Reset all data
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </ComponentSlot>

              <ComponentSlot slug="toast" filter={filter}>
                <Button
                  variant="outline"
                  onClick={() =>
                    toast.add({
                      title: "Clean tokens verified",
                      description:
                        "Toast viewport renders at z-index 100 above overlay backdrops.",
                      type: "success",
                    })
                  }
                >
                  <BellIcon data-icon="inline-start" />
                  Trigger Toast
                </Button>
              </ComponentSlot>
            </div>

            <ComponentSlot slug="context-menu" filter={filter}>
              <ContextMenu>
                <ContextMenuTrigger>
                  <div className="flex h-24 items-center justify-center rounded-2xl border border-dashed border-border text-sm text-muted-foreground">
                    Right-click this canvas for ContextMenu
                  </div>
                </ContextMenuTrigger>
                <ContextMenuContent className="w-52">
                  <ContextMenuItem>
                    <LayersIcon />
                    Inspect Framing
                  </ContextMenuItem>
                  <ContextMenuItem>
                    <SparklesIcon />
                    Harmonize Physics
                    <ContextMenuShortcut>⌘H</ContextMenuShortcut>
                  </ContextMenuItem>
                  <ContextMenuSeparator />
                  <ContextMenuItem variant="destructive">
                    <Trash2Icon />
                    Clear Overrides
                  </ContextMenuItem>
                </ContextMenuContent>
              </ContextMenu>
            </ComponentSlot>
          </CardContent>
        </Card>

        <ComponentSlot slug="command" filter={filter}>
          <Card>
            <CardHeader>
              <CardTitle>Command Palette (Inline &amp; ⌘K Dialog)</CardTitle>
              <CardDescription>
                Searchable Command surface reading --radius-4xl via Tier A
                @theme inline without !important.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div>
                <Button variant="outline" onClick={() => setCommandOpen(true)}>
                  <CommandIcon data-icon="inline-start" />
                  Open Command Palette (⌘K)
                </Button>
              </div>

              <div className="overflow-hidden rounded-2xl border border-border">
                {/* Non-matching defaultValue keeps cmdk from calling scrollIntoView on page load. */}
                <Command defaultValue="-">
                  <CommandInput placeholder="Filter Playground actions…" />
                  <CommandList>
                    <CommandEmpty>No command matches.</CommandEmpty>
                    <CommandGroup heading="Flagship Presets">
                      <CommandItem>
                        <SparklesIcon />
                        Clean (Hairline default)
                      </CommandItem>
                      <CommandItem>
                        <LayersIcon />
                        Classic (Nested tray)
                      </CommandItem>
                    </CommandGroup>
                    <CommandSeparator />
                    <CommandGroup heading="Quick Jumps">
                      <CommandItem
                        onSelect={() => handleCommandNavigate("sec-ai")}
                      >
                        <CommandIcon />
                        AI &amp; Agent Workspace
                        <CommandShortcut>#sec-ai</CommandShortcut>
                      </CommandItem>
                      <CommandItem disabled>
                        <SettingsIcon />
                        Tailwind v3 Export (retired)
                      </CommandItem>
                    </CommandGroup>
                  </CommandList>
                </Command>
              </div>

              <CommandDialog open={commandOpen} onOpenChange={setCommandOpen}>
                <Command>
                  <CommandInput placeholder="Jump to section or action…" />
                  <CommandList>
                    <CommandEmpty>No results found.</CommandEmpty>
                    <CommandGroup heading="Playground Sections">
                      <CommandItem
                        onSelect={() => handleCommandNavigate("sec-framing")}
                      >
                        01 · Framing &amp; Surface Primitives
                      </CommandItem>
                      <CommandItem
                        onSelect={() => handleCommandNavigate("sec-ai")}
                      >
                        02 · AI &amp; Agent Workspace
                      </CommandItem>
                      <CommandItem
                        onSelect={() => handleCommandNavigate("sec-overlays")}
                      >
                        07 · Overlays &amp; Portals
                      </CommandItem>
                    </CommandGroup>
                  </CommandList>
                </Command>
              </CommandDialog>
            </CardContent>
          </Card>
        </ComponentSlot>
      </div>
    </TooltipProvider>
  )
}
