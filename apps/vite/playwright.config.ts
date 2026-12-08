import { defineConfig, devices } from "@playwright/test"

// Override with VITE_E2E_PORT so parallel runs (other worktrees, other
// agents) don't share, or silently reuse, one server.
const port = Number(process.env.VITE_E2E_PORT ?? 4173)

// The smoke test runs against a production build with the Themer on
// (VITE_THEMER=1), written to dist-e2e so `dist` stays the off build.
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // A test that passes only on its retry fails a CI run: flakes are fixed or
  // quarantined (`tag: "@quarantine"`, see the README), not retried away.
  failOnFlakyTests: !!process.env.CI,
  // Tests of the Playground's own pages (`tag: "@playground"`), not of the
  // Themer, stay out of every run, the gate included, unless
  // PLAYGROUND_E2E=1 (see the README). CI never sets it.
  grepInvert: process.env.PLAYGROUND_E2E === "1" ? undefined : /@playground/,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    // Every failed attempt and every retry keeps its trace.
    trace: "retain-on-failure-and-retries",
  },
  projects: [
    {
      name: "chromium",
      // 1440px wide: below the mobileBreakpoint (default md / 768px) the Themer opens as a mobile drawer.
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
      },
    },
  ],
  webServer: {
    command: `vite build --outDir dist-e2e && vite preview --outDir dist-e2e --port ${port} --strictPort`,
    env: { VITE_THEMER: "1" },
    url: `http://localhost:${port}`,
    reuseExistingServer:
      !process.env.CI && process.env.PLAYWRIGHT_REUSE_SERVER === "1",
    timeout: 120_000,
  },
})
