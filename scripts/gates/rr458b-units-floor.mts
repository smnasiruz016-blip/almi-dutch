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
//
//   npx tsx scripts/gates/rr458b-units-floor.mts              → GREEN or RED with the rule that failed
//   npx tsx scripts/gates/rr458b-units-floor.mts --red=all    → each injected fault must turn the gate RED by its own rule
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import * as wc from "../../src/lib/nl/word-count";

const ROOT = join(import.meta.dirname, "..", "..");
const ITEMS = "src/data/items";
const COMPOSER = "src/components/nl/ProductiveComposer.tsx";
const ROUTE = "src/app/api/nl/grade/route.ts";
const RUNNER = "src/components/nl/MockARunner.tsx";

interface Item { exam?: string; skill?: string; taskType?: string; title?: string; prompt?: string; payload?: Record<string, unknown> }
interface World {
  items: Map<string, Item[]>;
  src: Map<string, string>;
  gradable: ((s: string) => number) | undefined;
  min: number | undefined;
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
  return { items, src, gradable: typeof g === "function" ? (g as (s: string) => number) : undefined, min: typeof m === "number" ? m : undefined };
}

const isWriting = (it: Item) => it.taskType === "WRITING_PROMPT" && it.skill === "WRITING";
const STATED_WORDS = /(\d+)\s*(?:tot|to)\s*(\d+)\s*(?:woorden|words)/i;
const STATED_CHARS = /\d+\s*(?:tot|to|–|-)\s*\d+\s*(?:characters|tekens)/i;

function check(w: World): [string, string][] {
  const bad: [string, string][] = [];
  // U1
  let n = 0;
  for (const [f, arr] of w.items) for (const it of arr) {
    const p = it.payload ?? {};
    const where = `${f} "${it.title}"`;
    if ("charBand" in p) bad.push(["U1", `${where} still has a charBand (characters)`]);
    const text = JSON.stringify([p.criteria, p.stimulus, it.prompt]);
    if (STATED_CHARS.test(text)) bad.push(["U1", `${where} states its length in characters: ${text.match(STATED_CHARS)![0]}`]);
    if (!isWriting(it)) continue;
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
const firstWriting = (w: World) => [...w.items.values()].flat().find(isWriting)!;
const FAULTS: Record<string, [string, (w: World) => void]> = {
  "char-band": ["U1", (w) => { const p = firstWriting(w).payload!; p.charBand = p.wordBand; delete p.wordBand; }],
  "no-band": ["U1", (w) => { delete firstWriting(w).payload!.wordBand; }],
  "stated-mismatch": ["U1", (w) => { const it = [...w.items.values()].flat().find((i) => isWriting(i) && STATED_WORDS.test(JSON.stringify(i.payload)))!; (it.payload!.wordBand as { min: number }).min += 1; }],
  "stated-chars": ["U1", (w) => { (firstWriting(w).payload!.criteria as string[]).push("roughly 80 to 130 characters"); }],
  "composer-chars": ["U2", edit(COMPOSER, "const wordCount = countWords(text);", "const wordCount = text.trim().length;")],
  "composer-label": ["U2", edit(COMPOSER, "{wordCount} {BAND_UNIT} · target", "{wordCount} characters · target")],
  "rule-raw": ["F0", (w) => { w.gradable = (s) => s.trim().length; }],
  "rule-missing": ["F0", (w) => { w.gradable = undefined; }],
  "server-raw": ["F1", edit(ROUTE, "gradableLength(response) < MIN_GRADE_CHARS", "response.length < 20")],
  "screen-raw": ["F2", edit(COMPOSER, "canGrade = gradableLength(text) >= MIN_GRADE_CHARS", "canGrade = text.trim().length >= 20")],
  "mock-raw": ["F3", edit(RUNNER, "gradableLength(text) < MIN_GRADE_CHARS", "text.length < 20")],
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
  console.log("✓ U1 bands in words · U2 composer counts words · F0 real-words floor · F1 server · F2 screen · F3 mock runner");
}
