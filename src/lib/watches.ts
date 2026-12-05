// Every watch in the belfry realm, read from chain (the source of truth for subscriptions).
// Used by the homepage directory and by /api/realm for one owner's watches.
import "server-only";
import { cacheLife } from "next/cache";
import { BELFRY_REALM, DEMO_PAGE, qeval } from "@core/onyx";
import { parseGnoValue, parseWatches, type Watch } from "@core/ping";
import { OWN_NAMESPACE as OWN } from "@/lib/short";

const PAGE = 200;

export async function allWatches(): Promise<Watch[]> {
  const out: Watch[] = [];
  let after = 0;
  for (;;) {
    const rows = parseWatches(String(parseGnoValue(await qeval(BELFRY_REALM, `WatchesAfter(${after}, ${PAGE})`))));
    out.push(...rows);
    if (rows.length < PAGE) return out;
    after = rows.at(-1)!.id;
  }
}

export type DirectoryRow = { path: string; watches: number; watchers: number; since: number };

/** Watched pages, most watched first: how many watches and distinct addresses, and the first watch's block. */
export function directory(all: Watch[]): DirectoryRow[] {
  const by = new Map<string, { n: number; owners: Set<string>; since: number }>();
  for (const w of all) {
    const r = by.get(w.path) ?? { n: 0, owners: new Set(), since: w.height };
    r.n++;
    r.owners.add(w.owner);
    r.since = Math.min(r.since, w.height);
    by.set(w.path, r);
  }
  return [...by]
    .map(([path, r]) => ({ path, watches: r.n, watchers: r.owners.size, since: r.since }))
    .sort((a, b) => b.watches - a.watches || a.since - b.since);
}


/**
 * The pages offered as one-tap previews: the demo page first, then realms outside a personal
 * namespace (gov/dao and the like, which a visitor recognises), then the rest, newest watch first.
 */
export function chipPaths(rows: DirectoryRow[], demo: string, n = 4): string[] {
  const rank = (r: DirectoryRow) => (r.path === demo ? 0 : OWN.test(r.path) ? 2 : 1);
  return [...rows]
    .sort((a, b) => rank(a) - rank(b) || b.since - a.since)
    .map((r) => r.path)
    .slice(0, n);
}


export type WatchSummary =
  | { ok: true; total: number; addresses: number; rows: DirectoryRow[]; demoWatch: Watch | null; readAt: string }
  | { ok: false; readAt: string };

/** The homepage's directory: cached about a minute, like the stage's read. */
export async function readWatchSummary(): Promise<WatchSummary> {
  "use cache";
  // As the stage's read (src/lib/demo.ts): refresh in the background, never make a visitor wait.
  cacheLife({ stale: 60, revalidate: 60, expire: 60 * 60 * 24 * 30 });
  const readAt = new Date().toISOString();
  try {
    const all = await allWatches();
    const onDemo = all.filter((w) => w.path === DEMO_PAGE);
    return {
      ok: true,
      total: all.length,
      addresses: new Set(all.map((w) => w.owner)).size,
      rows: directory(all),
      demoWatch: onDemo.at(-1) ?? null,
      readAt,
    };
  } catch {
    return { ok: false, readAt };
  }
}
