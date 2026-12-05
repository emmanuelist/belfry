import { gnoscanTx, gnowebUrl, type RealmCall } from "@core/onyx";
import type { Delivered } from "@/lib/deliveries";
import { plainText } from "@core/md";
import s from "./stage.module.css";

// The signature component: the ping a watcher receives, drawn as a telegram slip (chosen from
// three drafts on 2026-12-05). Every field comes from a record: a delivery the relay logged in
// Neon, or the transaction itself while the relay is still sending.
//
//   delivered  the relay's record: when Telegram accepted it, seconds after the block, chats
//   sending    a change just seen on chain; waiting for the relay's record
//   unsent     seen on chain, but the relay logged no delivery for it
//   specimen   what a watcher of this page would receive, built from the transaction

export type FromTx = { page: string; call: RealmCall | null; height: number; added: string[]; removed: string[] };
export type PingView =
  | { kind: "delivered"; d: Delivered }
  | ({ kind: "sending" | "unsent" | "specimen" } & FromTx)
  | null;

const fmt = (n: number) => new Intl.NumberFormat("en-US").format(n);
const short = (h: string) => (h.length > 16 ? `${h.slice(0, 8)}…${h.slice(-6)}` : h);
const who = (a: string | null | undefined) => (a ? `${a.slice(0, 8)}…${a.slice(-4)}` : "");
export const clock = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "UTC" }).format(new Date(iso));

/** Seconds from the block to Telegram accepting the message, one decimal; null when unknown. */
export function lag(d: Delivered): string | null {
  if (!d.blockAt) return null;
  const ms = Date.parse(d.sentAt) - Date.parse(d.blockAt);
  return ms >= 0 ? new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(ms / 1000) : null;
}

/** One shape for the slip, whichever record it comes from. */
function fields(v: NonNullable<PingView>) {
  if (v.kind === "delivered") {
    const d = v.d;
    return { page: d.path, block: d.block, tx: d.txHash, caller: d.caller, func: d.func, added: d.added, removed: d.removed };
  }
  return {
    page: v.page,
    block: v.call?.height ?? v.height,
    tx: v.call?.hash ?? null,
    caller: v.call?.caller ?? null,
    func: v.call?.func ?? null,
    added: v.added,
    removed: v.removed,
  };
}

const MAX_LINES = 6;

export function Message({ id, page, view, arriveKey, stampKey }: { id?: string; page: string; view: PingView; arriveKey: number; stampKey: number }) {
  const name = page.split("/").pop();
  if (!view) {
    return (
      <div id={id} className={`${s.slip} ${s.slipEmpty}`} aria-live="polite">
        <div className={s.slipHead}>
          <span>Belfry telegram</span>
        </div>
        <p className={s.slipNone}>No change on …/{name} since you opened it. The next one lands here.</p>
      </div>
    );
  }
  const f = fields(view);
  const secs = view.kind === "delivered" ? lag(view.d) : null;
  const lines = [...f.added.map((l) => ["+", l] as const), ...f.removed.map((l) => ["−", l] as const)];
  const status =
    view.kind === "delivered" ? (
      <span key={stampKey} className={`${s.stOk} ${stampKey ? s.stamp : ""}`}>
        received <time dateTime={view.d.sentAt}>{clock(view.d.sentAt)}</time> UTC
      </span>
    ) : view.kind === "sending" ? (
      <span className={`${s.stSend} ${s.sending}`}>sending</span>
    ) : view.kind === "unsent" ? (
      <span className={s.stUnsent}>not sent</span>
    ) : (
      <span className={s.stSpec}>specimen</span>
    );

  return (
    <article id={id} key={arriveKey} className={`${s.slip} ${arriveKey ? s.arrive : ""}`} aria-live="polite">
      <header className={s.slipHead}>
        <span>Belfry telegram</span>
        {status}
      </header>
      <div className={s.slipFields}>
        <div>
          <span>from</span>
          <b>…/{name}</b>
        </div>
        <div>
          <span>block</span>
          <b>{fmt(f.block)}</b>
        </div>
        {secs ? (
          <div>
            <span>after the block</span>
            <b>{secs} s</b>
          </div>
        ) : null}
      </div>
      {lines.length ? (
        <ul className={s.slipLines}>
          {lines.slice(0, MAX_LINES).map(([sign, l], i) => (
            <li key={i} className={sign === "+" ? s.slipAdd : s.slipDel}>
              <span aria-label={sign === "+" ? "added" : "removed"}>{sign}</span> {sign === "+" ? <mark>{plainText(l)}</mark> : plainText(l)}
            </li>
          ))}
          {lines.length > MAX_LINES ? <li className={s.slipMore}>and {lines.length - MAX_LINES} more lines</li> : null}
        </ul>
      ) : (
        <p className={s.slipNone}>The page changed, but no line can be shown.</p>
      )}
      <footer className={s.slipFoot}>
        <span className={s.slipFacts}>
          <span>
            {f.func ? `${f.func}()${f.caller ? ` by ${who(f.caller)}` : ""}` : "no call to this realm: found by re-reading the page"}
          </span>
          {f.tx ? (
            <span>
              {"tx "}
              <a href={gnoscanTx(f.tx)} target="_blank" rel="noopener noreferrer" title={f.tx}>
                {short(f.tx)}
              </a>
              {!f.func && f.caller ? ` from ${who(f.caller)}` : ""}
            </span>
          ) : null}
          {view.kind === "delivered" ? <span>{`${view.d.chats} ${view.d.chats === 1 ? "chat" : "chats"}`}</span> : null}
        </span>
        <a className={s.slipPage} href={gnowebUrl(f.page)} target="_blank" rel="noopener noreferrer">
          open the page ↗
        </a>
      </footer>
    </article>
  );
}

/** The line above the slip: what this slip is a record of. */
export function caption(v: PingView): string {
  if (!v) return "the next ping for this page";
  if (v.kind === "delivered") return "the last ping Belfry sent for this page, from the relay's log";
  if (v.kind === "sending") return "seen on chain · the relay is sending it";
  if (v.kind === "unsent") return "seen on chain · the relay logged no delivery for it";
  return "what a watcher of this page would receive, built from the transaction";
}
