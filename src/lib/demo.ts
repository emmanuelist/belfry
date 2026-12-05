// The first screen's live object, read on the server so it is in the first HTML (DESIGN-RULES
// section 15): the demo realm's page, its height, every call since it went live, and the tokens
// that move on their own. Cached about once a minute; the client takes over and polls.

import { cacheLife } from "next/cache";
import { learnVolatile } from "@core/diff";
import { callsTo, chainHeight, DEMO_LIVE_AT, DEMO_PAGE, ONYX, parsePagePath, renderPage, type RealmCall } from "@core/onyx";
import { lastDelivery, type Delivered } from "./deliveries";

export type PageRead = {
  page: string;
  height: number;
  render: string;
  /** Keys from learnVolatile; serialisable. */
  volatile: string[];
  calls: RealmCall[];
  liveAt: number;
  readAt: string;
};

/** The page read, plus the relay's newest delivery for it (null when none, or when Neon didn't answer). */
export type DemoState = { ok: true; read: PageRead; delivery: Delivered | null } | { ok: false; error: string; readAt: string };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Two renders one block apart, with no call to the realm between them, tell us which tokens move
 * on their own (docs/CONTEXT.md, Traps: mask volatile tokens learned from no-tx samples).
 */
export async function readPage(page: string, liveAt: number): Promise<PageRead> {
  const { pkg } = parsePagePath(page);
  const h0 = await chainHeight();
  const r0 = await renderPage(page);
  let h1 = h0;
  for (let i = 0; i < 12 && h1 === h0; i++) {
    await sleep(1000);
    h1 = await chainHeight(ONYX, i + 1);
  }
  const r1 = h1 > h0 ? await renderPage(page, ONYX, 1) : r0;
  const calls = await callsTo(pkg, liveAt);
  const between = calls.some((c) => c.height >= h0 && c.height <= h1);
  const volatile = h1 > h0 && !between ? [...learnVolatile(r0, r1)] : [];
  return { page, height: h1, render: r1, volatile, calls, liveAt, readAt: new Date().toISOString() };
}

export async function readDemo(): Promise<DemoState> {
  "use cache";
  // Refresh at most once a minute, but keep serving the last read for up to 30 days while a fresh
  // one renders in the background: a fresh read waits for a new block (up to ~12 s), and a visitor
  // after a quiet hour must not wait for it. The browser goes live within a second either way.
  cacheLife({ stale: 60, revalidate: 60, expire: 60 * 60 * 24 * 30 });
  try {
    const [read, delivery] = await Promise.all([readPage(DEMO_PAGE, DEMO_LIVE_AT), lastDelivery(DEMO_PAGE).catch(() => null)]);
    return { ok: true, read, delivery };
  } catch (err) {
    return { ok: false, error: (err as Error).message, readAt: new Date().toISOString() };
  }
}
