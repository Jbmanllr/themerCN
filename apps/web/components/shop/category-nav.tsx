import { CategoryPills } from "@/components/site/category-pills"
import { categories } from "@/lib/mock"

const items = [
  { href: "/shop", label: "Everything", exact: true },
  ...categories.map((category) => ({
    href: `/shop/${category.slug}`,
    label: category.name,
  })),
]

/** Pills linking every shop category; the current one is marked. */
export function CategoryNav() {
  return <CategoryPills label="Shop categories" items={items} />
}
