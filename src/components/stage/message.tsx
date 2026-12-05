import { gnowebUrl, type RealmCall } from "@core/onyx";
import s from "./stage.module.css";

// The message a watcher receives for a change: realm, block, tx, caller, the changed lines, a link.
// Until the relay logs real deliveries (M1), it is built from the real tx and labelled a preview.

export type Delivery = { call: RealmCall | null; height: number; added: string[]; removed: string[] };

const shortHash = (h: string) => (h.length > 16 ? `${h.slice(0, 8)}…${h.slice(-6)}` : h);
const fmt = (n: number) => new Intl.NumberFormat("en-US").format(n);

export function BellIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2.5a1.5 1.5 0 0 1 1.5 1.5v.7A6 6 0 0 1 18 10.6V15l2 2.6H4L6 15v-4.4a6 6 0 0 1 4.5-5.9V4A1.5 1.5 0 0 1 12 2.5zM9.8 19h4.4a2.2 2.2 0 0 1-4.4 0z" />
    </svg>
  );
}

export function Message({
  page,
  delivery,
  note,
  typing,
  arriveKey,
}: {
  page: string;
  delivery: Delivery | null;
  note: string;
  typing: boolean;
  arriveKey: number;
}) {
  const name = page.split("/").pop();
  return (
    <div key={arriveKey} className={`${s.bubble} ${arriveKey && !typing ? s.arrive : ""}`} aria-live="polite">
      <div className={s.from}>
        <span className={s.avatar}>
          <BellIcon />
        </span>
        Belfry
      </div>
      {typing ? (
        <div className={s.dots} aria-label="A message is arriving">
          <i />
          <i />
          <i />
        </div>
      ) : delivery === null ? (
        <div className={s.meta}>No change on this page since you opened it. The next one lands here.</div>
      ) : (
        <>
          <div className={s.msgTitle}>…/{name} changed</div>
          <div className={s.meta}>
            block <b>{fmt(delivery.call?.height ?? delivery.height)}</b>
            {delivery.call ? (
              <>
                {" · tx "}
                <b title={delivery.call.hash}>{shortHash(delivery.call.hash)}</b>
              </>
            ) : null}
          </div>
          <div className={s.meta}>
            {delivery.call
              ? `${delivery.call.func}() by ${delivery.call.caller.slice(0, 12)}…`
              : "no direct call to this realm: found by re-reading the page"}
          </div>
          {delivery.added.map((l, i) => (
            <div key={`a${i}`} className={s.plus}>
              + {l}
            </div>
          ))}
          {delivery.removed.map((l, i) => (
            <div key={`r${i}`} className={`${s.plus} ${s.removed}`}>
              − {l}
            </div>
          ))}
          <div className={s.foot}>
            <a href={gnowebUrl(page)} target="_blank" rel="noopener noreferrer">
              open the page ↗
            </a>
            <span>{note}</span>
          </div>
        </>
      )}
    </div>
  );
}
