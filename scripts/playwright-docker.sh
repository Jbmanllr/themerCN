#!/usr/bin/env bash
# Runs the Playground's `visual` Playwright project inside the pinned
# mcr.microsoft.com/playwright image, the only place baselines are made.
#
#   pnpm e2e:update-snapshots   regenerate apps/web visual baselines
#   pnpm e2e:visual             compare against the committed baselines
#
# On any host. CI, already in that image, runs the same project as the
# Playground's `visual` Turbo task instead; `pnpm e2e` never runs it.
#
# Extra arguments go to `playwright test` (e.g. `-g pricing`). The Playground
# screens (`@playground`) run only with PLAYGROUND_E2E=1, forwarded here;
# their baselines stay as they are otherwise, even when updating.
#
# The repo is copied into the container (without node_modules or build
# output) so the host's platform-specific installs are never touched; only
# the snapshot directory is copied back, and only when updating.
set -euo pipefail

if ! command -v docker >/dev/null 2>&1 || ! docker info >/dev/null 2>&1; then
  echo "playwright-docker: Docker daemon is not running (or docker is not installed). Start Docker (e.g. open -a Docker) and retry." >&2
  exit 1
fi

root="$(cd "$(dirname "$0")/.." && pwd)"
# The image tag must match the @playwright/test pin, or the browser build
# (and so the baselines) would differ from CI's.
version="$(node -p 'require(process.argv[1]).devDependencies["@playwright/test"]' "$root/apps/web/package.json")"
image="mcr.microsoft.com/playwright:v${version}-noble"
# The image has no corepack: it installs the pnpm this repository pins.
package_manager="$(node -p 'require(process.argv[1]).packageManager' "$root/package.json")"

update=false
for arg in "$@"; do
  [[ "$arg" == "--update-snapshots" || "$arg" == "-u" ]] && update=true
done

docker run --rm --ipc=host --init \
  -v "$root:/src:ro" \
  -v "$root/apps/web/e2e:/out" \
  -v themercn-pnpm-store:/pnpm-store \
  -v themercn-turbo-cache:/turbo-cache \
  -e CI=true \
  -e PLAYGROUND_E2E="${PLAYGROUND_E2E:-}" \
  -e npm_config_store_dir=/pnpm-store \
  -e TURBO_CACHE_DIR=/turbo-cache \
  -e TURBO_CACHE_MAX_SIZE=1GB \
  -e UPDATE="$update" \
  -e PACKAGE_MANAGER="$package_manager" \
  -e HOST_UID="$(id -u)" -e HOST_GID="$(id -g)" \
  -w /work \
  "$image" \
  bash -euo pipefail -c '
    tar -C /src \
      --exclude=./.git --exclude=node_modules --exclude=.next --exclude=dist \
      --exclude=dist-e2e --exclude=.turbo --exclude=playwright-report \
      --exclude=test-results -cf - . | tar -xf -
    npm install --global --silent "$PACKAGE_MANAGER"
    CI=true pnpm install --frozen-lockfile
    pnpm turbo build --filter=web --output-logs=errors-only
    cd apps/web
    status=0
    pnpm exec playwright test --project=visual "$@" || status=$?
    if [[ "$UPDATE" == true && "$status" -eq 0 ]]; then
      stage="/out/visual.spec.ts-snapshots.tmp.$$"
      backup="/out/visual.spec.ts-snapshots.old.$$"
      trap '\''rm -rf "$stage"'\'' EXIT
      rm -rf "$stage" "$backup"
      cp -R e2e/visual.spec.ts-snapshots "$stage"
      chown -R "$HOST_UID:$HOST_GID" "$stage"
      if [[ -d /out/visual.spec.ts-snapshots ]]; then
        mv /out/visual.spec.ts-snapshots "$backup"
      fi
      if mv "$stage" /out/visual.spec.ts-snapshots; then
        rm -rf "$backup"
      else
        [[ -d "$backup" ]] && mv "$backup" /out/visual.spec.ts-snapshots || true
        exit 1
      fi
    fi
    exit $status
  ' playwright-docker "$@"
