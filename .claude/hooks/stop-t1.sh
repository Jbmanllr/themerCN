#!/usr/bin/env bash
# Claude Code Stop and SubagentStop hook (wired in .claude/settings.json): T1
# of TESTING.md "Verification tiers". It keeps the turn (or the subagent) from
# ending while the changed files' formatting (Prettier, which CI checks
# first), the affected lint, typecheck, test (the root's repo-wide checks
# included), build and package checks, the floor guard or the register check
# fail. The Turbo tasks run in the clone's heavy slot (scripts/heavy-slot.sh);
# the floor guard and the register check run after them, uncached, as CI runs
# them. It never runs e2e or the visual baselines.
#
# Reads the hook input on stdin and works in its `cwd`, the session's (or the
# subagent's) worktree. The base is $TURBO_SCM_BASE, else `main`, else
# `origin/main` (never the branch's upstream: once pushed, that is the
# branch itself); changes are committed, staged, unstaged and untracked
# files against the merge base with it. A tree that passed T1 against that
# merge base is not checked again. After a block, a new commit counts as a
# change even when the tree is the same: a `Quality-change:` trailer is how
# a floor-guard finding is fixed.
#
#   exit 0  stop: nothing changed, T1 passed (now or before, on this tree and
#           base), no base ref exists, or nothing changed since the last block (blocking again could never
#           resolve). That last case is no pass: a `systemMessage` on stdout
#           tells the user T1 is still red.
#   exit 2  block: T1 failed, or the base shares no history with HEAD; the
#           reason (each failing check's own output, its tail) is on stderr
set -uo pipefail

hooks=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
input=$(cat)
read_input() {
  node -e '
    const input = JSON.parse(process.argv[1] || "{}")
    console.log(input.cwd ?? process.cwd())
    console.log(input.stop_hook_active === true)
  ' "$input"
}
{
  read -r cwd
  read -r continuing
} < <(read_input)

cd "$cwd" 2>/dev/null || exit 0
root=$(git rev-parse --show-toplevel 2>/dev/null) || exit 0
cd "$root" || exit 0

# Lets the turn end while T1 is red, and says so: Claude Code shows a
# systemMessage to the user, and never shows a passing hook's stderr.
give_up() {
  echo "Stop hook: $1" >&2
  node -e 'console.log(JSON.stringify({ systemMessage: process.argv[1] }))' \
    "Stop hook: $1"
  exit 0
}

if [ -n "${TURBO_SCM_BASE:-}" ]; then
  refs=("$TURBO_SCM_BASE")
else
  refs=(main origin/main)
fi
ref=
for candidate in "${refs[@]}"; do
  if git rev-parse --verify --quiet "$candidate^{commit}" >/dev/null; then
    ref=$candidate
    break
  fi
done
if [ -z "$ref" ]; then
  echo "Stop hook: no base to compare with (tried ${refs[*]}); T1 not run." \
    "Set TURBO_SCM_BASE to your integration branch." >&2
  exit 0
fi
if ! base=$(git merge-base "$ref" HEAD 2>/dev/null); then
  message="$ref shares no history with HEAD, so T1 can't run. Set"
  message+=" TURBO_SCM_BASE to your integration branch and run T1."
  [ "$continuing" = true ] && give_up "$message The work is not done."
  echo "Stop hook: $message" >&2
  exit 2
fi

if git diff --quiet "$base" -- &&
  [ -z "$(git ls-files --others --exclude-standard)" ]; then
  exit 0
fi

# The working tree as a tree object (untracked files included), to tell
# whether anything changed since the run that last blocked (with HEAD, whose
# trailers the floor guard reads) or passed.
index=$(mktemp)
trap 'rm -f "$index" "$index.out" "$index.fmt" "$index.floor" "$index.register"' EXIT
cp -p "$(git rev-parse --git-path index)" "$index" 2>/dev/null || rm -f "$index"
GIT_INDEX_FILE=$index git add --all &&
  tree=$(GIT_INDEX_FILE=$index git write-tree) || tree=unknown
blocked=$(git rev-parse --git-path claude-stop-t1)
passed=$(git rev-parse --git-path claude-stop-t1-passed)
head=$(git rev-parse --verify --quiet HEAD)
today=$(date -u +%Y-%m-%d)

if [ "$tree" != unknown ] && [ "$base $head $today $tree" = "$(cat "$passed" 2>/dev/null)" ]; then
  exit 0
fi

state="$head $tree"
if [ "$continuing" = true ] && [ "$state" = "$(cat "$blocked" 2>/dev/null)" ]; then
  give_up "T1 still fails, with nothing changed since the last block. The work is not done: don't report it done until T1 passes."
fi

# The changed files that still exist: committed, staged, unstaged, untracked.
files=()
while IFS= read -r -d '' file; do
  files+=("$file")
done < <(
  git diff --name-only -z --diff-filter=d "$base" --
  git ls-files --others --exclude-standard -z
)

format=0
: >"$index.fmt"
if [ ${#files[@]} -gt 0 ]; then
  NO_COLOR=1 pnpm exec prettier --check --ignore-unknown -- "${files[@]}" \
    >"$index.fmt" 2>&1 || format=$?
fi

turbo=0
NO_COLOR=1 TURBO_SCM_BASE=$base "$hooks/../../scripts/heavy-slot.sh" \
  pnpm turbo run lint lint:repo typecheck test test:repo build check:package \
  --affected --output-logs=errors-only >"$index.out" 2>&1 || turbo=$?

floor=0
NO_COLOR=1 pnpm -s floor-guard --base "$base" >"$index.floor" 2>&1 || floor=$?

register=0
NO_COLOR=1 pnpm exec vitest run tests/register-check.test.ts \
  >"$index.register" 2>&1 || register=$?

if [ "$format" -eq 0 ] && [ "$turbo" -eq 0 ] && [ "$floor" -eq 0 ] &&
  [ "$register" -eq 0 ]; then
  rm -f "$blocked"
  [ "$tree" != unknown ] && echo "$base $head $today $tree" >"$passed"
  exit 0
fi

echo "$state" >"$blocked"
{
  echo "T1 fails (prettier --check on the changed files, then" \
    "TURBO_SCM_BASE=$base pnpm turbo run lint lint:repo typecheck test" \
    "test:repo build check:package --affected, then pnpm -s floor-guard" \
    "--base $base, then pnpm exec vitest run tests/register-check.test.ts)." \
    "Fix it before you stop;" \
    "don't edit, skip or delete a test to get green unless the user asked" \
    "for the behavior it encodes to change, and don't report the work done" \
    "while T1 is red."
  if [ "$format" -ne 0 ]; then
    echo "Formatting (run pnpm exec prettier --write on these files):"
    tail -n 30 "$index.fmt"
  fi
  if [ "$turbo" -ne 0 ]; then
    echo "Turbo, last lines:"
    tail -n 60 "$index.out"
  fi
  if [ "$floor" -ne 0 ]; then
    echo "Floor guard (a finding the rules allow needs a Quality-change" \
      "trailer, TESTING.md Floor):"
    tail -n 40 "$index.floor"
  fi
  if [ "$register" -ne 0 ]; then
    echo "Register check, last lines:"
    tail -n 40 "$index.register"
  fi
} >&2
exit 2
