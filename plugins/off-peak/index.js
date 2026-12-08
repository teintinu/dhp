/**
 * Host half of the peak-hours bundle: holds every model-spending agent step
 * while DeepSeek API peak rates are in effect, so prompts, goal rounds, loops,
 * and delegated subagents all wait for the off-peak window instead of paying
 * the surcharge. A held step is released by the window ending or by
 * `/peak now`; it never reaches a model request, so it costs nothing.
 *
 * Additional prompts sent while the first one waits land in the Session's own
 * inbox queue, which the client shows above the composer, and they run in
 * order once the gate opens. A turn that is mid-flight parks at its next step
 * boundary and continues from there when the window ends. Tool work already
 * executing is not interrupted, because only the request that follows it is
 * held.
 */

import { derive } from './peak-window.js'

/** Client-facing control: `/peak now` releases the current window. */
const COMMAND_NAME = 'peak'

/**
 * Build the pause gate. Exported for tests: the runtime only uses the instance
 * `apply` creates.
 * @param {() => number} clock - epoch-millisecond source.
 * @returns gate operations plus the waiter hook the pre-step listener awaits.
 */
export function createPeakGate(clock = Date.now) {
  /** End of the peak window the user released with "run now". */
  let releasedUntil = 0
  /** Resolvers of pre-step listeners waiting for the gate to open. */
  const waiters = new Set()

  /** @param {number} now - epoch milliseconds. @returns whether a step must wait. */
  function holding(now = clock()) {
    if (releasedUntil > now) return false
    return derive(now).peak
  }

  /** Open the gate for every waiting step. */
  function release() {
    const pending = [...waiters]
    waiters.clear()
    for (const resolve of pending) resolve()
  }

  /**
   * Wait until the gate opens or the turn is cancelled.
   * @param {AbortSignal | undefined} signal - the turn's cancellation signal.
   * @returns {Promise<void>} settles on release or abort.
   */
  function wait(signal) {
    return new Promise((resolve) => {
      let settled = false
      const done = () => {
        if (settled) return
        settled = true
        waiters.delete(done)
        signal?.removeEventListener?.('abort', done)
        resolve()
      }
      if (signal?.aborted) {
        done()
        return
      }
      waiters.add(done)
      signal?.addEventListener?.('abort', done, { once: true })
    })
  }

  /** Re-arm the pause inside a window that was already released. */
  function hold() {
    releasedUntil = 0
  }

  /**
   * Release the current peak window, so held and queued prompts run now.
   * @param {number} now - epoch milliseconds.
   * @returns {number} end of the released window, or `now` when off-peak.
   */
  function runNow(now = clock()) {
    const current = derive(now)
    releasedUntil = current.peak ? current.windowEnd : now
    release()
    return releasedUntil
  }

  /** Periodic release when the window ends while steps are waiting. */
  function startTicker(intervalMs = 15_000) {
    const timer = setInterval(() => {
      if (waiters.size === 0) return
      if (!holding()) release()
    }, intervalMs)
    return () => clearInterval(timer)
  }

  return {
    holding,
    release,
    hold,
    wait,
    runNow,
    startTicker,
    /** @returns {number} waiters currently parked. */
    waiting: () => waiters.size,
    /** @returns {number} end of the released window, or 0. */
    releasedUntil: () => releasedUntil,
  }
}

/**
 * Host plugin body: install the pre-step gate and the `/peak` control.
 * @param {import('@deepseek-ai/cordis').Context} ctx - Host context.
 */
export function apply(ctx) {
  const gate = createPeakGate()
  ctx.effect(() => gate.startTicker(), 'peak-hours: pause clock')

  ctx.on('agent/pre-step', async (payload, next) => {
    // Every step waits, whatever started it: the user's prompt, a goal round,
    // a loop iteration, or a delegated subagent. The wait sits before the
    // request, so a held step spends nothing.
    if (!gate.holding()) return next()
    await gate.wait(payload.signal)
    if (payload.signal?.aborted) return { kind: 'reject' }
    return next()
  })

  ctx.effect(() => ctx.commands.register({
    definitionId: '@local/peak-hours',
    name: COMMAND_NAME,
    description: 'Release or re-arm the peak-hour pause (now | hold | status)',
    input: { hint: 'now | hold | status' },
    recordInput: false,
    handler: (invocation) => {
      const args = String(invocation?.rawInput ?? '').trim().toLowerCase()
      const now = Date.now()
      const current = derive(now)
      const clock = (time) => new Date(time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      if (args.startsWith('now')) {
        const until = gate.runNow(now)
        return {
          kind: 'success',
          text: current.peak
            ? `Peak-hour pause released until ${clock(until)}; messages bill at peak rates until then.`
            : 'Off-peak already: nothing was waiting.',
        }
      }
      if (args.startsWith('hold')) {
        gate.hold()
        return { kind: 'success', text: 'Peak-hour pause armed again for this window.' }
      }
      const state = current.peak ? 'peak' : 'off-peak'
      const released = gate.releasedUntil() > now
      return {
        kind: 'success',
        text: `Currently ${state}; pause ${released ? 'released' : 'holding'}; ${gate.waiting()} step(s) waiting for the gate.`,
      }
    },
  }), 'peak-hours: /peak command')
}

/** Required Host services: the command registry the `/peak` control lives in. */
export const inject = ['commands']
