import { test } from "node:test";
import assert from "node:assert/strict";
import { parseFeed, MAX_PING_LINES, parseGnoValue, parseLinkPayload, parseWatches, pingText, sectionOf, unquoteGo } from "./ping.ts";

const page = ["# Bell spike", "", "Current height: 5", "", "## Notices", "", "- #1 a", "- #2 b", "", "### Old", "- x", "", "## Footer", "bye"].join("\n");

test("sectionOf takes a heading through its subheadings, up to the next peer", () => {
  assert.equal(sectionOf(page, "Notices"), ["## Notices", "", "- #1 a", "- #2 b", "", "### Old", "- x", ""].join("\n"));
  assert.equal(sectionOf(page, "  notices "), sectionOf(page, "Notices"));
  assert.equal(sectionOf(page, "Footer"), "## Footer\nbye");
  assert.equal(sectionOf(page, "Missing"), null);
  assert.equal(sectionOf(page, ""), page);
});

test("the ping cites block and full tx hash, and marks added and removed lines", () => {
  const text = pingText({
    page: "gno.land/r/g1x/bellspike",
    section: "Notices",
    height: 1635942,
    calls: [{ hash: "cyp+abMNb0r8APiLteQS1unNa6hwU/HNuJSyZ4cRixM=", height: 1635941, caller: "g1qm9x5kr0w7ujckwxhyfhs46wlwrna09sux0tra", func: "Post", args: ["x"] }],
    diff: { added: ["- #4 Fourth round"], removed: ["- #0 gone"] },
    gnoweb: "https://onyx.testnets.gno.land/r/g1x/bellspike",
  });
  assert.equal(
    text,
    [
      "/r/g1x/bellspike · Notices changed",
      "block 1,635,941 · tx cyp+abMNb0r8APiLteQS1unNa6hwU/HNuJSyZ4cRixM=",
      "Post() by g1qm9x5kr0w7ujckwxhyfhs46wlwrna09sux0tra",
      "",
      "+ • #4 Fourth round",
      "− • #0 gone",
      "",
      "https://onyx.testnets.gno.land/r/g1x/bellspike",
    ].join("\n"),
  );
});

test("a ping without a direct call says how it was found; long diffs are cut", () => {
  const added = Array.from({ length: 20 }, (_, i) => `line ${i}`);
  const text = pingText({ page: "gno.land/r/a", section: "", height: 10, calls: [], diff: { added, removed: [] }, gnoweb: "u" });
  assert.match(text, /no direct call to this realm/);
  assert.match(text, /… and 8 more lines/);
  assert.equal(text.split("\n").filter((l) => l.startsWith("+ ")).length, MAX_PING_LINES);
});

test("Gno values: strings with escapes, bools, ints", () => {
  assert.equal(parseGnoValue('("1\\tg1\\t5\\tgno.land/r/a\\tNotices\\n" string)'), "1\tg1\t5\tgno.land/r/a\tNotices\n");
  assert.equal(parseGnoValue('("say \\"hi\\" \\xe2\\x80\\xa6" string)').toString().startsWith('say "hi"'), true);
  assert.equal(parseGnoValue("(true bool)"), true);
  assert.equal(parseGnoValue("(1 int)"), 1);
  assert.equal(parseGnoValue('("" string)'), "");
  assert.throws(() => parseGnoValue("nil"));
});

test("unquoteGo handles octal and unicode escapes", () => {
  assert.equal(unquoteGo("\\101\\u00e9"), "Aé");
});

test("watches parse from the realm's tab format, bad rows dropped", () => {
  const owner = "g1qm9x5kr0w7ujckwxhyfhs46wlwrna09sux0tra";
  const rows = parseWatches(`1\t${owner}\t1630203\tgno.land/r/x/bellspike\tNotices\n2\t${owner}\t7\tgno.land/r/y\t\nbad\tline\n`);
  assert.deepEqual(rows, [
    { id: 1, owner, height: 1630203, path: "gno.land/r/x/bellspike", section: "Notices" },
    { id: 2, owner, height: 7, path: "gno.land/r/y", section: "" },
  ]);
});

test("link payloads: address and code, nothing else", () => {
  const a = "g1qm9x5kr0w7ujckwxhyfhs46wlwrna09sux0tra";
  assert.deepEqual(parseLinkPayload(`${a}_AbCdEf0123456789xyz`), { address: a, code: "AbCdEf0123456789xyz" });
  assert.equal(parseLinkPayload(`${a}_short`), null);
  assert.equal(parseLinkPayload("hello"), null);
  assert.equal(parseLinkPayload(`${a}_AbCdEf0123456789xyz extra`), null);
  assert.equal(`${a}_AbCdEf0123456789xyz1234`.length <= 64, true);
});

test("parseFeed reads p/feed lines and skips malformed ones", () => {
  const text = ['1\t100\t"Market day"\t"Stalls \\"open\\"\\tlate"', "garbage", '2\tx\t"t"\t""', '3\t120\t"No body"\t""', ""].join("\n");
  assert.deepEqual(parseFeed(text), [
    { id: 1, height: 100, title: "Market day", body: 'Stalls "open"\tlate' },
    { id: 3, height: 120, title: "No body", body: "" },
  ]);
});

test("a section is found by its plain name or its raw heading", () => {
  const page = "# GovDAO\n## Proposals\n### [Prop #46 - Remove validator NodeSafe](/r/gov/dao:46)\nStatus: ACCEPTED\n### [Prop #45](/r/gov/dao:45)\nStatus: ACCEPTED";
  const want = "### [Prop #46 - Remove validator NodeSafe](/r/gov/dao:46)\nStatus: ACCEPTED";
  assert.equal(sectionOf(page, "Prop #46 - Remove validator NodeSafe"), want);
  assert.equal(sectionOf(page, "[Prop #46 - Remove validator NodeSafe](/r/gov/dao:46)"), want);
});
