"use client"

import {
  ArrowLeftIcon,
  Grid2x2Icon,
  LayersIcon,
  ListTreeIcon,
  SlidersHorizontalIcon,
} from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useState, type ReactNode } from "react"

import { toggleMountedThemer } from "@/lib/live-theme-attrs"
import { Button } from "@workspace/ui/components/button"
import { DirectionProvider } from "@workspace/ui/components/direction"
import { Separator } from "@workspace/ui/components/separator"
import { Toaster } from "@workspace/ui/components/toast"
import { Toggle } from "@workspace/ui/components/toggle"

export interface ConceptNavItem {
  readonly href: string
  readonly label: string
  readonly icon: "layout" | "grid" | "items-framing"
}

export const CONCEPT_NAV_ITEMS: readonly ConceptNavItem[] = [
  { href: "/concepts", label: "Layout", icon: "layout" },
  { href: "/concepts/grid", label: "Grid & Marks", icon: "grid" },
  {
    href: "/concepts/items-framing",
    label: "Items & Cards",
    icon: "items-framing",
  },
] as const

function ConceptIcon({ kind }: { readonly kind: ConceptNavItem["icon"] }) {
  switch (kind) {
    case "layout":
      return <LayersIcon aria-hidden="true" data-icon="inline-start" />
    case "grid":
      return <Grid2x2Icon aria-hidden="true" data-icon="inline-start" />
    case "items-framing":
      return <ListTreeIcon aria-hidden="true" data-icon="inline-start" />
    default: {
      const _exhaustive: never = kind
      return _exhaustive
    }
  }
}

export function ConceptShell({ children }: { readonly children: ReactNode }) {
  const pathname = usePathname()
  const [direction, setDirection] = useState<"ltr" | "rtl">("ltr")

  useEffect(() => {
    const html = document.documentElement
    const prevDir = html.getAttribute("dir")
    if (direction === "rtl") {
      html.setAttribute("dir", "rtl")
    } else {
      html.removeAttribute("dir")
    }
    return () => {
      if (prevDir === null) {
        html.removeAttribute("dir")
      } else {
        html.setAttribute("dir", prevDir)
      }
    }
  }, [direction])

  return (
    <DirectionProvider direction={direction}>
      <div
        dir={direction === "rtl" ? "rtl" : undefined}
        className="flex min-h-svh w-full flex-col bg-background text-foreground"
      >
        <Toaster />

        <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur-xs">
          <div className="flex h-12 w-full items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-2">
              <Button
                size="sm"
                variant="ghost"
                nativeButton={false}
                render={<Link href="/" />}
              >
                <ArrowLeftIcon aria-hidden="true" data-icon="inline-start" />
                <span className="font-heading font-semibold">themerCN</span>
              </Button>

              <Separator
                orientation="vertical"
                className="hidden h-4 sm:block"
              />

              <nav
                aria-label="Concept pages"
                className="flex items-center gap-1 overflow-x-auto"
              >
                {CONCEPT_NAV_ITEMS.map((item) => {
                  const isActive =
                    item.href === "/concepts"
                      ? pathname === "/concepts"
                      : pathname.startsWith(item.href)
                  return (
                    <Button
                      key={item.href}
                      size="sm"
                      variant={isActive ? "secondary" : "ghost"}
                      nativeButton={false}
                      aria-current={isActive ? "page" : undefined}
                      render={<Link href={item.href} />}
                    >
                      <ConceptIcon kind={item.icon} />
                      <span>{item.label}</span>
                    </Button>
                  )
                })}
              </nav>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <Toggle
                size="sm"
                variant="outline"
                aria-label="Toggle text direction"
                pressed={direction === "rtl"}
                onPressedChange={(pressed) =>
                  setDirection(pressed ? "rtl" : "ltr")
                }
              >
                {direction.toUpperCase()}
              </Toggle>

              <Button
                type="button"
                size="sm"
                onClick={() => toggleMountedThemer()}
              >
                <SlidersHorizontalIcon
                  aria-hidden="true"
                  data-icon="inline-start"
                />
                Theme Editor
              </Button>
            </div>
          </div>
        </header>

        <main id="main" className="flex w-full flex-1 flex-col">
          {children}
        </main>
      </div>
    </DirectionProvider>
  )
}
