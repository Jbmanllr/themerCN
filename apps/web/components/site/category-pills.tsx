import { NavLink } from "@/components/site/nav-link"

const pillClass =
  "inline-flex h-9 items-center rounded-full border px-4 text-sm text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 data-active:border-primary data-active:bg-primary data-active:text-primary-foreground"

type CategoryPill = {
  href: string
  label: string
  exact?: boolean
}

/** Category filter pills shared by the journal and shop indexes. */
export function CategoryPills({
  label,
  items,
}: {
  label: string
  items: readonly CategoryPill[]
}) {
  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap gap-2">
        {items.map((item) => (
          <li key={item.href}>
            <NavLink href={item.href} exact={item.exact} className={pillClass}>
              {item.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
