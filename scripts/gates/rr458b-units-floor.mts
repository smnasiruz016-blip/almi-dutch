// RR-458b gate (coordinator decisions on RR-456), in the build after rr456-word-rule.mts.
//
// Decision 1 — the writing counter follows the official exam unit. The Staatsexamen NT2 (Programma I and II, also the
// Inburgering B1 route) counts WORDS: its W button shows the words used, and Programma II tasks state "hoeveel woorden"
// (staatsexamensnt2.nl/voorbereiden/hoe-ziet-het-examen-eruit, read 18 Dec 2026). The bank's bands were characters.
//   U1 BANDS     every writing item in src/data/items has payload.wordBand (integers, 1 ≤ min < max ≤ 400) and no
//                charBand; an item whose own text states "X tot Y woorden" has exactly that band; no item states its
//                length in characters
//   U2 COMPOSER  src/components/nl/ProductiveComposer.tsx reads wordBand, counts with countWords() from
//                @/lib/nl/word-count, and its counter says words, not characters
// Decision 2 — a real-words minimum before AI feedback, like almi-danish #22 (gradableLength + MIN_GRADE_CHARS).
//   F0 RULE      gradableLength() counts characters of real words only: a row of dashes or dots is under the floor
//   F1 SERVER    src/app/api/nl/grade/route.ts refuses gradableLength(response) < MIN_GRADE_CHARS
//   F2 SCREEN    the practice composer's canGrade is gradableLength(text) >= MIN_GRADE_CHARS
//   F3 MOCK      the mock runner marks "short" on gradableLength(text) < MIN_GRADE_CHARS
// Decision 3 (owner, RR-463, 18 Dec 2026) — the Inburgeringsexamen A2 Schrijven counts SENTENCES, not words: DUO's
// three official A2 practice exams (inburgeren.nl, read 18 Dec 2026) say "Schrijf in hele zinnen" on every e-mail and
// note, "Schrijf minimaal drie zinnen" on the free text, and give no word count anywhere. So A2 has no word target.
//   S1 NO A2 TARGET  no INBURGERING_A2 writing item has a wordBand or charBand, and none states a word range
//   S2 GUIDANCE      every A2 writing item has payload.a2Task, a kind src/lib/nl/a2-sentences.ts maps to sentence
//                    guidance; the practice composer shows that guidance (data-testid="a2-sentence-guide")
//   S3 SOURCE        src/lib/nl/a2-sentences.ts records the inburgeren.nl source URL and the date read (2026-12-18),
//                    and the composer shows the source with the guidance
// U1 above applies to every writing item EXCEPT A2 (B1, NT2 I, NT2 II keep their word bands).
//
//   npx tsx scripts/gates/rr458b-units-floor.mts              → GREEN or RED with the rule that failed
//   npx tsx scripts/gates/rr458b-units-floor.mts --red=all    → each injected fault must turn the gate RED by its own rule
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import * as wc from "../../src/lib/nl/word-count";

const ROOT = join(import.meta.dirname, "..", "..");
const ITEMS = "src/data/items";
const COMPOSER = "src/components/nl/ProductiveComposer.tsx";
const ROUTE = "src/app/api/nl/grade/route.ts";
const RUNNER = "src/components/nl/MockARunner.tsx";
const A2LIB = "src/lib/nl/a2-sentences.ts";

interface Item { exam?: string; skill?: string; taskType?: string; title?: string; prompt?: string; payload?: Record<string, unknown> }
interface A2Lib { guide: Record<string, string>; source: { url?: unknown; read?: unknown } }
interface World {
  items: Map<string, Item[]>;
  src: Map<string, string>;
  gradable: ((s: string) => number) | undefined;
  min: number | undefined;
  a2: A2Lib | undefined;
}

// The A2 module is loaded if it exists, so that on a tree without it the gate fails by rule S2/S3, not by a crash.
let a2Loaded: A2Lib | undefined;
if (existsSync(join(ROOT, A2LIB))) {
  const m = (await import(pathToFileURL(join(ROOT, A2LIB)).href)) as Record<string, unknown>;
  if (m.A2_SENTENCE_GUIDE && typeof m.A2_SENTENCE_GUIDE === "object" && m.A2_SOURCE && typeof m.A2_SOURCE === "object")
    a2Loaded = { guide: m.A2_SENTENCE_GUIDE as Record<string, string>, source: m.A2_SOURCE as A2Lib["source"] };
}

