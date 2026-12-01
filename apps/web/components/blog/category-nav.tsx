import { CategoryPills } from "@/components/site/category-pills"
import { postCategories } from "@/lib/mock"

const items = [
  { href: "/blog", label: "All posts", exact: true },
  ...postCategories.map((category) => ({
    href: `/blog/category/${category.slug}`,
    label: category.name,
  })),
]

/** The journal's category switcher: all posts, then one link per category. */
export function CategoryNav() {
  return <CategoryPills label="Journal categories" items={items} />
}
