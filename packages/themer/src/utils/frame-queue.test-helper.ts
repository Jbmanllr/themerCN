import { act } from "react"
import { vi } from "vitest"

export interface FrameQueue {
  readonly pending: number
  flush(): void
  flushUntil(predicate: () => boolean, maxFrames?: number): Promise<void>
}

/** Deterministic animation-frame queue stubbed onto `window` (restored by `vi.restoreAllMocks()`). */
export function createFrameQueue(): FrameQueue {
  let nextId = 1
  const callbacks = new Map<number, FrameRequestCallback>()
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
    const id = nextId++
    callbacks.set(id, callback)
    return id
  })
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation((id) => {
    callbacks.delete(id)
  })

  function flush() {
    const batch = [...callbacks.values()]
    callbacks.clear()
    for (const callback of batch) callback(performance.now())
  }

  return {
    get pending() {
      return callbacks.size
    },
    flush,
    async flushUntil(predicate: () => boolean, maxFrames = 30) {
      for (let i = 0; i < maxFrames && !predicate(); i++) {
        await act(async () => {
          flush()
        })
      }
    },
  }
}
