// Below the first screen: how Belfry works, the pages being watched now, and what you're trusting.
// Server-rendered from the same reads as the stage (chain, indexer, the relay's log); nothing here is
// written by hand except the words around the values.

import Link from "next/link";
import { plainText } from "@core/md";
import { maskLine } from "@core/diff";
import { BELFRY_REALM, DEMO_LIVE_AT, DEMO_PAGE, gnoscanTx, gnowebUrl } from "@core/onyx";
import type { DemoState } from "@/lib/demo";
import type { WatchSummary } from "@/lib/watches";
import { lag } from "@/components/stage/message";
import site from "@/lib/site.json";
import s from "./home.module.css";

const fmt = (n: number) => new Intl.NumberFormat("en-US").format(n);
const who = (a: string) => `${a.slice(0, 8)}…${a.slice(-4)}`;
/** gno.land/r/g1hfk4…/bellspike: long addresses in a path shortened, the rest kept. */
const tail = (path: string) =>
  path
    .replace(/^gno\.land\//, "")
    .split("/")
    .map((p) => (/^g1[0-9a-z]{38}$/.test(p) ? `${p.slice(0, 7)}…` : p))
    .join("/");

/**
 * The line whose number moves by itself. From the learned mask when the server's read learned one;
 * otherwise the line carrying the chain height (within a few blocks of the read), masked the same way.
 */
function movingLine(render: string, volatile: Set<string>, height: number): [string, string] | null {
  const lines = render.split("\n");
  const learned = lines.find((l) => maskLine(l, volatile) !== l);
  if (learned) return [learned.trim(), maskLine(learned, volatile).trim()];
  for (const l of lines) {
    const m = l.match(/\d{5,}/g)?.find((n) => Math.abs(Number(n) - height) <= 3);
    if (m) return [l.trim(), l.replace(m, "#").trim()];
  }
  return null;
}

export function Home({ demo, watches }: { demo: DemoState; watches: WatchSummary }) {
  const read = demo.ok ? demo.read : null;
  const delivery = demo.ok ? demo.delivery : null;
  const volatile = new Set(read?.volatile ?? []);
  const moving = read ? movingLine(read.render, volatile, read.height) : null;
  const quiet = read ? Math.max(0, read.height - (read.liveAt ?? DEMO_LIVE_AT) - read.calls.length) : null;
  const w = watches.ok ? watches.demoWatch : null;
  const secs = delivery ? lag(delivery) : null;

  return (
    <div className={s.home}>
      <section className={s.section} aria-labelledby="how">
        <h2 id="how" className={s.h2}>
          How it rings
        </h2>
        <ol className={s.steps}>
          <li className={s.step}>
            <span className={`${s.num} ${s.numOk}`} aria-hidden="true">
              I
            </span>
            <div className={s.stepBody}>
              <h3 className={s.h3}>You watch a page</h3>
              <p>
                One transaction to the Belfry realm records the page and your address on chain: the whole page, or one
                section of it. Then you link a Telegram chat with a one-time code.
              </p>
              {w ? (
                <p className={s.specimen}>
                  <span className={s.k}>Watch</span>(&quot;…/{w.path.split("/").pop()}&quot;
                  {w.section ? `, "${w.section}"` : ""}) <span className={s.arrow}>→</span>{" "}
                  <span className={s.ok}>
                    watch #{w.id} at block {fmt(w.height)} by <span className={s.nw}>{who(w.owner)}</span>
                  </span>
                </p>
              ) : null}
            </div>
          </li>
          <li className={s.step}>
            <span className={`${s.num} ${s.numNoise}`} aria-hidden="true">
              II
            </span>
            <div className={s.stepBody}>
              <h3 className={s.h3}>Belfry reads it every block</h3>
              <p>
                Realm pages re-render with the chain, so some numbers move on every block. Belfry learns which ones move
                on their own and masks them, so they never ring.
              </p>
              {moving ? (
                <p className={s.specimen}>
                  <span className={s.noise}>{moving[0]}</span> <span className={s.arrow}>→</span>{" "}
                  <span className={s.noise}>{moving[1]}</span> <span className={s.masked}>masked</span>
                  {quiet !== null ? (
                    <span className={s.note}>{fmt(quiet)} blocks on the demo page where only this moved</span>
                  ) : null}
                </p>
              ) : null}
            </div>
          </li>
          <li className={s.step}>
            <span className={`${s.num} ${s.numLit}`} aria-hidden="true">
              III
            </span>
            <div className={s.stepBody}>
              <h3 className={s.h3}>A line changes, and you get the line</h3>
              <p>
                When a transaction changes what the page says, the relay sends you the added and removed lines, citing
                the block and the transaction so you can check it.
              </p>
              {delivery ? (
                <p className={s.specimen}>
                  <span className={s.lit}>+ {plainText(delivery.added[0] ?? "")}</span>
                  <span className={s.note}>
                    block {fmt(delivery.block)}
                    {secs ? `, sent ${secs} s after it` : ""}
                    {delivery.txHash ? (
                      <>
                        {" · "}
                        <a href={gnoscanTx(delivery.txHash)} target="_blank" rel="noopener noreferrer">
                          the transaction
                        </a>
                      </>
                    ) : null}
                  </span>
                </p>
              ) : null}
            </div>
          </li>
        </ol>
      </section>

      <section className={s.section} aria-labelledby="any">
        <h2 id="any" className={s.h2}>
          The realm doesn&rsquo;t have to do a thing
        </h2>
        <div className={s.prose}>
          <p>
            No events to emit, no hooks, nothing to import. Belfry reads the same page gnoweb shows anyone, so it works
            on realms that never heard of it, including ones that can&rsquo;t be changed.
          </p>
          {watches.ok ? (
            watches.rows.length ? (
              <>
                <p className={s.tableCap}>
                  Watched now on onyx-1: {fmt(watches.total)} {watches.total === 1 ? "watch" : "watches"} from{" "}
                  {fmt(watches.addresses)} {watches.addresses === 1 ? "address" : "addresses"}, read from the Belfry
                  realm.
                </p>
                <table className={s.table}>
                  <thead>
                    <tr>
                      <th scope="col">Page</th>
                      <th scope="col">Watches</th>
                      <th scope="col" className={s.since}>
                        Since block
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {watches.rows.slice(0, 8).map((r) => (
                      <tr key={r.path}>
                        <td>
                          <a href={gnowebUrl(r.path)} target="_blank" rel="noopener noreferrer" title={r.path}>
                            {tail(r.path)
                              .split("/")
                              .map((seg, i) => (
                                <span key={i}>
                                  {i ? "/" : ""}
                                  <wbr />
                                  {seg}
                                </span>
                              ))}
                          </a>
                          {r.path === DEMO_PAGE ? <span className={s.tag}>demo</span> : null}
                        </td>
                        <td>{fmt(r.watches)}</td>
                        <td className={s.since}>{fmt(r.since)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            ) : (
              <p className={s.tableCap}>No page is watched yet. The first watch made on the site appears here.</p>
            )
          ) : (
            <p className={s.tableCap}>The Belfry realm didn&rsquo;t answer just now, so the list of watched pages is missing. Reload to try again.</p>
          )}
        </div>
      </section>

      <section className={s.section} aria-labelledby="trust">
        <h2 id="trust" className={s.h2}>
          What you&rsquo;re trusting
        </h2>
        <ul className={s.limits}>
          <li>
            <b>The relay, for delivery.</b> It re-reads pages and sends the pings. A wrong ping would show: every ping
            names its block and transaction, and you can open both, and the page itself, on the chain&rsquo;s own explorers.
          </li>
          <li>
            <b>Your watches are public.</b> They live in the{" "}
            <a href={gnowebUrl(BELFRY_REALM)} target="_blank" rel="noopener noreferrer">
              Belfry realm
            </a>
            , where anyone can read which address watches which page. Your Telegram chat stays off chain.
          </li>
          <li>
            <b>How fast it rings.</b> A change made by a call to the watched realm is sent seconds after its block. A
            change made another way, such as a call to a different realm, is found when Belfry re-reads the page,
            about once a minute; that ping names the blocks it happened in, and the transaction when there was only one.
          </li>
          <li>
            <b>Testnet.</b> Belfry runs on onyx-1, and every fee is paid in test GNOT, which has no value. Each address can hold up to 25
            watches.
          </li>
        </ul>
        <p className={s.manage}>
          Already watching? <Link href="/watches">See and remove your watches</Link>, or send /stop to @{site.bot} to
          unlink a chat.
        </p>
      </section>
    </div>
  );
}
