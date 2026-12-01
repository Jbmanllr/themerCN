import { CategoryPills } from "@/components/site/category-pills"
import { categories } from "@/lib/mock"

const items = [
  { href: "/shop", label: "Everything", exact: true },
  ...categories.map((category) => ({
    href: `/shop/${category.slug}`,
    label: category.name,
  })),
]

export function CategoryNav() {
  return <CategoryPills label="Shop categories" items={items} />
}
