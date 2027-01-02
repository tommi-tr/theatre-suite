import assert from "node:assert/strict";
import { test } from "node:test";
import { choose, covered } from "./spdx.mjs";

const OK = ["MIT", "Apache-2.0", "ISC", "MPL-2.0"];

test("takes the accepted licence when there is a choice", () => {
  assert.deepEqual(choose("Apache-2.0 OR MIT", OK), ["MIT"]);
  assert.deepEqual(choose("MIT/Apache-2.0", OK), ["MIT"]);
  assert.deepEqual(choose("GPL-3.0-only OR MIT", OK), ["MIT"]);
});
test("needs every licence joined by AND", () => {
  assert.deepEqual(choose("(Apache-2.0 OR MIT) AND ISC", OK), ["MIT", "ISC"]);
  assert.equal(choose("MIT AND GPL-3.0-only", OK), null);
});
test("refuses what it does not know", () => {
  for (const e of ["GPL-3.0", "LGPL-3.0-or-later", "GPL-2.0-only WITH Font-exception-2.0", "SEE LICENSE IN x", "", undefined]) assert.equal(choose(e, OK), null);
});
test("finds the files already declared", () => {
  assert.equal(covered("a/b/c.ogg", ["a/b/"]), true);
  assert.equal(covered("a/bc.ogg", ["a/b"]), false);
});
