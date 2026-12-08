# themerCN

The home of [`themercn`](packages/themer), a live editor for a shadcn Theme's design tokens, and of the Playground that exercises it. Terms are defined in [`GLOSSARY.md`](GLOSSARY.md).

## Release status

`pre-release`

## Architecture

Before changing code under `packages/themer/src`, read the Section Map at the top of [`packages/themer/ARCHITECTURE.md`](packages/themer/ARCHITECTURE.md) (lines 1–45), then read the section covering the module you touch.

Architecture Decision Records (`docs/adr/`):

- [`0001-in-place-themer-layouts.md`](docs/adr/0001-in-place-themer-layouts.md) — Overlay, Push, and Toolbar render in the Themer portal beside the Host tree; Push shifts `<html>`.
- [`0002-shared-paths-and-cost-contracts.md`](docs/adr/0002-shared-paths-and-cost-contracts.md) — Shared hot paths and counted-work caps paired with the Quality register in `TESTING.md`.
- [`0003-import-layers.md`](docs/adr/0003-import-layers.md) — One-way directory import layers enforced by ESLint in `packages/themer` and `apps/web`.
- [`0004-dom-attribute-namespaces.md`](docs/adr/0004-dom-attribute-namespaces.md) — Four non-overlapping `data-*` attribute namespaces across Themer, CSS Bridge, and Host.
- [`0005-apca-advisory-clean-room.md`](docs/adr/0005-apca-advisory-clean-room.md) — Clean-room advisory APCA contrast telemetry alongside normative WCAG 2.2.
- [`0006-v2-orthogonal-theme-architecture.md`](docs/adr/0006-v2-orthogonal-theme-architecture.md) — v2 5-domain Theme model, 3-scale Framing, curated Tier 3 cascade, managed token sheet, DTCG contracts, and Share Code v`"b"`.

## Boundaries

The owner keeps:

- `packages/ui` (vendored shadcn components: leave every file there as it is, and fix from the consuming side).
- Loosening a Quality register row (tighten in the same pull request; loosen with the owner).
- The Changesets "Version Packages" pull request and force-pushes.

## Testing standard

Before verifying or handing off a change, read [`TESTING.md`](TESTING.md): its "Verification tiers" say which checks run at each moment (T0 to T3), and describe the Stop hook that runs T1.

Before writing code on a shared path, read the paths ADR, [`docs/adr/0002-shared-paths-and-cost-contracts.md`](docs/adr/0002-shared-paths-and-cost-contracts.md), which lists the paths and their caps, and the Quality register in `TESTING.md`, which holds the limits; the project has no `CONSTRAINTS.md`.

## Shipping

- The owner authorizes finished work to ship without asking: commit, push and open the pull request as ready (not draft), set it to auto-merge into `main` with a merge commit once `ci-gate` is green, then check its commits are in `origin/main`, remove the worktree, delete its local and remote branch and fast-forward local `main`.
- When a change deletes tests, regenerates visual baselines or changes behaviour inside a refactor, run the `code-review` skill on its range and ship the fixes the same way.
- For `code-review`, apply [`CODING_STANDARDS.md`](CODING_STANDARDS.md) for non-mechanical judgement calls beyond ESLint, TypeScript, and the repo gates.

## Agent skills

### Issue tracker

Issues live in GitHub Issues on `Jbmanllr/themerCN`, managed with the `gh` CLI. See [issue-tracker.md](docs/agents/issue-tracker.md).

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See [triage-labels.md](docs/agents/triage-labels.md).

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See [domain.md](docs/agents/domain.md).

## Stack skills

- **TypeScript:** when writing or refactoring nontrivial `.ts`/`.tsx` code (not read-only exploration), follow the `typescript-best-practices` skill if installed.
- **React:** when adding or changing effects, follow `writing-react-effects`; when designing component interfaces, compound components, or providers, follow `vercel-composition-patterns`; for Next.js/React performance refactors, follow `vercel-react-best-practices` (if installed).
- **Next.js:** when changing `apps/web` routing, server/client boundaries, data fetching, or `next.config.ts`, check the installed docs in `apps/web/node_modules/next/dist/docs/index.md`.
- **shadcn/ui:** when adding, updating, customizing, wrapping, or reviewing shadcn/ui components or forms, follow [`.agents/skills/shadcn/SKILL.md`](.agents/skills/shadcn/SKILL.md) paired with `shadcn-guardrails` (if installed).
