// RR-484 gate. Reads what production serves: mocks-2026.json and mock-a.json through lib/nl/mock-a.ts, public/audio/nl,
// public/pictures/nl, woorden.json, lib/nl/law.ts, lib/nl/mock-clock.ts and the page sources.
//
//   npx tsx scripts/gates/rr484-world-class.mts             GREEN on the real sources, or exit 1
//   npx tsx scripts/gates/rr484-world-class.mts --red=all   inject each fault in memory; exit 0 only if EVERY fault is
//                                                           caught by ITS OWN rule
//
//  W1  COUNTS    every form has the official number of questions and tasks per part (A2: the pack's practice format)
//  W2  KEYS      3 options (Mock A reading: 4), the key is an option, an explanation exists, and the evidence of every new
//                reading/listening question stands in its text or transcript; no key letter above 45% of a section
//  W3  MODELS    every new writing/speaking task has a simple and a strong model; written ones keep to the word range shown
//  W4  AUDIO     every item with a clip has a real mp3 (over 8 KB), and the page points at it
//  W5  PICTURES  every item with a picture has an SVG without scripts, links or the hidden description
//  W6  UNIQUE    no title, question or task text twice (mocks and practice together)
//  W7  NO LEAK   nothing the mock page sends holds a key, explanation, evidence, transcript, heard question, picture
//                description, model answer or check page
//  W8  CLAIMS    the retired claims (ONA as part of today's exam, "B1 from 2022, A2 otherwise", …) are nowhere in src;
//                the checked sentences are on the pages that need them
//  W9  CLOCK     a deadline survives a reload, is never submitted silently after an absence, and the runner uses it
//  W10 LOGIN     the home page has no fixed "Log in": the link asks whether the visitor is signed in
//  W11 VOLUMES   the counts on home and pricing come from siteCounts(), which equals a recount of the files
//  W12 WORDS     the word trainer: 8 themes of 12, the word stands in its sentence, one right meaning
//  W13 MARKING   each form marks its own items only: all right = 100%, all blank = 0
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { ALL_MOCK_ITEMS, MOCK_FORMS, gradeMockObjective, hasClip, mockId, mockItemsOf, toClientItem, type MockAItem, type MockFormMeta } from "../../src/lib/nl/mock-a";
import { siteCounts } from "../../src/lib/nl/counts";
import * as clock from "../../src/lib/nl/mock-clock";
import { countWords } from "../../src/lib/nl/word-count";

const ROOT = join(import.meta.dirname, "..", "..");
const read = (p: string) => readFileSync(join(ROOT, p), "utf8").replace(/\r\n/g, "\n");
// official counts: staatsexamensnt2.nl (Lezen 36, Luisteren about 40, Schrijven I 8+2+2, II 7–8+1–2+1–2, Spreken I 8+8,
// II 4+8+1). A2 and KNM: DUO publishes only "4 assignments" for Schrijven; the rest is the pack's practice format.
const COUNTS: Record<string, Record<string, [number, number]>> = {
  PROGRAMMA_I: { READING: [36, 36], LISTENING: [38, 42], WRITING: [12, 12], SPEAKING: [16, 16] },
  PROGRAMMA_II: { READING: [36, 36], LISTENING: [38, 42], WRITING: [9, 12], SPEAKING: [13, 13] },
  INBURGERING_A2: { READING: [24, 25], LISTENING: [22, 24], WRITING: [4, 4], SPEAKING: [16, 16] },
  KNM: { KNM: [40, 40] },
};
const FORMS = ["programma-i", "programma-i-b", "programma-i-c", "programma-ii", "programma-ii-b", "programma-ii-c", "inburgering-a2-a", "inburgering-a2-b", "knm", "knm-b", "knm-c"];

