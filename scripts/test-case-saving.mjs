// V1-04: saving the open case, with writes that finish when the test says so
// and a store that holds what really arrived.
// node --import ./scripts/node-ts-resolve.mjs --test scripts/test-case-saving.mjs
import { beforeEach, afterEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { createCaseSaver } from "../src/caseSaving.ts";

const DELAY = 850;
beforeEach(() => mock.timers.enable({ apis: ["setTimeout"] }));
afterEach(() => mock.timers.reset());

const settle = async () => { for (let i = 0; i < 12; i += 1) await Promise.resolve(); };

function setup({ owner = "one", id = "a", value = "A" } = {}) {
  const stored = { [id]: value };
  const writes = [];
  const said = [];
  const saver = createCaseSaver({
    delay: DELAY,
    write: (by, to, what) => new Promise((resolve, reject) => {
      writes.push({
        by, to, what,
        land: async () => { stored[to] = what; resolve(); await settle(); },
        fail: async ({ stores = false } = {}) => {
          if (stores) stored[to] = what;
          reject(new Error("offline"));
          await settle();
        },
      });
    }),
  });
  saver.subscribe(() => said.push(saver.status()));
  saver.adopt(owner, id, value);
  return {
    saver, stored, writes, said,
    edit: (next) => saver.edit(owner, id, next),
    pause: async (ms = DELAY) => { mock.timers.tick(ms); await settle(); },
  };
}

test("an opened case is saved, and opening it writes nothing", async () => {
  const { saver, writes, edit, pause } = setup();
  edit("A");
  await pause();
  assert.equal(saver.status(), "saved");
  assert.equal(writes.length, 0);
});

test("typing is one write, after a pause", async () => {
  const { saver, stored, writes, edit, pause } = setup();
  for (const value of ["B1", "B2", "B3"]) { edit(value); await pause(DELAY - 1); }
  assert.equal(writes.length, 0);
  assert.equal(saver.status(), "pending");
  await pause();
  assert.equal(saver.status(), "saving");
  await writes[0].land();
  assert.deepEqual([writes.length, stored.a, saver.status()], [1, "B3", "saved"]);
});

test("A, B, back to A while B is on its way: A is stored", async () => {
  const { saver, stored, writes, edit, pause } = setup();
  edit("B");
  await pause();
  edit("A");
  assert.equal(saver.status(), "saving");
  await pause();
  assert.equal(writes.length, 1, "one write at a time");
  await writes[0].land();
  assert.equal(stored.a, "B");
  assert.equal(saver.status(), "pending", "never called saved while the store holds B");
  await pause();
  await writes[1].land();
  assert.deepEqual([stored.a, saver.status(), writes.length], ["A", "saved", 2]);
});

test("A, B, C with B delayed: C is stored, and stays", async () => {
  const { saver, stored, writes, edit, pause } = setup();
  edit("B");
  await pause();
  for (const value of ["B1", "B2", "C"]) { edit(value); await pause(); }
  assert.equal(writes.length, 1);
  await writes[0].land();
  await pause();
  await writes[1].land();
  await pause(DELAY * 5);
  assert.deepEqual([stored.a, saver.status(), writes.map((w) => w.what)], ["C", "saved", ["B", "C"]]);
});

test("a revert before anything was sent writes nothing", async () => {
  const { saver, writes, edit, pause } = setup();
  edit("B");
  edit("A");
  assert.equal(saver.status(), "saved");
  await pause();
  assert.equal(writes.length, 0);
});

test("a failed write is said, is not repeated by itself, and can be retried", async () => {
  const { saver, stored, writes, edit, pause } = setup();
  edit("B");
  await pause();
  await writes[0].fail();
  assert.equal(saver.status(), "failed");
  await pause(DELAY * 20);
  assert.equal(writes.length, 1);
  const retried = saver.flush();
  await settle();
  assert.equal(saver.status(), "saving");
  await writes[1].land();
  assert.equal(await retried, true);
  assert.deepEqual([stored.a, saver.status()], ["B", "saved"]);
});

test("after a failure nothing is assumed: a revert to A is written", async () => {
  const { saver, stored, writes, edit, pause } = setup();
  edit("B");
  await pause();
  await writes[0].fail({ stores: true });
  edit("A");
  assert.equal(saver.status(), "pending");
  await pause();
  await writes[1].land();
  assert.deepEqual([stored.a, saver.status()], ["A", "saved"]);
});

test("the failure of an old value does not lose the newer one", async () => {
  const { saver, stored, writes, edit, pause } = setup();
  edit("B");
  await pause();
  edit("C");
  await writes[0].fail();
  assert.equal(saver.status(), "pending");
  await pause();
  await writes[1].land();
  assert.deepEqual([stored.a, saver.status()], ["C", "saved"]);
});

test("leaving waits for the write on its way and for the latest value", async () => {
  const { saver, stored, writes, edit, pause } = setup();
  edit("B");
  await pause();
  edit("A");
  let left = null;
  void saver.flush().then((saved) => { left = saved; });
  await settle();
  assert.equal(left, null);
  await writes[0].land();
  assert.equal(left, null, "B alone is not enough");
  await writes[1].land();
  assert.deepEqual([left, stored.a, writes.length], [true, "A", 2]);
});

test("leaving says when the last change could not be saved", async () => {
  const { saver, writes, edit, pause } = setup();
  edit("B");
  const left = saver.flush();
  await settle();
  await writes[0].fail();
  assert.equal(await left, false);
  // The write that fails while leaving waits for it is not sent again unasked.
  edit("C");
  await pause();
  const again = saver.flush();
  await writes[1].fail();
  assert.deepEqual([await again, writes.length], [false, 2]);
});

test("a closed case is never written again, and its last write is waited for", async () => {
  const { saver, stored, writes, edit, pause } = setup();
  edit("B");
  await pause();
  edit("C");
  saver.close();
  let settled = false;
  void saver.settled("a").then(() => { settled = true; });
  await settle();
  assert.equal(settled, false);
  await writes[0].land();
  await pause(DELAY * 5);
  assert.deepEqual([settled, writes.length, stored.a], [true, 1, "B"]);
});

test("no write crosses to another case", async () => {
  const { saver, stored, writes, edit, pause } = setup();
  edit("B");
  await pause();
  saver.adopt("one", "b", "other");
  edit("late edit of the first case");
  await writes[0].land();
  assert.equal(saver.status(), "saved");
  await pause(DELAY * 5);
  assert.deepEqual(writes.map((w) => w.to), ["a"]);
  saver.edit("one", "b", "other, edited");
  await pause();
  await writes[1].land();
  assert.deepEqual(stored, { a: "B", b: "other, edited" });
});

test("no write crosses to another account", async () => {
  const { saver, writes, edit, pause } = setup();
  saver.edit("two", "a", "typed by someone else");
  await pause();
  assert.equal(writes.length, 0);
  edit("B");
  await pause();
  edit("C");
  saver.close();
  saver.edit("two", "a", "C");
  await writes[0].fail();
  await pause(DELAY * 5);
  assert.deepEqual(writes.map((w) => [w.by, w.to]), [["one", "a"]]);
});

test("offline nothing is sent, and the latest is sent on return", async () => {
  const { saver, stored, writes, edit, pause } = setup();
  edit("B");
  saver.setOnline(false);
  await pause(DELAY * 5);
  assert.deepEqual([writes.length, saver.status(), await saver.flush()], [0, "pending", false]);
  edit("C");
  saver.setOnline(true);
  await pause();
  await writes[0].land();
  assert.deepEqual([stored.a, saver.status(), writes.length], ["C", "saved", 1]);
});

test("a write cut off by the network is sent again on return", async () => {
  const { saver, stored, writes, edit, pause } = setup();
  edit("B");
  await pause();
  saver.setOnline(false);
  await writes[0].fail();
  assert.equal(saver.status(), "failed");
  saver.setOnline(true);
  await pause();
  await writes[1].land();
  assert.deepEqual([stored.a, saver.status()], ["B", "saved"]);
});

test("any order of edits, landings, failures and breaks ends at the latest value", async () => {
  let seed = 41;
  const random = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  for (let round = 0; round < 300; round += 1) {
    const { saver, stored, writes, edit, pause } = setup();
    let latest = "A";
    let done = 0;
    for (let step = 0; step < 14; step += 1) {
      const act = random(6);
      if (act < 2) { latest = ["A", "B", "C"][random(3)]; edit(latest); }
      else if (act === 2) await pause(random(2) ? DELAY : 200);
      else if (act === 3 && writes[done]) await writes[done++].land();
      else if (act === 4 && writes[done]) await writes[done++].fail({ stores: Boolean(random(2)) });
      else saver.setOnline(Boolean(random(2)));
      assert.ok(writes.length - done <= 1, "one write at a time");
      if (saver.status() === "saved") assert.equal(stored.a, latest, `round ${round}, step ${step}`);
    }
    saver.setOnline(true);
    for (let turn = 0; turn < 4; turn += 1) {
      await pause();
      if (writes[done]) await writes[done++].land();
      else if (saver.status() === "failed") { void saver.flush(); await settle(); }
    }
    assert.deepEqual([stored.a, saver.status()], [latest, "saved"], `round ${round}`);
  }
});