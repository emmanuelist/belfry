// The relay's store in Neon Postgres (D-006). Every write returns the persisted row.
//
//   relay_state      cursor and Telegram update offset, so a restart resumes where it stopped
//   watches          mirror of the belfry realm's watches (the chain is the source of truth)
//   snapshots        last render of each watched page, with its learned volatile tokens
//   changes          PUBLIC log of detected changes: page, block, tx, lines (no chat ids)
//   telegram_links   PRIVATE: which chats receive pings for which address
//   used_link_codes  each one-time link code binds once
//   deliveries       PRIVATE: one row per ping per chat; the unique key stops double sends

import { neon } from "@neondatabase/serverless";
import type { Watch } from "./core/ping.ts";

export type Sql = ReturnType<typeof neon>;

export function connect(url = process.env.DATABASE_URL): Sql {
  if (!url) throw new Error("DATABASE_URL is not set");
  return neon(url);
}

export async function migrate(sql: Sql): Promise<void> {
  await sql`CREATE TABLE IF NOT EXISTS relay_state (key text PRIMARY KEY, value text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())`;
  await sql`CREATE TABLE IF NOT EXISTS watches (
    id integer PRIMARY KEY, owner text NOT NULL, path text NOT NULL, section text NOT NULL DEFAULT '',
    created_height bigint NOT NULL, active boolean NOT NULL DEFAULT true, synced_at timestamptz NOT NULL DEFAULT now())`;
  await sql`CREATE TABLE IF NOT EXISTS snapshots (
    path text PRIMARY KEY, render text NOT NULL, height bigint NOT NULL,
    volatile jsonb NOT NULL DEFAULT '[]', updated_at timestamptz NOT NULL DEFAULT now())`;
  await sql`CREATE TABLE IF NOT EXISTS changes (
    id bigserial PRIMARY KEY, path text NOT NULL, block bigint NOT NULL, tx_hash text, caller text, func text,
    added jsonb NOT NULL, removed jsonb NOT NULL, detected_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (path, block, tx_hash))`;
  await sql`CREATE TABLE IF NOT EXISTS telegram_links (
    chat_id bigint NOT NULL, address text NOT NULL, linked_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (chat_id, address))`;
  await sql`CREATE TABLE IF NOT EXISTS used_link_codes (code_hash text PRIMARY KEY, address text NOT NULL, used_at timestamptz NOT NULL DEFAULT now())`;
  await sql`CREATE TABLE IF NOT EXISTS deliveries (
    id bigserial PRIMARY KEY, dedupe_key text NOT NULL UNIQUE, watch_id integer NOT NULL, chat_id bigint NOT NULL,
    change_id bigint REFERENCES changes(id), text text NOT NULL, status text NOT NULL DEFAULT 'pending',
    telegram_message_id bigint, error text, created_at timestamptz NOT NULL DEFAULT now(), sent_at timestamptz)`;
}

/* ---------- state ---------- */

export async function getState(sql: Sql, key: string): Promise<string | null> {
  const rows = (await sql`SELECT value FROM relay_state WHERE key = ${key}`) as { value: string }[];
  return rows[0]?.value ?? null;
}

export async function setState(sql: Sql, key: string, value: string): Promise<string> {
  const rows = (await sql`
    INSERT INTO relay_state (key, value) VALUES (${key}, ${value})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()
    RETURNING value`) as { value: string }[];
  return rows[0].value;
}

/* ---------- watches ---------- */

export async function upsertWatch(sql: Sql, w: Watch): Promise<Watch> {
  const rows = (await sql`
    INSERT INTO watches (id, owner, path, section, created_height) VALUES (${w.id}, ${w.owner}, ${w.path}, ${w.section}, ${w.height})
    ON CONFLICT (id) DO UPDATE SET synced_at = now()
    RETURNING id, owner, path, section, created_height AS height`) as Watch[];
  return { ...rows[0], height: Number(rows[0].height) };
}

export async function activeWatches(sql: Sql): Promise<Watch[]> {
  const rows = (await sql`SELECT id, owner, path, section, created_height AS height FROM watches WHERE active ORDER BY id`) as Watch[];
  return rows.map((r) => ({ ...r, height: Number(r.height) }));
}

export async function deactivateWatch(sql: Sql, id: number): Promise<void> {
  await sql`UPDATE watches SET active = false, synced_at = now() WHERE id = ${id}`;
}

/** Empties the watch mirror; used when the relay moves to a new belfry realm, whose ids restart at 1. */
export async function clearWatches(sql: Sql): Promise<number> {
  const rows = (await sql`DELETE FROM watches RETURNING id`) as { id: number }[];
  return rows.length;
}

export async function maxWatchId(sql: Sql): Promise<number> {
  const rows = (await sql`SELECT coalesce(max(id), 0) AS m FROM watches`) as { m: number }[];
  return Number(rows[0].m);
}

/* ---------- snapshots ---------- */

export type Snapshot = { path: string; render: string; height: number; volatile: string[] };

