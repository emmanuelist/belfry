// The relay's work, one step at a time. Each function takes its dependencies, so the tests drive
// it with fakes and main.ts drives it with onyx, Neon and Telegram.
//
// tick:     from the saved cursor to the indexer's height, list calls to every watched realm,
//           re-render each touched page, diff it (masked) against its snapshot, record the public
//           change and ping every linked chat of every watch whose section changed. Then save the
//           cursor. A restart resumes from the cursor; the delivery key stops double sends.
// sweep:    re-read untouched pages to learn tokens that move on their own (no call between two
//           reads). Indirect changes (a page that changed with no direct call) are logged; ringing
//           for them is the M2 sweep.
// syncWatches, handleUpdate, retryPending: the realm's watches, the bot's link flow, and sends a
//           previous run claimed but never finished.

import { createHash } from "node:crypto";
import { changed, diffLines, learnVolatile, onlyNumbersMoved, type LineDiff, type Volatile } from "./core/diff.ts";
import { BELFRY_REALM, gnowebUrl, parsePagePath, type RealmCall } from "./core/onyx.ts";
import { parseGnoValue, parseLinkPayload, parseWatches, pingText, sectionOf, type Watch } from "./core/ping.ts";
import type * as Db from "./db.ts";
import type { Update } from "./telegram.ts";

export type Chain = {
  height(): Promise<number>;
  indexed(): Promise<number>;
  render(path: string): Promise<string>;
  calls(pkg: string, after: number): Promise<RealmCall[]>;
  qeval(pkg: string, expr: string): Promise<string>;
};

export type Store = Pick<
  typeof Db,
  | "getState"
  | "setState"
  | "upsertWatch"
  | "activeWatches"
  | "deactivateWatch"
  | "maxWatchId"
  | "clearWatches"
  | "getSnapshot"
  | "saveSnapshot"
  | "recordChange"
  | "chatsFor"
  | "bindChat"
  | "unbindChat"
  | "claimDelivery"
  | "finishDelivery"
  | "pendingDeliveries"
>;

export type Deps = {
  sql: Db.Sql;
  db: Store;
  chain: Chain;
  tg: { send(chatId: number, text: string): Promise<{ message_id: number }> };
  log: (msg: string) => void;
  siteUrl: string;
  /** Wait for the next block when taking a baseline; tests pass a no-op. */
  sleep?: (ms: number) => Promise<void>;
};

const CALLS_LIMIT = 100;
const sha256hex = (s: string) => createHash("sha256").update(s).digest("hex");

function sectionDiff(prev: string, next: string, section: string, vol: Volatile): LineDiff | null {
  if (!section) return diffLines(prev, next, vol);
  const a = sectionOf(prev, section);
  const b = sectionOf(next, section);
  if (a === null && b === null) return null;
  return diffLines(a ?? "", b ?? "", vol);
}

/** First sight of a page: two reads one block apart learn its volatile tokens, then a snapshot. */
export async function baseline(d: Deps, path: string): Promise<Db.Snapshot> {
  const sleep = d.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const h0 = await d.chain.height();
  const r0 = await d.chain.render(path);
  let h1 = h0;
  for (let i = 0; i < 12 && h1 === h0; i++) {
    await sleep(1000);
    h1 = await d.chain.height();
  }
  const r1 = h1 > h0 ? await d.chain.render(path) : r0;
  const { pkg } = parsePagePath(path);
  const between = (await d.chain.calls(pkg, h0 - 1)).some((c) => c.height <= h1);
  const volatile = h1 > h0 && !between ? [...learnVolatile(r0, r1)] : [];
  d.log(`baseline ${path} at ${h1}, ${volatile.length} volatile token(s)`);
  return d.db.saveSnapshot(d.sql, { path, render: r1, height: h1, volatile });
}

