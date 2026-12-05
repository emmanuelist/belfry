// Reads back what a wallet just wrote to the belfry realm, so the site shows the persisted state
// and never the transaction's hope (AGENTS rule 4):
//   GET /api/realm?owner=g1…&path=gno.land/r/…&section=…  → the owner's watch on that page, or null
//   GET /api/realm?linked=g1…                                → the code hash the address committed
import { BELFRY_REALM, ChainError, parsePagePath, qeval } from "@core/onyx";
import { parseGnoValue, parseWatches, type Watch } from "@core/ping";

const ADDRESS = /^g1[0-9a-z]{38}$/;
const PAGE = 200;

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

async function findWatch(owner: string, path: string, section: string): Promise<{ watch: Watch | null; mine: number }> {
  let after = 0;
  let mine = 0;
  let found: Watch | null = null;
  for (;;) {
    const rows = parseWatches(String(parseGnoValue(await qeval(BELFRY_REALM, `WatchesAfter(${after}, ${PAGE})`))));
    for (const w of rows) {
      if (w.owner !== owner) continue;
      mine++;
      if (w.path === path && w.section === section) found = w;
    }
    if (rows.length < PAGE) return { watch: found, mine };
    after = rows.at(-1)!.id;
  }
}

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  try {
    const linked = q.get("linked");
    if (linked !== null) {
      if (!ADDRESS.test(linked)) return json({ error: "not a g1 address", code: "invalid_address" }, 400);
      const hash = String(parseGnoValue(await qeval(BELFRY_REALM, `LinkedHash(${JSON.stringify(linked)})`)));
      return json({ address: linked, hash });
    }
    const owner = q.get("owner") ?? "";
    if (!ADDRESS.test(owner)) return json({ error: "not a g1 address", code: "invalid_address" }, 400);
    const { path } = parsePagePath(q.get("path") ?? "");
    const section = (q.get("section") ?? "").trim();
    if (section.length > 80) return json({ error: "section is longer than 80 characters", code: "invalid_section" }, 400);
    return json({ owner, path, section, ...(await findWatch(owner, path, section)) });
  } catch (err) {
    const code = err instanceof ChainError ? err.code : "unreachable";
    return json({ error: (err as Error).message, code }, code === "invalid_path" ? 400 : 502);
  }
}
