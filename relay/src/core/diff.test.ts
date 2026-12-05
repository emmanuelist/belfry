import { test } from "node:test";
import assert from "node:assert/strict";
import { changed, diffLines, isVolatileLine, learnVolatile, mask, shape } from "./diff.ts";

// Shaped like the real bellspike page on onyx (docs/evidence/E-002-bellspike-render.md).
const page = (height: number, notices: string[]) =>
  ["# Bell spike", "", `Current height: ${height}`, "", "## Notices", "", ...notices.map((n) => `- ${n}`), ""].join("\n");

const n1 = "#1 First round is on the house (by g1qm9x5kr0…)";
const n2 = "#2 Second round: the bard plays at nine (by g1qm9x5kr0…)";

test("shape replaces digit runs", () => {
  assert.equal(shape("Current height: 1632159"), "Current height: #");
  assert.equal(shape("no numbers"), "no numbers");
});

test("noise only: the height moved, nothing rings once it is learned", () => {
  const a = page(1632159, [n1]);
  const b = page(1632160, [n1]);
  const vol = learnVolatile(a, b);
  assert.equal(vol.size, 1);
  assert.ok(isVolatileLine("Current height: 1", vol));
  assert.equal(changed(diffLines(a, page(1632999, [n1]), vol)), false);
});

test("before learning, the moving height does show as a change", () => {
  const d = diffLines(page(1, [n1]), page(2, [n1]));
  assert.deepEqual(d, { added: ["Current height: 2"], removed: ["Current height: 1"] });
});

test("real change: a new line rings, and the original text is returned", () => {
  const vol = learnVolatile(page(10, [n1]), page(11, [n1]));
  const d = diffLines(page(11, [n1]), page(12, [n1, n2]), vol);
  assert.deepEqual(d, { added: [`- ${n2}`], removed: [] });
});

test("token-level: a number beside a volatile one still rings", () => {
  const line = (h: number, bal: number) => `Height ${h} · balance ${bal} ugnot`;
  const vol = learnVolatile(line(100, 5), line(101, 5));
  assert.equal(changed(diffLines(line(101, 5), line(250, 5), vol)), false);
  const d = diffLines(line(101, 5), line(102, 6), vol);
  assert.deepEqual(d, { added: [line(102, 6)], removed: [line(101, 5)] });
});

test("removed lines are reported", () => {
  const d = diffLines(page(1, [n1, n2]), page(1, [n2]));
  assert.deepEqual(d, { added: [], removed: [`- ${n1}`] });
});

test("an edited line is one removal and one addition", () => {
  const d = diffLines(page(1, [n1]), page(1, ["#1 First round is on the bard"]));
  assert.deepEqual(d, { added: ["- #1 First round is on the bard"], removed: [`- ${n1}`] });
});

test("empty renders: nothing to something and back", () => {
  assert.deepEqual(diffLines("", ""), { added: [], removed: [] });
  assert.deepEqual(diffLines("", "hello"), { added: ["hello"], removed: [] });
  assert.deepEqual(diffLines("hello\n\n", ""), { added: [], removed: ["hello"] });
});

test("trailing whitespace and blank lines do not ring", () => {
  assert.equal(changed(diffLines("a\nb", "a  \n\n\nb\n")), false);
});

test("repeated line shapes pair in order", () => {
  const a = "row 1 at 100\nrow 2 at 100";
  const b = "row 1 at 101\nrow 2 at 101";
  const vol = learnVolatile(a, b);
  assert.equal(mask(b, vol), "row 1 at #\nrow 2 at #");
});

test("learning keeps what was known before", () => {
  const v1 = learnVolatile("t 1", "t 2");
  const v2 = learnVolatile("u 1", "u 2", v1);
  assert.equal(v2.size, 2);
});
