# themerCN

The home of [`themercn`](packages/themer), a live editor for a shadcn Theme's
design tokens, and of the Playground that exercises it. **To use the Themer in
your app, read the [package README](packages/themer/README.md).** The words
used here (Themer, Theme, Preset, Host app, Playground, …) are defined in
[GLOSSARY.md](GLOSSARY.md).

## Workspace

A pnpm + Turborepo monorepo.

| Path                                                                                                           | Package               | What it is                                                                                                                                                                                                                                                                |
| -------------------------------------------------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`packages/themer`](packages/themer)                                                                           | `themercn`            | The published package. Internals: [ARCHITECTURE.md](packages/themer/ARCHITECTURE.md).                                                                                                                                                                                     |
| [`packages/ui`](packages/ui)                                                                                   | `@workspace/ui`       | The shadcn components (Base UI, style Luma) shared by the apps and bundled into `themercn`.                                                                                                                                                                               |
| [`apps/web`](apps/web)                                                                                         | `web`                 | The Playground: an all-in-one Curated Canvas Next app exercising all 62 vendored components across 9 sections, all 8 Container Framings, 3 Local Primitives, and the built-in `Clean` Flagship Preset, with the Themer on everywhere. Runs the README's Next quick start. |
| [`apps/vite`](apps/vite)                                                                                       | `vite-app`            | A React-only smoke app. Runs the README's Vite quick start and checks that nothing of the Themer ships when it is off.                                                                                                                                                    |
| [`packages/eslint-config`](packages/eslint-config), [`packages/typescript-config`](packages/typescript-config) | `@workspace/*-config` | Shared lint and TypeScript settings.                                                                                                                                                                                                                                      |

Only `themercn` is published; everything else is private.

## Develop

Requires Node 22.13 or later (pnpm 12) and the pnpm version pinned in
`package.json` (`corepack enable` picks it up).

```sh
pnpm install
pnpm dev                          # every app: web on :3000, vite on :5173 (Themer on)
pnpm turbo dev --filter=web       # the Playground only
```

Both build `themercn` first, then rebuild it on every save (`tsdown --watch`
plus a CSS-build watcher), so Themer edits reach the apps without a restart.

The Playground's font picker uses Google's public catalog; set
`GOOGLE_FONTS_API_KEY` (server-only) to use the Fonts Developer API instead.

