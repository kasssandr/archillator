import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

new Function(readFileSync(new URL("../js/checks.js", import.meta.url), "utf-8")).call(globalThis);
const C = globalThis.ArchillatorChecks;

test("a faithful translation has no findings, with the tags kept or taken out", () => {
  const src = "As <dnt>Strabo, Geography</dnt> tells [p. 51] it.[^3]";
  assert.deepEqual(C.issues(src, "Wie <dnt>Strabo, Geography</dnt> [p. 51] berichtet.[^3]"), []);
  assert.deepEqual(C.issues(src, "Wie Strabo,\nGeography [p. 51] berichtet.[^3]"), []);
});

test("the four checks are Translatio's", () => {
  const src = "As <dnt>Strabo, Geography</dnt> tells [p. 51] it.[^3]";
  const codes = (out) => C.issues(src, out).map(f => f.code);
  assert.deepEqual(C.issues(src, "Wie <dnt>Strabo, Geography</dnt> [p. 51] berichtet.[^4]"),
    [{ code: "notes", missing: "[^3]", extra: "[^4]" }]);
  assert.deepEqual(codes("Wie <dnt>Strabo, Geography</dnt> berichtet.[^3]"), ["pages"]);
  assert.deepEqual(C.issues(src, "Wie <dnt>Strabon, Geographie</dnt> [p. 51] berichtet.[^3]"),
    [{ code: "dnt", passages: "Strabo, Geography" }]);
  assert.deepEqual(C.issues("[^3]: See <dnt>Smith</dnt>.", "Siehe <dnt>Smith</dnt>."), [{ code: "note_def" }]);
});

test("a protected passage counts only as a whole, not inside a longer word", () => {
  const src = "As <dnt>Strabo</dnt> and <dnt>“Geography” (1917)</dnt> tell.";
  assert.deepEqual(C.issues(src, "Wie Strabo und “Geography” (1917) berichten."), []);
  assert.deepEqual(C.issues(src, "Wie ÜStrabo und “Geography” (1917) berichten."), [{ code: "dnt", passages: "Strabo" }]);
  assert.deepEqual(C.issues(src, "Wie Strabos und “Geography” (1917)s berichten."), [{ code: "dnt", passages: "Strabo" }]);
  assert.deepEqual(C.issues("<dnt>a.b*c</dnt>", "x a.b*c y"), []);
});

test("what the run left is reported too", () => {
  assert.deepEqual(C.issues("Text.", null), [{ code: "open" }]);
  assert.deepEqual(C.issues("Text.", "[ERROR: overloaded]\n\nOriginal:\nText."), [{ code: "failed" }]);
  assert.deepEqual(C.issues("Text.", "[CONTENT FILTER - keeping original]\n\nText."), [{ code: "failed" }]);
});

test("the report lists each paragraph with a finding and counts them", () => {
  const rep = C.report(["A.[^1]", "B.", "C."], ["A.[^1]", "B.[^9]", null]);
  assert.equal(rep.total, 3);
  assert.deepEqual(rep.items.map(i => i.index), [1, 2]);
  assert.deepEqual(rep.counts, { notes: 1, open: 1 });
  const text = C.format("book.translate.md", rep, ["A.[^1]", "B.", "C."]);
  assert.match(text, /3 paragraphs, 2 with findings/);
  assert.match(text, /¶ 2 {2}B\.\n {4}note references differ from the source \(missing – · extra \[\^9\]\)/);
  assert.match(text, /¶ 3 {2}C\.\n {4}not translated yet/);
});
