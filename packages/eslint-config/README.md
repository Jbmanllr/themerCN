# `@workspace/eslint-config`

Shared ESLint flat configurations for the workspace:

- `./base` — base JS/TS, Turborepo env var checks, Prettier compatibility, and `importLayers()` helper.
- `./react-internal` — React Hooks and browser/service-worker globals for React libraries and apps.
- `./next-js` — Next.js Core Web Vitals and React Hooks rules for the Playground (`apps/web`).
- `./shadcn` — `@shadcn/lint` design-system rules (`no-restyle`, `no-raw-colors`, `no-arbitrary-values`, `no-inline-styles`, `no-unknown-classes`, `require-static-classes`) for workspaces consuming `@workspace/ui`.
