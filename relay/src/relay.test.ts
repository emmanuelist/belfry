import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { BELFRY_REALM, type ChainTx, type RealmCall } from "./core/onyx.ts";
import type { Watch } from "./core/ping.ts";
import type { Change, Delivery, Snapshot, Sql } from "./db.ts";
import { handleUpdate, processPage, retryPending, sweep, syncWatches, tick, type Deps, type Store } from "./relay.ts";

const PAGE = "gno.land/r/g1x/bellspike";
const OWNER = "g1qm9x5kr0w7ujckwxhyfhs46wlwrna09sux0tra";
const page = (h: number, notices: string[], footer = "bye") =>
  ["# Bell spike", "", `Current height: ${h}`, "", "## Notices", "", ...notices.map((n) => `- ${n}`), "", "## Footer", footer].join("\n");
const call = (height: number, hash = `tx${height}`): RealmCall => ({ hash, height, caller: OWNER, func: "Post", args: ["x"] });

/** In-memory stand-ins for Neon, onyx and Telegram. */
function world() {
  const state = new Map<string, string>();
  const watches = new Map<number, Watch & { active: boolean }>();
  const snaps = new Map<string, Snapshot>();
  const changes: Change[] = [];
  const links: { chat: number; address: string }[] = [];
  const usedCodes = new Set<string>();
  const deliveries: { id: number; key: string; chatId: number; text: string; status: string; mid: number | null }[] = [];
  const sent: { chatId: number; text: string }[] = [];
  const chain = { height: 100, indexed: 100, render: page(100, ["#1 a"]), calls: [] as RealmCall[], txs: [] as ChainTx[], realm: new Map<string, string>(), failSend: false };

  const db: Store = {
    getState: async (_s, k) => state.get(k) ?? null,
    setState: async (_s, k, v) => (state.set(k, v), v),
    upsertWatch: async (_s, w) => (watches.set(w.id, { ...(watches.get(w.id) ?? { ...w, active: true }) }), w),
    activeWatches: async () => [...watches.values()].filter((w) => w.active).map(({ active: _a, ...w }) => w),
    deactivateWatch: async (_s, id) => void (watches.get(id)!.active = false),
    maxWatchId: async () => Math.max(0, ...watches.keys()),
    clearWatches: async () => {
      const n = watches.size;
      watches.clear();
      return n;
    },
    getSnapshot: async (_s, p) => snaps.get(p) ?? null,
    saveSnapshot: async (_s, sn) => (snaps.set(sn.path, sn), sn),
    recordChange: async (_s, c) => {
      const found = changes.find((x) => x.path === c.path && x.block === c.block && x.tx_hash === c.txHash);
      if (found) return found;
      const row = { id: changes.length + 1, path: c.path, block: c.block, tx_hash: c.txHash, added: c.added, removed: c.removed };
      changes.push(row);
      return row;
    },
    chatsFor: async (_s, a) => links.filter((l) => l.address === a).map((l) => l.chat),
    bindChat: async (_s, chat, address, hash) => {
      if (usedCodes.has(hash)) return false;
      usedCodes.add(hash);
      links.push({ chat, address });
      return true;
    },
    unbindChat: async (_s, chat) => {
      const before = links.length;
      for (let i = links.length - 1; i >= 0; i--) if (links[i].chat === chat) links.splice(i, 1);
      return before - links.length;
    },
    claimDelivery: async (_s, d) => {
      if (deliveries.some((x) => x.key === d.key)) return null;
      const row = { id: deliveries.length + 1, key: d.key, chatId: d.chatId, text: d.text, status: "pending", mid: null };
      deliveries.push(row);
      return { id: row.id, status: "pending", telegram_message_id: null } satisfies Delivery;
    },
    finishDelivery: async (_s, id, r) => {
      const row = deliveries[id - 1];
      if ("messageId" in r) Object.assign(row, { status: "sent", mid: r.messageId });
      else row.status = "failed";
      return { id, status: row.status, telegram_message_id: row.mid };
    },
    pendingDeliveries: async () => deliveries.filter((d) => d.status === "pending").map((d) => ({ id: d.id, chat_id: d.chatId, text: d.text })),
  };
  const deps: Deps = {
    sql: null as unknown as Sql,
    db,
    chain: {
      height: async () => chain.height,
      indexed: async () => chain.indexed,
      render: async () => chain.render,
      calls: async (_pkg, after) => chain.calls.filter((c) => c.height > after),
      txs: async (after, upTo) => chain.txs.filter((x) => x.height > after && x.height <= upTo),
      qeval: async (_pkg, expr) => {
        const v = chain.realm.get(expr) ?? chain.realm.get("*") ?? '("" string)';
        if (v.startsWith("THROW ")) throw new Error(v.slice(6));
        return v;
      },
    },
    tg: {
      send: async (chatId, text) => {
        if (chain.failSend) throw new Error("Forbidden: bot was blocked by the user");
        sent.push({ chatId, text });
        return { message_id: sent.length };
      },
    },
    log: () => {},
    siteUrl: "https://belfry.example",
    sleep: async () => {
      chain.height++;
      chain.render = chain.render.replace(/Current height: \d+/, `Current height: ${chain.height}`);
    },
  };
  return { deps, chain, state, watches, snaps, changes, links, deliveries, sent };
}

