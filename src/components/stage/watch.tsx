"use client";

import { useEffect, useMemo, useState } from "react";
import { shortHash, shortPath } from "@/lib/short";
import { BELFRY_REALM, gnoscanTx, gnowebUrl } from "@core/onyx";
import type { Watch as WatchRow } from "@core/ping";
import { call, connect, INSTALL_URL, linkCode, WalletError, type Sent } from "@/lib/adena";
import { plainInline } from "@core/md";
import site from "@/lib/site.json";
import s from "./stage.module.css";

// Watch a page and link Telegram, signed with Adena. Each step shows one of four states (waiting
// for Adena, confirming on chain, reading the realm back, done) and success is shown only after
// the realm itself returns the new row (AGENTS rule 4, DESIGN-RULES §2).

const fmt = (n: number) => new Intl.NumberFormat("en-US").format(n);
const when = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(new Date(iso));

/** The page's headings, in order and without repeats: the sections a watch can narrow to. */
export function headingsOf(render: string | null): string[] {
  if (!render) return [];
  const out: string[] = [];
  for (const line of render.split("\n")) {
    const m = /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    const h = m ? plainInline(m[1]).trim() : "";
    if (h && h.length <= 80 && !out.includes(h)) out.push(h);
  }
  return out;
}

type Busy = "connect" | "sign" | "read";
type Watched = { address: string; watch: WatchRow; sent: Sent | null };
type Linked = { sent: Sent; url: string };

const BUSY_TEXT: Record<Busy, string> = {
  connect: "Connecting to Adena…",
  sign: "Confirm in Adena. Belfry waits for the block…",
  read: "Committed. Reading the realm back…",
};

async function readJson<T>(url: string): Promise<T> {
  for (let i = 0; ; i++) {
    const res = await fetch(url, { cache: "no-store" });
    if (res.ok) return (await res.json()) as T;
    if (i >= 2) throw new Error("Couldn't read the realm on onyx just now.");
    await new Promise((r) => setTimeout(r, 1200));
  }
}

async function readWatch(owner: string, path: string, section: string) {
  const q = new URLSearchParams({ owner, path, section });
  return readJson<{ watch: WatchRow | null; mine: number }>(`/api/realm?${q}`);
}

