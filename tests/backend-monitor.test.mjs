import assert from "node:assert/strict"
import test from "node:test"
import { BackendMonitor } from "../src/lib/backend-monitor.ts"

const MINUTE = 60_000

function setup(t, reach) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000_000 })
  const state = { reach, probes: 0, reports: [] }
  const monitor = new BackendMonitor({
    probe: async () => {
      state.probes++
      return state.reach
    },
    onCheck: (offline) => state.reports.push(offline),
    intervalMs: 5 * MINUTE,
    confirmMs: 3_000,
    cooldownMs: 30_000,
  })
  const pass = async (ms) => {
    t.mock.timers.tick(ms)
    for (let i = 0; i < 10; i++) await Promise.resolve()
  }
  return { monitor, state, pass }
}

test("failed requests are an outage only once the probe agrees", async (t) => {
  const { monitor, state, pass } = setup(t, "up")
  monitor.observe(false)
  monitor.observe(false)
  assert.equal(state.probes, 0, "a restart gets a moment to finish")
  await pass(3_000)
  assert.equal(state.probes, 1, "simultaneous failures share a check")
  assert.equal(monitor.offline, false)

  monitor.observe(false)
  await pass(3_000)
  assert.equal(state.probes, 1, "one broken route cannot keep it probing")

  state.reach = "down"
  await pass(30_000)
  monitor.observe(false)
  await pass(3_000)
  assert.equal(monitor.offline, true)
})

test("an outage is checked every five minutes until it ends", async (t) => {
  const { monitor, state, pass } = setup(t, "down")
  monitor.observe(false)
  await pass(3_000)
  await pass(5 * MINUTE - 1)
  assert.equal(state.probes, 1)
  await pass(1)
  assert.equal(state.probes, 2)
  await pass(5 * MINUTE)
  assert.equal(state.probes, 3)

  state.reach = "up"
  await pass(5 * MINUTE)
  assert.deepEqual(state.reports, [true, true, true, false])
  await pass(60 * MINUTE)
  assert.equal(state.probes, 4, "nothing is polled while online")
})

test("a request that gets through ends an outage early", async (t) => {
  const { monitor, state, pass } = setup(t, "down")
  monitor.observe(false)
  await pass(3_000)
  await pass(MINUTE)
  monitor.observe(false)
  await pass(0)
  assert.equal(state.probes, 1, "more failures are no news")

  // Some routes can still be answered from a cache, so the probe decides.
  monitor.observe(true)
  await pass(0)
  assert.equal(monitor.offline, true)

  state.reach = "up"
  await pass(30_000)
  monitor.observe(true)
  await pass(0)
  assert.equal(monitor.offline, false)
})

test("losing this device's own connection changes nothing", async (t) => {
  const { monitor, state, pass } = setup(t, "unknown")
  monitor.observe(false)
  await pass(3_000)
  assert.equal(monitor.offline, false)

  state.reach = "down"
  await pass(30_000)
  monitor.observe(false)
  await pass(3_000)
  state.reach = "unknown"
  await pass(5 * MINUTE)
  assert.equal(monitor.offline, true)
  state.reach = "up"
  await pass(5 * MINUTE)
  assert.equal(monitor.offline, false, "it kept checking")
})
