// Temporarily overrides inline CSS properties on an element and restores each
// previous inline value and `!important` priority on cleanup (or removes the
// property if it was previously unset). Shared by PushLayout (<html> margins)
// and ThemerRoot (<body> scroll lock).

export function overrideInlineStyles(
  element: HTMLElement,
  properties: Readonly<Record<string, string>>
): () => void {
  const style = element.style
  const entries = Object.entries(properties)
  const previous = entries.map(([property]) => ({
    property,
    value: style.getPropertyValue(property),
    priority: style.getPropertyPriority(property),
  }))

  for (const [property, value] of entries) {
    style.setProperty(property, value)
  }

  return () => {
    for (const { property, value, priority } of previous) {
      if (value) style.setProperty(property, value, priority)
      else style.removeProperty(property)
    }
  }
}
