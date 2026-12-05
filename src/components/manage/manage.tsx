"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Delivered } from "@/lib/deliveries";
import { BELFRY_REALM, gnoscanTx, gnowebUrl } from "@core/onyx";
import type { Watch } from "@core/ping";
import {
  call,
  connect,
  INSTALL_URL,
  WalletError,
  type Sent,
} from "@/lib/adena";
import { plainInline } from "@core/md";
import site from "@/lib/site.json";
import { shortAddr, shortHash, shortPath } from "@/lib/short";
import s from "./manage.module.css";

// Your watches, read from the Belfry realm for the address Adena connects, and Unwatch for each.
// A watch leaves the list only after the realm stops returning it (AGENTS rule 4).

const fmt = (n: number) => new Intl.NumberFormat("en-US").format(n);

async function readMine(owner: string): Promise<Watch[]> {
  for (let i = 0; ; i++) {
    const res = await fetch(`/api/realm?owner=${owner}`, { cache: "no-store" });
    if (res.ok) return ((await res.json()) as { watches: Watch[] }).watches;
    if (i >= 2)
      throw new Error(
        "Couldn't read the Belfry realm on onyx just now. Try again in a moment.",
      );
    await new Promise((r) => setTimeout(r, 1200));
  }
}

type Removed = { watch: Watch; sent: Sent };
type Beat = { beatAt: string | null; now: string } | "error" | null;

const clock = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(new Date(iso));

/** The relay writes a heartbeat every minute while it runs. */
function relayLine(b: Beat): { ok: boolean; text: string } | null {
  if (b === null) return null;
  if (b === "error") return { ok: false, text: "Couldn't read the relay's status just now." };
  if (!b.beatAt) return { ok: false, text: "The relay has not checked in yet, so no pings are being sent." };
  const ago = (Date.parse(b.now) - Date.parse(b.beatAt)) / 1000;
  return ago < 180
    ? { ok: true, text: "The relay is running: it checked in under 3 minutes ago, so changes ring as they happen." }
    : { ok: false, text: `The relay is paused (last check-in ${clock(b.beatAt)} UTC), so no pings are being sent right now. The watches stay on chain.` };
}

const ADDRESS = /^g1[0-9a-z]{38}$/;

