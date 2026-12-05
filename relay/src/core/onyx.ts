// Chain reads shared by the relay and the web app: render a realm page, read the height, list the
// transactions that called a realm. Every call retries with backoff, because the onyx RPC and
// indexer drop connections (docs/CONTEXT.md, Traps). Exact call forms are recorded in
// docs/CONTEXT.md, "Chain calls we use".

export type Network = { rpc: string; indexer: string; gnoweb: string; chainId: string };

export const ONYX: Network = {
  rpc: "https://rpc.onyx.testnets.gno.land",
  indexer: "https://indexer.onyx.testnets.gno.land/graphql/query",
  gnoweb: "https://onyx.testnets.gno.land",
  chainId: "onyx-1",
};

/** The page every surface shows by default: bellboard, a village notice board (gno/r/bellboard). */
export const DEMO_PAGE = "gno.land/r/g1hfk4wkyjvczxhccccvtyvrhtddhqx2p5esvw0a/bellboard";

/** Height at which the demo realm was added (addpkg at 1,646,252, tx PLAHdQGs…; D-016). */
export const DEMO_LIVE_AT = 1646252;

export const MAX_PATH = 256;
export const MAX_RENDER_BYTES = 256 * 1024;
const PATH_RE = /^gno\.land\/r\/[a-z0-9_]+(?:\/[a-z0-9_]+)*(?::[^\s]*)?$/;

export type ChainErrorCode = "invalid_path" | "unknown_realm" | "too_large" | "unreachable" | "bad_response";

export class ChainError extends Error {
  readonly code: ChainErrorCode;
  constructor(message: string, code: ChainErrorCode) {
    super(message);
    this.code = code;
  }
}

/** Validates a render path: `gno.land/r/<name>[/<name>...][:<subpath>]`. */
export function parsePagePath(input: string): { pkg: string; sub: string; path: string } {
  const path = input.trim().replace(/^https?:\/\/[^/]+\//, "gno.land/");
  if (!path || path.length > MAX_PATH || !PATH_RE.test(path))
    throw new ChainError("Expected a realm path like gno.land/r/gov/dao or gno.land/r/gov/dao:proposals", "invalid_path");
  const colon = path.indexOf(":");
  return colon === -1 ? { pkg: path, sub: "", path } : { pkg: path.slice(0, colon), sub: path.slice(colon + 1), path };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** fetch with timeout and up to five attempts; 5xx and network errors retry, 4xx does not. */
export async function fetchRetry(url: string, init: RequestInit = {}, attempts = 5): Promise<Response> {
  let last: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, { ...init, signal: AbortSignal.timeout(10_000) });
      if (res.status < 500) return res;
      last = new Error(`HTTP ${res.status}`);
    } catch (err) {
      last = err;
    }
    if (i < attempts - 1) await sleep(400 * 2 ** i);
  }
  throw new ChainError(`unreachable: ${(last as Error)?.message ?? last}`, "unreachable");
}

// `read` makes repeated reads distinct requests: inside a React server render, identical GET
// fetches are memoized, so a second read would otherwise return the first response.
const readInit = (read?: number): RequestInit => (read === undefined ? {} : { headers: { "x-belfry-read": String(read) } });

export async function chainHeight(net: Network = ONYX, read?: number): Promise<number> {
  const body = (await (await fetchRetry(`${net.rpc}/status`, readInit(read))).json()) as {
    result?: { sync_info?: { latest_block_height?: string } };
  };
  const h = Number(body.result?.sync_info?.latest_block_height);
  if (!Number.isSafeInteger(h) || h <= 0) throw new ChainError("status without a height", "bad_response");
  return h;
}

const hex = (s: string) => Array.from(new TextEncoder().encode(s), (b) => b.toString(16).padStart(2, "0")).join("");

