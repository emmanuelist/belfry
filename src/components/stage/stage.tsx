"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode, type SubmitEvent } from "react";
import { changed, diffLines, learnVolatile, onlyNumbersMoved } from "@core/diff";
import { ChainError, DEMO_LIVE_AT, DEMO_PAGE, gnowebUrl, parsePagePath, type RealmCall } from "@core/onyx";
import type { DemoState } from "@/lib/demo";
import { caption, clock, lag, Message, type FromTx, type PingView } from "./message";
import type { Delivered } from "@/lib/deliveries";
import { Wordmark } from "@/components/brand/mark";
import { Odometer } from "./odometer";
import { PageCard } from "./page-card";
import { Trace } from "./trace";
import { chipLabel } from "@/lib/short";
import { WatchPanel } from "./watch";
import s from "./stage.module.css";

// The landing's live instrument (D-007). It starts from the server's read, then polls /api/live.
// A strike fires only when the page's masked render changes and the indexer shows the call that
// did it (or, with no call, when the change survives learning: an indirect change). Replay is
// labelled as a replay. Nothing here is invented: every value is from onyx.

const POLL_MS = 2000;
/** A call this many blocks old or newer is news; older ones were missed by a cached read. */
const FRESH_BLOCKS = 4;
const fmt = (n: number) => new Intl.NumberFormat("en-US").format(n);
const day = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(iso));
const utc = (d: Date) =>
  `${new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "UTC" }).format(d)} UTC`;

type Live = { page: string; height: number; render: string; calls?: RealmCall[]; readAt: string };

