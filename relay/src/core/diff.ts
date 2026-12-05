// Render diffing with token-level masking. Shared by the relay and the web app.
//
// A realm page often prints values that move every block (the height, a timestamp). Those must
// not ring. But a number that sits next to one (a balance on the same line) must still ring when
// it changes. So masking works per numeric token, never per line:
//
//   1. learnVolatile(a, b): given two renders of the same page with no transaction touching the
//      realm between them, every numeric token that differs is volatile. It is keyed by the line's
//      shape (the line with its digit runs replaced by "#") and the token's position in that line.
//   2. mask(render, volatile): replaces only those tokens with "#".
//   3. diffLines(prev, next, volatile): a line diff of the masked renders that returns the
//      original lines of `next` that were added and of `prev` that were removed.
//
// No dependencies, no I/O: everything here is pure and tested in diff.test.ts.

export type Volatile = ReadonlySet<string>;

const DIGITS = /\d+/g;

/** The line with every digit run replaced by "#". Lines with the same shape differ only in numbers. */
export function shape(line: string): string {
  return line.replace(DIGITS, "#");
}

function numbers(line: string): string[] {
  return line.match(DIGITS) ?? [];
}

// U+001F, not U+0000: the keys are stored in Postgres jsonb, which refuses \u0000.
const key = (lineShape: string, index: number) => `${lineShape}\u001f${index}`;

/**
 * Learns which numeric tokens move on their own. `a` and `b` must be renders of the same page with
 * no transaction touching the realm between them; the caller checks that against the indexer.
 * Lines are paired by shape, in order, so repeated shapes pair one to one.
 */
export function learnVolatile(a: string, b: string, known: Volatile = new Set()): Set<string> {
  const out = new Set(known);
  const queue = new Map<string, string[]>();
  for (const line of a.split("\n")) {
    const s = shape(line);
    if (s === line) continue;
    const list = queue.get(s) ?? [];
    list.push(line);
    queue.set(s, list);
  }
  for (const line of b.split("\n")) {
    const s = shape(line);
    const before = queue.get(s)?.shift();
    if (before === undefined || before === line) continue;
    const x = numbers(before);
    const y = numbers(line);
    for (let i = 0; i < y.length; i++) if (x[i] !== y[i]) out.add(key(s, i));
  }
  return out;
}

/** Replaces only the volatile numeric tokens of each line with "#". */
export function maskLine(line: string, volatile: Volatile): string {
  if (volatile.size === 0) return line;
  const s = shape(line);
  let i = 0;
  return line.replace(DIGITS, (d) => (volatile.has(key(s, i++)) ? "#" : d));
}

export function mask(render: string, volatile: Volatile): string {
  return render
    .split("\n")
    .map((l) => maskLine(l, volatile))
    .join("\n");
}

/** Positions (among the line's numeric tokens) that are volatile; the UI rolls those digits. */
export function volatileTokenIndexes(line: string, volatile: Volatile): Set<number> {
  const s = shape(line);
  const out = new Set<number>();
  const count = numbers(line).length;
  for (let i = 0; i < count; i++) if (volatile.has(key(s, i))) out.add(i);
  return out;
}

/** True when the line has at least one volatile token (the UI tags it "masked"). */
export function isVolatileLine(line: string, volatile: Volatile): boolean {
  return maskLine(line, volatile) !== line;
}

export type LineDiff = { added: string[]; removed: string[] };

/**
 * Line diff of two renders after masking. Trailing whitespace and blank lines do not count.
 * Returns original (unmasked) lines so a message shows what the page really says.
 */
export function diffLines(prev: string, next: string, volatile: Volatile = new Set()): LineDiff {
  const clean = (r: string) => r.split("\n").map((l) => l.trimEnd()).filter((l) => l !== "");
  const a = clean(prev);
  const b = clean(next);
  const ma = a.map((l) => maskLine(l, volatile));
  const mb = b.map((l) => maskLine(l, volatile));

  // Longest common subsequence over masked lines. Pages are small (hundreds of lines), and a
  // render is capped upstream, so the quadratic table is fine.
  const n = ma.length;
  const m = mb.length;
  const lcs: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      lcs[i][j] = ma[i] === mb[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);

  const added: string[] = [];
  const removed: string[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (ma[i] === mb[j]) {
      i++;
      j++;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) removed.push(a[i++]);
    else added.push(b[j++]);
  }
  while (i < n) removed.push(a[i++]);
  while (j < m) added.push(b[j++]);
  return { added, removed };
}

export const changed = (d: LineDiff) => d.added.length > 0 || d.removed.length > 0;

/** Every added line has a removed partner of the same shape: only numbers moved. */
export function onlyNumbersMoved(d: LineDiff): boolean {
  if (d.added.length !== d.removed.length) return false;
  const rest = d.removed.map(shape);
  return d.added.every((l) => {
    const i = rest.indexOf(shape(l));
    if (i === -1) return false;
    rest.splice(i, 1);
    return true;
  });
}
