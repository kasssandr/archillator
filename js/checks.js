/*
 * The check after a translation: each paragraph against its source.
 *
 * The same four checks as Translatio's, so that a translation made here is
 * judged as one made there:
 *   notes     the note references [^n] are the source's, none lost, none added
 *   pages     the page marks [p. n] stand in the same order
 *   note_def  a note definition [^n]: stays the source's
 *   dnt       every passage the source protects with <dnt> stands word for word,
 *             with its tags or without them
 * and two of the run itself: a paragraph that failed ([ERROR …], content
 * filter) and one not translated yet.
 */
(function (root) {
  "use strict";

  const NOTE_REF = /\[\^\d+\](?!:)/g;
  const NOTE_DEF = /^\s*(\[\^\d+\]:)/gm;
  const PAGE = /\[p\. ([^\]\n]+)\]/g;
  const DNT_SPAN = /<dnt>([\s\S]*?)<\/dnt>/g;
  const DNT_TAG = /<\/?dnt>/g;
  const FAILED = /^\[(?:ERROR|CONTENT FILTER)\b/;

  const spaced = (s) => s.replace(/\s+/g, " ").trim();
  const all = (re, s) => s.match(re) || [];
  const short = (s, n = 40) => (s.length <= n ? s : s.slice(0, n - 1).trimEnd() + "…");

  const WORD = /[\p{L}\p{N}_]/u;

  /** How often `needle` stands in `hay` as a whole: not as part of a longer word. */
  function count(hay, needle) {
    const esc = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = (WORD.test(needle[0]) ? "(?<![\\p{L}\\p{N}_])" : "") + esc +
      (WORD.test(needle[needle.length - 1]) ? "(?![\\p{L}\\p{N}_])" : "");
    return (hay.match(new RegExp(pattern, "gu")) || []).length;
  }

  /** The protected passages of the source that the translation does not carry word for word. */
  function changedProtected(source, out) {
    const bare = spaced(out.replace(DNT_TAG, ""));
    const need = new Map();
    for (const m of source.matchAll(DNT_SPAN)) {
      const t = spaced(m[1]);
      if (t) need.set(t, (need.get(t) || 0) + 1);
    }
    return [...need].filter(([t, n]) => count(bare, t) < n).map(([t]) => t);
  }

  function issues(source, out) {
    if (out === null || out === undefined) return [{ code: "open" }];
    if (FAILED.test(out.trim())) return [{ code: "failed" }];
    const found = [];
    const a = all(NOTE_REF, source).sort(), b = all(NOTE_REF, out).sort();
    if (a.join() !== b.join()) {
      const sa = new Set(a), sb = new Set(b);
      found.push({ code: "notes", missing: [...sa].filter(x => !sb.has(x)).sort().join(" "),
        extra: [...sb].filter(x => !sa.has(x)).sort().join(" ") });
    }
    const pa = all(PAGE, source), pb = all(PAGE, out);
    if (pa.join() !== pb.join()) found.push({ code: "pages", source: pa.join(" ") });
    if ([...source.matchAll(NOTE_DEF)].map(m => m[1]).join() !== [...out.matchAll(NOTE_DEF)].map(m => m[1]).join()) {
      found.push({ code: "note_def" });
    }
    const gone = changedProtected(source, out);
    if (gone.length) found.push({ code: "dnt", passages: gone.map(x => short(x)).join(" · ") });
    return found;
  }

  function describe(it) {
    switch (it.code) {
      case "notes": return `note references differ from the source (missing ${it.missing || "–"} · extra ${it.extra || "–"})`;
      case "pages": return `page marks differ from the source (${it.source || "none there"})`;
      case "note_def": return "note definition differs from the source";
      case "dnt": return `protected passage changed: ${it.passages}`;
      case "failed": return "not translated: error or content filter";
      case "open": return "not translated yet";
      default: return it.code;
    }
  }

  /** Every paragraph with a finding, and how many of each kind. */
  function report(sources, outs) {
    const items = [], counts = {};
    sources.forEach((src, i) => {
      const found = issues(src, outs[i]);
      if (!found.length) return;
      items.push({ index: i, issues: found });
      for (const f of found) counts[f.code] = (counts[f.code] || 0) + 1;
    });
    return { total: sources.length, items, counts };
  }

  /** The report as a text file. */
  function format(name, rep, sources) {
    const head = [`Check of the translation of ${name}`, `${rep.total} paragraphs, ${rep.items.length} with findings`, ""];
    const body = rep.items.map(({ index, issues: found }) =>
      `¶ ${index + 1}  ${short(spaced(sources[index].replace(DNT_TAG, "")), 60)}\n` +
      found.map(f => `    ${describe(f)}`).join("\n"));
    return head.concat(body).join("\n") + "\n";
  }

  root.ArchillatorChecks = { issues, changedProtected, describe, report, format };
})(typeof globalThis !== "undefined" ? globalThis : window);
