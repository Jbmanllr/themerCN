#!/usr/bin/env bash
# Runs a heavy suite (a build, Playwright, the Docker visual run) in the
# clone's one heavy slot, shared by all its worktrees: TESTING.md
# "Verification tiers", one heavy suite per host at a time. The T1 Stop hook
# runs its Turbo tasks through it.
#
#   scripts/heavy-slot.sh <command> [<arg>...]
#
# The slot is the directory `heavy-slot` in git's common directory, holding
# its holder's pid. While a live process holds it, this waits, up to
# $HEAVY_SLOT_WAIT seconds (default 900); a slot whose holder has exited is
# taken over.
#
#   exit 75  the slot stayed busy; the command did not run
#   else     the command's own status
set -uo pipefail

if [ $# -eq 0 ]; then
  echo "usage: scripts/heavy-slot.sh <command> [<arg>...]" >&2
  exit 64
fi

common=$(git rev-parse --path-format=absolute --git-common-dir) || exit 1
slot=$common/heavy-slot
reap_lock=$common/heavy-slot.reaping
wait=${HEAVY_SLOT_WAIT:-900}
stale_grace=5
deadline=$((SECONDS + wait))

mtime_of() {
  stat -c %Y "$1" 2>/dev/null || stat -f %m "$1" 2>/dev/null || true
}

is_abandoned_empty() {
  local path=$1 mtime now
  mtime=$(mtime_of "$path")
  now=$(date +%s)
  [ -n "$mtime" ] && [ $((now - mtime)) -ge "$stale_grace" ]
}

is_stale_slot() {
  local holder
  holder=$(cat "$slot/pid" 2>/dev/null || true)
  if [ -n "$holder" ]; then
    case "$holder" in
      *[!0-9]*) return 0 ;;
    esac
    ! ps -p "$holder" >/dev/null 2>&1
    return
  fi
  is_abandoned_empty "$slot"
}

reap_stale_slot() {
  if ! mkdir "$reap_lock" 2>/dev/null; then
    if is_abandoned_empty "$reap_lock"; then
      local dead="$reap_lock.dead.$$.$(date +%s)"
      if mv "$reap_lock" "$dead" 2>/dev/null; then
        rm -rf "$dead"
      fi
    fi
    return 1
  fi
  local reaped=1
  if is_stale_slot; then
    if mv "$slot" "$reap_lock/stale" 2>/dev/null; then
      reaped=0
    fi
  fi
  rm -rf "$reap_lock"
  return "$reaped"
}

until mkdir "$slot" 2>/dev/null; do
  holder=$(cat "$slot/pid" 2>/dev/null || true)
  if is_stale_slot && reap_stale_slot; then
    continue
  fi
  if [ "$SECONDS" -ge "$deadline" ]; then
    echo "heavy slot busy: held by pid ${holder:-unknown} for over ${wait}s" \
      "($slot); the command did not run." >&2
    exit 75
  fi
  sleep 1
done

pid_written=0
child=
release() {
  local owner
  owner=$(cat "$slot/pid" 2>/dev/null || true)
  if [ "$owner" = "$$" ] || { [ "$pid_written" -eq 0 ] && [ -z "$owner" ]; }; then
    rm -rf "$slot"
  fi
}
on_signal() {
  local code=$1
  if [ -n "$child" ]; then
    kill -TERM "$child" 2>/dev/null || true
    wait "$child" 2>/dev/null || true
  fi
  release
  exit "$code"
}
trap 'release' EXIT
trap 'on_signal 130' INT
trap 'on_signal 143' TERM

printf '%s\n' "$$" >"$slot/pid.tmp.$$" && mv -f "$slot/pid.tmp.$$" "$slot/pid"
pid_written=1

"$@" &
child=$!
wait "$child"
