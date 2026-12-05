import { useEffect, useRef } from "react";
import { shortPath } from "@/lib/short";
import { volatileTokenIndexes, type Volatile } from "@core/diff";
import { plainLine } from "@core/md";
import { Odometer } from "./odometer";
import s from "./stage.module.css";

// A realm page as the chain renders it, line by line. Realm markdown is untrusted, so it is shown
// as text (React escapes it); only headings are styled. Volatile digits roll and carry a tag; the
// lines of the last real change are lit.

const DIGIT_RUNS = /(\d+)/;

function Line({ line, volatile, flick }: { line: string; volatile: Volatile; flick: boolean }) {
  const idx = volatileTokenIndexes(line, volatile);
  if (idx.size === 0) {
    // Display only: link syntax shows its label, escapes resolve, a list marker becomes a bullet.
    const p = plainLine(line);
    return (
      <>
        {p.bullet ? <span className={s.bullet} aria-hidden="true">•</span> : null}
        {p.text}
      </>
    );
  }
  let n = -1;
  return (
    <span className={s.noise}>
      <span>
        {line.split(DIGIT_RUNS).map((part, i) => {
          if (i % 2 === 0) return part;
          n++;
          return idx.has(n) ? <Odometer key={i} value={part} /> : part;
        })}
      </span>
      <span className={`${s.tag} ${flick ? s.flick : ""}`}>masked · moves every block</span>
    </span>
  );
}

export function PageCard({
  page,
  render,
  volatile,
  lit,
  slamKey,
  flick,
  status,
}: {
  page: string;
  render: string | null;
  volatile: Volatile;
  lit: ReadonlySet<string>;
  slamKey: number;
  flick: boolean;
  status: { kind: "live" | "stale" | "error"; text: string };
}) {
  const name = page.split("/").pop() ?? page;
  const prefix = page.slice(0, page.length - name.length);
  const short = `gno.land/${shortPath(prefix)}`;
  const body = useRef<HTMLDivElement>(null);
  // A different page starts at its top, not at the previous page's scroll offset.
  useEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [page]);
  // Long pages scroll inside the card; keep the lit change in view (newest lit line last).
  useEffect(() => {
    const box = body.current;
    const lit = box?.querySelectorAll<HTMLElement>(`.${s.rang}`);
    const el = lit?.[lit.length - 1];
    if (!box || !el) return;
    const top = el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    if (top < box.scrollTop || top + el.offsetHeight > box.scrollTop + box.clientHeight) {
      const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
      box.scrollTo({ top: Math.max(0, top - box.clientHeight / 2), behavior: smooth ? "smooth" : "auto" });
    }
  }, [slamKey, render]);

  const lines = (render ?? "")
    .trimEnd()
    .split("\n")
    .filter((l, i, a) => l.trim() !== "" || (a[i - 1] ?? "").trim() !== "");

  const firstMasked = lines.findIndex((l) => volatileTokenIndexes(l, volatile).size > 0);

  return (
    <section className={s.page} aria-label={`The realm page ${page}, read live from onyx`}>
      <div className={s.pageHead}>
        <span className={s.pagePath} title={page}>
          {short}
          <b>{name}</b>
        </span>
        <span className={status.kind === "live" ? s.fresh : s.stale}>{status.text}</span>
      </div>
      <div key={page} className={`${s.md} ${s.swap}`} ref={body} tabIndex={0} aria-label="Page content">
        {render === null ? (
          <div className={s.empty}>Reading the page from onyx…</div>
        ) : lines.length === 0 ? (
          <div className={s.empty}>This realm renders an empty page.</div>
        ) : (
          lines.map((l, i) => {
            const isLit = lit.has(l.trimEnd());
            const md = plainLine(l);
            if (md.rule && !isLit) return <hr key={i} className={s.mdRule} />;
            // The first masked line stays pinned while the page scrolls: the ignored noise and the
            // lit change are on screen together.
            const pin = !isLit && i === firstMasked;
            const cls = isLit
              ? `${s.rang} ${slamKey ? s.slam : ""}`
              : pin
                ? s.pinned
                : md.quote
                  ? s.mdQuote
                : md.heading === 1
                  ? s.mdH1
                  : md.heading
                    ? s.mdH2
                    : "";
            const body = l.trim() === "" ? " " : <Line line={l} volatile={volatile} flick={flick} />;
            return isLit ? (
              <div key={`lit-${slamKey}-${i}`} className={cls}>
                <span className={s.sign} aria-label="added">
                  +
                </span>
                <span>{body}</span>
              </div>
            ) : (
              <div key={i} className={cls}>
                {body}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
