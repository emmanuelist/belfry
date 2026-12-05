// Belfry relay, M0 hello-world: proves the host (Vercel Daemon) can reach the
// onyx RPC and the Neon database, and stay up. Replaced by the real relay in M1.
import { createServer } from "node:http";
import { neon } from "@neondatabase/serverless";

const RPC = process.env.GNO_RPC ?? "https://rpc.onyx.testnets.gno.land";
const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) throw new Error("DATABASE_URL is not set");
const sql = neon(DATABASE_URL);
const instance = `${process.env.HOSTNAME ?? "local"}-${process.pid}`;
const log = (msg: string) => console.log(`${new Date().toISOString()} ${msg}`);

const shutdown = new AbortController();
process.on("SIGTERM", () => shutdown.abort());

async function chainHeight(): Promise<number> {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(`${RPC}/status`, { signal: AbortSignal.timeout(10_000) });
      const body = (await res.json()) as { result: { sync_info: { latest_block_height: string } } };
      return Number(body.result.sync_info.latest_block_height);
    } catch (err) {
      if (attempt >= 5) throw err;
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
}

let healthy = false;
createServer((_req, res) => {
  res.writeHead(healthy ? 200 : 503).end(healthy ? "ok" : "starting");
}).listen(8080);

await sql`CREATE TABLE IF NOT EXISTS relay_heartbeat (
  instance text PRIMARY KEY,
  started_at timestamptz NOT NULL DEFAULT now(),
  beat_at timestamptz NOT NULL DEFAULT now(),
  chain_height bigint NOT NULL
)`;

while (!shutdown.signal.aborted) {
  try {
    const height = await chainHeight();
    const [row] = await sql`
      INSERT INTO relay_heartbeat (instance, chain_height) VALUES (${instance}, ${height})
      ON CONFLICT (instance) DO UPDATE SET beat_at = now(), chain_height = EXCLUDED.chain_height
      RETURNING instance, started_at, beat_at, chain_height`;
    healthy = true;
    log(`beat ${row.instance} onyx height ${row.chain_height}`);
  } catch (err) {
    log(`beat failed: ${(err as Error).message}`);
  }
  await new Promise((r) => setTimeout(r, 60_000)).catch(() => {});
  if (shutdown.signal.aborted) break;
}
log("SIGTERM: stopped");
process.exit(0);