function fromBase64(b64: string): string {
  const bin = atob(b64);
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

/**
 * The page's markdown as `vm/qrender` returns it now. A realm without Render returns "" (valid).
 * Unknown or still-inert packages throw `unknown_realm`.
 */
export async function renderPage(pagePath: string, net: Network = ONYX, read?: number): Promise<string> {
  const { pkg, sub } = parsePagePath(pagePath);
  const url = `${net.rpc}/abci_query?path=%22vm/qrender%22&data=0x${hex(`${pkg}:${sub}`)}`;
  const body = (await (await fetchRetry(url, readInit(read))).json()) as {
    result?: { response?: { ResponseBase?: { Data?: string | null; Error?: unknown; Log?: string } } };
  };
  const base = body.result?.response?.ResponseBase;
  if (!base) throw new ChainError("qrender without a response", "bad_response");
  if (base.Error) {
    const text = JSON.stringify(base.Error) + (base.Log ?? "");
    if (/InvalidPkgPath|not found|unknown/i.test(text)) throw new ChainError(`no live realm at ${pkg}`, "unknown_realm");
    throw new ChainError(`qrender error: ${text.slice(0, 200)}`, "bad_response");
  }
  const data = base.Data ?? "";
  if (data.length > (MAX_RENDER_BYTES * 4) / 3 + 4) throw new ChainError("page larger than 256 KiB", "too_large");
  return data ? fromBase64(data) : "";
}

export type RealmCall = { hash: string; height: number; caller: string; func: string; args: string[] };

/** Direct MsgCalls to a realm after a height, oldest first. MsgRun and cross-realm effects need the sweep (M2). */
export async function callsTo(pkg: string, after: number, net: Network = ONYX, limit = 100): Promise<RealmCall[]> {
  if (!PATH_RE.test(pkg) || pkg.includes(":")) throw new ChainError("bad package path", "invalid_path");
  const query = `{ getTransactions(where:{ block_height:{gt:${Math.floor(after)}}, messages:{ value:{ MsgCall:{ pkg_path:{ eq:${JSON.stringify(pkg)} } } } } }, limit:${limit}){ hash block_height messages{ value{ ... on MsgCall{ caller func pkg_path args } } } } }`;
  const res = await fetchRetry(net.indexer, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query }),
  });
  const body = (await res.json()) as {
    data?: { getTransactions?: { hash: string; block_height: number; messages: { value: Record<string, unknown> }[] }[] };
    errors?: { message: string }[];
  };
  if (body.errors?.length) throw new ChainError(`indexer: ${body.errors[0].message}`, "bad_response");
  const out: RealmCall[] = [];
  for (const tx of body.data?.getTransactions ?? []) {
    for (const { value } of tx.messages) {
      if (value.pkg_path !== pkg) continue;
      out.push({
        hash: tx.hash,
        height: tx.block_height,
        caller: String(value.caller ?? ""),
        func: String(value.func ?? ""),
        args: Array.isArray(value.args) ? value.args.map(String) : [],
      });
    }
  }
  return out.sort((a, b) => a.height - b.height);
}

/** Any transaction in a block range, summarised by its first message. Used to explain an indirect change. */
export type ChainTx = { hash: string; height: number; kind: string; caller: string; func: string; pkg: string };

/**
 * Every transaction with after < height <= upTo, oldest first (verified on onyx 2026-12-05: the
 * belltower Ring at 1641898 comes back with typeUrl "exec"). The sweep cites the one transaction
 * when a range holds exactly one.
 */
