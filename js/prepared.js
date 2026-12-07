/*
 * A prepared document (Scriptor, Translatio): its header and its briefing.
 *
 * Header. A prepared document opens with a YAML block (--- … ---). It is not
 * sent to the model. On download it says what the text has become: its own
 * title and language, the original's title and language, and that it was
 * translated with the help of AI (translated_with). Scriptor's colophon reads
 * these fields; Translatio writes the same ones, so a translation made here
 * is described as one made there.
 *
 * Briefing. Translatio's preparation, like `scriptor translate-prep`, writes a
 * briefing beside the source text (X.translate.md, X.translate.briefing.txt):
 * the forms names take in the target language, the rule for passages in a
 * third language, further instructions. It is added to the prompt.
 */
(function (root) {
  "use strict";

  const FRONT = /^---\n[\s\S]*?\n---\n/;
  const PAGE_ONLY = /^\[p\. [^\]\n]+\]$/;

  /** The header, untouched, and the paragraphs of the body. */
  function split(text) {
    text = text.replace(/\r\n/g, "\n");
    const m = text.match(FRONT);
    const front = m ? m[0] : "";
    const paragraphs = text.slice(front.length).split(/\n\s*\n/).map(p => p.trim()).filter(p => p);
    return { front, paragraphs };
  }

  /** The header's fields in order: a key and its lines (its own and the indented ones of a list). */
  function fields(front) {
    const inner = front.replace(/^---\n/, "").replace(/\n---\n$/, "");
    const out = [];
    for (const line of inner.split("\n")) {
      const key = line.match(/^([A-Za-z_][\w-]*):/);
      if (key || !out.length) out.push({ key: key ? key[1] : "", lines: [line] });
      else out[out.length - 1].lines.push(line);
    }
    return out;
  }

  function value(front, key) {
    const f = fields(front).find(x => x.key === key);
    if (!f) return "";
    const v = f.lines[0].slice(f.lines[0].indexOf(":") + 1).trim();
    return v.length >= 2 && v[0] === v[v.length - 1] && (v[0] === '"' || v[0] === "'") ? v.slice(1, -1) : v;
  }

  function quote(v) {
    return '"' + String(v).replace(/"/g, "'") + '"';
  }

  /** The header with these fields set: each in its place if the header has it, else at the end. */
  function setFields(front, put) {
    const out = [], done = new Set();
    for (const f of fields(front)) {
      if (f.key && f.key in put) {
        if (!done.has(f.key) && put[f.key]) out.push(`${f.key}: ${quote(put[f.key])}`);
        done.add(f.key);
      } else out.push(...f.lines);
    }
    for (const [k, v] of Object.entries(put)) if (!done.has(k) && v) out.push(`${k}: ${quote(v)}`);
    return "---\n" + out.join("\n") + "\n---\n";
  }

  function plain(s) {
    return s.replace(/\[\^[^\]]+\]/g, "").replace(/[*_]+/g, "").trim();
  }

  /** The translation's own title: its first heading of the first rank, if it opens the text. */
  function guessTitle(paragraphs) {
    const blocks = paragraphs.filter(p => !PAGE_ONLY.test(p.trim())).slice(0, 6);
    for (const b of blocks) {
      const m = b.trim().match(/^# (.+)$/);
      if (m) return plain(m[1]);
    }
    return "";
  }

  /**
   * The header of the translation. `language`: the target language;
   * `sourceLanguage`: the original's, where the briefing names it; `models`:
   * the models whose words stand in the translation.
   */
  function translatedHeader(front, { language, sourceLanguage = "", models = [], paragraphs = [] }) {
    if (!front) return "";
    const originalTitle = value(front, "original_title") || value(front, "title");
    const stated = value(front, "language").split("-")[0].toLowerCase();
    const original = value(front, "original_language") || (stated && stated !== language ? stated : "") || sourceLanguage;
    return setFields(front, {
      title: guessTitle(paragraphs) || originalTitle,
      original_title: originalTitle,
      language,
      original_language: original && original !== language ? original : "",
      translated_with: ["Archillator", ...models].join(", "),
    });
  }

  // ----- the briefing ---------------------------------------------------------

  const LANGUAGES = {
    english: "en", german: "de", french: "fr", spanish: "es", italian: "it", latin: "la",
    "ancient greek": "grc", "modern greek": "el", greek: "el", dutch: "nl", portuguese: "pt",
    polish: "pl", russian: "ru", hebrew: "he",
  };

  function isBriefing(name) {
    return /\.briefing\.(txt|md)$/i.test(name || "");
  }

  /** Whether a briefing file was written for this document: X.briefing.txt beside X.md. */
  function belongsTo(briefingName, documentName) {
    const a = briefingName.replace(/\.briefing\.(txt|md)$/i, "").toLowerCase();
    const b = documentName.replace(/\.[^.]+$/, "").toLowerCase();
    return a === b;
  }

  /** The languages the briefing names ("Source language: English. Target language: German."), as codes. */
  function languages(briefing) {
    const code = (name) => LANGUAGES[(name || "").trim().toLowerCase()] || "";
    const src = briefing.match(/Source language:\s*([^.\n]+)\./i);
    const tgt = briefing.match(/Target language:\s*([^.\n]+)\./i);
    return { source: code(src && src[1]), target: code(tgt && tgt[1]) };
  }

  /** The briefing as part of the prompt. The tool's own rules come first and win. */
  function prompt(briefing) {
    if (!briefing || !briefing.trim()) return "";
    return "\n\nBriefing for this document, from its preparation. Follow it. Where it differs from the rules above, " +
      "the rules above apply: in particular, keep the <dnt> and </dnt> tags in your output; they are taken out afterwards.\n" +
      briefing.trim() + "\n";
  }

  root.ArchillatorPrepared = { split, fields, value, setFields, guessTitle, translatedHeader,
    isBriefing, belongsTo, languages, prompt };
})(typeof globalThis !== "undefined" ? globalThis : window);
