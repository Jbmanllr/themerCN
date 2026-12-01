"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import type { ComponentProps } from "react"

import { isActivePath } from "@/lib/site"

export function NavLink({
  href,
  exact = false,
  className,
  ...props
}: ComponentProps<typeof Link> & { href: string; exact?: boolean }) {
  const pathname = usePathname()
  const active = exact ? pathname === href : isActivePath(pathname, href)

  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      data-active={active || undefined}
      className={className}
      {...props}
    />
  )
}