export async function txsBetween(after: number, upTo: number, net: Network = ONYX, limit = 100): Promise<ChainTx[]> {
  const lo = Math.floor(after);
  const hi = Math.floor(upTo);
  if (!(hi > lo)) return [];
  const query = `{ getTransactions(where:{ block_height:{gt:${lo}, lt:${hi + 1}} }, limit:${limit}){ hash block_height messages{ typeUrl value{ ... on MsgCall{ caller func pkg_path } ... on MsgRun{ caller package{ path } } ... on MsgAddPackage{ creator package{ path } } } } } }`;
  const res = await fetchRetry(net.indexer, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query }),
  });
  const body = (await res.json()) as {
    data?: { getTransactions?: { hash: string; block_height: number; messages: { typeUrl?: string; value: Record<string, unknown> }[] }[] };
    errors?: { message: string }[];
  };
  if (body.errors?.length) throw new ChainError(`indexer: ${body.errors[0].message}`, "bad_response");
  return (body.data?.getTransactions ?? [])
    .map((tx) => {
      const m = tx.messages[0] ?? { value: {} };
      const v = m.value ?? {};
      const pkgObj = v.package as { path?: string } | undefined;
      return {
        hash: tx.hash,
        height: tx.block_height,
        kind: String(m.typeUrl ?? ""),
        caller: String(v.caller ?? v.creator ?? ""),
        func: String(v.func ?? ""),
        pkg: String(v.pkg_path ?? pkgObj?.path ?? ""),
      };
    })
    .sort((a, b) => a.height - b.height);
}

/** A transaction on gnoscan (verified 2026-12-05 with the E-008 Post: block, func and fee shown). */
export const gnoscanTx = (hash: string, net: Network = ONYX) =>
  `https://gnoscan.io/transactions/details?txhash=${encodeURIComponent(hash)}&chainId=${net.chainId}`;

export const gnowebUrl = (pagePath: string, net: Network = ONYX) => `${net.gnoweb}${pagePath.replace(/^gno\.land/, "")}`;

/** The highest block the indexer has processed; the relay never reads calls past it. */
export async function indexedHeight(net: Network = ONYX): Promise<number> {
  const res = await fetchRetry(net.indexer, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query: "{ latestBlockHeight }" }),
  });
  const body = (await res.json()) as { data?: { latestBlockHeight?: number } };
  const h = Number(body.data?.latestBlockHeight);
  if (!Number.isSafeInteger(h) || h <= 0) throw new ChainError("indexer without a height", "bad_response");
  return h;
}

/**
 * Evaluates a read-only expression in a realm (`vm/qeval`), e.g. `WatchesAfter(0, 200)`, and
 * returns the raw Gno-formatted result such as `("text" string)`. Parse it with parseGnoValue.
 */
export async function qeval(pkg: string, expr: string, net: Network = ONYX): Promise<string> {
  if (!PATH_RE.test(pkg) || pkg.includes(":")) throw new ChainError("bad package path", "invalid_path");
  const url = `${net.rpc}/abci_query?path=%22vm/qeval%22&data=0x${hex(`${pkg}.${expr}`)}`;
  const body = (await (await fetchRetry(url)).json()) as {
    result?: { response?: { ResponseBase?: { Data?: string | null; Error?: unknown; Log?: string } } };
  };
  const base = body.result?.response?.ResponseBase;
  if (!base) throw new ChainError("qeval without a response", "bad_response");
  if (base.Error) throw new ChainError(`qeval error: ${(base.Log ?? JSON.stringify(base.Error)).slice(0, 200)}`, "bad_response");
  return base.Data ? fromBase64(base.Data) : "";
}

/** When a block was made: `/block?height=N` → result.block.header.time (RFC 3339, nanoseconds). */
export async function blockTime(height: number, net: Network = ONYX): Promise<string> {
  if (!Number.isSafeInteger(height) || height <= 0) throw new ChainError("bad height", "bad_response");
  const body = (await (await fetchRetry(`${net.rpc}/block?height=${height}`)).json()) as {
    result?: { block?: { header?: { time?: string } } };
  };
  const t = body.result?.block?.header?.time;
  if (!t || Number.isNaN(Date.parse(t))) throw new ChainError("block without a time", "bad_response");
  return t;
}

/** The Belfry subscription realm on onyx (E-004). */
export const BELFRY_REALM = "gno.land/r/g1hfk4wkyjvczxhccccvtyvrhtddhqx2p5esvw0a/belfry/v1";
