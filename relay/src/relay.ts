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
import { BELFRY_REALM, gnowebUrl, parsePagePath, type ChainTx, type RealmCall } from "./core/onyx.ts";
import { parseFeed, parseGnoValue, parseLinkPayload, parseWatches, pingText, sectionOf, type FeedItem, type Watch } from "./core/ping.ts";
import type * as Db from "./db.ts";
import type { Update } from "./telegram.ts";

export type Chain = {
  height(): Promise<number>;
  indexed(): Promise<number>;
  render(path: string): Promise<string>;
  calls(pkg: string, after: number): Promise<RealmCall[]>;
  /** Every transaction with after < height <= upTo (the sweep's explanation of an indirect change). */
  txs(after: number, upTo: number): Promise<ChainTx[]>;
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

const FEED_PAGE = 50;

/**
 * Items the realm published through p/feed after `sinceHeight`, or null when it has no feed (or
 * the read failed: the ping then falls back to page lines, so nothing is lost). The last item id
 * seen is kept per realm so long feeds are read page by page from where the relay left off.
 */
export async function newFeedItems(d: Deps, pkg: string, sinceHeight: number): Promise<FeedItem[] | null> {
  const key = `feed:${pkg}`;
  let after = Number((await d.db.getState(d.sql, key)) ?? 0) || 0;
  const all: FeedItem[] = [];
  try {
    for (;;) {
      const items = parseFeed(String(parseGnoValue(await d.chain.qeval(pkg, `FeedSince(${after})`))));
      all.push(...items);
      if (items.length < FEED_PAGE) break;
      after = items.at(-1)!.id;
    }
  } catch (err) {
    const msg = (err as Error).message;
    if (!/FeedSince not declared/.test(msg)) d.log(`feed read on ${pkg} failed, using page lines: ${msg.slice(0, 120)}`);
    return null;
  }
  if (all.length) await d.db.setState(d.sql, key, String(all.at(-1)!.id));
  return all.filter((i) => i.height > sinceHeight);
}

/**
 * The mirror learns of an Unwatch on its next removal check; the chain knows now. Asked once per
 * watch per change, so an Unwatch stops pings at once. A failed read sends anyway: losing a ping
 * is worse than a late one.
 */
async function stillWatched(d: Deps, w: Watch): Promise<boolean> {
  try {
    if (parseGnoValue(await d.chain.qeval(BELFRY_REALM, `WatchExists(${w.id})`)) === false) {
      await d.db.deactivateWatch(d.sql, w.id);
      d.log(`watch ${w.id} was removed on chain; not pinged`);
      return false;
    }
  } catch (err) {
    d.log(`WatchExists(${w.id}) failed, sending anyway: ${(err as Error).message.slice(0, 120)}`);
  }
  return true;
}

/** Sends one change to every chat of every watch whose section changed. Returns messages sent. */
async function deliver(
  d: Deps,
  path: string,
  watches: Watch[],
  prev: string,
  next: string,
  vol: Volatile,
  changeId: number,
  keyTail: string,
  text: (w: Watch, diff: LineDiff) => string,
): Promise<number> {
  let sent = 0;
  for (const w of watches) {
    const diff = sectionDiff(prev, next, w.section, vol);
    if (!diff || !changed(diff)) continue;
    if (!(await stillWatched(d, w))) continue;
    const body = text(w, diff);
    for (const chatId of await d.db.chatsFor(d.sql, w.owner)) {
      const claim = await d.db.claimDelivery(d.sql, { key: `${w.id}:${chatId}:${keyTail}`, watchId: w.id, chatId, changeId, text: body });
      if (!claim) continue;
      try {
        const msg = await d.tg.send(chatId, body);
        await d.db.finishDelivery(d.sql, claim.id, { messageId: msg.message_id });
        sent++;
      } catch (err) {
        await d.db.finishDelivery(d.sql, claim.id, { error: (err as Error).message.slice(0, 300) });
        d.log(`delivery ${claim.id} failed: ${(err as Error).message}`);
      }
    }
  }
  return sent;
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

  const items = !parsePagePath(path).sub && watches.some((w) => !w.section) ? await newFeedItems(d, parsePagePath(path).pkg, snap.height) : null;
  const sent = await deliver(d, path, watches, snap.render, render, vol, change.id, last.hash, (w, diff) =>
    pingText({ page: path, section: w.section, height: last.height, calls, diff, gnoweb: gnowebUrl(path), items: w.section ? undefined : (items ?? undefined) }),
  );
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

/**
 * Re-reads watched pages that no call to their own realm has touched since their snapshot. A page
 * can change without one: a call to another realm it reads from, a MsgRun, or time. Numbers that
 * move across a range with no transaction at all are learned as volatile; any other change pings,
 * saying it was found by re-reading and citing the range, and its one transaction when there is one.
 */
export async function sweep(d: Deps): Promise<number> {
  const watches = await d.db.activeWatches(d.sql);
  let sent = 0;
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
    // it hasn't seen yet would look like an indirect change.
    if ((await d.chain.indexed()) < height) continue;
    if ((await d.chain.calls(pkg, snap.height)).some((c) => c.height <= height)) continue; // tick handles it
    const vol = new Set(snap.volatile);
    const diff = diffLines(snap.render, render, vol);
    if (!changed(diff)) {
      await d.db.saveSnapshot(d.sql, { ...snap, render, height });
      continue;
    }
    const txs = await d.chain.txs(snap.height, height);
    if (onlyNumbersMoved(diff) && txs.length === 0) {
      const learned = learnVolatile(snap.render, render, vol);
      d.log(`learned ${learned.size - vol.size} volatile token(s) on ${path}`);
      await d.db.saveSnapshot(d.sql, { path, render, height, volatile: [...learned] });
      continue;
    }
    const one = txs.length === 1 ? txs[0] : null;
    const change = await d.db.recordChange(d.sql, {
      path,
      block: one?.height ?? height,
      txHash: one?.hash ?? null,
      caller: one?.caller || null,
      func: null, // no call to this page's realm: the slip says it was found by re-reading
      added: diff.added,
      removed: diff.removed,
    });
    d.log(`indirect change on ${path} in ${snap.height + 1}-${height} (${txs.length} tx): +${diff.added.length} -${diff.removed.length}`);
    // A watch created after the last read does not get pinged for this change.
    const eligible = watches.filter((w) => w.path === path && w.height <= snap.height);
    const indirect = { from: snap.height, to: height, txs };
    const items = !parsePagePath(path).sub && eligible.some((w) => !w.section) ? await newFeedItems(d, pkg, snap.height) : null;
    sent += await deliver(d, path, eligible, snap.render, render, vol, change.id, one?.hash ?? `range:${snap.height}-${height}`, (w, sdiff) =>
      pingText({ page: path, section: w.section, height, calls: [], diff: sdiff, gnoweb: gnowebUrl(path), indirect, items: w.section ? undefined : (items ?? undefined) }),
    );
    await d.db.saveSnapshot(d.sql, { path, render, height, volatile: [...vol] });
  }
  return sent;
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
  if (!stored) {
    return reply(`This address has no link code on chain. Watch a page at ${d.siteUrl}, press "Link Telegram", and use the link it gives you.`);
  }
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