export function Manage() {
  const [address, setAddress] = useState<string | null>(null);
  const [watches, setWatches] = useState<Watch[] | null>(null);
  const [busy, setBusy] = useState<"connect" | number | null>(null);
  const [step, setStep] = useState<"sign" | "read">("sign");
  const [removed, setRemoved] = useState<Removed | null>(null);
  const [error, setError] = useState<{
    text: string;
    install?: boolean;
  } | null>(null);
  // Looked up by address rather than connected: the list is shown, removing is not offered.
  const [readOnly, setReadOnly] = useState(false);
  const [lookup, setLookup] = useState("");
  // Per watched page, the relay's newest delivery (undefined while reading, null when none).
  const [rang, setRang] = useState<Record<string, Delivered | null | "error">>({});
  const [beat, setBeat] = useState<Beat>(null);
  // Without the extension, Connect can't work: say so before anything is pressed.
  const [noWallet, setNoWallet] = useState<null | "touch" | "desktop">(null);
  useEffect(() => {
    const t = window.setTimeout(() => {
      if (!window.adena) setNoWallet(matchMedia("(pointer: coarse)").matches ? "touch" : "desktop");
    }, 1500);
    return () => window.clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!watches?.length) return;
    let live = true;
    fetch("/api/relay", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then((b: { beatAt: string | null; now: string }) => live && setBeat(b))
      .catch(() => live && setBeat("error"));
    for (const path of new Set(watches.map((w) => w.path))) {
      fetch(`/api/delivery?path=${encodeURIComponent(path)}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
        .then((j: { delivery: Delivered | null }) => live && setRang((m) => ({ ...m, [path]: j.delivery })))
        .catch(() => live && setRang((m) => ({ ...m, [path]: "error" })));
    }
    return () => {
      live = false;
    };
  }, [watches]);

  const report = (err: unknown) => {
    if (err instanceof WalletError)
      setError({ text: err.message, install: err.kind === "missing" });
    else
      setError({
        text: (err as Error).message || "Something went wrong. Try again.",
      });
  };

  const onConnect = async () => {
    setError(null);
    setBusy("connect");
    try {
      const a = await connect();
      setWatches(await readMine(a));
      setAddress(a);
      setReadOnly(false);
    } catch (err) {
      report(err);
    } finally {
      setBusy(null);
    }
  };

  const onLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    await lookUp(lookup);
  };

  const lookUp = async (raw: string) => {
    const a = raw.trim().toLowerCase();
    if (!ADDRESS.test(a)) {
      setError({
        text: "That isn't a Gno address. It starts with g1 and has 40 characters.",
      });
      return;
    }
    setError(null);
    setBusy("connect");
    try {
      setWatches(await readMine(a));
      setAddress(a);
      setReadOnly(true);
      setRemoved(null);
      history.replaceState(history.state, "", `${location.pathname}?address=${a}`);
    } catch (err) {
      report(err);
    } finally {
      setBusy(null);
    }
  };

  // ?address= makes a lookup shareable: read on arrival (the URL is outside React), written on each lookup.
  useEffect(() => {
    const a = new URLSearchParams(location.search).get("address");
    if (!a) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLookup(a);
    lookUp(a);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reset = () => {
    history.replaceState(history.state, "", location.pathname);
    setAddress(null);
    setWatches(null);
    setRemoved(null);
    setError(null);
  };

  const onRemove = async (w: Watch) => {
    if (!address) return;
    setError(null);
    setRemoved(null);
    setBusy(w.id);
    setStep("sign");
    try {
      const sent = await call(
        address,
        BELFRY_REALM,
        "Unwatch",
        [String(w.id)],
        20_000_000,
      );
      setStep("read");
      let rows = await readMine(address);
      for (let i = 0; i < 5 && rows.some((r) => r.id === w.id); i++) {
        await new Promise((r) => setTimeout(r, 1500));
        rows = await readMine(address);
      }
      if (rows.some((r) => r.id === w.id))
        throw new Error(
          "The chain committed the call, but the realm still lists the watch. Reload in a minute to check.",
        );
      setWatches(rows);
      setRemoved({ watch: w, sent });
    } catch (err) {
      report(err);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={s.manage}>
      {!address ? (
        <div className={s.connect}>
          {noWallet === "touch" ? (
            <p className={s.fine}>
              Removing a watch signs with the Adena wallet extension, which runs in a desktop browser. On this phone
              you can look up any address&apos;s watches below.
            </p>
          ) : noWallet === "desktop" ? (
            <>
              <a className={s.primary} href={INSTALL_URL} target="_blank" rel="noopener noreferrer">
                Get Adena
              </a>
              <p className={s.fine}>
                Connecting reads your own watches and lets you remove them; it needs the Adena extension. Install it,
                then reload this page, or look up any address below.
              </p>
            </>
          ) : (
            <>
              <button type="button" className={s.primary} onClick={onConnect} disabled={busy !== null}>
                {busy === "connect" ? "Connecting…" : "Connect Adena"}
              </button>
              <p className={s.fine}>Reads the watches your address holds in the Belfry realm. Connecting signs nothing.</p>
            </>
          )}
          <form className={s.lookup} onSubmit={onLookup} noValidate>
            <label className={s.lookupLabel} htmlFor="lookup">
              {noWallet === "touch" ? "Look up an address, read-only" : "Or look up any address, read-only"}
            </label>
            <div className={s.lookupRow}>
              <input
                id="lookup"
                className={s.lookupInput}
                aria-invalid={error && !address ? true : undefined}
                aria-describedby={error && !address ? "watches-error" : undefined}
                value={lookup}
                onChange={(e) => {
                  setLookup(e.target.value);
                  setError(null);
                }}
                placeholder="g1…"
                spellCheck={false}
                autoCapitalize="none"
                autoComplete="off"
              />
              <button
                type="submit"
                className={s.remove}
                disabled={busy !== null}
              >
                Look up
              </button>
            </div>
          </form>
        </div>
      ) : (
        <>
          <p className={s.who}>
            Watches held by{" "}
            <b
              title={address}
            >{shortAddr(address)}</b>
            , read from the{" "}
            <a
              href={gnowebUrl(BELFRY_REALM)}
              target="_blank"
              rel="noopener noreferrer"
            >
              Belfry realm
            </a>
            .{" "}
            {readOnly ? (
              <>Read-only: only that address&apos;s wallet can remove them. </>
            ) : null}
            <button type="button" className={s.textButton} onClick={reset}>
              {readOnly ? "Look up another" : "Disconnect"}
            </button>
          </p>
          {watches?.length && relayLine(beat) ? (
            <p className={relayLine(beat)!.ok ? s.relayOk : s.relayOff} role="status">
              {relayLine(beat)!.text}
            </p>
          ) : null}
          {removed ? (
            <p className={s.done} aria-live="polite">
              Removed watch #{removed.watch.id} on{" "}
              {shortPath(removed.watch.path)}. The realm no longer lists it, so
              the relay stops ringing for it (tx{" "}
              <a
                href={gnoscanTx(removed.sent.hash)}
                target="_blank"
                rel="noopener noreferrer"
                title={removed.sent.hash}
              >
                {shortHash(removed.sent.hash)}
              </a>
              ).
            </p>
          ) : null}
          {watches && watches.length ? (
            <ul className={s.list}>
              {watches.map((w) => (
                <li key={w.id} className={s.row}>
                  <div className={s.what}>
                    <a
                      href={gnowebUrl(w.path)}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={w.path}
                      className={s.path}
                    >
                      {shortPath(w.path)}
                    </a>
                    <span className={s.meta}>
                      {w.section
                        ? `the “${plainInline(w.section)}” section`
                        : "the whole page"}{" "}
                      · watch #{w.id} · since block {fmt(w.height)}
                    </span>
                    <span className={s.meta}>
                      {rang[w.path] === undefined
                        ? "Reading the relay's log…"
                        : rang[w.path] === "error"
                          ? "Couldn't read the relay's log for this page."
                          : rang[w.path]
                            ? `page last rang at block ${fmt((rang[w.path] as Delivered).block)}, ${clock((rang[w.path] as Delivered).sentAt)} UTC`
                            : "no ping sent for this page yet"}
                    </span>
                  </div>
                  {readOnly ? null : (
                    <button
                      type="button"
                      className={s.remove}
                      onClick={() => onRemove(w)}
                      disabled={busy !== null}
                      aria-label={`Remove watch #${w.id} on ${w.path}`}
                    >
                      {busy === w.id
                        ? step === "sign"
                          ? "Confirm in Adena…"
                          : "Reading back…"
                        : "Remove"}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className={s.empty}>
              This address holds no watches. <Link href="/">Watch a page</Link>{" "}
              from the home page.
            </p>
          )}
          {readOnly ? null : (
            <p className={s.fine}>
              Removing signs one Unwatch call; Adena shows the test-GNOT fee
              before you approve, and the storage deposit the watch held comes
              back. To stop pings in a Telegram chat without removing watches,
              send /stop to @{site.bot}.
            </p>
          )}
        </>
      )}
      {error ? (
        <p id="watches-error" className={s.error} role="alert">
          {error.text}{" "}
          {error.install ? (
            <a href={INSTALL_URL} target="_blank" rel="noopener noreferrer">
              Get Adena
            </a>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}