const read = (p: string) => readFileSync(join(ROOT, p), "utf8").replace(/\r\n/g, "\n");
function load(): World {
  const items = new Map<string, Item[]>();
  for (const f of readdirSync(join(ROOT, ITEMS))) {
    if (!f.endsWith(".json")) continue;
    try { const a = JSON.parse(read(`${ITEMS}/${f}`)); if (Array.isArray(a)) items.set(f, a as Item[]); } catch { /* not a bundle */ }
  }
  const src = new Map([COMPOSER, ROUTE, RUNNER].map((p) => [p, read(p)] as [string, string]));
  const g = (wc as Record<string, unknown>).gradableLength;
  const m = (wc as Record<string, unknown>).MIN_GRADE_CHARS;
  const a2 = a2Loaded ? { guide: { ...a2Loaded.guide }, source: { ...a2Loaded.source } } : undefined;
  return { items, src, gradable: typeof g === "function" ? (g as (s: string) => number) : undefined, min: typeof m === "number" ? m : undefined, a2 };
}

const isWriting = (it: Item) => it.taskType === "WRITING_PROMPT" && it.skill === "WRITING";
const isA2 = (it: Item) => it.exam === "INBURGERING_A2";
const STATED_ANY_WORDS = /\d+\s*(?:woorden|words)\b/i;
const STATED_WORDS = /(\d+)\s*(?:tot|to)\s*(\d+)\s*(?:woorden|words)/i;
const STATED_CHARS = /\d+\s*(?:tot|to|–|-)\s*\d+\s*(?:characters|tekens)/i;

