// Belfry relay v1 (Vercel Daemon, D-006). Four loops, each of which survives errors and stops on
// SIGTERM:
//   tick      every 3 s: cursor → indexer height, re-render touched pages, ping linked chats
//   watches   every 30 s: mirror new watches from the belfry realm (removed ones every 5 min)
//   sweep     every 60 s: re-read untouched pages; learn volatile tokens, ping indirect changes
//   bot       long-polls Telegram for /start <address>_<code> and /stop
// A heartbeat row in Neon (relay_heartbeat) and an HTTP 200 on :8080 show it is alive.

import { createServer } from "node:http";
import { callsTo, chainHeight, indexedHeight, qeval, renderPage, txsBetween } from "./core/onyx.ts";
import * as db from "./db.ts";
import { handleUpdate, retryPending, sweep, syncWatches, tick, type Deps } from "./relay.ts";
import { telegram } from "./telegram.ts";

const log = (msg: string) => console.log(`${new Date().toISOString()} ${msg}`);
const shutdown = new AbortController();
process.on("SIGTERM", () => shutdown.abort());
process.on("SIGINT", () => shutdown.abort());

const sql = db.connect();
const tg = telegram();
const deps: Deps = {
  sql,
  db,
  chain: { height: () => chainHeight(), indexed: () => indexedHeight(), render: (p) => renderPage(p), calls: (pkg, after) => callsTo(pkg, after), txs: (a, b) => txsBetween(a, b), qeval: (pkg, e) => qeval(pkg, e) },
  tg,
  log,
  siteUrl: process.env.SITE_URL ?? "https://belfry-sandy.vercel.app",
};

let healthy = false;
const health = createServer((_req, res) => void res.writeHead(healthy ? 200 : 503).end(healthy ? "ok" : "starting")).listen(8080);

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    const t = setTimeout(resolve, ms);
    shutdown.signal.addEventListener("abort", () => (clearTimeout(t), resolve()), { once: true });
  });

/** Runs `step` every `ms` until shutdown; an error is logged and the loop carries on. */
async function every(name: string, ms: number, step: (n: number) => Promise<unknown>) {
  for (let n = 0; !shutdown.signal.aborted; n++) {
    try {
      await step(n);
    } catch (err) {
      log(`${name} failed: ${(err as Error).message}`);
    }
    await wait(ms);
  }
}

async function bot() {
  // Update ids belong to one bot, so the cursor is kept per bot: a new token starts from its own first
  // update instead of waiting past the old bot's ids. The part before ":" is the bot's public user id.
  const key = `tg_offset:${(process.env.TELEGRAM_BOT_TOKEN ?? "").split(":")[0]}`;
  let offset = Number((await db.getState(sql, key)) ?? 0);
  while (!shutdown.signal.aborted) {
    try {
      const updates = await tg.updates(offset, 25);
      for (const u of updates) {
        try {
          await handleUpdate(deps, u);
        } catch (err) {
          log(`update ${u.update_id} failed: ${(err as Error).message}`);
        }
        offset = u.update_id + 1;
        await db.setState(sql, key, String(offset));
      }
    } catch (err) {
      log(`bot poll failed: ${(err as Error).message}`);
      await wait(3000);
    }
  }
}

async function heartbeat() {
  await sql`CREATE TABLE IF NOT EXISTS relay_heartbeat (
    instance text PRIMARY KEY, started_at timestamptz NOT NULL DEFAULT now(),
    beat_at timestamptz NOT NULL DEFAULT now(), chain_height bigint NOT NULL)`;
  const instance = `relay-${process.pid}-${Date.now().toString(36)}`;
  await every("heartbeat", 60_000, async () => {
    const h = await chainHeight();
    await sql`INSERT INTO relay_heartbeat (instance, chain_height) VALUES (${instance}, ${h})
      ON CONFLICT (instance) DO UPDATE SET beat_at = now(), chain_height = EXCLUDED.chain_height`;
  });
}

await db.migrate(sql);
const me = await tg.me();
log(`relay v1 up as @${me.username}`);
await syncWatches(deps, true);
const retried = await retryPending(deps);
if (retried) log(`retried ${retried} unfinished deliveries`);
healthy = true;

await Promise.all([
  every("tick", 3000, () => tick(deps)),
  every("watches", 30_000, (n) => syncWatches(deps, n % 10 === 0)),
  every("sweep", 60_000, () => sweep(deps)),
  bot(),
  heartbeat(),
]);
health.close();
log("stopped");
process.exit(0);
