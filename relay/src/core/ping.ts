// Pure pieces shared by the relay and the web app: one section of a page, the ping message a
// watcher receives, the realm's watch list, Gno-formatted values, and the Telegram link payload.

import type { LineDiff } from "./diff.ts";
import { plainInline, plainText } from "./md.ts";
import type { ChainTx, RealmCall } from "./onyx.ts";

/* ---------------- sections ---------------- */

const HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/;

/**
 * The lines under one heading, up to the next heading of the same or a higher level, heading
 * included. Matching ignores case and surrounding space. Returns null when the heading is absent.
 */
export function sectionOf(render: string, heading: string): string | null {
  const want = heading.trim().toLowerCase();
  if (!want) return render;
  const lines = render.split("\n");
  let start = -1;
  let level = 0;
  for (let i = 0; i < lines.length; i++) {
    const m = HEADING.exec(lines[i]);
    if (!m) continue;
    if (start === -1) {
      // A section is named by its plain text ("Prop #46 - …"); the raw heading still matches, for
      // watches made before section names were made plain.
      if (m[2].toLowerCase() === want || plainInline(m[2]).toLowerCase() === want) {
        start = i;
        level = m[1].length;
      }
    } else if (m[1].length <= level) return lines.slice(start, i).join("\n");
  }
  return start === -1 ? null : lines.slice(start).join("\n");
}

/* ---------------- the ping ---------------- */

export type Ping = {
  page: string;
  section: string;
  height: number;
  calls: RealmCall[];
  diff: LineDiff;
  gnoweb: string;
  /** New items from the realm's p/feed (whole-page watches only); shown instead of page lines. */
  items?: FeedItem[];
  /** Set when the sweep found the change by re-reading: no call to this realm in (from, to]. */
  indirect?: { from: number; to: number; txs: ChainTx[] };
};

const fmt = (n: number) => new Intl.NumberFormat("en-US").format(n);
export const MAX_PING_LINES = 12;
const MAX_LINE = 300;
const clip = (l: string) => (l.length > MAX_LINE ? `${l.slice(0, MAX_LINE - 1)}…` : l);

/**
 * The Telegram message for a change, as plain text (no parse mode, so realm text needs no
 * escaping). It always cites the block and the full tx hash so the change can be checked
 * (AGENTS.md rule 9).
 */
export function pingText(p: Ping): string {
  const name = p.page.replace(/^gno\.land/, "");
  const head = `${name}${p.section ? ` · ${plainInline(p.section)}` : ""} changed`;
  const call = p.calls.at(-1);
  const proof = p.indirect
    ? indirectProof(p.indirect)
    : call
    ? [`block ${fmt(call.height)} · tx ${call.hash}`, `${call.func}() by ${call.caller}`]
    : [`block ${fmt(p.height)} · no direct call to this realm; found by re-reading the page`];
  if (p.calls.length > 1) proof.push(`(+${p.calls.length - 1} earlier call${p.calls.length > 2 ? "s" : ""} since the last ping)`);
  const lines = p.items?.length
    ? p.items.map((i) => `+ item #${i.id}: ${clip(i.title + (i.body ? ` — ${i.body}` : ""))}`)
    : [...p.diff.added.map((l) => `+ ${clip(plainText(l))}`), ...p.diff.removed.map((l) => `− ${clip(plainText(l))}`)];
  const shown = lines.slice(0, MAX_PING_LINES);
  if (lines.length > shown.length) shown.push(`… and ${lines.length - shown.length} more lines`);
  return [head, ...proof, "", ...shown, "", p.gnoweb].join("\n");
}

