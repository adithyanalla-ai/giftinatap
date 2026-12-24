import { test } from "node:test";
import assert from "node:assert/strict";
import { processOutbox, cronAuthorised, backoffMinutes, MAX_ATTEMPTS, type OutboxStore, type OutboxRow } from "../../src/lib/submissions/outbox";

function memoryStore(rows: OutboxRow[]) {
  const state = new Map(rows.map((r) => [r.id, { ...r, status: "pending", lockedBy: null as string | null, http: null as number | null }]));
  const store: OutboxStore = {
    async claim(limit, worker) {
      const out: OutboxRow[] = [];
      for (const r of state.values()) if (out.length < limit && (r.status === "pending" || r.status === "failed") && !r.lockedBy) { r.lockedBy = worker; r.attempts++; out.push({ id: r.id, attempts: r.attempts, payload: r.payload }); }
      return out;
    },
    async finish(id, http) {
      const r = state.get(id)!; if (r.status === "sent") return;
      r.lockedBy = null; r.http = http;
      r.status = http !== null && http >= 200 && http < 300 ? "sent" : r.attempts >= MAX_ATTEMPTS ? "abandoned" : "failed";
    },
  };
  return { store, state };
}

test("a successful delivery marks the row sent; a failure marks it failed for retry", async () => {
  const { store, state } = memoryStore([{ id: "a", attempts: 0, payload: { k: "1" } }, { id: "b", attempts: 0, payload: { k: "2" } }]);
  const sum = await processOutbox(store, async (p) => (p.k === "1" ? { status: "accepted", httpStatus: 200 } : { status: "provider_error", httpStatus: 500 }), "w1");
  assert.deepEqual(sum, { claimed: 2, sent: 1, failed: 1 });
  assert.equal(state.get("a")!.status, "sent");
  assert.equal(state.get("b")!.status, "failed");
});

test("two workers never deliver the same row", async () => {
  const { store } = memoryStore([{ id: "a", attempts: 0, payload: {} }]);
  let calls = 0;
  const deliver = async () => { calls++; return { status: "accepted" as const, httpStatus: 200 }; };
  const [x, y] = await Promise.all([processOutbox(store, deliver, "w1"), processOutbox(store, deliver, "w2")]);
  assert.equal(x.claimed + y.claimed, 1);
  assert.equal(calls, 1);
});

test("a thrown delivery error is recorded as a failure, not lost", async () => {
  const { store, state } = memoryStore([{ id: "a", attempts: 0, payload: {} }]);
  const sum = await processOutbox(store, async () => { throw new Error("socket hang up"); }, "w1");
  assert.equal(sum.failed, 1);
  assert.equal(state.get("a")!.status, "failed");
});

test("after the final attempt a row is abandoned and a sent row never reverts", async () => {
  const { store, state } = memoryStore([{ id: "a", attempts: MAX_ATTEMPTS - 1, payload: {} }]);
  await processOutbox(store, async () => ({ status: "network" }), "w1");
  assert.equal(state.get("a")!.status, "abandoned");
  const m2 = memoryStore([{ id: "s", attempts: 0, payload: {} }]);
  await processOutbox(m2.store, async () => ({ status: "accepted", httpStatus: 200 }), "w1");
  await m2.store.finish("s", 500, "late");
  assert.equal(m2.state.get("s")!.status, "sent");
});

test("back-off doubles per attempt", () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(backoffMinutes), [2, 4, 8, 16, 32]);
});

test("the cron route needs the exact secret; an unset or short secret authorises nothing", () => {
  const secret = "s3cret-s3cret-s3cret";
  assert.equal(cronAuthorised(`Bearer ${secret}`, secret), true);
  assert.equal(cronAuthorised(`Bearer ${secret}x`, secret), false);
  assert.equal(cronAuthorised("Bearer wrong-wrong-wrong0", secret), false);
  assert.equal(cronAuthorised(null, secret), false);
  assert.equal(cronAuthorised("Bearer ", ""), false);
  assert.equal(cronAuthorised("Bearer short", "short"), false);
});
