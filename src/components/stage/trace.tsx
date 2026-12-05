import { useLayoutEffect, useRef } from "react";
import type { RealmCall } from "@core/onyx";
import s from "./stage.module.css";

// Every block since the realm went live, drawn as a seismograph line: flat where only volatile
// values moved, a spike at each block where a call changed the page. Pure SVG, so it is in the
// first HTML and costs nothing to redraw as blocks arrive.

const W = 1000;
const H = 50;
const BASE = 46;
const SPIKE = 40;
const jitter = (i: number) => {
  const x = Math.sin(i * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};
const fmt = (n: number) => new Intl.NumberFormat("en-US").format(n);

export function Trace({ liveAt, height, calls }: { liveAt: number; height: number; calls: RealmCall[] }) {
  const span = Math.max(1, height - liveAt);
  const X = (h: number) => ((h - liveAt) / span) * W;
  const spikes = calls.map((c) => X(c.height));

  let d = "";
  for (let x = 0; x <= W; x += 2) {
    let y = BASE - jitter(x) * 2.4;
    for (const sx of spikes) {
      const dist = Math.abs(x - sx);
      if (dist < 4) y = Math.min(y, BASE - SPIKE * (1 - dist / 4));
    }
    d += `${x === 0 ? "M" : "L"}${x} ${y.toFixed(1)}`;
  }

  // Labels: calls that land within 4% of each other share one label.
  const groups: { x: number; calls: RealmCall[]; nums: number[] }[] = [];
  calls.forEach((c, i) => {
    const x = X(c.height);
    const g = groups.at(-1);
    if (g && x - g.x < W * 0.04) {
      g.calls.push(c);
      g.nums.push(i + 1);
    } else groups.push({ x, calls: [c], nums: [i + 1] });
  });

  // Labels that would run into another shrink to their numbers, measured at the real width.
  const rope = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = rope.current;
    if (!box) return;
    const fit = () => {
      const pegs = [...box.querySelectorAll<HTMLElement>(`.${s.peg}`)];
      const last = pegs.at(-1);
      pegs.forEach((p) => {
        p.querySelector<HTMLElement>("[data-rest]")!.style.removeProperty("display");
        p.style.removeProperty("visibility");
      });
      if (!last) return;
      // Right to left: each label yields to the nearest one still shown on its right, first by
      // dropping its block number, then by hiding (the spike stays; only its label yields).
      let edge = last.getBoundingClientRect().left;
      for (const p of pegs.slice(0, -1).reverse()) {
        const hits = () => p.getBoundingClientRect().right + 8 > edge;
        if (hits()) p.querySelector<HTMLElement>("[data-rest]")!.style.display = "none";
        if (hits()) p.style.visibility = "hidden";
        else edge = p.getBoundingClientRect().left;
      }
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    return () => ro.disconnect();
  }, [calls, height]);

  return (
    <div className={s.rope} ref={rope}>
      {groups.map((g, gi) => {
        const last = gi === groups.length - 1;
        const c = g.calls.at(-1)!;
        const pct = (g.x / W) * 100;
        const align = pct < 12 ? "" : pct > 70 && last ? s.pegEnd : s.pegMid;
        const nums = g.nums.map((n) => `#${n}`).join(" ");
        const rest = ` · block ${fmt(c.height)}`;
        return (
          <span
            key={c.hash}
            className={`${s.peg} ${last ? s.pegLast : ""} ${align}`}
            style={{ left: `${pct < 12 ? Math.max(0, pct - 1) : pct}%`, ["--x" as string]: `${pct < 12 ? Math.max(0, pct - 1) : pct}%` }}
          >
            {nums}
            <span data-rest="">{rest}</span>
          </span>
        );
      })}
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`${fmt(span)} blocks since the realm went live, ${calls.length} of them changed the page`}>
        <path d={d} fill="none" stroke="var(--color-noise)" strokeOpacity="0.6" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        {spikes.map((x, i) => (
          <line key={i} x1={x} x2={x} y1={BASE} y2={BASE - SPIKE} stroke="var(--color-lit)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        ))}
      </svg>
    </div>
  );
}
