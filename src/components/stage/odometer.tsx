import s from "./stage.module.css";

const DIGITS = "0123456789".split("");

/** Rolling digits for values that move every block. Grouping is optional: page text keeps its own. */
export function Odometer({ value, group = false }: { value: number | string; group?: boolean }) {
  const text = typeof value === "number" && group ? new Intl.NumberFormat("en-US").format(value) : String(value);
  return (
    <span className={s.odo}>
      {/* the value as text for screen readers: an aria-label on a plain span is not read */}
      <span className={s.srOnly}>{text}</span>
      {[...text].map((c, i) =>
        /\d/.test(c) ? (
          <span key={`${text.length}-${i}`} className={s.odoD} aria-hidden="true">
            <span style={{ transform: `translateY(${-1.2 * Number(c)}em)` }}>
              {DIGITS.map((d) => (
                <span key={d} style={{ display: "block" }}>
                  {d}
                </span>
              ))}
            </span>
          </span>
        ) : (
          <span key={`${text.length}-${i}`} aria-hidden="true">
            {c}
          </span>
        ),
      )}
    </span>
  );
}