async function ready() {
  const w = world();
  w.watches.set(1, { id: 1, owner: OWNER, height: 50, path: PAGE, section: "Notices", active: true });
  w.links.push({ chat: 777, address: OWNER });
  await tick(w.deps); // first run: cursor at the indexer's height
  await processPage(w.deps, PAGE, [], [], 100); // baseline: learns the height line over one block
  return w;
}

test("first run starts the cursor at the indexer's height, never replays history", async () => {
  const w = world();
  w.chain.calls = [call(90)];
  assert.equal(await tick(w.deps), 100);
  assert.equal(w.state.get("cursor"), "100");
  assert.equal(w.sent.length, 0);
});

test("baseline learns the volatile height line across one block", async () => {
  const w = await ready();
  assert.deepEqual(w.snaps.get(PAGE)!.volatile, ["Current height: #\u001f0"]);
});

test("a real change pings once with block and tx; running again does not double-send", async () => {
  const w = await ready();
  w.chain.indexed = w.chain.height = 110;
  w.chain.render = page(110, ["#1 a", "#2 b"]);
  w.chain.calls = [call(108, "HASH108")];
  assert.equal(await tick(w.deps), 110);
  assert.equal(w.sent.length, 1);
  assert.match(w.sent[0].text, /block 108 · tx HASH108/);
  assert.match(w.sent[0].text, /^\+ • #2 b$/m);
  assert.doesNotMatch(w.sent[0].text, /Current height/);
  assert.equal(w.changes.length, 1);
  // A restart before the cursor was saved replays the same range: the delivery key stops a repeat.
  w.state.set("cursor", "100");
  w.snaps.set(PAGE, { ...w.snaps.get(PAGE)!, render: page(100, ["#1 a"]) });
  await tick(w.deps);
  assert.equal(w.sent.length, 1);
});

test("noise only: a call that changes nothing visible, and height moves, ping nobody", async () => {
  const w = await ready();
  w.chain.indexed = w.chain.height = 120;
  w.chain.render = page(120, ["#1 a"]);
  w.chain.calls = [call(115)];
  await tick(w.deps);
  assert.equal(w.sent.length, 0);
  assert.equal(w.changes.length, 0);
});

test("a section watch ignores changes outside its section", async () => {
  const w = await ready();
  w.chain.indexed = w.chain.height = 130;
  w.chain.render = page(130, ["#1 a"], "goodbye");
  w.chain.calls = [call(125)];
  await tick(w.deps);
  assert.equal(w.changes.length, 1, "the public log still records the page change");
  assert.equal(w.sent.length, 0);
});

test("a watch created after the call is not pinged for it", async () => {
  const w = await ready();
  w.watches.get(1)!.height = 140;
  w.chain.indexed = w.chain.height = 141;
  w.chain.render = page(141, ["#1 a", "#2 b"]);
  w.chain.calls = [call(139)];
  await tick(w.deps);
  assert.equal(w.sent.length, 0);
});

test("an owner with no linked chat: the change is logged, nothing is sent", async () => {
  const w = await ready();
  w.links.length = 0;
  w.chain.indexed = w.chain.height = 150;
  w.chain.render = page(150, ["#1 a", "#2 b"]);
  w.chain.calls = [call(149)];
  await tick(w.deps);
  assert.equal(w.changes.length, 1);
  assert.equal(w.deliveries.length, 0);
});

test("a Telegram error is recorded as a failed delivery and the relay carries on", async () => {
  const w = await ready();
  w.chain.failSend = true;
  w.chain.indexed = w.chain.height = 160;
  w.chain.render = page(160, ["#1 a", "#2 b"]);
  w.chain.calls = [call(159)];
  assert.equal(await tick(w.deps), 160);
  assert.equal(w.deliveries[0].status, "failed");
});

test("an indexer page that may be truncated holds the cursor at the last call seen", async () => {
  const w = await ready();
  w.chain.indexed = w.chain.height = 400;
  w.chain.calls = Array.from({ length: 100 }, (_, i) => call(101 + i));
  w.chain.render = page(400, ["#1 a", "#2 b"]);
  assert.equal(await tick(w.deps), 200);
});

test("sweep leaves a change alone while the indexer is behind, so tick still pings it", async () => {
  const w = await ready();
  // The Post landed at 170, the chain is at 171, but the indexer has only reached 165.
  w.chain.height = 171;
  w.chain.indexed = 165;
  w.chain.render = page(171, ["#1 a", "#2 b"]);
  await sweep(w.deps);
  assert.doesNotMatch(w.snaps.get(PAGE)!.render, /#2 b/, "the snapshot still holds the page before the Post");
  w.chain.indexed = 171;
  w.chain.calls = [call(170, "HASH170")];
  await tick(w.deps);
  assert.equal(w.sent.length, 1);
  assert.match(w.sent[0].text, /block 170 · tx HASH170/);
});

const ropeTx = (height: number, hash = `rope${height}`): ChainTx => ({ hash, height, kind: "exec", caller: OWNER, func: "Pull", pkg: "gno.land/r/g1x/bellrope" });

test("sweep: a change with no call to the page's realm pings once, citing the one transaction", async () => {
  const w = await ready();
  const from = w.snaps.get(PAGE)!.height;
  w.chain.indexed = w.chain.height = 140;
  w.chain.render = page(140, ["#1 a", "#2 from the rope"]);
  w.chain.txs = [ropeTx(135, "ROPE135")];
  assert.equal(await sweep(w.deps), 1);
  const text = w.sent[0].text;
  assert.match(text, new RegExp(`found by re-reading the page: no call to this realm in blocks ${from + 1}–140`));
  assert.match(text, /block 135 · tx ROPE135/);
  assert.match(text, /Pull\(\) on \/r\/g1x\/bellrope by g1qm9/);
  assert.match(text, /^\+ • #2 from the rope$/m);
  assert.equal(w.changes.at(-1)!.tx_hash, "ROPE135");
  // The snapshot moved on: the next sweep sends nothing.
  w.chain.height = w.chain.indexed = 141;
  w.chain.render = page(141, ["#1 a", "#2 from the rope"]);
  assert.equal(await sweep(w.deps), 0);
  assert.equal(w.sent.length, 1);
});

test("sweep: several transactions in the range are counted, not guessed", async () => {
  const w = await ready();
  w.chain.indexed = w.chain.height = 140;
  w.chain.render = page(140, ["#1 a", "#2 b"]);
  w.chain.txs = [ropeTx(131), ropeTx(133), ropeTx(137)];
  await sweep(w.deps);
  assert.match(w.sent[0].text, /3 transactions in that range, none to this realm/);
  assert.equal(w.changes.at(-1)!.tx_hash, null);
});

test("sweep: numbers that move with no transaction at all are learned, not pinged", async () => {
  const w = await ready();
  const snap = w.snaps.get(PAGE)!;
  w.snaps.set(PAGE, { ...snap, render: page(snap.height, ["price 5"]) });
  w.chain.indexed = w.chain.height = 140;
  w.chain.render = page(140, ["price 6"]);
  w.chain.txs = [];
  assert.equal(await sweep(w.deps), 0);
  assert.equal(w.snaps.get(PAGE)!.volatile.length, 2);
});

test("sweep: a number moved by another realm's transaction still pings", async () => {
  const w = await ready();
  const snap = w.snaps.get(PAGE)!;
  w.snaps.set(PAGE, { ...snap, render: page(snap.height, ["balance 5"]) });
  w.chain.indexed = w.chain.height = 140;
  w.chain.render = page(140, ["balance 7"]);
  w.chain.txs = [ropeTx(139)];
  assert.equal(await sweep(w.deps), 1);
  assert.match(w.sent[0].text, /^\+ • balance 7$/m);
  assert.match(w.sent[0].text, /^− • balance 5$/m);
  assert.equal(w.snaps.get(PAGE)!.volatile.length, 1, "nothing new was learned");
});

test("sweep: a watch created after the last read is not pinged for the change", async () => {
  const w = await ready();
  const at = w.snaps.get(PAGE)!.height;
  w.watches.set(1, { ...w.watches.get(1)!, height: at + 5 });
  w.chain.indexed = w.chain.height = 140;
  w.chain.render = page(140, ["#1 a", "#2 b"]);
  w.chain.txs = [ropeTx(139)];
  assert.equal(await sweep(w.deps), 0);
  assert.equal(w.changes.length, 1, "the change is still logged");
});

const feedOut = (rows: [number, number, string, string][]) =>
  `(${JSON.stringify(rows.map(([id, h, ti, b]) => `${id}\t${h}\t${JSON.stringify(ti)}\t${JSON.stringify(b)}`).join("\n") + "\n")} string)`;

test("feed: a whole-page watch gets the new item by name; a section watch keeps page lines", async () => {
  const w = await ready();
  const at = w.snaps.get(PAGE)!.height;
  w.watches.set(2, { id: 2, owner: OWNER, height: 50, path: PAGE, section: "", active: true });
  w.chain.realm.set("FeedSince(0)", feedOut([[1, at - 10, "Old", ""], [2, at + 5, "Lost goat", "near the mill\tby the well"]]));
  w.chain.indexed = w.chain.height = 150;
  w.chain.render = page(150, ["#1 a", "#2 Lost goat"]);
  w.chain.calls = [call(at + 5, "FEEDTX")];
  await tick(w.deps);
  const whole = w.sent.find((s) => /item #2/.test(s.text));
  const section = w.sent.find((s) => /· Notices changed/.test(s.text));
  assert.ok(whole, "the whole-page watch names the item");
  assert.match(whole!.text, /^\+ item #2: Lost goat — near the mill\tby the well$/m);
  assert.doesNotMatch(whole!.text, /item #1/, "items before the last read are not repeated");
  assert.ok(section && /^\+ • #2 Lost goat$/m.test(section.text));
  assert.equal(w.state.get(`feed:${PAGE}`), "2");
});

test("feed: a realm without FeedSince, or a failed read, falls back to page lines", async () => {
  for (const err of ["qeval error: name FeedSince not declared", "fetch failed"]) {
    const w = await ready();
    w.watches.set(1, { ...w.watches.get(1)!, section: "" });
    w.chain.realm.set("*", `THROW ${err}`);
    w.chain.indexed = w.chain.height = 150;
    w.chain.render = page(150, ["#1 a", "#2 b"]);
    w.chain.calls = [call(149)];
    await tick(w.deps);
    assert.equal(w.sent.length, 1, err);
    assert.match(w.sent[0].text, /^\+ • #2 b$/m, err);
  }
});

test("an Unwatch on chain stops pings at once, before the mirror's removal check", async () => {
  const w = await ready();
  w.chain.realm.set("WatchExists(1)", "(false bool)");
  w.chain.indexed = w.chain.height = 160;
  w.chain.render = page(160, ["#1 a", "#2 after unwatch"]);
  w.chain.calls = [call(159)];
  await tick(w.deps);
  assert.equal(w.sent.length, 0);
  assert.equal(w.watches.get(1)!.active, false);
  assert.equal(w.changes.length, 1, "the page change is still logged");
});

test("pending deliveries from a stopped run are retried", async () => {
  const w = await ready();
  w.deliveries.push({ id: 1, key: "k", chatId: 777, text: "hello", status: "pending", mid: null });
  assert.equal(await retryPending(w.deps), 1);
  assert.equal(w.deliveries[0].status, "sent");
});

test("watches sync from the realm and unwatched ones are dropped", async () => {
  const w = world();
  w.chain.realm.set("WatchesAfter(0, 200)", `("1\\t${OWNER}\\t50\\t${PAGE}\\tNotices\\n2\\t${OWNER}\\t60\\tgno.land/r/y\\t\\n" string)`);
  w.chain.realm.set("WatchExists(1)", "(true bool)");
  w.chain.realm.set("WatchExists(2)", "(false bool)");
  assert.equal(await syncWatches(w.deps, true), 2);
  assert.deepEqual([...w.watches.values()].map((x) => [x.id, x.active]), [[1, true], [2, false]]);
});

test("moving to a new belfry realm drops the old mirror once; linked chats stay", async () => {
  const w = world();
  w.watches.set(7, { id: 7, owner: OWNER, height: 40, path: "gno.land/r/old", section: "", active: true });
  w.links.push({ chat: 777, address: OWNER });
  w.chain.realm.set("WatchesAfter(0, 200)", `("1\\t${OWNER}\\t90\\t${PAGE}\\t\\n" string)`);
  w.chain.realm.set("WatchExists(1)", "(true bool)");
  assert.equal(await syncWatches(w.deps, true), 1);
  assert.deepEqual([...w.watches.keys()], [1]);
  assert.equal(w.state.get("realm"), BELFRY_REALM);
  assert.equal(w.links.length, 1);
  // A second sync under the same realm keeps what it has.
  w.chain.realm.set("WatchesAfter(1, 200)", '("" string)');
  assert.equal(await syncWatches(w.deps, false), 0);
  assert.deepEqual([...w.watches.keys()], [1]);
});

const code = "AbCdEf0123456789xyz";
const hash = createHash("sha256").update(code).digest("hex");
const upd = (text: string, type = "private") => ({ update_id: 1, message: { chat: { id: 42, type }, text } });

test("linking: the right code binds once; a wrong or reused code is refused; /stop unlinks", async () => {
  const w = world();
  w.chain.realm.set(`LinkedHash("${OWNER}")`, `("${hash}" string)`);
  assert.match((await handleUpdate(w.deps, upd(`/start ${OWNER}_${code}`)))!, /^Linked to/);
  assert.deepEqual(w.links, [{ chat: 42, address: OWNER }]);
  assert.match((await handleUpdate(w.deps, upd(`/start ${OWNER}_${code}`)))!, /already used/);
  assert.match((await handleUpdate(w.deps, upd(`/start ${OWNER}_WRONGcode0123456789`)))!, /doesn't match/);
  assert.match((await handleUpdate(w.deps, upd("/stop")))!, /^Unlinked/);
  assert.equal(w.links.length, 0);
});

test("linking: an address with no committed code is refused; groups and junk get help or nothing", async () => {
  const w = world();
  assert.match((await handleUpdate(w.deps, upd(`/start ${OWNER}_${code}`)))!, /has no link code on chain/);
  assert.equal(await handleUpdate(w.deps, upd(`/start ${OWNER}_${code}`, "group")), null);
  assert.match((await handleUpdate(w.deps, upd("hello")))!, /To link this chat/);
});
