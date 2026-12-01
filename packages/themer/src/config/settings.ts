// Settings dialog categories and configurable preferences metadata.
// Kept outside config/constants.ts so isolated entries (head-script, next)
// never bundle settings metadata, UI icons, or lookup tables.

export const SETTINGS_TABS = [
  { id: "layout", label: "Layout & Display" },
  { id: "trigger", label: "Floating Button" },
  { id: "editor", label: "Editor & Export" },
  { id: "shortcuts", label: "Shortcuts & Reset" },
] as const

export type SettingsTabId = (typeof SETTINGS_TABS)[number]["id"]

export function isSettingsTabId(value: unknown): value is SettingsTabId {
  return (
    typeof value === "string" && SETTINGS_TABS.some((tab) => tab.id === value)
  )
}
