// What the relay actually delivered, read from its store in Neon (docs/DECISIONS.md D-006). Only
// the public parts: the change (page, block, tx, caller, lines) and when Telegram accepted the
// message, with how many chats received it. Chat ids never leave the database (AGENTS rule 6).

import "server-only";
import { neon } from "@neondatabase/serverless";
import { blockTime } from "@core/onyx";

export type Delivered = {
  path: string;
  block: number;
  txHash: string | null;
  caller: string | null;
  func: string | null;
  added: string[];
  removed: string[];
  /** When the block was made, from onyx. */
  blockAt: string | null;
  /** When the relay saw the change. */
  detectedAt: string;
  /** When Telegram accepted the first message for it. */
  sentAt: string;
  /** How many chats it was sent to. */
  chats: number;
};

type Row = {
  path: string;
  block: string;
  tx_hash: string | null;
  caller: string | null;
  func: string | null;
  added: string[];
  removed: string[];
  detected_at: string | Date;
  sent_at: string | Date;
  chats: string;
};

const iso = (v: string | Date) => (v instanceof Date ? v.toISOString() : new Date(v).toISOString());

/** The newest delivered change on a page, or on one transaction of it. Null when there is none. */
export async function lastDelivery(path: string, txHash?: string): Promise<Delivered | null> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const sql = neon(url);
  const rows = (await sql`
    SELECT c.path, c.block, c.tx_hash, c.caller, c.func, c.added, c.removed, c.detected_at,
           min(d.sent_at) AS sent_at, count(d.id) AS chats
    FROM changes c JOIN deliveries d ON d.change_id = c.id AND d.status = 'sent'
    WHERE c.path = ${path} AND (${txHash ?? null}::text IS NULL OR c.tx_hash = ${txHash ?? null})
    GROUP BY c.id
    ORDER BY c.block DESC, c.id DESC
    LIMIT 1`) as Row[];
  const r = rows[0];
  if (!r) return null;
  const block = Number(r.block);
  const blockAt = await blockTime(block).catch(() => null);
  return {
    path: r.path,
    block,
    txHash: r.tx_hash,
    caller: r.caller,
    func: r.func,
    added: r.added,
    removed: r.removed,
    blockAt,
    detectedAt: iso(r.detected_at),
    sentAt: iso(r.sent_at),
    chats: Number(r.chats),
  };
}

/** When the relay last checked in (its heartbeat row in Neon, written every minute while it runs), or null. */
export async function relayBeat(): Promise<string | null> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const rows = (await neon(url)`SELECT max(beat_at) AS beat_at FROM relay_heartbeat`) as { beat_at: Date | string | null }[];
  const b = rows[0]?.beat_at;
  return b ? iso(b) : null;
}
