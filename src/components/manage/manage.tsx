"use client";

import Link from "next/link";
import { useState } from "react";
import { BELFRY_REALM, gnoscanTx, gnowebUrl } from "@core/onyx";
import type { Watch } from "@core/ping";
import {
  call,
  connect,
  INSTALL_URL,
  WalletError,
  type Sent,
} from "@/lib/adena";
import site from "@/lib/site.json";
import s from "./manage.module.css";

// Your watches, read from the Belfry realm for the address Adena connects, and Unwatch for each.
// A watch leaves the list only after the realm stops returning it (AGENTS rule 4).

const fmt = (n: number) => new Intl.NumberFormat("en-US").format(n);
const short = (h: string) =>
  h.length > 16 ? `${h.slice(0, 8)}…${h.slice(-6)}` : h;
const shortPath = (p: string) =>
  p
    .replace(/^gno\.land\/r\//, "")
    .replace(/^(g1[0-9a-z]{4})[0-9a-z]+([0-9a-z]{4})\//, "$1…$2/");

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
    const a = lookup.trim().toLowerCase();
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
    } catch (err) {
      report(err);
    } finally {
      setBusy(null);
    }
  };

  const reset = () => {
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
        10_000_000,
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
          <button
            type="button"
            className={s.primary}
            onClick={onConnect}
            disabled={busy !== null}
          >
            {busy === "connect" ? "Connecting…" : "Connect Adena"}
          </button>
          <p className={s.fine}>
            Reads the watches your address holds in the Belfry realm. Connecting
            signs nothing.
          </p>
          <form className={s.lookup} onSubmit={onLookup} noValidate>
            <label className={s.lookupLabel} htmlFor="lookup">
              Or look up any address, read-only
            </label>
            <div className={s.lookupRow}>
              <input
                id="lookup"
                className={s.lookupInput}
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
            >{`${address.slice(0, 10)}…${address.slice(-6)}`}</b>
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
                {short(removed.sent.hash)}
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
                        ? `the “${w.section}” section`
                        : "the whole page"}{" "}
                      · watch #{w.id} · since block {fmt(w.height)}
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
        <p className={s.error} role="alert">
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
