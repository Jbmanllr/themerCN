"use client"

import { useSyncExternalStore, type ComponentProps } from "react"

import { Sidebar, useSidebar } from "@workspace/ui/components/sidebar"
import { cn } from "@workspace/ui/lib/utils"

export type AppShellMode = "auto" | "docked" | "floating" | "inset"
export type SidebarVariant = "sidebar" | "floating" | "inset"

export interface AppSidebarProps extends ComponentProps<typeof Sidebar> {
  /**
   * Optional controlled Macro App Shell mode. When omitted, observes
   * `html[data-ui-shell]` via one module-level ref-counted `MutationObserver`
   * with SSR snapshot `"auto"`.
   */
  shell?: AppShellMode
}

const PUSH_INSET_CLASS =
  "data-[side=left]:left-[var(--themer-inset-left,0px)] data-[side=left]:group-data-[collapsible=offcanvas]:left-[calc(var(--sidebar-width)*-1)] data-[side=right]:right-[var(--themer-inset-right,0px)] data-[side=right]:group-data-[collapsible=offcanvas]:right-[calc(var(--sidebar-width)*-1)]"

const listeners = new Set<() => void>()
let observer: MutationObserver | null = null
let cachedShell: AppShellMode = "auto"

function readHtmlShellAttribute(): AppShellMode {
  if (typeof document === "undefined") return "auto"
  const raw = document.documentElement.getAttribute("data-ui-shell")
  if (raw === "docked" || raw === "floating" || raw === "inset") {
    return raw
  }
  return "auto"
}

function handleShellMutation() {
  const next = readHtmlShellAttribute()
  if (next === cachedShell) return
  cachedShell = next
  for (const listener of listeners) {
    listener()
  }
}

/**
 * Module-level ref-counted subscription to `html[data-ui-shell]`.
 * Shares one Host-side `MutationObserver` across all mounted consumers and
 * disconnects when the last listener unsubscribes.
 */
export function subscribeAppShell(listener: () => void): () => void {
  listeners.add(listener)
  if (typeof document !== "undefined") {
    cachedShell = readHtmlShellAttribute()
    if (observer === null && typeof MutationObserver !== "undefined") {
      observer = new MutationObserver(handleShellMutation)
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-ui-shell"],
      })
    }
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0 && observer !== null) {
      observer.disconnect()
      observer = null
    }
  }
}

/** Current client snapshot of `html[data-ui-shell]` (`"auto"` when absent or SSR). */
export function getAppShellSnapshot(): AppShellMode {
  return readHtmlShellAttribute()
}

function getServerShellSnapshot(): AppShellMode {
  return "auto"
}

function noopSubscribe(): () => void {
  return () => {}
}

/**
 * Subscribes to the active Macro App Shell mode (`html[data-ui-shell]`) unless
 * a controlled `shell` value is passed.
 */
export function useAppShell(controlled?: AppShellMode): AppShellMode {
  const observed = useSyncExternalStore(
    controlled === undefined ? subscribeAppShell : noopSubscribe,
    controlled === undefined ? getAppShellSnapshot : getServerShellSnapshot,
    getServerShellSnapshot
  )
  return controlled ?? observed
}

/** Resolves a Macro App Shell mode against the Host sidebar's native `variant` prop. */
export function resolveAppSidebarVariant(
  shell: AppShellMode,
  hostVariant: SidebarVariant = "sidebar"
): SidebarVariant {
  switch (shell) {
    case "auto":
      return hostVariant
    case "docked":
      return "sidebar"
    case "floating":
      return "floating"
    case "inset":
      return "inset"
    default: {
      const _exhaustive: never = shell
      return _exhaustive
    }
  }
}

/**
 * Removes framing/depth `data-*` attributes before forwarding props into
 * vendored `<Sidebar>`'s mobile `<Sheet>` branch so Base UI's `<Sheet>` root
 * never receives unknown framing attributes.
 */
export function stripMobileFramingProps<T extends object>(props: T): T {
  const copy = { ...props }
  for (const key of Object.keys(copy)) {
    if (
      key.startsWith("data-ui-") ||
      key.startsWith("data-frame") ||
      key === "data-depth"
    ) {
      Reflect.deleteProperty(copy, key)
    }
  }
  return copy
}

/**
 * Opt-in consuming adapter around untouched vendored `<Sidebar>` that follows
 * live Macro **App Shell** switching (`auto | docked | floating | inset`)
 * across desktop, static `collapsible="none"`, `side="right"`, and mobile
 * `<Sheet>` render paths with zero runtime dependency on `themercn`.
 */
export function AppSidebar({
  shell,
  variant = "sidebar",
  collapsible = "offcanvas",
  side = "left",
  className,
  children,
  ...props
}: AppSidebarProps) {
  const activeShell = useAppShell(shell)
  const effectiveVariant = resolveAppSidebarVariant(activeShell, variant)
  const { isMobile } = useSidebar()

  if (collapsible === "none") {
    const inlineMode =
      effectiveVariant === "sidebar" ? "docked" : effectiveVariant

    if (effectiveVariant === "floating") {
      return (
        <div
          data-app-sidebar-inline={inlineMode}
          className={cn("flex flex-col p-2", className)}
        >
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl shadow-sm ring-1 ring-sidebar-border">
            <Sidebar
              collapsible="none"
              side={side}
              data-variant={effectiveVariant}
              className="h-full w-full"
              {...props}
            >
              {children}
            </Sidebar>
          </div>
        </div>
      )
    }

    if (effectiveVariant === "inset") {
      return (
        <div
          data-app-sidebar-inline={inlineMode}
          className={cn("flex flex-col bg-sidebar p-2", className)}
        >
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-sidebar-border">
            <Sidebar
              collapsible="none"
              side={side}
              data-variant={effectiveVariant}
              className="h-full w-full"
              {...props}
            >
              {children}
            </Sidebar>
          </div>
        </div>
      )
    }

    return (
      <div
        data-app-sidebar-inline={inlineMode}
        className={cn(
          "flex flex-col border-sidebar-border",
          side === "right" ? "border-s" : "border-e",
          className
        )}
      >
        <Sidebar
          collapsible="none"
          side={side}
          data-variant={effectiveVariant}
          className="h-full w-full"
          {...props}
        >
          {children}
        </Sidebar>
      </div>
    )
  }

  if (isMobile) {
    const safeMobileProps = stripMobileFramingProps(props)
    return (
      <Sidebar
        variant={effectiveVariant}
        collapsible={collapsible}
        side={side}
        className={className}
        {...safeMobileProps}
      >
        {children}
      </Sidebar>
    )
  }

  return (
    <Sidebar
      variant={effectiveVariant}
      collapsible={collapsible}
      side={side}
      className={cn(PUSH_INSET_CLASS, className)}
      {...props}
    >
      {children}
    </Sidebar>
  )
}