/** Re-renders one touched page and pings every watch on it whose section changed. Returns pings sent. */
export async function processPage(d: Deps, path: string, watches: Watch[], calls: RealmCall[], height: number): Promise<number> {
  const snap = await d.db.getSnapshot(d.sql, path);
  if (!snap) {
    await baseline(d, path);
    return 0;
  }
  const render = await d.chain.render(path);
  const vol = new Set(snap.volatile);
  const full = diffLines(snap.render, render, vol);
  if (!changed(full)) {
    await d.db.saveSnapshot(d.sql, { ...snap, render, height });
    return 0;
  }
  const last = calls.at(-1)!;
  const change = await d.db.recordChange(d.sql, {
    path,
    block: last.height,
    txHash: last.hash,
    caller: last.caller,
    func: last.func,
    added: full.added,
    removed: full.removed,
  });
  d.log(`change ${path} at ${last.height} tx ${last.hash}: +${full.added.length} -${full.removed.length}`);

  let sent = 0;
  for (const w of watches) {
    const diff = sectionDiff(snap.render, render, w.section, vol);
    if (!diff || !changed(diff)) continue;
    const text = pingText({ page: path, section: w.section, height: last.height, calls, diff, gnoweb: gnowebUrl(path) });
    for (const chatId of await d.db.chatsFor(d.sql, w.owner)) {
      const claim = await d.db.claimDelivery(d.sql, { key: `${w.id}:${chatId}:${last.hash}`, watchId: w.id, chatId, changeId: change.id, text });
      if (!claim) continue;
      try {
        const msg = await d.tg.send(chatId, text);
        await d.db.finishDelivery(d.sql, claim.id, { messageId: msg.message_id });
        sent++;
      } catch (err) {
        await d.db.finishDelivery(d.sql, claim.id, { error: (err as Error).message.slice(0, 300) });
        d.log(`delivery ${claim.id} failed: ${(err as Error).message}`);
      }
    }
  }
  await d.db.saveSnapshot(d.sql, { path, render, height, volatile: [...vol] });
  return sent;
}

/** One step from the cursor to the indexer's height. Returns the new cursor. */
export async function tick(d: Deps): Promise<number> {
  const indexed = await d.chain.indexed();
  const saved = await d.db.getState(d.sql, "cursor");
  if (saved === null) {
    // First run: start from now. Belfry pings changes made after a watch exists, never history.
    await d.db.setState(d.sql, "cursor", String(indexed));
    d.log(`cursor starts at ${indexed}`);
    return indexed;
  }
  const cursor = Number(saved);
  if (indexed <= cursor) return cursor;

  const watches = await d.db.activeWatches(d.sql);
  const byPkg = new Map<string, Watch[]>();
  for (const w of watches) {
    const { pkg } = parsePagePath(w.path);
    byPkg.set(pkg, [...(byPkg.get(pkg) ?? []), w]);
  }
  let next = indexed;
  for (const [pkg, ws] of byPkg) {
    const all = await d.chain.calls(pkg, cursor);
    const calls = all.filter((c) => c.height <= indexed);
    // A full page of results may hide more calls: only advance the cursor to what was seen.
    if (all.length >= CALLS_LIMIT) next = Math.min(next, calls.at(-1)?.height ?? cursor);
    if (!calls.length) continue;
    const paths = [...new Set(ws.map((w) => w.path))];
    for (const path of paths) {
      // A watch created after these calls does not get pinged for them.
      const eligible = ws.filter((w) => w.path === path && w.height < calls.at(-1)!.height);
      await processPage(d, path, eligible, calls, indexed);
    }
  }
  await d.db.setState(d.sql, "cursor", String(next));
  return next;
}

/** Re-reads watched pages no call has touched since their snapshot, to learn volatile tokens. */
export async function sweep(d: Deps): Promise<void> {
  const watches = await d.db.activeWatches(d.sql);
  for (const path of new Set(watches.map((w) => w.path))) {
    const snap = await d.db.getSnapshot(d.sql, path);
    if (!snap) {
      await baseline(d, path);
      continue;
    }
    const { pkg } = parsePagePath(path);
    const height = await d.chain.height();
    const render = await d.chain.render(path);
    // The indexer trails the chain by a few blocks. Until it has caught up to this render, a call
    // it hasn't seen yet would look like an indirect change and its diff would be swallowed here.
    if ((await d.chain.indexed()) < height) continue;
    if ((await d.chain.calls(pkg, snap.height)).some((c) => c.height <= height)) continue; // tick handles it
    const vol = new Set(snap.volatile);
    const diff = diffLines(snap.render, render, vol);
    if (!changed(diff)) {
      await d.db.saveSnapshot(d.sql, { ...snap, render, height });
    } else if (onlyNumbersMoved(diff)) {
      const learned = learnVolatile(snap.render, render, vol);
      d.log(`learned ${learned.size - vol.size} volatile token(s) on ${path}`);
      await d.db.saveSnapshot(d.sql, { path, render, height, volatile: [...learned] });
    } else {
      // An indirect change (MsgRun or a cross-realm call). Ringing for it is the M2 sweep.
      d.log(`indirect change on ${path} at ${height}: +${diff.added.length} -${diff.removed.length} (not pinged in v1)`);
      await d.db.saveSnapshot(d.sql, { ...snap, render, height });
    }
  }
}