export function WatchPanel({ page, render }: { page: string; render: string | null }) {
  const sections = useMemo(() => headingsOf(render), [render]);
  const [section, setSection] = useState("");
  const [busy, setBusy] = useState<Busy | null>(null);
  const [watched, setWatched] = useState<Watched | null>(null);
  const [linked, setLinked] = useState<Linked | null>(null);
  const [error, setError] = useState<{ text: string; install?: boolean } | null>(null);
  // The extension injects window.adena shortly after load. Without it (a phone, or a browser
  // without the extension), say so before the visitor presses the button.
  // A touch device can't run the extension, so it gets a way to carry the page to a desktop instead.
  // "checking" until we know, so the button never offers an action it is about to swap out.
  const [noWallet, setNoWallet] = useState<"checking" | null | "touch" | "desktop">("checking");
  const [copied, setCopied] = useState<null | "ok" | "failed">(null);
  useEffect(() => {
    const started = Date.now();
    let t = 0;
    const check = () => {
      if (window.adena) setNoWallet(null);
      else if (matchMedia("(pointer: coarse)").matches) setNoWallet("touch");
      else if (Date.now() - started >= 1500) setNoWallet("desktop");
      else t = window.setTimeout(check, 250);
    };
    t = window.setTimeout(check, 0);
    return () => window.clearTimeout(t);
  }, []);
  // Whether the relay is sending pings right now: its heartbeat, read once (GET /api/relay).
  const [paused, setPaused] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    fetch("/api/relay", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((b: { beatAt: string | null; now: string } | null) => {
        if (!live || !b) return;
        if (!b.beatAt || Date.parse(b.now) - Date.parse(b.beatAt) > 180_000) setPaused(b.beatAt ?? "");
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  const pausedNote =
    paused === null ? null : (
      <p className={s.watchPaused} role="status">
        Pings are paused: Belfry&apos;s relay {paused ? <>last checked in {when(paused)} UTC</> : <>has not checked in</>}. Watches
        made now stay on chain and ring once it runs again.
      </p>
    );
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(location.origin + "/");
      setCopied("ok");
    } catch {
      setCopied("failed");
    }
  };
  const name = page.replace(/^gno\.land\/r\//, "");
  // The same short form as the page card: an address-length namespace loses its middle.
  const shortName = shortPath(page);

  const report = (err: unknown) => {
    if (err instanceof WalletError) setError({ text: err.message, install: err.kind === "missing" });
    else setError({ text: (err as Error).message || "Something went wrong. Try again." });
  };

  const onWatch = async () => {
    setError(null);
    setBusy("connect");
    try {
      const address = await connect();
      // Already watching? Show the stored row instead of sending a transaction the realm refuses.
      const before = await readWatch(address, page, section);
      if (before.watch) {
        setWatched({ address, watch: before.watch, sent: null });
        return;
      }
      setBusy("sign");
      // Watch #6 (a 67-character path) used 11.6M gas on onyx; 10M was too tight.
      const sent = await call(address, BELFRY_REALM, "Watch", [page, section], 25_000_000);
      setBusy("read");
      let found: WatchRow | null = null;
      for (let i = 0; i < 5 && !found; i++) {
        found = (await readWatch(address, page, section)).watch;
        if (!found) await new Promise((r) => setTimeout(r, 1500));
      }
      if (!found) throw new Error("The chain committed the call, but the realm doesn't list the watch yet. Reload in a minute to check.");
      setWatched({ address, watch: found, sent });
    } catch (err) {
      report(err);
    } finally {
      setBusy(null);
    }
  };

  const onLink = async () => {
    if (!watched) return;
    setError(null);
    setBusy("sign");
    try {
      const { code, hash } = await linkCode();
      const sent = await call(watched.address, BELFRY_REALM, "Link", [hash], 5_000_000);
      setBusy("read");
      // The RPC can answer from a node a block behind the one that committed the call: re-read briefly.
      let stored = "";
      for (let i = 0; i < 6 && stored !== hash; i++) {
        if (i) await new Promise((r) => setTimeout(r, 1500));
        stored = (await readJson<{ hash: string }>(`/api/realm?linked=${watched.address}`)).hash;
      }
      if (stored !== hash) throw new Error("The chain committed the code, but the realm still returns an older one. Press Link Telegram again in a minute.");
      setLinked({ sent, url: `https://t.me/${site.bot}?start=${watched.address}_${code}` });
    } catch (err) {
      report(err);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={s.watch}>
      {!watched ? (
        <>
          <div className={s.watchRow}>
            <label className={s.watchSelect}>
              <span className={s.watchLabel}>ring me when</span>
              <select
                aria-label={`Ring me when: the whole page of ${name} or one of its sections changes`}
                value={section}
                onChange={(e) => {
                  setSection(e.target.value);
                  setError(null);
                }}
                disabled={!!busy}
              >
                <option value="">the page changes</option>
                {sections.map((h) => (
                  <option key={h} value={h}>
                    “{h}” changes
                  </option>
                ))}
              </select>
            </label>
            {noWallet === "touch" ? (
              <button className={s.watchButton} type="button" onClick={copyLink}>
                {copied === "ok" ? "Link copied" : "Copy link for a desktop"}
              </button>
            ) : noWallet === "desktop" ? (
              <a className={s.watchButton} href={INSTALL_URL} target="_blank" rel="noopener noreferrer">
                Get Adena
              </a>
            ) : (
              <button className={s.watchButton} type="button" onClick={onWatch} disabled={!!busy || noWallet === "checking"}>
                {busy ? "Working…" : "Watch with Adena"}
              </button>
            )}
          </div>
          <p className={s.watchFine} aria-live="polite">
            {busy ? (
              <span className={s.watchBusy}>{BUSY_TEXT[busy]}</span>
            ) : noWallet === "touch" ? (
              copied === "failed" ? (
                <>Copying was blocked. Open {location.host} in a desktop browser with the Adena extension to watch.</>
              ) : (
                <>Watching signs with the Adena wallet extension, which runs in a desktop browser. Everything else here works on this phone.</>
              )
            ) : noWallet === "desktop" ? (
              <>Watching signs with the Adena wallet extension. Install it, make a wallet, then reload this page.</>
            ) : (
              <>Watching signs one call to the Belfry realm on onyx. Adena shows the test-GNOT fee before you approve.</>
            )}
          </p>
          {pausedNote}
        </>
      ) : (
        <div className={s.receipt} aria-live="polite">
          {pausedNote}
          <p className={s.receiptHead}>
            <span className={s.receiptMark}>Watching</span>
            {watched.watch.section ? <>the “{plainInline(watched.watch.section)}” section of </> : null}
            <b title={page}>{shortName}</b>
          </p>
          <p className={s.receiptMeta}>
            watch #{watched.watch.id} · since block {fmt(watched.watch.height)}
            {watched.sent ? (
              <>
                {" · tx "}
                <a href={gnoscanTx(watched.sent.hash)} target="_blank" rel="noopener noreferrer" title={watched.sent.hash}>
                  {shortHash(watched.sent.hash)}
                </a>
              </>
            ) : (
              " · already on chain"
            )}
            {" · "}
            <a href={gnowebUrl(BELFRY_REALM)} target="_blank" rel="noopener noreferrer">
              read it in the realm
            </a>
          </p>

          {linked ? (
            <>
              <a className={s.watchButton} href={linked.url} target="_blank" rel="noopener noreferrer">
                Open Belfry’s bot in Telegram
              </a>
              <p className={s.watchFine}>
                Code committed on chain{linked.sent.height ? ` in block ${fmt(linked.sent.height)}` : ""} (tx{" "}
                <a href={gnoscanTx(linked.sent.hash)} target="_blank" rel="noopener noreferrer" title={linked.sent.hash}>
                  {shortHash(linked.sent.hash)}
                </a>
                ). Press Start in @{site.bot}: it links your chat only if this link&apos;s code hashes to it, and each link works once.
              </p>
            </>
          ) : (
            <>
              <button className={s.watchButton} type="button" onClick={onLink} disabled={!!busy}>
                {busy ? "Working…" : "Link Telegram"}
              </button>
              <p className={s.watchFine} aria-live="polite">
                {busy ? (
                  <span className={s.watchBusy}>{BUSY_TEXT[busy]}</span>
                ) : (
                  <>Pings go to Telegram. This signs a one-time code&apos;s hash onto the realm, then opens the bot.</>
                )}
              </p>
            </>
          )}
        </div>
      )}
      {error?.install ? (
        <p className={s.watchFine} role="status">
          {error.text}{" "}
          <a href={INSTALL_URL} target="_blank" rel="noopener noreferrer">
            Get Adena
          </a>
        </p>
      ) : error ? (
        <p className={s.formError} role="alert">
          {error.text}
        </p>
      ) : null}
    </div>
  );
}