| Command              | Runs                                                                                                                                                           |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm format`        | Prettier writes the whole repo (one root config and ignore file).                                                                                              |
| `pnpm format:check`  | Prettier checks the whole repo, as CI does first.                                                                                                              |
| `pnpm lint`          | ESLint (including `@shadcn/lint` design-system rules for `@workspace/ui` consumers) in every workspace, and on the root's own tests and configs (`lint:repo`). |
| `pnpm typecheck`     | `tsc` (and `next typegen` for the Playground).                                                                                                                 |
| `pnpm test`          | Vitest: the package's unit and DOM tests (TSDoc and README-recipe checks included), the apps' tests, and the root's repo-wide config checks.                   |
| `pnpm coverage`      | Runs `test:coverage` across every workspace and checks the pooled line coverage against the Quality register in [`TESTING.md`](TESTING.md).                    |
| `pnpm floor-guard`   | Checks a diff against a base ref (`--base <ref>`) for removed tests, weakened assertions or unregistered Quality-register changes.                             |
| `pnpm build`         | The package (`tsdown`, after its CSS build), the Playground and the Vite app.                                                                                  |
| `pnpm check:package` | After the build: publint, attw, the tarball and entry checks, and the Vite app's off-build check.                                                              |
| `pnpm e2e`           | Playwright (Chromium) for both apps, after a build, without the visual baselines. First run: `pnpm --filter vite-app exec playwright install chromium`.        |
| `pnpm e2e:smoke`     | One `@smoke` test per Themer journey plus `a11y`, two workers, stopping at the first failure, after a build. Ports: `WEB_E2E_PORT`, `VITE_E2E_PORT`.           |
| `pnpm e2e:visual`    | The Themer UI's visual baselines, compared in the pinned Playwright image (Docker). `pnpm e2e:update-snapshots` regenerates them.                              |

CI ([`ci.yml`](.github/workflows/ci.yml)) runs `pnpm format:check`,
`pnpm turbo lint lint:repo typecheck test test:repo build check:package`
(`lint:repo` and `test:repo` are root tasks, linting and running the repo-wide
config checks in [`tests/`](tests)), `pnpm coverage`,
`tests/register-check.test.ts`, and `pnpm floor-guard --base HEAD^1` (on pull
requests), followed by the e2e job: `pnpm turbo e2e`, then
`pnpm turbo visual` (the visual baselines, in the pinned Playwright image).
On a pull request, the Turbo tasks run with `--affected`: only those whose
inputs the change touches, compared with the base branch. The e2e job runs on
a pull request only when
`turbo query` reports an affected `e2e` or `visual` task with a script (a
docs-only change skips it; a `packages/ui` change runs both apps'), and
whenever that query fails or has no base. A draft pull request skips `checks`,
`changes` and `e2e` while `ci-gate` still runs and fails closed so a draft
cannot auto-merge during `draft -> ready_for_review`; marking it ready runs the
full gate. `main` runs everything. What to run locally
before you push: [`TESTING.md`](TESTING.md), "Verification tiers".

The e2e gate covers the Themer: opening it, editing tokens, its layouts and
inspector, persistence, the Themer UI's accessibility and visual baselines,
and its CSS isolation in the Vite app. Tests of the Playground's own Curated Canvas (`apps/web/e2e/playground.spec.ts`,
62-component coverage, interactive AI workspace, Split L/D specimens, Playground
axe scans, and Playground-only visual screenshots) are tagged `@playground` and
left out of every run, CI included, unless `PLAYGROUND_E2E=1` is set:

```sh
PLAYGROUND_E2E=1 pnpm e2e            # every e2e test, the Playground's included
PLAYGROUND_E2E=1 pnpm turbo visual   # every visual screen (Linux only)
PLAYGROUND_E2E=1 pnpm e2e:visual     # the same, in the pinned image (Docker)
```

CI never sets it. A Playground screen's baseline is kept as it is, and is
regenerated only with the flag (`PLAYGROUND_E2E=1 pnpm e2e:update-snapshots`).

A Playwright test that passes only on its retry fails CI as flaky; the
uploaded report keeps the trace of every attempt. To quarantine a known-flaky
test, open an issue for it with an owner, then tag the test and link the
issue:

```ts
test(
  "…",
  {
    tag: "@quarantine",
    annotation: {
      type: "issue",
      description: "https://github.com/Jbmanllr/themerCN/issues/<n>",
    },
  },
  async ({ page }) => {
    // …
  }
)
```

Gating runs leave quarantined tests out (`--grep-invert @quarantine`). The
weekly scheduled run, and a manual dispatch, run them ten times each
(`--repeat-each=10`) in a step that never fails the gate; check its report.
Remove the tag once the issue is fixed.

Things to know:

- The package's CSS is generated (`packages/themer/src/generated/`, not
  committed). Turbo builds it before `typecheck`, `test` and `build`; to run
  `vitest` directly, run `pnpm --filter themercn build:css` once.
- The Playground boots on the built-in `Clean` Flagship Preset;
  `apps/web/lib/brand/clean.ts` mirrors its pre-hydration attributes and
  generates `apps/web/app/clean.css` (plus `apps/web/app/themer-bridge.css`,
  synced with `packages/themer/src/styles/css-bridge.css`). After changing the
  `Clean` Flagship Preset, run `pnpm --filter web test -u`.
- The package README's quick-start code blocks are excerpts of the apps
  (`<!-- recipe: <path> -->` markers); `pnpm test` fails when they drift.
  Change both together.

## Releasing

[Changesets](https://changesets.dev) versions and publishes `themercn`
(`packages/themer`), the only published package; every other workspace is
private and ignored.

1. A PR that changes `themercn` for users adds a changeset:
   `pnpm changeset`. Changesets are optional: CI doesn't require one. While
   themercn is on `0.x`, a breaking change is a `minor` bump.
2. After every CI run on `main`, [`release.yml`](.github/workflows/release.yml)
   runs if that run succeeded on a push and its commit is still `main`'s tip;
   it checks out exactly that commit. It opens or updates the **Version
   Packages** PR, which bumps the version and writes
   `packages/themer/CHANGELOG.md` (with `@changesets/changelog-github`). The
   PR is pushed with a GitHub App installation token, so CI runs on it like
   on any other PR.
3. Merging that PR publishes the new version to npm `latest` once CI passes
   on the merge commit, through npm trusted publishing (OIDC, with
   provenance; no `NPM_TOKEN`), pushes the `themercn@<version>` tag and
   creates the GitHub Release. The package is packed with `pnpm pack` and
   published with npm (Node 24, npm 11.21.0); only the publish job holds
   `id-token: write`.

Every action in `release.yml` is pinned to a commit SHA with its release in
a comment; update both together.
`tests/release-workflow.test.ts` asserts the pins, the App
token and the CI gate.

Pending changesets live in `.changeset/` (configured by
[`.changeset/config.json`](.changeset/config.json)); released versions are
recorded in [`packages/themer/CHANGELOG.md`](packages/themer/CHANGELOG.md).

### Owner-only bootstrap

These need the npm and GitHub owner accounts, once, in this order:

1. **Create the release GitHub App and install it.** Under GitHub Settings →
   Developer settings → GitHub Apps → New GitHub App: any name, no webhook,
   repository permissions **Contents: Read and write** and **Pull requests:
   Read and write**, installable only on this account. Install it on
   `Jbmanllr/themerCN` only.
2. **Store its credentials** in the repository's Actions settings: the App's
   client ID as the variable `RELEASE_APP_CLIENT_ID`, and a private key you
   generate on the App's page as the secret `RELEASE_APP_PRIVATE_KEY`:
   ```sh
   gh variable set RELEASE_APP_CLIENT_ID --repo Jbmanllr/themerCN --body <client-id>
   gh secret set RELEASE_APP_PRIVATE_KEY --repo Jbmanllr/themerCN < <app>.private-key.pem
   ```
3. **Allow GitHub Actions to create pull requests.** Under repository
   Settings → Actions → General → Workflow permissions, enable "Allow GitHub
   Actions to create and approve pull requests". (It governs `GITHUB_TOKEN`;
   the version step uses the App token.)
4. **Protect `main`.** Under repository Settings → Branches, the `main` rule
   requires one status check, `ci-gate` (CI's summary job: it fails when any
   other CI job fails or is cancelled), requires branches to be up to date
   before merging (strict), and is enforced for administrators ("Do not allow
   bypassing the above settings").
5. **Publish a `0.0.0` placeholder** (trusted publishing can only be linked to
   a package that exists). Logged in to npm with 2FA:
   ```sh
   pnpm install --frozen-lockfile
   pnpm turbo build --filter themercn
   cd packages/themer
   pnpm pack
   npm publish themercn-0.0.0.tgz --access public
   rm themercn-0.0.0.tgz
   ```
6. **Link the trusted publisher** on npmjs.com (package settings → Trusted
   publishing → GitHub Actions): owner `Jbmanllr`, repository `themerCN`,
   workflow `release.yml`, no environment. With npm ≥ 11.15.0 the CLI does the
   same: `npm trust github themercn --repo Jbmanllr/themerCN --file release.yml --allow-publish`.
7. **Run the first CI publish within 2 days** of linking it (npm expires an
   unused trusted publisher): merge the Version Packages PR for `0.1.0` once
   its CI is green.

## Licence

themerCN is licensed under the [Apache License 2.0](LICENSE). See
[`packages/themer/NOTICE`](packages/themer/NOTICE) for the tweakcn and shadcn/ui
attributions.
