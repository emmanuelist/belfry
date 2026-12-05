import { test } from "node:test";
import assert from "node:assert/strict";
import { ChainError, parsePagePath } from "./onyx.ts";

test("parses a realm path and a sub-path", () => {
  assert.deepEqual(parsePagePath("gno.land/r/gov/dao"), { pkg: "gno.land/r/gov/dao", sub: "", path: "gno.land/r/gov/dao" });
  assert.deepEqual(parsePagePath(" gno.land/r/gov/dao:proposals/3 "), { pkg: "gno.land/r/gov/dao", sub: "proposals/3", path: "gno.land/r/gov/dao:proposals/3" });
});

test("accepts a gnoweb URL", () => {
  assert.equal(parsePagePath("https://onyx.testnets.gno.land/r/demo/boards").path, "gno.land/r/demo/boards");
});

test("refuses empty, oversized, package (p/) and malformed paths", () => {
  for (const bad of ["", "   ", "gno.land/p/demo/avl", "gno.land/r/", "r/gov/dao", "gno.land/r/Gov", "gno.land/r/a b", "gno.land/r/" + "a".repeat(300)]) {
    assert.throws(() => parsePagePath(bad), (e: unknown) => e instanceof ChainError && e.code === "invalid_path", bad);
  }
});