export async function getSnapshot(sql: Sql, path: string): Promise<Snapshot | null> {
  const rows = (await sql`SELECT path, render, height, volatile FROM snapshots WHERE path = ${path}`) as Snapshot[];
  return rows[0] ? { ...rows[0], height: Number(rows[0].height) } : null;
}

export async function saveSnapshot(sql: Sql, s: Snapshot): Promise<Snapshot> {
  const rows = (await sql`
    INSERT INTO snapshots (path, render, height, volatile) VALUES (${s.path}, ${s.render}, ${s.height}, ${JSON.stringify(s.volatile)})
    ON CONFLICT (path) DO UPDATE SET render = EXCLUDED.render, height = EXCLUDED.height, volatile = EXCLUDED.volatile, updated_at = now()
    RETURNING path, render, height, volatile`) as Snapshot[];
  return { ...rows[0], height: Number(rows[0].height) };
}

/* ---------- changes (public) ---------- */

export type Change = { id: number; path: string; block: number; tx_hash: string | null; added: string[]; removed: string[] };

export async function recordChange(
  sql: Sql,
  c: { path: string; block: number; txHash: string | null; caller: string | null; func: string | null; added: string[]; removed: string[] },
): Promise<Change> {
  const rows = (await sql`
    INSERT INTO changes (path, block, tx_hash, caller, func, added, removed)
    VALUES (${c.path}, ${c.block}, ${c.txHash}, ${c.caller}, ${c.func}, ${JSON.stringify(c.added)}, ${JSON.stringify(c.removed)})
    ON CONFLICT (path, block, tx_hash) DO UPDATE SET detected_at = changes.detected_at
    RETURNING id, path, block, tx_hash, added, removed`) as Change[];
  return { ...rows[0], id: Number(rows[0].id), block: Number(rows[0].block) };
}

/* ---------- Telegram links (private) ---------- */

export async function chatsFor(sql: Sql, address: string): Promise<number[]> {
  const rows = (await sql`SELECT chat_id FROM telegram_links WHERE address = ${address}`) as { chat_id: string }[];
  return rows.map((r) => Number(r.chat_id));
}

/** Binds a chat to an address with a one-time code; returns false if the code was used before. */
export async function bindChat(sql: Sql, chatId: number, address: string, codeHash: string): Promise<boolean> {
  const used = (await sql`
    INSERT INTO used_link_codes (code_hash, address) VALUES (${codeHash}, ${address})
    ON CONFLICT (code_hash) DO NOTHING RETURNING code_hash`) as { code_hash: string }[];
  if (!used.length) return false;
  const rows = (await sql`
    INSERT INTO telegram_links (chat_id, address) VALUES (${chatId}, ${address})
    ON CONFLICT (chat_id, address) DO UPDATE SET linked_at = now()
    RETURNING chat_id`) as { chat_id: string }[];
  return rows.length === 1;
}

export async function unbindChat(sql: Sql, chatId: number): Promise<number> {
  const rows = (await sql`DELETE FROM telegram_links WHERE chat_id = ${chatId} RETURNING address`) as { address: string }[];
  return rows.length;
}

/* ---------- deliveries (private) ---------- */

export type Delivery = { id: number; status: string; telegram_message_id: number | null };

/** Claims a delivery slot. Returns null when this ping was already claimed (sent or in flight). */
export async function claimDelivery(
  sql: Sql,
  d: { key: string; watchId: number; chatId: number; changeId: number; text: string },
): Promise<Delivery | null> {
  const rows = (await sql`
    INSERT INTO deliveries (dedupe_key, watch_id, chat_id, change_id, text) VALUES (${d.key}, ${d.watchId}, ${d.chatId}, ${d.changeId}, ${d.text})
    ON CONFLICT (dedupe_key) DO NOTHING
    RETURNING id, status, telegram_message_id`) as Delivery[];
  return rows[0] ? { ...rows[0], id: Number(rows[0].id) } : null;
}

export async function finishDelivery(sql: Sql, id: number, result: { messageId: number } | { error: string }): Promise<Delivery> {
  const rows = (
    "messageId" in result
      ? await sql`UPDATE deliveries SET status = 'sent', telegram_message_id = ${result.messageId}, sent_at = now() WHERE id = ${id} RETURNING id, status, telegram_message_id`
      : await sql`UPDATE deliveries SET status = 'failed', error = ${result.error} WHERE id = ${id} RETURNING id, status, telegram_message_id`
  ) as Delivery[];
  return rows[0];
}

/** Deliveries claimed but never finished (the relay stopped mid-send); retried at start. */
export async function pendingDeliveries(sql: Sql): Promise<{ id: number; chat_id: number; text: string }[]> {
  const rows = (await sql`SELECT id, chat_id, text FROM deliveries WHERE status = 'pending' AND created_at < now() - interval '30 seconds' ORDER BY id`) as {
    id: string;
    chat_id: string;
    text: string;
  }[];
  return rows.map((r) => ({ id: Number(r.id), chat_id: Number(r.chat_id), text: r.text }));
}