function indirectProof(r: { from: number; to: number; txs: ChainTx[] }): string[] {
  const out = [`found by re-reading the page: no call to this realm in blocks ${fmt(r.from + 1)}–${fmt(r.to)}`];
  const one = r.txs.length === 1 ? r.txs[0] : null;
  if (one) {
    out.push(`block ${fmt(one.height)} · tx ${one.hash}`);
    const what = one.func ? `${one.func}()` : one.kind || "a transaction";
    out.push(`${what}${one.pkg ? ` on ${one.pkg.replace(/^gno\.land/, "")}` : ""}${one.caller ? ` by ${one.caller}` : ""}`);
  } else if (r.txs.length > 1) {
    out.push(`${r.txs.length} transactions in that range, none to this realm`);
  } else {
    out.push("no transactions in that range");
  }
  return out;
}

/* ---------------- p/feed ---------------- */

export type FeedItem = { id: number; height: number; title: string; body: string };

/** The machine form of p/feed's Encode: "id\theight\t\"title\"\t\"body\"" per line. Bad lines are skipped. */
export function parseFeed(text: string): FeedItem[] {
  const out: FeedItem[] = [];
  for (const line of text.split("\n")) {
    const f = line.split("\t");
    if (f.length !== 4) continue;
    const id = Number(f[0]);
    const height = Number(f[1]);
    const q = (s: string) => (s.length >= 2 && s.startsWith('"') && s.endsWith('"') ? unquoteGo(s.slice(1, -1)) : null);
    const title = q(f[2]);
    const body = q(f[3]);
    if (!Number.isSafeInteger(id) || id <= 0 || !Number.isSafeInteger(height) || title === null || body === null) continue;
    out.push({ id, height, title, body });
  }
  return out;
}

/* ---------------- realm values ---------------- */

/** Unquotes a Go string literal body (the realm's qeval output uses Go quoting). */
export function unquoteGo(body: string): string {
  return body.replace(/\\(x[0-9a-fA-F]{2}|u[0-9a-fA-F]{4}|U[0-9a-fA-F]{8}|[0-7]{3}|.)/g, (_, e: string) => {
    switch (e[0]) {
      case "n": return "\n";
      case "t": return "\t";
      case "r": return "\r";
      case "a": return "\x07";
      case "b": return "\b";
      case "f": return "\f";
      case "v": return "\v";
      case "x":
      case "u":
      case "U": return String.fromCodePoint(parseInt(e.slice(1), 16));
      default: return /^[0-7]{3}$/.test(e) ? String.fromCharCode(parseInt(e, 8)) : e;
    }
  });
}

/** Parses a qeval result such as `("text" string)`, `(true bool)` or `(3 int)`. */
export function parseGnoValue(raw: string): string | boolean | number {
  const t = raw.trim();
  const str = /^\("((?:[^"\\]|\\[\s\S])*)" string\)$/.exec(t);
  if (str) return unquoteGo(str[1]);
  const b = /^\((true|false) bool\)$/.exec(t);
  if (b) return b[1] === "true";
  const n = /^\((-?\d+) u?int(?:8|16|32|64)?\)$/.exec(t);
  if (n) return Number(n[1]);
  throw new Error(`unexpected realm value: ${t.slice(0, 120)}`);
}

export type Watch = { id: number; owner: string; height: number; path: string; section: string };

/** The realm's WatchesAfter output: one watch per line, tab-separated. */
export function parseWatches(text: string): Watch[] {
  return text
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map((l) => {
      const [id, owner, height, path, section = ""] = l.split("\t");
      return { id: Number(id), owner, height: Number(height), path, section };
    })
    .filter((w) => Number.isSafeInteger(w.id) && w.id > 0 && /^g1[0-9a-z]{38}$/.test(w.owner) && w.path.startsWith("gno.land/r/"));
}

/* ---------------- Telegram link payload ---------------- */

/**
 * A `t.me/<bot>?start=` payload: `<address>_<code>`. Telegram allows 64 characters of
 * [A-Za-z0-9_-]; a g1 address is 40, so the code is 16 to 23 characters.
 */
export function parseLinkPayload(payload: string): { address: string; code: string } | null {
  const m = /^(g1[0-9a-z]{38})_([A-Za-z0-9-]{16,23})$/.exec(payload.trim());
  return m ? { address: m[1], code: m[2] } : null;
}