/** The relay's delivery for one transaction on a page (or its newest), or null. */
async function getDelivery(page: string, tx?: string): Promise<Delivered | null> {
  const q = new URLSearchParams({ path: page });
  if (tx) q.set("tx", tx);
  const res = await fetch(`/api/delivery?${q}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`delivery read failed: HTTP ${res.status}`);
  return ((await res.json()) as { delivery: Delivered | null }).delivery;
}

/** What the slip shows for a change when the relay has no record of it. */
const noRecord = (page: string): "unsent" | "specimen" => (page === DEMO_PAGE ? "unsent" : "specimen");

async function getLive(page: string, callsAfter?: number): Promise<Live> {
  const q = new URLSearchParams({ path: page });
  if (callsAfter !== undefined) q.set("calls_after", String(callsAfter));
  const res = await fetch(`/api/live?${q}`, { cache: "no-store" });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ChainError(body.error ?? `HTTP ${res.status}`, body.code ?? "unreachable");
  return body as Live;
}

/** Lines of the page that carry a call's text argument: how the first screen finds the last change. */
function linesFor(render: string, call: RealmCall | undefined): string[] {
  const arg = call?.args.find((a) => a.length >= 6);
  if (!arg) return [];
  return render
    .split("\n")
    .map((l) => l.trimEnd())
    .filter((l) => l.includes(arg));
}

/* ---------------- scene: rings from the bell, the wire from the lit line to the message ---------------- */

const SCENE = {
  wide: { w: 2400, h: 1340, bx: 0.501, by: 0.336 },
  tall: { w: 900, h: 896, bx: 0.5, by: 0.335 },
};
type Ring = { x: number; y: number; t: number; strike: boolean };

function useScene(stage: React.RefObject<HTMLDivElement | null>) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const rings = useRef<Ring[]>([]);
  const spark = useRef<number | null>(null);
  const reduce = useRef(false);

  const bell = useCallback((): [number, number] => {
    const st = stage.current!;
    const img = st.querySelector<HTMLImageElement>("img[data-scene]");
    const sr = st.getBoundingClientRect();
    if (!img) return [sr.width / 2, 120];
    const r = img.getBoundingClientRect();
    if (matchMedia("(min-width: 64rem)").matches) {
      const { w, h, bx, by } = SCENE.wide;
      const sc = Math.max(r.width / w, r.height / h);
      const dw = w * sc;
      return [r.left - sr.left + (r.width - dw) / 2 + bx * dw, r.top - sr.top + by * h * sc];
    }
    const { bx, by } = SCENE.tall;
    return [r.left - sr.left + bx * r.width, r.top - sr.top + by * r.height];
  }, [stage]);

  useEffect(() => {
    reduce.current = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const cv = canvas.current!;
    const cx = cv.getContext("2d")!;
    let W = 0;
    let H = 0;
    let raf = 0;
    const size = () => {
      const dpr = Math.min(devicePixelRatio, 2);
      W = cv.clientWidth;
      H = cv.clientHeight;
      cv.width = W * dpr;
      cv.height = H * dpr;
      cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const ro = new ResizeObserver(size);
    ro.observe(cv);
    size();

    const draw = (now: number) => {
      cx.clearRect(0, 0, W, H);
      rings.current = rings.current.filter((r) => now - r.t < (r.strike ? 4200 : 3200));
      for (const r of rings.current) {
        const life = r.strike ? 4200 : 3200;
        const p = Math.min(1, Math.max(0, (now - r.t) / life));
        const e = 1 - (1 - p) ** 3;
        const rad = (r.strike ? Math.max(W, H) * 0.9 : Math.min(W, 900) * 0.42) * e + (r.strike ? 110 : 60);
        const fadeIn = Math.min(1, p / 0.06);
        cx.beginPath();
        cx.arc(r.x, r.y, rad, 0, Math.PI * 2);
        cx.strokeStyle = r.strike ? `rgba(255,207,122,${0.85 * (1 - p) * fadeIn})` : `rgba(243,234,215,${0.3 * (1 - p) * fadeIn})`;
        cx.lineWidth = r.strike ? 6 * (1 - p) + 1 : 1;
        cx.stroke();
        if (r.strike && p < 0.45) {
          const R = 300;
          const a = 1 - p / 0.45;
          const g = cx.createRadialGradient(r.x, r.y, 0, r.x, r.y, R);
          g.addColorStop(0, `rgba(255,214,140,${0.6 * a})`);
          g.addColorStop(0.35, `rgba(255,180,90,${0.22 * a})`);
          g.addColorStop(1, "rgba(255,180,90,0)");
          cx.fillStyle = g;
          cx.fillRect(r.x - R, r.y - R, R * 2, R * 2);
        }
      }
      // the wire: from the lit line on the page to the message
      const st = stage.current;
      const a = st?.querySelector(`.${s.rang}`);
      const b = st?.querySelector(`.${s.slip}`);
      if (st && a && b) {
        const sr = st.getBoundingClientRect();
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        const x0 = ra.left - sr.left + 6;
        const y0 = ra.top - sr.top + ra.height / 2;
        const x1 = rb.left - sr.left + 18;
        const y1 = rb.top - sr.top;
        const pts = [x0, y0, Math.max(6, Math.min(x0, x1) - 150), y0 + 10, Math.max(6, x1 - 40), y1 - 50, x1, y1];
        cx.setLineDash([3, 5]);
        cx.strokeStyle = "rgba(224,160,66,.45)";
        cx.lineWidth = 1;
        cx.beginPath();
        cx.moveTo(pts[0], pts[1]);
        cx.bezierCurveTo(pts[2], pts[3], pts[4], pts[5], pts[6], pts[7]);
        cx.stroke();
        cx.setLineDash([]);
        if (spark.current !== null) {
          const p = (now - spark.current) / 750;
          if (p > 1) spark.current = null;
          else if (p >= 0) {
            const e = p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;
            for (let k = 0; k < 8; k++) {
              const t = Math.max(0, e - k * 0.025);
              const u = 1 - t;
              const x = u ** 3 * pts[0] + 3 * u * u * t * pts[2] + 3 * u * t * t * pts[4] + t ** 3 * pts[6];
              const y = u ** 3 * pts[1] + 3 * u * u * t * pts[3] + 3 * u * t * t * pts[5] + t ** 3 * pts[7];
              cx.beginPath();
              cx.arc(x, y, 4.5 - k * 0.5, 0, Math.PI * 2);
              cx.fillStyle = `rgba(255,207,122,${1 - k / 8})`;
              cx.fill();
            }
          }
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [stage]);

  const ring = useCallback(
    (strike: boolean) => {
      if (reduce.current || !stage.current) return;
      const [x, y] = bell();
      rings.current.push({ x, y, t: performance.now(), strike });
    },
    [bell, stage],
  );
  const fireSpark = useCallback(() => {
    if (!reduce.current) spark.current = performance.now();
  }, []);
  return { canvas, ring, fireSpark, reduce };
}

/* ---------------- the bell's voice: inharmonic partials, after the visitor's first gesture ---------------- */

const SOUND_KEY = "belfry.sound";

/** The toll, and whether the visitor wants it. Off is remembered on this device. */
function useToll() {
  const ac = useRef<AudioContext | null>(null);
  const [on, setOn] = useState(true);
  const onRef = useRef(true);
  useEffect(() => {
    const saved = localStorage.getItem(SOUND_KEY) !== "off";
    onRef.current = saved;
    // Read after hydration so the server's markup (sound on) never mismatches.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOn(saved);
    const wake = () => {
      ac.current ??= new AudioContext();
    };
    addEventListener("pointerdown", wake, { once: true });
    return () => removeEventListener("pointerdown", wake);
  }, []);
  const toggle = useCallback(() => {
    const next = !onRef.current;
    onRef.current = next;
    setOn(next);
    try {
      localStorage.setItem(SOUND_KEY, next ? "on" : "off");
    } catch {
      /* storage blocked: the choice lasts for this visit */
    }
  }, []);
  const toll = useCallback(() => {
    const c = ac.current;
    if (!c || !onRef.current) return;
    const t = c.currentTime;
    const f0 = 196;
    for (const [m, a, d] of [[0.5, 0.5, 4], [1, 0.9, 3.2], [1.19, 0.5, 2.4], [1.56, 0.35, 1.8], [2, 0.45, 1.6], [2.74, 0.25, 1.1], [3, 0.2, 1], [4.07, 0.12, 0.7]]) {
      const o = c.createOscillator();
      const g = c.createGain();
      o.frequency.value = f0 * m;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(a * 0.18, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(c.destination);
      o.start(t);
      o.stop(t + d);
    }
  }, []);
  return { toll, sound: on, toggleSound: toggle };
}

function SoundIcon({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" stroke="none" />
      {on ? <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" /> : <path d="M16 9.5l5 5M21 9.5l-5 5" />}
    </svg>
  );
}

/* ---------------- the stage ---------------- */

export function Stage({
  demo,
  scene,
  heading,
  lede,
  watched,
}: {
  demo: DemoState;
  scene: ReactNode;
  heading: ReactNode;
  lede: string;
  /** Pages people watch now, from the realm: real starting points for the preview. */
  watched: string[];
}) {
  const colRef = useRef<HTMLDivElement>(null);
  const first = demo.ok ? demo.read : null;
  const firstCall = first?.calls.at(-1);
  const firstLit = first ? linesFor(first.render, firstCall) : [];

  const [page, setPage] = useState(first?.page ?? DEMO_PAGE);
  const [render, setRender] = useState<string | null>(first?.render ?? null);
  const [height, setHeight] = useState(first?.height ?? 0);
  const [startH, setStartH] = useState(first?.height ?? 0);
  const [volatile, setVolatile] = useState<Set<string>>(() => new Set(first?.volatile ?? []));
  const [calls, setCalls] = useState<RealmCall[]>(first?.calls ?? []);
  const [lit, setLit] = useState<Set<string>>(() => new Set(firstLit));
  const firstDelivered = demo.ok ? demo.delivery : null;
  const [view, setView] = useState<PingView>(() => {
    if (firstCall && firstDelivered?.txHash !== firstCall.hash) {
      return { kind: noRecord(DEMO_PAGE), page: DEMO_PAGE, call: firstCall, height: firstCall.height, added: firstLit, removed: [] };
    }
    return firstDelivered ? { kind: "delivered", d: firstDelivered } : null;
  });
  const [arriveKey, setArriveKey] = useState(0);
  const [stampKey, setStampKey] = useState(0);
  const [slamKey, setSlamKey] = useState(0);
  const [flick, setFlick] = useState(false);
  const [beatKey, setBeatKey] = useState(0);
  const [struck, setStruck] = useState(false);
  const [status, setStatus] = useState<{ kind: "live" | "stale" | "error"; text: string }>(
    demo.ok ? { kind: "live", text: "live" } : { kind: "error", text: "onyx not answering · retrying" },
  );
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [formError, setFormError] = useState<{ text: string; gnoweb?: string } | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const { canvas: canvasRef, ring, fireSpark, reduce } = useScene(stageRef);
  const { toll, sound, toggleSound } = useToll();

  // Mutable mirrors for the poll loop.
  const pageRef = useRef(page);
  const prevRef = useRef<string | null>(first?.render ?? null);
  const heightRef = useRef(first?.height ?? 0);
  const volRef = useRef(volatile);
  const lastCallRef = useRef(firstCall?.height ?? first?.liveAt ?? 0);
  const lastReadRef = useRef<Date | null>(first ? new Date(first.readAt) : null);
  const timers = useRef<number[]>([]);
  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));

  /** Polls the relay's log for one transaction's delivery, then settles the slip on what it finds. */
  const settle = useCallback(async (from: FromTx) => {
    const tx = from.call?.hash;
    for (let i = 0; tx && i < 25; i++) {
      const d = await getDelivery(from.page, tx).catch(() => null);
      if (pageRef.current !== from.page) return;
      if (d) {
        setView({ kind: "delivered", d });
        setStampKey((k) => k + 1);
        return;
      }
      await new Promise((r) => setTimeout(r, 2000));
    }
    if (pageRef.current === from.page) setView((v) => (v && v.kind === "sending" ? { ...from, kind: noRecord(from.page) } : v));
  }, []);

  /** The bell rings for a change: rings, toll, the line slams, the slip arrives. A replay only re-animates. */
  const strike = useCallback(
    (next: PingView, replay = false) => {
      ring(true);
      later(() => ring(true), 260);
      toll();
      setStruck(true);
      later(() => setStruck(false), 1400);
      later(() => {
        setSlamKey((k) => k + 1);
        fireSpark();
      }, 350);
      // The slip shows "sending" first and only then asks the relay's log, so a fast delivery
      // can't land before the strike's own "sending" and be overwritten by it.
      later(() => {
        setView(next);
        setArriveKey((k) => k + 1);
        if (!replay && next && next.kind === "sending") void settle(next);
      }, reduce.current ? 0 : 700);
    },
    [fireSpark, reduce, ring, settle, toll],
  );

  const flickTag = () => {
    setFlick(true);
    later(() => setFlick(false), 650);
  };

  // The poll loop.
  useEffect(() => {
    let stop = false;
    let failures = 0;
    let timer = 0;

    const findCalls = async (p: string, after: number, tries: number) => {
      for (let i = 0; i < tries; i++) {
        const j = await getLive(p, after);
        const fresh = (j.calls ?? []).filter((c) => c.height > after);
        if (fresh.length || i === tries - 1) return fresh;
        await new Promise((r) => setTimeout(r, 1500));
      }
      return [];
    };

    const tick = async () => {
      const p = pageRef.current;
      try {
        const j = await getLive(p);
        if (stop || p !== pageRef.current) return;
        failures = 0;
        lastReadRef.current = new Date(j.readAt);
        setStatus({ kind: "live", text: "live" });
        if (j.height > heightRef.current) {
          const n = j.height - heightRef.current;
          if (heightRef.current === 0) setStartH(j.height);
          heightRef.current = j.height;
          setHeight(j.height);
          setBeatKey((k) => k + 1);
          for (let i = 0; i < Math.min(n, 3); i++) later(() => ring(false), i * 220);
        }
        const prev = prevRef.current;
        prevRef.current = j.render;
        if (prev === null || prev === j.render) {
          if (prev === null) setRender(j.render);
          return;
        }
        const d = diffLines(prev, j.render, volRef.current);
        if (!changed(d)) {
          setRender(j.render);
          flickTag();
          return;
        }
        const numbersOnly = onlyNumbersMoved(d);
        const fresh = await findCalls(p, lastCallRef.current, numbersOnly ? 1 : 3);
        if (stop || p !== pageRef.current) return;
        if (!fresh.length && numbersOnly) {
          const v = learnVolatile(prev, j.render, volRef.current);
          volRef.current = v;
          setVolatile(v);
          setRender(j.render);
          flickTag();
          return;
        }
        const newest = fresh.at(-1) ?? null;
        if (newest) lastCallRef.current = newest.height;
        setCalls((cs) => [...cs, ...fresh.filter((c) => !cs.some((x) => x.hash === c.hash))]);
        setLit(new Set(d.added.map((l) => l.trimEnd())));
        setRender(j.render);
        const from: FromTx = { page: p, call: newest, height: j.height, added: d.added, removed: d.removed };
        // A change from before this page started watching (the server's read is cached for up to a
        // minute) is shown, but it does not ring as if it just happened.
        if (newest && newest.height < j.height - FRESH_BLOCKS) {
          setView({ ...from, kind: "sending" });
          void settle(from);
          return;
        }
        strike({ ...from, kind: "sending" });
      } catch {
        failures++;
        if (failures >= 3) {
          const at = lastReadRef.current;
          setStatus({ kind: "stale", text: at ? `last read ${utc(at)} · retrying` : "onyx not answering · retrying" });
        }
      } finally {
        if (!stop) timer = window.setTimeout(tick, POLL_MS);
      }
    };
    timer = window.setTimeout(tick, first ? POLL_MS : 0);
    const pending = timers.current;
    return () => {
      stop = true;
      clearTimeout(timer);
      pending.forEach(clearTimeout);
    };
    // The loop reads refs; it is started once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const switchTo = async (target: string, after?: number) => {
    const j = await getLive(target, after);
    pageRef.current = target;
    prevRef.current = j.render;
    heightRef.current = j.height;
    const isDemo = target === DEMO_PAGE;
    const v = new Set(isDemo ? (first?.volatile ?? []) : []);
    volRef.current = v;
    const cs = j.calls ?? [];
    lastCallRef.current = cs.at(-1)?.height ?? j.height;
    const last = cs.at(-1);
    const l = isDemo ? linesFor(j.render, last) : [];
    setPage(target);
    setRender(j.render);
    setHeight(j.height);
    setStartH(j.height);
    setVolatile(v);
    setCalls(cs);
    setLit(new Set(l));
    const d = await getDelivery(target).catch(() => null);
    if (pageRef.current !== target) return;
    if (last && d?.txHash === last.hash) setView({ kind: "delivered", d });
    else if (isDemo && last) setView({ kind: noRecord(target), page: target, call: last, height: last.height, added: l, removed: [] });
    else setView(d ? { kind: "delivered", d } : null);
    setStatus({ kind: "live", text: "live" });
  };

  const onPreview = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    let target: string;
    try {
      // Empty: preview the page the placeholder names, rather than refusing a field that looks filled.
      const raw = input.trim() || "gov/dao";
      if (!input.trim()) setInput(raw);
      target = parsePagePath(raw.startsWith("gno.land/") || /^https?:/.test(raw) ? raw : `gno.land/r/${raw}`).path;
    } catch (err) {
      setFormError({ text: (err as Error).message });
      return;
    }
    await preview(target);
  };

  // The strike happens on the card and the slip: bring them into view first when they're off screen.
  const replay = () => {
    if (!view) return;
    const col = colRef.current;
    if (col) {
      const r = col.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight - 120) {
        const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
        col.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
      }
    }
    strike(view, true);
  };

  const preview = async (target: string) => {
    setFormError(null);
    setPending(true);
    try {
      await switchTo(target);
      // Stacked layout: the page card is below the form, so bring it into view.
      if (!matchMedia("(min-width: 64rem)").matches) {
        const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
        colRef.current?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
      }
    } catch (err) {
      const code = err instanceof ChainError ? err.code : "unreachable";
      setFormError(
        code === "unknown_realm"
          ? { text: `No live realm at ${target.split(":")[0]} on onyx.`, gnoweb: gnowebUrl(target.split(":")[0]) }
          : { text: code === "too_large" ? "That page is larger than 256 KiB, more than Belfry reads." : "Couldn't reach onyx just now. Try again in a moment." },
      );
    } finally {
      setPending(false);
    }
  };

  // ?realm= makes a preview shareable and survives Back: read once on arrival, then kept in step.
  const urlSynced = useRef(false);
  useEffect(() => {
    const r = new URLSearchParams(location.search).get("realm");
    if (!r) return;
    let target: string;
    try {
      target = parsePagePath(r.startsWith("gno.land/") ? r : `gno.land/r/${r}`).path;
    } catch {
      return;
    }
    // the URL is outside React: arrival syncs the field from it once
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setInput(target.replace(/^gno\.land\/r\//, ""));
    preview(target).catch(() => {});
    // Arrival only: later previews write the URL, they don't read it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!urlSynced.current && page === DEMO_PAGE) return;
    urlSynced.current = true;
    const q = page === DEMO_PAGE ? "" : `?realm=${encodeURIComponent(page.replace(/^gno\.land\/r\//, "")).replace(/%2F/g, "/").replace(/%3A/g, ":")}`;
    history.replaceState(history.state, "", `${location.pathname}${q}`);
  }, [page]);

  const isDemo = page === DEMO_PAGE;
  // The relay's last real delivery, read on the server: the first screen's proof on a phone.
  const proofSecs = firstDelivered ? lag(firstDelivered) : null;
  const proof = firstDelivered && proofSecs ? { at: firstDelivered.sentAt, secs: proofSecs, block: firstDelivered.block } : null;
  const quiet = Math.max(0, height - (first?.liveAt ?? DEMO_LIVE_AT) - calls.length);

  return (
    <div ref={stageRef} className={`${s.stage} ${struck ? s.struck : ""}`}>
      <div className={s.scene}>{scene}</div>
      <div className={s.veil} />
      <canvas ref={canvasRef} className={s.rings} aria-hidden="true" />

      <header className={s.header}>
        <Wordmark className={s.word} markClassName={s.mark} />
        <div className={s.headEnd}>
          <div className={s.pill}>
            <span key={beatKey} className={`${s.dot} ${beatKey ? s.beat : ""}`} />
            <span className={s.net}>onyx-1 · </span><span className={s.blk}>block </span>{height ? <Odometer value={height} group /> : "—"}
          </div>
          <button
            type="button"
            className={s.sound}
            aria-pressed={sound}
            aria-label="Bell sound"
            title={sound ? "Bell sound on" : "Bell sound off"}
            onClick={toggleSound}
          >
            <SoundIcon on={sound} />
          </button>
        </div>
      </header>

      <div className={s.grid}>
        <section className={s.hero}>
          <h1 className={s.h1}>{heading}</h1>
          {proof ? (
            <a className={s.proof} href="#ping">
              <span className={s.proofDot} aria-hidden="true" />
              <span>
                Last ping received <time dateTime={proof.at}>{day(proof.at)}, {clock(proof.at)}</time> UTC, <b>{proof.secs}{"\u00a0"}s</b> after block{" "}
                {fmt(proof.block)}
              </span>
              <span className={s.proofGo} aria-hidden="true">↓</span>
            </a>
          ) : null}
          <p className={s.lede}>{lede}</p>
        </section>

        <div className={s.formArea}>
          <form className={s.form} onSubmit={onPreview} noValidate>
            <label className={s.field}>
              gno.land/r/
              <input
                value={input}
                onChange={(e) => setInput(e.target.value.replace(/^\s*(?:https?:\/\/[^/\s]+\/|gno\.land\/)?r\//, ""))}
                placeholder="gov/dao"
                aria-label="Realm path on onyx, for example gov/dao"
                aria-invalid={formError ? true : undefined}
                aria-describedby={formError ? "preview-error" : undefined}
                spellCheck={false}
                autoCapitalize="none"
                autoComplete="off"
              />
            </label>
            <button className={s.button} type="submit" disabled={pending}>
              {pending ? "Reading…" : "Preview this page"}
            </button>
          </form>
          {formError ? (
            <p id="preview-error" className={s.formError} role="alert">
              {formError.text}
              {formError.gnoweb ? (
                <>
                  {" "}
                  <a href={formError.gnoweb} target="_blank" rel="noopener noreferrer">
                    Check the path in gnoweb
                  </a>
                  .
                </>
              ) : null}
            </p>
          ) : (
            <p className={s.fine}>Reads the page live from onyx-1. No wallet needed to look.</p>
          )}
          {watched.length ? (
            <div className={s.chips}>
              <span className={s.chipsLabel}>Watched now</span>
              {watched.map((w) => (
                <button
                  key={w}
                  type="button"
                  className={s.chip}
                  title={w}
                  aria-pressed={w === page}
                  disabled={pending}
                  onClick={() => {
                    if (w === page) return;
                    setInput(w.replace(/^gno\.land\/r\//, ""));
                    preview(w).catch(() => {});
                  }}
                >
                  {chipLabel(w)}
                </button>
              ))}
            </div>
          ) : null}
          <WatchPanel key={page} page={page} render={render} />
          {!isDemo ? (
            <button className={s.back} type="button" onClick={() => switchTo(DEMO_PAGE, DEMO_LIVE_AT).catch(() => {})}>
              Back to the village board
            </button>
          ) : null}
        </div>

        <div className={s.col} ref={colRef}>
          <PageCard page={page} render={render} volatile={volatile} lit={lit} slamKey={slamKey} flick={flick} status={status} />
          <div className={s.caption} data-kind={view?.kind ?? "none"}>
            <span>{caption(view)}</span>
            {view ? (
              <button className={s.replay} type="button" onClick={replay}>
                Replay
              </button>
            ) : null}
          </div>
          <Message id="ping" page={page} view={view} arriveKey={arriveKey} stampKey={stampKey} />
        </div>

        <div className={`${s.traceArea} ${s.trace}`}>
          {isDemo && first ? (
            <>
              <p className={s.traceCap}>
                This page, every block since it went live at <b>block {fmt(first.liveAt)}</b>: flat where only the height
                moved, a spike where a line changed.
              </p>
              <Trace liveAt={first.liveAt} height={height} calls={calls} />
              <div className={s.stats}>
                <span className={s.q}>
                  blocks where only the height moved, ignored <b>{fmt(quiet)}</b>
                </span>
                <span className={s.r}>
                  real changes <b>{fmt(calls.length)}</b>
                </span>
                <span>
                  blocks since you arrived <b>{fmt(Math.max(0, height - startH))}</b>
                </span>
              </div>
            </>
          ) : (
            <div className={s.stats}>
              <span>
                blocks since you opened this page <b>{fmt(Math.max(0, height - startH))}</b>
              </span>
              <span className={s.r}>
                real changes seen <b>{fmt(calls.filter((c) => c.height > startH).length)}</b>
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