function check(w: World): [string, string][] {
  const bad: [string, string][] = [];
  // U1 (+ S1, S2 per A2 item)
  let n = 0;
  let a2n = 0;
  for (const [f, arr] of w.items) for (const it of arr) {
    const p = it.payload ?? {};
    const where = `${f} "${it.title}"`;
    if ("charBand" in p) bad.push(["U1", `${where} still has a charBand (characters)`]);
    const text = JSON.stringify([p.criteria, p.stimulus, it.prompt]);
    if (STATED_CHARS.test(text)) bad.push(["U1", `${where} states its length in characters: ${text.match(STATED_CHARS)![0]}`]);
    if (!isWriting(it)) continue;
    if (isA2(it)) {
      // S1 — A2 counts sentences: no word target of any kind
      if ("wordBand" in p) bad.push(["S1", `${where} is A2 but has a word target: wordBand ${JSON.stringify(p.wordBand)}`]);
      if (STATED_ANY_WORDS.test(text)) bad.push(["S1", `${where} is A2 but states a word count: ${text.match(STATED_ANY_WORDS)![0]}`]);
      // S2 — it names its official task kind, which maps to sentence guidance
      const k = p.a2Task;
      if (typeof k !== "string" || !w.a2 || typeof w.a2.guide[k] !== "string") bad.push(["S2", `${where} is A2 but has no sentence guidance (payload.a2Task ${JSON.stringify(k ?? null)})`]);
      a2n++;
      continue;
    }
    n++;
    const b = p.wordBand as { min?: unknown; max?: unknown } | undefined;
    if (!b || !Number.isInteger(b.min) || !Number.isInteger(b.max) || (b.min as number) < 1 || (b.min as number) >= (b.max as number) || (b.max as number) > 400) {
      bad.push(["U1", `${where} has no sane wordBand: ${JSON.stringify(b ?? null)}`]);
      continue;
    }
    const s = text.match(STATED_WORDS);
    if (s && (b.min !== +s[1] || b.max !== +s[2])) bad.push(["U1", `${where} states ${s[1]}–${s[2]} words but its band is ${b.min}–${b.max}`]);
  }
  if (n === 0) bad.push(["U1", "no writing items found: update this gate"]);
  if (a2n === 0) bad.push(["S1", "no A2 writing items found: update this gate"]);
  // S2 — the guidance itself, and the composer showing it
  if (!w.a2) bad.push(["S2", `${A2LIB} is missing or does not export A2_SENTENCE_GUIDE / A2_SOURCE`]);
  else {
    const kinds = Object.keys(w.a2.guide);
    if (kinds.length === 0) bad.push(["S2", `${A2LIB} A2_SENTENCE_GUIDE is empty`]);
    for (const k of kinds) {
      const g = w.a2.guide[k];
      if (typeof g !== "string" || !/\bsentences?\b/i.test(g)) bad.push(["S2", `${A2LIB} guidance for ${k} does not speak of sentences: ${JSON.stringify(g)}`]);
      else if (/\d+\s*(?:–|-|to)\s*\d+\s*words/i.test(g)) bad.push(["S2", `${A2LIB} guidance for ${k} gives a word target: ${g}`]);
    }
  }
  const comp = (w.src.get(COMPOSER) ?? "").replace(/^import[^\n]*\n/gm, "");
  const compImports = w.src.get(COMPOSER) ?? "";
  if (!/from "@\/lib\/nl\/a2-sentences"/.test(compImports) || !/data-testid="a2-sentence-guide"/.test(comp) || !/\ba2SentenceGuide\(/.test(comp))
    bad.push(["S2", `${COMPOSER} does not show the A2 sentence guidance (a2SentenceGuide() from @/lib/nl/a2-sentences, data-testid="a2-sentence-guide")`]);
  // S3 — the source is recorded and shown
  if (!w.a2) bad.push(["S3", `${A2LIB} is missing: no source recorded for the A2 sentence guidance`]);
  else {
    const { url, read: date } = w.a2.source;
    if (typeof url !== "string" || !/^https:\/\/(?:www\.)?inburgeren\.nl\//.test(url)) bad.push(["S3", `${A2LIB} A2_SOURCE.url is not an inburgeren.nl page: ${JSON.stringify(url ?? null)}`]);
    if (date !== "2026-12-18") bad.push(["S3", `${A2LIB} A2_SOURCE.read is ${JSON.stringify(date ?? null)}, expected the date read, "2026-12-18"`]);
  }
  if (!/\bA2_SOURCE\.url\b/.test(comp)) bad.push(["S3", `${COMPOSER} does not show the source (A2_SOURCE.url) with the A2 guidance`]);
  // U2
  const c = w.src.get(COMPOSER) ?? "";
  const body = c.replace(/^import[^\n]*\n/gm, "");
  if (!/from "@\/lib\/nl\/word-count"/.test(c) || !/\bcountWords\(text\)/.test(body)) bad.push(["U2", `${COMPOSER} does not count with countWords() from @/lib/nl/word-count`]);
  if (!/\bwordBand\b/.test(body) || /\bcharBand\b/.test(body)) bad.push(["U2", `${COMPOSER} does not read the word band`]);
  if (/\bcharacters\b/.test(body)) bad.push(["U2", `${COMPOSER} counter still says characters`]);
  // F0
  if (!w.gradable || w.min === undefined) bad.push(["F0", "src/lib/nl/word-count.ts has no gradableLength() / MIN_GRADE_CHARS"]);
  else {
    if (w.min !== 20) bad.push(["F0", `MIN_GRADE_CHARS is ${w.min}, expected 20 (almi-danish #22)`]);
    const cases: [string, boolean][] = [
      ["— — — — — — — — — — — — —", false], [". . . . . . . . . . . . . .", false], ["- - - - - - - - - - - ok", false],
      ["     ja      nee      ", false], ["Ik kom morgen niet naar de les.", true], ["Beste Anna, tot morgen!", true],
    ];
    for (const [t, ok] of cases) if ((w.gradable(t) >= w.min) !== ok) bad.push(["F0", `gradableLength(${JSON.stringify(t)}) = ${w.gradable(t)}: ${ok ? "should pass" : "should be under"} the floor`]);
  }
  // F1–F3
  const floor: [string, string, RegExp, RegExp][] = [
    ["F1", ROUTE, /gradableLength\(response\)\s*<\s*MIN_GRADE_CHARS/, /response\.length\s*</],
    ["F2", COMPOSER, /canGrade\s*=\s*gradableLength\(text\)\s*>=\s*MIN_GRADE_CHARS/, /canGrade\s*=\s*text\.trim\(\)\.length/],
    ["F3", RUNNER, /gradableLength\(text\)\s*<\s*MIN_GRADE_CHARS\)\s*\{\s*setAi\([^\n]*"short"/, /text\.length\s*<\s*\d/],
  ];
  for (const [r, p, need, old] of floor) {
    const s = w.src.get(p) ?? "";
    if (!need.test(s)) bad.push([r, `${p} does not apply the real-words floor (gradableLength < MIN_GRADE_CHARS)`]);
    if (old.test(s)) bad.push([r, `${p} still has a raw length floor: ${s.match(old)![0]}`]);
  }
  return bad;
}

const edit = (p: string, a: string | RegExp, b: string) => (w: World) => {
  const s = w.src.get(p)!;
  const t = s.replace(a, b);
  if (t === s) throw new Error(`fault could not be injected into ${p}: ${a}`);
  w.src.set(p, t);
};
const firstWriting = (w: World) => [...w.items.values()].flat().find((i) => isWriting(i) && !isA2(i))!;
const firstA2 = (w: World) => [...w.items.values()].flat().find((i) => isWriting(i) && isA2(i))!;
const FAULTS: Record<string, [string, (w: World) => void]> = {
  "char-band": ["U1", (w) => { const p = firstWriting(w).payload!; p.charBand = p.wordBand; delete p.wordBand; }],
  "no-band": ["U1", (w) => { delete firstWriting(w).payload!.wordBand; }],
  "stated-mismatch": ["U1", (w) => { const it = [...w.items.values()].flat().find((i) => isWriting(i) && !isA2(i) && STATED_WORDS.test(JSON.stringify(i.payload)))!; (it.payload!.wordBand as { min: number }).min += 1; }],
  "stated-chars": ["U1", (w) => { (firstWriting(w).payload!.criteria as string[]).push("roughly 80 to 130 characters"); }],
  "composer-chars": ["U2", edit(COMPOSER, "const wordCount = countWords(text);", "const wordCount = text.trim().length;")],
  "composer-label": ["U2", edit(COMPOSER, "{wordCount} {BAND_UNIT} · target", "{wordCount} characters · target")],
  "rule-raw": ["F0", (w) => { w.gradable = (s) => s.trim().length; }],
  "rule-missing": ["F0", (w) => { w.gradable = undefined; }],
  "server-raw": ["F1", edit(ROUTE, "gradableLength(response) < MIN_GRADE_CHARS", "response.length < 20")],
  "screen-raw": ["F2", edit(COMPOSER, "canGrade = gradableLength(text) >= MIN_GRADE_CHARS", "canGrade = text.trim().length >= 20")],
  "mock-raw": ["F3", edit(RUNNER, "gradableLength(text) < MIN_GRADE_CHARS", "text.length < 20")],
  "a2-band": ["S1", (w) => { firstA2(w).payload!.wordBand = { min: 7, max: 21 }; }],
  "a2-stated-words": ["S1", (w) => { (firstA2(w).payload!.criteria as string[]).push("Write about 25 words"); }],
  "a2-no-task": ["S2", (w) => { delete firstA2(w).payload!.a2Task; }],
  "a2-unknown-task": ["S2", (w) => { firstA2(w).payload!.a2Task = "ESSAY"; }],
  "guide-in-words": ["S2", (w) => { const k = Object.keys(w.a2!.guide)[0]; w.a2!.guide[k] = "Write 20 to 30 words."; }],
  "composer-no-guide": ["S2", edit(COMPOSER, 'data-testid="a2-sentence-guide"', 'data-testid="guide"')],
  "lib-missing": ["S3", (w) => { w.a2 = undefined; }],
  "source-elsewhere": ["S3", (w) => { w.a2!.source.url = "https://inburgering.org/nl/exam-info/a2-writing-guide"; }],
  "source-no-date": ["S3", (w) => { delete w.a2!.source.read; }],
  "composer-no-source": ["S3", edit(COMPOSER, /A2_SOURCE\.url/g, "SOURCE_URL")],
};

const red = process.argv.find((a) => a.startsWith("--red="))?.slice(6);
if (red) {
  const names = red === "all" ? Object.keys(FAULTS) : red.split(",");
  let ok = 0;
  for (const n of names) {
    const [rule, inject] = FAULTS[n];
    const w = load();
    inject(w);
    const hit = check(w).filter(([r]) => r === rule);
    if (hit.length) { ok++; console.log(`RED   --red=${n.padEnd(16)} → ${rule}  ${hit[0][1]}`); } else console.log(`✗ --red=${n} did NOT turn ${rule} red`);
  }
  if (ok !== names.length) process.exit(1);
  console.log(`✓ all ${ok} injected fault(s) turned the gate RED by their own rule`);
} else {
  const w = load();
  const n = [...w.items.values()].flat().filter(isWriting).length;
  console.log(`=== RR-458b units + AI floor gate — ${w.items.size} bundles, ${n} writing items ===`);
  const bad = check(w);
  if (bad.length) {
    // the first problem of every rule, then the rest up to 20
    const first = bad.filter((b, i) => bad.findIndex((x) => x[0] === b[0]) === i);
    const shown = [...new Set([...first, ...bad])].slice(0, Math.max(20, first.length));
    for (const [r, m] of shown) console.error(`✗ ${r}  ${m}`);
    const by = [...new Set(bad.map(([r]) => r))].join(", ");
    console.error(`RED — ${bad.length} problem(s) (${by})`);
    process.exit(1);
  }
  const a2 = [...w.items.values()].flat().filter((i) => isWriting(i) && isA2(i)).length;
  console.log(`✓ U1 bands in words (${n - a2} non-A2) · U2 composer counts words · F0 real-words floor · F1 server · F2 screen · F3 mock runner · S1 no A2 word target (${a2} A2) · S2 A2 sentence guidance · S3 source recorded`);
}
