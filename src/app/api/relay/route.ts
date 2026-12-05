// Whether the relay is running: its last heartbeat from Neon. The relay writes one a minute while
// it runs, so a beat older than a few minutes means pings are not being sent.
//   GET /api/relay → { beatAt: ISO string | null, now: ISO string }
import { relayBeat } from "@/lib/deliveries";

export async function GET() {
  const headers = { "cache-control": "no-store" };
  try {
    return Response.json({ beatAt: await relayBeat(), now: new Date().toISOString() }, { headers });
  } catch {
    return Response.json({ error: "Couldn't read the relay's status just now.", code: "unreachable" }, { status: 502, headers });
  }
}
