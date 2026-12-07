import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

new Function(readFileSync(new URL("../js/prepared.js", import.meta.url), "utf-8")).call(globalThis);
const P = globalThis.ArchillatorPrepared;

const SOURCE = "---\ntitle: “If You Are Not the King”: Prophecies\nauthor:\n    - Idan Breier\nformat_version: 0.7.0\n---\n\n" +
  "[p. 1]\n\n## *religions*\n\n# “If You Are Not the King”: Prophecies\n\nThe text.[^1]\n\n[^1]: A note.\n";

test("the header is kept apart and the body split into paragraphs", () => {
  const { front, paragraphs } = P.split(SOURCE.replace(/\n/g, "\r\n"));
  assert.ok(front.startsWith("---\ntitle:") && front.endsWith("\n---\n"));
  assert.deepEqual(paragraphs, ["[p. 1]", "## *religions*", "# “If You Are Not the King”: Prophecies", "The text.[^1]", "[^1]: A note."]);
  assert.equal(P.split("No header.\n\nTwo.").front, "");
});

test("the translation's header says what it has become, as Translatio's does", () => {
  const { front } = P.split(SOURCE);
  const de = ["[p. 1]", "## *religions*", "# „Wenn du nicht der *König* bist“: Prophezeiungen[^2]", "Der Text.[^1]"];
  const head = P.translatedHeader(front, { language: "de", sourceLanguage: "en", models: ["gemini-3.8-flash"], paragraphs: de });
  assert.match(head, /^title: "„Wenn du nicht der König bist“: Prophezeiungen"$/m);
  assert.match(head, /^original_title: "“If You Are Not the King”: Prophecies"$/m);
  assert.match(head, /^language: "de"$/m);
  assert.match(head, /^original_language: "en"$/m);
  assert.match(head, /^translated_with: "Archillator, gemini-3.8-flash"$/m);
  assert.match(head, /^author:\n {4}- Idan Breier\nformat_version: 0\.7\.0$/m);      // the rest untouched
  assert.equal(head.match(/^title:/gm).length, 1);
});

test("a stated language of the source wins over the briefing's, and none is invented", () => {
  const front = "---\ntitle: T\nlanguage: fr\n---\n";
  assert.match(P.translatedHeader(front, { language: "de", sourceLanguage: "en" }), /^original_language: "fr"$/m);
  const none = P.translatedHeader("---\ntitle: T\n---\n", { language: "de" });
  assert.doesNotMatch(none, /original_language/);
  assert.match(none, /^title: "T"$/m);                       // no heading of its own: the original's title stays
  assert.equal(P.translatedHeader("", { language: "de" }), "");
});

test("a briefing is recognised by its name and tells the languages", () => {
  assert.ok(P.isBriefing("Breier - Wenn.translate.briefing.txt"));
  assert.ok(!P.isBriefing("Breier.translate.md"));
  assert.ok(P.belongsTo("Breier - X.translate.briefing.txt", "Breier - X.translate.md"));
  assert.ok(!P.belongsTo("Other.translate.briefing.txt", "Breier - X.translate.md"));
  const b = "Translation briefing\n…\nSource language: English. Target language: German.\n\n7. … Johanan b. Zakkai -> Jochanan ben Sakkai\n";
  assert.deepEqual(P.languages(b), { source: "en", target: "de" });
  assert.deepEqual(P.languages("nothing"), { source: "", target: "" });
  const p = P.prompt(b);
  assert.ok(p.includes("Jochanan ben Sakkai") && p.includes("keep the <dnt> and </dnt> tags"));
  assert.equal(P.prompt("  "), "");
});
