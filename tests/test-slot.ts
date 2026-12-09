// The clone's test slots (TESTING.md "Verification tiers"): every Vitest
// config names this file as its global setup, so any run, `vitest run` typed
// by hand included, waits for one of TEST_SLOTS slots shared by all the
// clone's worktrees before its workers start, and frees it when it ends.
// With each config's `maxWorkers: "50%"`, the machine runs at most two runs'
// workers, about one per core. CI (one job per runner) and watch mode skip it.
//
// A slot is the directory `test-slots/<n>` in git's common directory,
// holding its holder's pid; a slot whose holder has exited is taken over.
// A run that waits over WAIT_SECONDS fails without running.
import { execFileSync } from "node:child_process"
import {
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs"
import { join } from "node:path"
import { setTimeout as sleep } from "node:timers/promises"

import type { TestProject } from "vitest/node"

export const TEST_SLOTS = 2
const WAIT_SECONDS = 900
const STALE_EMPTY_GRACE_MS = 5_000

const alive = (pid: number) => {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM"
  }
}

const readHolder = (slot: string): string => {
  try {
    return readFileSync(join(slot, "pid"), "utf8").trim()
  } catch {
    return ""
  }
}

const isAbandonedEmpty = (path: string, now: number): boolean => {
  try {
    return now - statSync(path).mtimeMs >= STALE_EMPTY_GRACE_MS
  } catch {
    return false
  }
}

const isStaleSlot = (
  slot: string,
  now: number
): { stale: boolean; holder: string } => {
  const holder = readHolder(slot)
  if (holder) {
    const pid = Number(holder)
    const dead = !Number.isInteger(pid) || pid <= 0 || !alive(pid)
    return { stale: dead, holder }
  }
  return { stale: isAbandonedEmpty(slot, now), holder: "" }
}

const reapStaleSlot = (slot: string): boolean => {
  const reapLock = `${slot}.reaping`
  try {
    mkdirSync(reapLock)
  } catch {
    // Another waiter is reaping this slot; clear an abandoned reap lock past grace.
    if (isAbandonedEmpty(reapLock, Date.now())) {
      const deadReap = `${reapLock}.dead.${process.pid}.${Date.now()}`
      try {
        renameSync(reapLock, deadReap)
        rmSync(deadReap, { recursive: true, force: true })
      } catch {
        // Another waiter moved or cleared it first.
      }
    }
    return false
  }
  try {
    // Re-check under the reap lock so we never touch a freshly re-acquired live slot.
    if (!isStaleSlot(slot, Date.now()).stale) return false
    try {
      renameSync(slot, join(reapLock, "stale"))
      return true
    } catch {
      return false
    }
  } finally {
    rmSync(reapLock, { recursive: true, force: true })
  }
}

// Takes a free slot under `dir`, waiting up to `wait` seconds, and returns
// the function that frees it.
export const takeTestSlot = async ({
  dir,
  slots,
  wait,
  poll = 500,
}: {
  dir: string
  slots: number
  wait: number
  poll?: number
}): Promise<() => void> => {
  mkdirSync(dir, { recursive: true })
  const deadline = Date.now() + wait * 1000
  for (;;) {
    const holders: string[] = []
    for (let n = 0; n < slots; n++) {
      const slot = join(dir, String(n))
      try {
        mkdirSync(slot)
      } catch {
        const { stale, holder } = isStaleSlot(slot, Date.now())
        if (stale && reapStaleSlot(slot)) {
          n--
          continue
        }
        holders.push(holder || "unknown")
        continue
      }
      const pidFile = join(slot, "pid")
      const tmpPid = join(slot, `pid.${process.pid}.tmp`)
      try {
        writeFileSync(tmpPid, `${process.pid}\n`)
        renameSync(tmpPid, pidFile)
      } catch (error) {
        rmSync(slot, { recursive: true, force: true })
        throw error
      }
      return () => {
        if (readHolder(slot) === String(process.pid)) {
          rmSync(slot, { recursive: true, force: true })
        }
      }
    }
    if (Date.now() >= deadline) {
      throw new Error(
        `test slots busy: all ${slots} held by pids ${holders.join(", ")}` +
          ` for over ${wait}s (${dir}); the tests did not run.`
      )
    }
    await sleep(poll)
  }
}

// Vitest's global setup: its return value is the teardown.
export default async function setup(project: TestProject) {
  if (process.env.CI || project.config.watch) return
  let common: string
  try {
    common = execFileSync(
      "git",
      ["rev-parse", "--path-format=absolute", "--git-common-dir"],
      { cwd: project.config.root, encoding: "utf8" }
    ).trim()
  } catch {
    return
  }
  return takeTestSlot({
    dir: join(common, "test-slots"),
    slots: TEST_SLOTS,
    wait: WAIT_SECONDS,
  })
}