/** Mirrors new watches from the realm, and drops ones that were unwatched. */
export async function syncWatches(d: Deps, checkRemoved: boolean): Promise<number> {
  // A new belfry realm numbers its watches from 1 again: drop the mirror of the old one. Telegram
  // links are keyed by address, not watch, so linked chats carry over.
  if ((await d.db.getState(d.sql, "realm")) !== BELFRY_REALM) {
    const dropped = await d.db.clearWatches(d.sql);
    await d.db.setState(d.sql, "realm", BELFRY_REALM);
    d.log(`watching realm ${BELFRY_REALM}; dropped ${dropped} watch(es) mirrored from the previous one`);
  }
  let after = await d.db.maxWatchId(d.sql);
  let added = 0;
  for (;;) {
    const raw = await d.chain.qeval(BELFRY_REALM, `WatchesAfter(${after}, 200)`);
    const rows = parseWatches(String(parseGnoValue(raw)));
    for (const w of rows) {
      await d.db.upsertWatch(d.sql, w);
      added++;
    }
    if (rows.length < 200) break;
    after = rows.at(-1)!.id;
  }
  if (checkRemoved) {
    for (const w of await d.db.activeWatches(d.sql)) {
      if (parseGnoValue(await d.chain.qeval(BELFRY_REALM, `WatchExists(${w.id})`)) === false) {
        await d.db.deactivateWatch(d.sql, w.id);
        d.log(`watch ${w.id} removed on chain`);
      }
    }
  }
  return added;
}

/** The bot: /start <address>_<code> links a chat after checking the code's hash on chain. */
export async function handleUpdate(d: Deps, u: Update): Promise<string | null> {
  const msg = u.message;
  if (!msg?.text || msg.chat.type !== "private") return null;
  const chatId = msg.chat.id;
  const text = msg.text.trim();
  const reply = async (t: string) => {
    await d.tg.send(chatId, t);
    return t;
  };

  if (/^\/stop\b/.test(text)) {
    const n = await d.db.unbindChat(d.sql, chatId);
    return reply(n ? "Unlinked. This chat gets no more pings. Link again from the site any time." : "This chat isn't linked to any address.");
  }
  const start = /^\/start(?:\s+(\S+))?$/.exec(text);
  const payload = start?.[1] ? parseLinkPayload(start[1]) : null;
  if (!payload) {
    return reply(
      `Belfry sends you the lines that changed on Gno.land realm pages you watch, citing the block and the transaction.\n\nTo link this chat, watch a page at ${d.siteUrl} and press "Link Telegram". /stop unlinks.`,
    );
  }
  const stored = parseGnoValue(await d.chain.qeval(BELFRY_REALM, `LinkedHash(${JSON.stringify(payload.address)})`));
  const hash = sha256hex(payload.code);
  if (stored !== hash) {
    return reply("That link doesn't match the code this address committed on chain. Press \"Link Telegram\" on the site again and use the new link.");
  }
  if (!(await d.db.bindChat(d.sql, chatId, payload.address, hash))) {
    return reply("That link was already used. Press \"Link Telegram\" on the site for a new one.");
  }
  d.log(`chat linked to ${payload.address}`);
  return reply(`Linked to ${payload.address}. Pings for this address's watches arrive here, each citing its block and transaction. /stop unlinks.`);
}

/** Sends that a previous run claimed but never finished (it stopped mid-send). */
export async function retryPending(d: Deps): Promise<number> {
  let n = 0;
  for (const p of await d.db.pendingDeliveries(d.sql)) {
    try {
      const m = await d.tg.send(p.chat_id, p.text);
      await d.db.finishDelivery(d.sql, p.id, { messageId: m.message_id });
      n++;
    } catch (err) {
      await d.db.finishDelivery(d.sql, p.id, { error: (err as Error).message.slice(0, 300) });
    }
  }
  return n;
}