const BANNED: [RegExp, string][] = [
  [/\(language, KNM, ONA\)|Language \+ KNM \+ ONA|language \+ KNM \+ ONA/, "ONA as a part of today's inburgering exam"],
  [/plus KNM and ONA|KNM \(Knowledge of Dutch Society\) and ONA|including KNM and ONA|with KNM and ONA|adds KNM and ONA/, "ONA as a part of today's inburgering exam"],
  [/A2 otherwise|B1 for (obligations|people whose)|set by (when your obligation|your integration-obligation date)/, "the level by date alone"],
  [/B1 (is|will be) (required|needed) for (naturalis|citizenship)/i, "B1 for naturalisation"],
  [/20\d\d (prices|fees)/i, "a year for the fees"],
  [/ONA practice(?! \(for people under the Civic Integration Act 2013 only\)| (stays|for people|is clearly))/, "ONA practice without the 2013-law note"],
];
const MUST: [string, RegExp, string][] = [
  ["src/lib/nl/law.ts", /Under the 2021 law, the ONA is not used; instead you complete the MAP/, "MAP instead of ONA"],
  ["src/lib/nl/law.ts", /three|Z-route you do not have to take exams/, "the Z-route"],
  ["src/lib/nl/law.ts", /at least 600 lesson hours/, "from B1 to A2 after 600 hours"],
  ["src/lib/nl/law.ts", /means taking the Staatsexamen NT2/, "B1 exam = Staatsexamen NT2"],
  ["src/lib/nl/law.ts", /Since 1 July 2025 the KNM exam uses new end terms/, "KNM end terms of 1 July 2025"],
  ["src/lib/nl/law.ts", /two trained raters/, "two raters"],
  ["src/lib/nl/law.ts", /score of 500 or more/, "pass at 500"],
  ["src/app/page.tsx", /<InburgeringRoutes/, "the routes on the home page"],
  ["src/app/exams/page.tsx", /<InburgeringRoutes a2[\s\S]*<ScoringExplainer/, "the routes and the scoring explainer on /exams"],
  ["src/app/mock/page.tsx", /<ScoringExplainer/, "the scoring explainer on /mock"],
  ["src/app/requirements/netherlands/b1-inburgering-timeline/page.tsx", /<InburgeringRoutes a2/, "the routes on the requirements page"],
  ["src/app/(app)/practice/[exam]/page.tsx", /For people under the Civic Integration Act 2013 only/, "the 2013-law note at ONA practice"],
  ["src/components/nl/MockARunner.tsx", /Van Dale Pocketwoordenboek NT2[\s\S]*not allowed in this part/, "the dictionary rule in the mocks"],
  ["src/components/nl/MockARunner.tsx", /Picture in place of the exam's film/, "the label under the drawings"],
  ["src/components/nl/MockARunner.tsx", /Illustrative example, not an official rating/, "the label at the model answers"],
];

type Word = { id: string; theme: string; word: string; meaning: string; before: string; shown: string; after: string };
interface World {
  items: MockAItem[];
  forms: MockFormMeta[];
  practice: { title: string; payload: { questions?: { stem?: string; question?: string; options?: unknown }[] } }[];
  size: (p: string) => number;
  svg: (id: string) => string;
  project: (it: MockAItem) => unknown;
  files: Map<string, string>;
  counts: ReturnType<typeof siteCounts>;
  clock: typeof clock;
  words: Word[];
  grade: typeof gradeMockObjective;
}

function walk(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(n)) out.push(relative(ROOT, p).replace(/\\/g, "/"));
  }
  return out;
}
const code = (s: string) => s.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/[^\n]*$/gm, "");
const flat = (s: string) => s.replace(/\s+/g, " ").toLowerCase();
const loose = (s: string) => flat(s).replace(/[‘’'“”".,;:!?…–—()-]/g, "").replace(/\s+/g, " ").trim();
const isNew = (it: MockAItem) => Boolean(it.payload.models) || it.mockForm !== "A" || it.exam === "INBURGERING_A2";

function check(w: World): string[] {
  const f: string[] = [];
  const of = (x: MockFormMeta) => w.items.filter((i) => i.exam === x.exam && i.mockForm === x.letter);
  // W1
  if (w.forms.map((x) => x.slug).join() !== FORMS.join()) f.push(`W1 COUNTS the forms are ${w.forms.map((x) => x.slug).join(", ")}`);
  for (const x of w.forms)
    for (const [skill, [lo, hi]] of Object.entries(COUNTS[x.exam])) {
      const its = of(x).filter((i) => i.skill === skill);
      const n = its.reduce((a, i) => a + (i.payload.questions?.length ?? 1), 0);
      if (n < lo || n > hi) f.push(`W1 COUNTS ${x.slug} ${skill}: ${n}, want ${lo === hi ? lo : `${lo}–${hi}`}`);
      if (skill === "READING" && x.exam.startsWith("PROGRAMMA") && its.length !== 6) f.push(`W1 COUNTS ${x.slug} Lezen has ${its.length} texts, want 6`);
    }
  if (w.forms.reduce((n, x) => n + of(x).length, 0) !== w.items.length) f.push("W1 COUNTS some mock items belong to no form");
  // W2
  for (const x of w.forms)
    for (const s of x.sections) {
      const pos: Record<string, number> = {};
      let total = 0;
      for (const it of of(x).filter((i) => i.skill === s.skill))
        for (const q of it.payload.questions ?? []) {
          total++;
          pos[q.answer] = (pos[q.answer] ?? 0) + 1;
          const want = isNew(it) || it.skill !== "READING" ? 3 : 4;
          if (q.options.length !== want) f.push(`W2 KEYS ${q.id} (${it.title}) has ${q.options.length} options, want ${want}`);
          if (!q.options.some((o) => o.id === q.answer)) f.push(`W2 KEYS ${it.title} ${q.id}: the key "${q.answer}" is not an option`);
          if (new Set(q.options.map((o) => loose(o.text))).size !== q.options.length) f.push(`W2 KEYS ${it.title} ${q.id}: two options say the same`);
          if (!q.explanation?.trim()) f.push(`W2 KEYS ${it.title} ${q.id} has no explanation`);
          if (isNew(it) && it.skill !== "KNM") {
            const text = loose([...(it.payload.passages ?? []).map((p) => `${p.title ?? ""} ${p.body}`), it.payload.audioScript ?? ""].join(" "));
            const ev = (q.evidence ?? "").split(/…|\.\.\.| \/ /).map(loose).filter(Boolean);
            if (!ev.length || !ev.every((e) => text.includes(e))) f.push(`W2 KEYS ${it.title} ${q.id}: its evidence is not in the text: ${q.evidence ?? "(none)"}`);
          }
        }
      for (const [k, n] of Object.entries(pos)) if (total > 10 && n / total > 0.45) f.push(`W2 KEYS ${x.slug} ${s.skill}: "${k}" is the key ${n} of ${total} times`);
    }
  // W3
  for (const it of w.items.filter((i) => isNew(i) && !i.payload.questions)) {
    for (const level of ["just_pass", "strong"]) {
      const m = it.payload.models?.find((x) => x.level === level);
      if (!m?.text?.trim()) { f.push(`W3 MODELS ${it.title} has no ${level} model`); continue; }
      const [lo, hi] = it.payload.wordRange ?? [0, 1e9];
      const n = countWords(m.text);
      if (n < lo || n > hi) f.push(`W3 MODELS ${it.title} ${level}: ${n} words, the page shows ${lo}–${hi}`);
    }
    if (it.skill === "WRITING" && !it.payload.wordRange) f.push(`W3 MODELS ${it.title} has no word range`);
    if (it.skill === "SPEAKING" && !it.payload.speakSeconds) f.push(`W3 MODELS ${it.title} has no speaking time`);
  }
  // W4 + W5
  for (const it of w.items) {
    const c = w.project(it) as { audioUrl?: string; pictureUrl?: string };
    if (hasClip(it)) {
      if (c.audioUrl !== `/audio/nl/${it.title}.mp3`) f.push(`W4 AUDIO ${it.title}: the page points at ${c.audioUrl}`);
      else if (w.size(`public${c.audioUrl}`) < 8192) f.push(`W4 AUDIO ${it.title}: the clip is missing or empty`);
    }
    if (it.payload.picture) {
      const s = w.svg(it.title);
      if (c.pictureUrl !== `/pictures/nl/${it.title}.svg` || !/^<svg[\s\S]*<\/svg>\s*$/.test(s)) f.push(`W5 PICTURES ${it.title} has no picture`);
      else if (/<script|onload=|href=|<foreignObject/i.test(s)) f.push(`W5 PICTURES ${it.title}: the SVG holds a script or a link`);
      else if (s.includes(it.payload.picture)) f.push(`W5 PICTURES ${it.title}: the SVG holds the hidden description`);
    }
  }
  // W6
  const titles = new Set<string>(w.practice.map((p) => p.title));
  const asks = new Map<string, string>();
  for (const p of w.practice) for (const q of p.payload?.questions ?? []) asks.set(loose(`${q.stem ?? q.question ?? ""}|${JSON.stringify(q.options ?? "")}`), p.title);
  for (const it of w.items) {
    if (titles.has(it.title)) f.push(`W6 UNIQUE ${it.title} exists twice`);
    titles.add(it.title);
    const texts = it.payload.questions?.map((q) => `${q.stem}|${JSON.stringify(q.options.map((o) => o.text))}`) ?? [`${it.payload.situation ?? ""}${it.payload.heard ?? ""}${it.payload.picture ?? ""}${it.payload.task}`];
    for (const t of texts.map(loose)) {
      if (asks.has(t)) f.push(`W6 UNIQUE ${it.title} asks the same as ${asks.get(t)}`);
      asks.set(t, it.title);
    }
  }
  // W7
  for (const it of w.items) {
    const sent = JSON.stringify(w.project(it));
    for (const k of ["answer", "explanation", "evidence", "audioScript", "models", "modelAnswer", "heard", "picture", "checkUrl", "since2025"]) if (sent.includes(`"${k}":`)) f.push(`W7 NO LEAK ${it.title}: the mock page would send ${k}`);
    // six A2 tasks ("U zit in de bus. …") have no spoken question: there the pack gives the scene as the situation, which the
    // learner must read, so the same words in the drawing note are not hidden
    const scene = it.payload.picture === it.payload.situation ? undefined : it.payload.picture;
    for (const v of [it.payload.heard, scene, ...(it.payload.models ?? []).map((m) => m.text)]) if (v && v.length > 12 && sent.includes(JSON.stringify(v).slice(1, -1))) f.push(`W7 NO LEAK ${it.title}: the mock page would send hidden text: ${v.slice(0, 40)}`);
  }
  // W8
  for (const [p, s] of w.files) {
    const t = code(s).replace(/\s+/g, " ");
    for (const [re, what] of BANNED) { const m = t.match(re); if (m) f.push(`W8 CLAIMS ${p} still states ${what}: "${m[0]}"`); }
  }
  for (const [p, re, what] of MUST) if (!re.test(code(w.files.get(p) ?? ""))) f.push(`W8 CLAIMS ${p} no longer has ${what}`);
  // W9
  const k = w.clock;
  const d = k.newDeadline(1_000_000, 110);
  const stored = k.parseStored(JSON.stringify({ deadline: d, answers: { "a|q": "b", t: "tekst" } }));
  if (d !== 1_000_000 + 110 * 60_000 || stored?.deadline !== d || stored.answers["a|q"] !== "b") f.push("W9 CLOCK a stored deadline or answer does not survive a reload");
  if (k.phaseOnLoad(stored, d - 1) !== "running" || k.phaseOnLoad(stored, d) !== "expired-away") f.push("W9 CLOCK an expired section is not recognised at load");
  if (k.autoSubmitAtZero("expired-away", 0) || !k.autoSubmitAtZero("running", 0)) f.push("W9 CLOCK a section that expired during an absence would be submitted silently");
  if (!k.hasUnfinished([stored, null]) || k.hasUnfinished([{ ...stored!, done: true }])) f.push("W9 CLOCK an unfinished attempt is not recognised");
  if (w.forms.length !== new Set(w.forms.map((x) => k.storageKey(x.exam, x.slug, "READING"))).size) f.push("W9 CLOCK two forms share one stored clock");
  const runner = code(w.files.get("src/components/nl/MockARunner.tsx") ?? "");
  for (const need of ["newDeadline(Date.now(), sections[i].minutes)", "secondsLeft(endsAt, now)", "hasUnfinished(keys.map(readStore))", 'setPhase(ph === "expired-away" ? "away" : "running")', "{RESUME_MOCK}", "{START_NEW_MOCK}", "{SUBMIT_WHAT_I_HAD}", "{START_AGAIN}", "{TIME_UP_COPY}", "{AWAY_COPY}"])
    if (!runner.includes(need)) f.push(`W9 CLOCK the runner no longer has ${need}`);
  // W10
  const home = code(w.files.get("src/app/page.tsx") ?? "");
  if (/\/login|Log in/.test(home) || !/<HeroAccountLink \/>/.test(home)) f.push("W10 LOGIN the home page has a fixed Log in link");
  if (!/const signedIn = useSignedIn\(\);\s*return signedIn \? \(\s*<Link href="\/practice"/.test(code(w.files.get("src/components/HeroAccountLink.tsx") ?? ""))) f.push("W10 LOGIN HeroAccountLink does not ask whether the visitor is signed in");
  if (!/signedIn \? "\/account" : "\/login"/.test(w.files.get("src/app/(auth)/verify-email/page.tsx") ?? "")) f.push("W10 LOGIN the expired-link page sends a signed-in learner to Log in");
  // W11
  const q = w.items.reduce((n, i) => n + (i.payload.questions?.length ?? 0), 0);
  const want = { practice: w.practice.length, mocks: FORMS.length, nt2Mocks: 6, a2Mocks: 2, knmMocks: 3, mockQuestions: q, mockTasks: w.items.filter((i) => !i.payload.questions).length, words: w.words.length };
  for (const [key, n] of Object.entries(want)) if (w.counts[key as keyof typeof w.counts] !== n) f.push(`W11 VOLUMES siteCounts().${key} = ${w.counts[key as keyof typeof w.counts]}, the files hold ${n}`);
  for (const p of ["src/app/page.tsx", "src/app/pricing/page.tsx"]) {
    const t = code(w.files.get(p) ?? "");
    if (!/N = siteCounts\(\)/.test(t) || !/N\.mocks/.test(t) || !/N\.practice/.test(t)) f.push(`W11 VOLUMES ${p} does not take its counts from siteCounts()`);
    const m = t.match(/\b\d+\s+(practice tasks|timed mocks|words in|questions)\b/);
    if (m) f.push(`W11 VOLUMES ${p} states a typed number: "${m[0]}"`);
  }
  // W12
  const themes = new Map<string, Word[]>();
  for (const x of w.words) {
    themes.set(x.theme, [...(themes.get(x.theme) ?? []), x]);
    if (x.shown.toLowerCase() !== x.word.replace(/^(de|het|zich) /, "").toLowerCase()) f.push(`W12 WORDS ${x.word}: its sentence shows "${x.shown}"`);
  }
  if (themes.size !== 8) f.push(`W12 WORDS ${themes.size} themes, want 8`);
  for (const [t, xs] of themes) if (xs.length !== 12 || new Set(xs.map((x) => x.meaning)).size !== 12) f.push(`W12 WORDS ${t}: not 12 words with 12 different meanings`);
  // W13
  for (const x of w.forms) {
    const own = new Set(of(x).map(mockId));
    const right: Record<string, Record<string, string>> = {};
    for (const it of of(x)) for (const y of it.payload.questions ?? []) (right[mockId(it)] ??= {})[y.id] = y.answer;
    const all = w.grade(x, right);
    const blank = w.grade(x, {});
    if (!all.marks.length || all.marks.some((m) => !m.correct) || blank.marks.some((m) => m.correct)) f.push(`W13 MARKING ${x.slug}: all right is not 100%, or blank answers score`);
    if (all.reveal.length !== own.size || all.reveal.some((r) => !own.has(r.itemId))) f.push(`W13 MARKING ${x.slug} reveals items of another form`);
  }
  return f;
}

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const load = (): World => ({
  items: clone(ALL_MOCK_ITEMS),
  forms: clone(MOCK_FORMS),
  practice: readdirSync(join(ROOT, "src", "data", "items")).filter((x) => x.endsWith(".json")).flatMap((x) => JSON.parse(read(`src/data/items/${x}`))),
  size: (p) => (existsSync(join(ROOT, p)) ? statSync(join(ROOT, p)).size : 0),
  svg: (id) => (existsSync(join(ROOT, "public", "pictures", "nl", `${id}.svg`)) ? read(`public/pictures/nl/${id}.svg`) : ""),
  project: toClientItem,
  files: new Map(walk(join(ROOT, "src")).map((p) => [p, read(p)])),
  counts: siteCounts(),
  clock: { ...clock },
  words: JSON.parse(read("src/data/woorden.json")),
  grade: gradeMockObjective,
});

const first = (w: World, skill: string, exam: string, letter: string) => w.items.find((i) => i.skill === skill && i.exam === exam && i.mockForm === letter)!;
const edit = (p: string, a: string | RegExp, b: string) => (w: World) => {
  const s = w.files.get(p)!;
  const t = s.replace(a, b);
  if (t === s) throw new Error(`fault could not be injected into ${p}: ${a}`);
  w.files.set(p, t);
};
const RUNNER = "src/components/nl/MockARunner.tsx";
const FAULTS: Record<string, [string, (w: World) => void]> = {
  "text-missing": ["W1", (w) => { w.items.splice(w.items.indexOf(first(w, "READING", "PROGRAMMA_I", "B")), 1); }],
  "task-missing": ["W1", (w) => { w.items.splice(w.items.indexOf(first(w, "WRITING", "INBURGERING_A2", "A")), 1); }],
  "form-missing": ["W1", (w) => { w.forms.splice(1, 1); }],
  "key-off": ["W2", (w) => { first(w, "LISTENING", "PROGRAMMA_II", "C").payload.questions![0].answer = "d"; }],
  "evidence-off": ["W2", (w) => { first(w, "READING", "INBURGERING_A2", "B").payload.questions![0].evidence = "dit staat er niet"; }],
  "no-explanation": ["W2", (w) => { first(w, "KNM", "KNM", "C").payload.questions![0].explanation = ""; }],
  "same-options": ["W2", (w) => { const o = first(w, "KNM", "KNM", "B").payload.questions![0].options; o[1].text = o[0].text; }],
  "all-a": ["W2", (w) => { for (const i of w.items.filter((x) => x.exam === "KNM" && x.mockForm === "B")) for (const q of i.payload.questions!) q.answer = "a"; }],
  "no-model": ["W3", (w) => { first(w, "SPEAKING", "PROGRAMMA_I", "C").payload.models!.pop(); }],
  "model-too-long": ["W3", (w) => { first(w, "WRITING", "PROGRAMMA_II", "B").payload.wordRange = [1, 3]; }],
  "audio-gone": ["W4", (w) => { const real = w.size; w.size = (p) => (p.includes("A2-M1-LUI") ? 0 : real(p)); }],
  "heard-gone": ["W4", (w) => { w.project = (it) => ({ ...toClientItem(it), audioUrl: it.skill === "SPEAKING" ? undefined : toClientItem(it).audioUrl }); }],
  "picture-gone": ["W5", (w) => { w.svg = () => ""; }],
  "picture-script": ["W5", (w) => { const real = w.svg; w.svg = (id) => real(id).replace("</svg>", "<script>1</script></svg>"); }],
  "title-twice": ["W6", (w) => { w.items.push(clone(w.items.at(-1)!)); }],
  "question-twice": ["W6", (w) => { const k = w.items.filter((i) => i.exam === "KNM" && i.mockForm === "B"); k[1].payload.questions = clone(k[0].payload.questions); }],
  "leak-key": ["W7", (w) => { w.project = (it) => ({ ...toClientItem(it), questions: it.payload.questions }); }],
  "leak-heard": ["W7", (w) => { w.project = (it) => ({ ...toClientItem(it), setting: it.payload.heard }); }],
  "leak-picture": ["W7", (w) => { w.project = (it) => ({ ...toClientItem(it), situation: it.payload.picture }); }],
  "ona-back": ["W8", edit("src/app/layout.tsx", "(A2 and KNM)", "(language, KNM, ONA)")],
  "date-rule-back": ["W8", edit("src/lib/nl/registry.ts", "Practice at B1 for the 2021 law.", "B1 for obligations from 1 Jan 2022; A2 otherwise.")],
  "naturalisation-b1": ["W8", edit("src/lib/nl/law.ts", "Rules change, so", "B1 is required for naturalisatie. Rules change, so")],
  "fee-year": ["W8", edit("src/lib/nl/law.ts", "Each part costs €50;", "2026 fees: each part costs €50;")],
  "ona-unlabelled": ["W8", edit("src/app/pricing/page.tsx", "ONA practice (for people under the Civic Integration Act 2013 only)", "ONA practice")],
  "routes-gone": ["W8", edit("src/app/page.tsx", "<InburgeringRoutes />", "")],
  "scoring-gone": ["W8", edit("src/app/mock/page.tsx", "<ScoringExplainer />", "")],
  "clock-lost": ["W9", (w) => { w.clock = { ...clock, parseStored: () => null }; }],
  "silent-submit": ["W9", (w) => { w.clock = { ...clock, autoSubmitAtZero: (_p: unknown, left: number) => left === 0 } as typeof clock; }],
  "no-ask": ["W9", edit(RUNNER, 'setPhase(ph === "expired-away" ? "away" : "running")', 'setPhase("running")')],
  "login-back": ["W10", edit("src/app/page.tsx", "<HeroAccountLink />", '<Link href="/login">Log in</Link>')],
  "login-blind": ["W10", edit("src/components/HeroAccountLink.tsx", "const signedIn = useSignedIn();", "const signedIn = false;")],
  "volume-wrong": ["W11", (w) => { w.counts = { ...w.counts, mocks: 12 }; }],
  "volume-typed": ["W11", edit("src/app/page.tsx", "{N.practice} practice tasks", "{N.practice} {N.mocks} 16000 practice tasks")],
  "word-off": ["W12", (w) => { w.words[0].shown = "baan"; }],
  "meaning-twice": ["W12", (w) => { w.words[1].meaning = w.words[0].meaning; }],
  "wrong-form": ["W13", (w) => { w.grade = ((form: MockFormMeta, a: never) => gradeMockObjective({ exam: form.exam, letter: "A" }, a)) as typeof gradeMockObjective; }],
};

const red = process.argv.find((a) => a.startsWith("--red="))?.slice(6);
if (!red) {
  const w = load();
  const fails = check(w);
  console.log(`\n=== RR-484 gate — ${w.items.length} mock items in ${w.forms.length} forms · ${w.items.filter(hasClip).length} clips · ${w.items.filter((i) => i.payload.picture).length} pictures · ${w.words.length} words ===`);
  if (fails.length) { for (const x of fails.slice(0, 40)) console.error(`  ✗ ${x}`); console.error(`\n✗ ${fails.length} failure(s)`); process.exit(1); }
  console.log("✓ W1 counts · W2 keys · W3 models · W4 audio · W5 pictures · W6 unique · W7 no leak · W8 claims · W9 clock · W10 login · W11 volumes · W12 words · W13 marking");
  for (const x of w.forms) if (mockItemsOf(x).length === 0) process.exit(1);
} else {
  const names = red === "all" ? Object.keys(FAULTS) : red.split(",");
  let missed = 0;
  for (const n of names) {
    const [rule, inject] = FAULTS[n];
    const w = load();
    inject(w);
    const hit = check(w).filter((x) => x.startsWith(rule + " "));
    if (hit.length) console.log(`RED   --red=${n.padEnd(18)} → ${hit[0].slice(0, 150)}`);
    else { missed++; console.error(`GREEN --red=${n} — NOT caught by ${rule}`); }
  }
  if (missed) { console.error(`\n✗ ${missed} injected fault(s) were not caught`); process.exit(1); }
  console.log(`\n✓ all ${names.length} injected fault(s) turned the gate RED by their own rule`);
}
