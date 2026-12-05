// The relay's delivery for a page (its newest) or for one transaction on it, from Neon.
//   GET /api/delivery?path=gno.land/r/…[&tx=<base64 hash>] → { delivery: Delivered | null }
import { ChainError, parsePagePath } from "@core/onyx";
import { lastDelivery } from "@/lib/deliveries";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  try {
    const { path } = parsePagePath(q.get("path") ?? "");
    const tx = q.get("tx");
    if (tx !== null && !/^[A-Za-z0-9+/]{43}=$/.test(tx)) return json({ error: "not a transaction hash", code: "invalid_tx" }, 400);
    return json({ delivery: await lastDelivery(path, tx ?? undefined) });
  } catch (err) {
    if (err instanceof ChainError) return json({ error: err.message, code: err.code }, 400);
    return json({ error: "Couldn't read the relay's deliveries just now.", code: "unreachable" }, 502);
  }
}
