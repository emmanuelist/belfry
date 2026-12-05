import { test } from "node:test";
import assert from "node:assert/strict";
import { plainInline, plainLine, plainText } from "./md.ts";

test("bullets, links, escapes and emphasis become plain text", () => {
  assert.equal(plainText("- #12 Reversal check (by g1qm9x5kr0…)"), "• #12 Reversal check (by g1qm9x5kr0…)");
  assert.equal(plainText("Author: [@aeddi](/u/aeddi)"), "Author: @aeddi");
  assert.equal(plainText("### [Prop #44 - Add 3 validator\\(s\\) to the valset](/r/gov/dao:44)"), "Prop #44 - Add 3 validator(s) to the valset");
  assert.deepEqual(plainLine("### [Prop #44](/r/gov/dao:44)"), { text: "Prop #44", bullet: false, rule: false, quote: false, heading: 3 });
  assert.equal(plainText("_The rope is slack._"), "The rope is slack.");
  assert.equal(plainText("**3** active watches on `belfry`"), "3 active watches on belfry");
  assert.equal(plainText("![bell](/img.png) rings"), "bell rings");
});

test("rules, snake_case and plain lines", () => {
  assert.equal(plainText("---"), "———");
  assert.equal(plainLine(" * * * ").rule, true);
  assert.equal(plainText("call watch_exists_v2 now"), "call watch_exists_v2 now");
  assert.equal(plainText("Rings: 1 · read at block 1641899"), "Rings: 1 · read at block 1641899");
  assert.equal(plainText(""), "");
  assert.equal(plainText("2 * 3 = 6"), "2 * 3 = 6");
});

test("blockquotes lose their marker; inline-only text keeps a leading dash", () => {
  assert.deepEqual(plainLine("> The bell is **cracked**"), { text: "The bell is cracked", bullet: false, rule: false, quote: true, heading: 0 });
  assert.equal(plainText(">> nested"), "nested");
  assert.equal(plainText("[> Go to Memberstore <](/r/gov/dao/memberstore/v0)"), "> Go to Memberstore <");
  assert.equal(plainInline("[Prop #46 - Remove validator NodeSafe](/r/gov/dao:46)"), "Prop #46 - Remove validator NodeSafe");
  assert.equal(plainInline("- not a bullet here"), "- not a bullet here");
});
