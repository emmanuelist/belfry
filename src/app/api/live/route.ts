// What the landing polls: the current height and render of one realm page, and on request the
// calls to that realm after a height. Reads onyx at request time (no cache): the page goes live
// from here. Every path is validated before anything is sent to the chain.

import { callsTo, ChainError, chainHeight, parsePagePath, renderPage } from "@core/onyx";

const STATUS: Record<ChainError["code"], number> = {
  invalid_path: 400,
  unknown_realm: 404,
  too_large: 413,
  unreachable: 502,
  bad_response: 502,
};

export async function GET(request: Request) {
  const url = new URL(request.url);
  try {
    const { pkg, path } = parsePagePath(url.searchParams.get("path") ?? "");
    const after = url.searchParams.get("calls_after");
    const [height, render, calls] = await Promise.all([
      chainHeight(),
      renderPage(path),
      after !== null && /^\d+$/.test(after) ? callsTo(pkg, Number(after)) : Promise.resolve(undefined),
    ]);
    return Response.json(
      { page: path, height, render, calls, readAt: new Date().toISOString() },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (err) {
    if (err instanceof ChainError)
      return Response.json({ error: err.message, code: err.code }, { status: STATUS[err.code] });
    return Response.json({ error: "Something went wrong reading the chain.", code: "internal" }, { status: 500 });
  }
}
