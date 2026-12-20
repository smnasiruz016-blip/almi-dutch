// RR-442 · AlmiDutch Mock A gate. Reads what production consumes: src/data/mock-a.json (through MOCK_A), the practice
// bundles, public/audio/nl, the mock page modules, lib/nl/mock-a.ts and lib/nl/play-once.ts.
//
//   npx tsx scripts/gates/rr442-mock.mts             GREEN on the real sources, or exit 1
//   npx tsx scripts/gates/rr442-mock.mts --red=all   inject each fault in memory; exit 0 only if EVERY fault is caught
//                                                    by ITS OWN rule
//
//  D1 COUNTS   questions (Reading, Listening, KNM) and tasks (Writing, Speaking) per exam equal the pack's summary
//  D2 OPTIONS  Reading 4 options, Listening and KNM 3; every answer is one of its options
//  D3 BALANCE  answer positions per exam × option count differ by at most 1
//  D4 AUDIO    every listening item has a non-empty public/audio/nl/<title>.mp3, and the page points at it
//  D5 ONCE     in the mock a fragment plays once, after the reading time: the state machine is driven through every
//              event (after audio has started nothing can start it again; audio can only start from the reading
//              time); the live view uses PlayOnceFragment and no <audio>; the player has no controls, loop or seek
//              and asks mayPlay(); no transcript in the live view, transcripts in the review; reading time ≈ 25 s
//  D6 MODEL    every writing/speaking task has a model answer and marking points, and the review shows them
//  D7 UNIQUE   no two mock items share a title, no mock title is a practice title, no stable-id collision
//  D8 NO TTS   no module reachable from the mock pages uses the browser speech API, the TtsAudio player, or a
//              TTS/AI SDK (the AI grading of an answer is a fetch to the existing /api/nl/grade route)
//  D9 NO LEAK  what a mock page sends holds no answer, explanation, transcript, model answer or marking point
//  D10 ACCESS  the mock page and its marking route check hasPaidAccess; practice /api/nl/submit refuses mock items
//  D11 TIMES   section minutes: NT2 I 110/90/100/30 · NT2 II 100/90/100/30 · KNM 45
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { LISTEN_READ_SECONDS, MOCK_A, MOCK_FORMS, mockId, toClientItem, type MockAItem, type MockFormMeta } from "../../src/lib/nl/mock-a";
import { nextPlayState, type PlayEvent, type PlayState } from "../../src/lib/nl/play-once";
import { assertNoIdCollisions } from "../../src/lib/nl/items";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const PAGE_ENTRIES = ["src/app/mock/page.tsx", "src/app/mock/[form]/page.tsx"];
const LIVE_IMPORT = /^(@anthropic-ai\/sdk|openai|@ai-sdk\/|ai$|edge-tts|microsoft-cognitiveservices-speech-sdk|@google-cloud\/text-to-speech|elevenlabs)/;
const SPEECH_API = /\bspeechSynthesis\b|\bSpeechSynthesisUtterance\b/;
const OPTIONS: Record<string, number> = { READING: 4, LISTENING: 3, KNM: 3 };
const MINUTES: Record<string, number[]> = { "programma-i": [110, 90, 100, 30], "programma-ii": [100, 90, 100, 30], knm: [45] };
// RR-484: forms B and C keep the times of form A; the inburgering A2 forms have their own (inburgeren.nl)
for (const b of ["programma-i", "programma-ii", "knm"]) for (const l of ["b", "c"]) MINUTES[`${b}-${l}`] = MINUTES[b];
for (const l of ["a", "b"]) MINUTES[`inburgering-a2-${l}`] = [65, 45, 40, 35];

type Summary = Record<string, { counts: Record<string, number> }>;
const summary: Summary = JSON.parse(readFileSync(join(ROOT, "scripts", "seed", "raw", "mock-a", "almidutch_mocks_content.json"), "utf8")).summary;
const practiceTitles = new Set<string>();
for (const f of readdirSync(join(ROOT, "src", "data", "items")).filter((f) => f.endsWith(".json")))
  for (const it of JSON.parse(readFileSync(join(ROOT, "src", "data", "items", f), "utf8"))) practiceTitles.add(it.title);

function pageSources(): Map<string, string> {
  const out = new Map<string, string>();
  const queue = PAGE_ENTRIES.map((p) => join(ROOT, p));
  while (queue.length) {
    const file = queue.shift()!;
    if (out.has(file)) continue;
    const src = readFileSync(file, "utf8");
    out.set(file, src);
    for (const m of src.matchAll(/(?:import|export)\s[^'"]*?from\s+["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g)) {
      const spec = m[1] ?? m[2];
      let base: string | null = null;
      if (spec.startsWith("@/")) base = join(ROOT, "src", spec.slice(2));
      else if (spec.startsWith(".")) base = resolve(dirname(file), spec);
      if (!base) { out.set(`${file}::${spec}`, `__PACKAGE__ ${spec}`); continue; }
      for (const cand of [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")]) {
        if (existsSync(cand) && statSync(cand).isFile() && /\.(ts|tsx)$/.test(cand)) { queue.push(cand); break; }
      }
    }
  }
  return out;
}

type World = {
  mock: MockAItem[];
  forms: MockFormMeta[];
  missingAudio: Set<string>;
  sources: Map<string, string>;
  next: (s: PlayState, e: PlayEvent) => PlayState;
  readSeconds: number;
  project: (it: MockAItem) => unknown;
  files: Map<string, string>;
  ids: () => void;
};

const EVENTS: PlayEvent[] = ["press", "readDone", "started", "ended", "failed"];
function reach(next: World["next"], from: PlayState): Set<PlayState> {
  const seen = new Set<PlayState>([from]);
  const queue = [from];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const e of EVENTS) { const t = next(cur, e); if (!seen.has(t)) { seen.add(t); queue.push(t); } }
  }
  return seen;
}
const fileOf = (w: World, tail: string) => [...w.sources.entries()].find(([p]) => p.replace(/\\/g, "/").endsWith(tail));
const between = (src: string, a: string, b: string) => { const i = src.indexOf(a); if (i < 0) return ""; const j = src.indexOf(b, i + 1); return src.slice(i, j < 0 ? undefined : j); };

function check(w: World): string[] {
  const f: string[] = [];
  // D1
  for (const [exam, s] of Object.entries(summary)) {
    const its = w.mock.filter((i) => i.exam === exam);
    for (const [skill, want] of Object.entries(s.counts)) {
      const xs = its.filter((i) => i.skill === skill);
      const got = OPTIONS[skill] ? xs.reduce((n, i) => n + (i.payload.questions?.length ?? 0), 0) : xs.length;
      if (got !== want) f.push(`D1 COUNTS   ${exam} ${skill}: ${got}, summary says ${want}`);
    }
  }
  // D2 + D3
  const pos = new Map<string, number[]>();
  for (const it of w.mock) for (const q of it.payload.questions ?? []) {
    const want = OPTIONS[it.skill];
    if (q.options.length !== want) f.push(`D2 OPTIONS  ${it.title} ${q.id} has ${q.options.length} options, expected ${want}`);
    const p = q.options.findIndex((o) => o.id === q.answer);
    if (p < 0) { f.push(`D2 OPTIONS  ${it.title} ${q.id} answer "${q.answer}" is not an option`); continue; }
    const k = `${it.exam}/${q.options.length}`;
    const arr = pos.get(k) ?? Array(q.options.length).fill(0);
    arr[p]++;
    pos.set(k, arr);
  }
  for (const [k, arr] of pos) if (Math.max(...arr) - Math.min(...arr) > 1) f.push(`D3 BALANCE  ${k}-option answer positions ${arr.join("/")} differ by more than 1`);
  // D4
  for (const it of w.mock.filter((i) => i.skill === "LISTENING")) {
    const p = join(ROOT, "public", "audio", "nl", `${it.title}.mp3`);
    if (w.missingAudio.has(it.title) || !existsSync(p) || statSync(p).size === 0) f.push(`D4 AUDIO    ${it.title} has no clip at public/audio/nl/${it.title}.mp3`);
    const url = (w.project(it) as { audioUrl?: string }).audioUrl;
    if (url !== `/audio/nl/${it.title}.mp3`) f.push(`D4 AUDIO    ${it.title}: the page points at ${url}`);
  }
  // D5 (a) the state machine
  const canStartAudio = (s: PlayState) => w.next(s, "readDone") === "starting" && s !== "starting";
  for (const st of ["playing", "played"] as PlayState[])
    for (const r of reach(w.next, st)) if (r === "ready" || r === "reading" || r === "starting" || canStartAudio(r)) f.push(`D5 ONCE     after "${st}" the fragment can reach "${r}" and play again (a replay)`);
  for (const e of EVENTS) if (e !== "readDone" && w.next("ready", e) === "starting") f.push(`D5 ONCE     "${e}" starts the audio with no reading time`);
  const path: PlayState[] = ["ready"];
  for (const e of ["press", "readDone", "started", "ended"] as PlayEvent[]) path.push(w.next(path[path.length - 1], e));
  if (path.join(">") !== "ready>reading>starting>playing>played") f.push(`D5 ONCE     a fragment runs ${path.join(">")}, expected ready>reading>starting>playing>played`);
  if (w.readSeconds < 20 || w.readSeconds > 30) f.push(`D5 ONCE     reading time is ${w.readSeconds} s, expected about 25`);
  // D5 (b) the sources
  const runner = fileOf(w, "src/components/nl/MockARunner.tsx")?.[1] ?? "";
  const live = between(runner, "export function MockARunner", "function countOf") + between(runner, "function ProductiveTask", "function Review");
  const review = between(runner, "function Review", "function AiLine");
  if (!runner) f.push("D5 ONCE     MockARunner.tsx is not reachable from the mock page");
  if (/<audio\b/.test(live)) f.push("D5 ONCE     the live mock view renders an <audio> element (it can be replayed)");
  if (!/<PlayOnceFragment\b/.test(live)) f.push("D5 ONCE     the live mock view does not use PlayOnceFragment");
  // code that would show a transcript (prose such as "no transcript" in the intro is not code)
  if (/audioScript|\.transcript\b|\btranscript\s*=|<TtsAudio/.test(live.replace(/^\s*\/\/.*$/gm, ""))) f.push("D5 ONCE     the live mock view refers to a transcript");
  if (!/audioScript/.test(review)) f.push("D5 ONCE     the review no longer shows transcripts");
  const player = (fileOf(w, "src/components/nl/PlayOnceFragment.tsx")?.[1] ?? "").replace(/^\s*\/\/.*$/gm, "");
  if (!player) f.push("D5 ONCE     PlayOnceFragment.tsx is not reachable from the mock page");
  if (/<audio\b|\bcontrols\b|\bloop\b|currentTime\s*=(?!=)|playbackRate/.test(player)) f.push("D5 ONCE     PlayOnceFragment has a control, loop, seek or speed change");
  if (!/mayPlay\(/.test(player)) f.push("D5 ONCE     PlayOnceFragment does not ask mayPlay() before playing");
  // D6
  for (const it of w.mock.filter((i) => i.skill === "WRITING" || i.skill === "SPEAKING")) {
    const m = it.payload.modelAnswer;
    if (!m?.text?.trim()) f.push(`D6 MODEL    ${it.title} has no model answer`);
    if (!(m?.markingPoints ?? []).length) f.push(`D6 MODEL    ${it.title} has no marking points`);
  }
  if (!/modelAnswer/.test(review) || !/markingPoints/.test(review)) f.push("D6 MODEL    the review does not show the model answer and marking points");
  // D7
  const seen = new Set<string>();
  for (const it of w.mock) {
    if (seen.has(it.title)) f.push(`D7 UNIQUE   duplicate mock title ${it.title}`);
    if (practiceTitles.has(it.title)) f.push(`D7 UNIQUE   mock title ${it.title} is also a practice title`);
    seen.add(it.title);
  }
  try { w.ids(); } catch (e) { f.push(`D7 UNIQUE   ${(e as Error).message}`); }
  // D8
  for (const [file, src] of w.sources) {
    if (src.startsWith("__PACKAGE__ ")) {
      const spec = src.slice(12);
      if (LIVE_IMPORT.test(spec)) f.push(`D8 NO TTS   ${file.split("::")[0].replace(ROOT, ".")} imports ${spec}`);
      continue;
    }
    if (SPEECH_API.test(src)) f.push(`D8 NO TTS   ${file.replace(ROOT, ".")} uses the browser speech API`);
    if (/TtsAudio/.test(src.replace(/^\s*\/\/.*$/gm, ""))) f.push(`D8 NO TTS   ${file.replace(ROOT, ".")} uses the TtsAudio player`);
  }
  // D9
  for (const it of w.mock) {
    const sent = JSON.stringify(w.project(it));
    for (const key of ['"answer"', '"explanation"', '"audioScript"', '"modelAnswer"', '"markingPoints"'])
      if (sent.includes(key)) f.push(`D9 NO LEAK  ${it.title}: the mock page would send ${key}`);
  }
  // D10
  const page = fileOf(w, "src/app/mock/[form]/page.tsx")?.[1] ?? "";
  if (!/hasPaidAccess\(user\)/.test(page)) f.push("D10 ACCESS  the mock page does not check hasPaidAccess");
  const route = w.files.get("src/app/api/nl/mock/submit/route.ts") ?? "";
  if (!/hasPaidAccess\(user\)/.test(route)) f.push("D10 ACCESS  /api/nl/mock/submit does not check hasPaidAccess");
  const ga = w.files.get("src/lib/nl/grade-attempt.ts") ?? "";
  if (!/if \(isMockItemId\(itemId\)\) return \{ ok: false/.test(ga)) f.push("D10 ACCESS  practice /api/nl/submit does not refuse mock items");
  // D11
  for (const form of w.forms) {
    const got = form.sections.map((s) => s.minutes).join("/");
    if (got !== (MINUTES[form.slug] ?? []).join("/")) f.push(`D11 TIMES   ${form.slug} minutes ${got}, expected ${(MINUTES[form.slug] ?? []).join("/")}`);
  }
  return f;
}

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const world = (): World => ({
  mock: clone(MOCK_A),
  forms: clone(MOCK_FORMS),
  missingAudio: new Set(),
  sources: pageSources(),
  next: nextPlayState,
  readSeconds: LISTEN_READ_SECONDS,
  project: toClientItem,
  files: new Map(["src/app/api/nl/mock/submit/route.ts", "src/lib/nl/grade-attempt.ts"].map((p) => [p, readFileSync(join(ROOT, p), "utf8")])),
  ids: assertNoIdCollisions,
});
const patch = (w: World, tail: string, fn: (s: string) => string) => {
  const hit = fileOf(w, tail);
  if (!hit) throw new Error(`${tail} is not among the page sources`);
  w.sources.set(hit[0], fn(hit[1]));
};
const firstOf = (w: World, skill: string, exam?: string) => w.mock.find((i) => i.skill === skill && (!exam || i.exam === exam))!;

const FAULTS: Record<string, (w: World) => void> = {
  count: (w) => { w.mock.splice(w.mock.findIndex((i) => i.skill === "KNM"), 1); },
  options: (w) => { firstOf(w, "LISTENING").payload.questions![0].options.push({ id: "d", text: "extra" }); },
  answer: (w) => { firstOf(w, "READING").payload.questions![0].answer = "z"; },
  balance: (w) => { for (const i of w.mock.filter((x) => x.exam === "KNM").slice(0, 8)) for (const q of i.payload.questions!) q.answer = q.options[0].id; },
  audio: (w) => { w.missingAudio.add(firstOf(w, "LISTENING", "PROGRAMMA_II").title); },
  replay: (w) => { w.next = (s, e) => (e === "press" && s === "played" ? "reading" : nextPlayState(s, e)); },
  "no-reading": (w) => { w.next = (s, e) => (e === "press" && s === "ready" ? "starting" : nextPlayState(s, e)); },
  "read-time": (w) => { w.readSeconds = 0; },
  controls: (w) => patch(w, "src/components/nl/MockARunner.tsx", (s) => s.replace("<PlayOnceFragment", "<audio controls src={it.audioUrl} /><PlayOnceFragment")),
  "live-transcript": (w) => patch(w, "src/components/nl/MockARunner.tsx", (s) => s.replace("{it.passages?.map(", "{(it as any).audioScript}{it.passages?.map(")),
  seek: (w) => patch(w, "src/components/nl/PlayOnceFragment.tsx", (s) => s.replace("a.play()", "a.currentTime = 0; a.play()")),
  model: (w) => { delete firstOf(w, "SPEAKING", "PROGRAMMA_II").payload.modelAnswer; },
  "review-model": (w) => patch(w, "src/components/nl/MockARunner.tsx", (s) => s.replace(/markingPoints/g, "points")),
  duplicate: (w) => { w.mock.push(clone(w.mock[0])); },
  "practice-title": (w) => { w.mock[0].title = [...practiceTitles][0]; },
  tts: (w) => patch(w, "src/components/nl/MockARunner.tsx", (s) => s + "\nwindow.speechSynthesis.speak(u);"),
  "tts-player": (w) => patch(w, "src/components/nl/MockARunner.tsx", (s) => s.replace('import { PlayOnceFragment } from "./PlayOnceFragment";', 'import { PlayOnceFragment } from "./PlayOnceFragment";\nimport { TtsAudio } from "./TtsAudio";')),
  leak: (w) => { w.project = (it) => ({ ...(toClientItem(it) as object), questions: it.payload.questions, modelAnswer: it.payload.modelAnswer }); },
  access: (w) => { w.files.set("src/app/api/nl/mock/submit/route.ts", (w.files.get("src/app/api/nl/mock/submit/route.ts") ?? "").replace("hasPaidAccess(user)", "true")); },
  "practice-door": (w) => { w.files.set("src/lib/nl/grade-attempt.ts", (w.files.get("src/lib/nl/grade-attempt.ts") ?? "").replace("if (isMockItemId(itemId)) return", "if (false) return")); },
  minutes: (w) => { w.forms[0].sections[0].minutes = 90; },
  // the real practice listening player, as it is: the mock must not use it
  "practice-player": (w) => patch(w, "src/components/nl/MockARunner.tsx", () => execFileSync("git", ["show", "HEAD:src/components/nl/ObjectiveTask.tsx"], { cwd: ROOT, encoding: "utf8", windowsHide: true })),
};
const RULE_OF: Record<string, string> = {
  count: "D1", options: "D2", answer: "D2", balance: "D3", audio: "D4", replay: "D5", "no-reading": "D5", "read-time": "D5",
  controls: "D5", "live-transcript": "D5", seek: "D5", model: "D6", "review-model": "D6", duplicate: "D7", "practice-title": "D7",
  tts: "D8", "tts-player": "D8", leak: "D9", access: "D10", "practice-door": "D10", minutes: "D11", "practice-player": "D5",
};

const red = process.argv.find((a) => a.startsWith("--red="))?.slice(6);
if (!red) {
  const fails = check(world());
  const listening = MOCK_A.filter((i) => i.skill === "LISTENING").length;
  console.log(`\n=== RR-442 mock gate — Mock A ${MOCK_A.length} items · ${listening} listening clips · ${pageSources().size} page modules · ids ${new Set(MOCK_A.map(mockId)).size} ===`);
  if (fails.length) { for (const x of fails.slice(0, 40)) console.error(`  ✗ ${x}`); console.error(`\n✗ ${fails.length} failure(s)`); process.exit(1); }
  console.log("✓ D1 counts · D2 options · D3 balance · D4 audio · D5 plays once · D6 model answers · D7 unique · D8 no TTS · D9 no leak · D10 access · D11 times");
  process.exit(0);
}
const names = red === "all" ? Object.keys(FAULTS) : [red];
let missed = 0;
for (const n of names) {
  if (!FAULTS[n]) { console.error(`unknown fault ${n}; known: ${Object.keys(FAULTS).join(", ")}`); process.exit(2); }
  const w = world();
  FAULTS[n](w);
  const hit = check(w).filter((x) => x.startsWith(RULE_OF[n] + " "));
  if (hit.length) console.log(`RED   --red=${n.padEnd(15)} → ${hit[0]}`);
  else { missed++; console.error(`GREEN --red=${n} — NOT caught by ${RULE_OF[n]} (the gate is blind to this fault)`); }
}
if (missed) { console.error(`\n✗ ${missed} injected fault(s) were not caught`); process.exit(1); }
console.log(`\n✓ all ${names.length} injected fault(s) turned the gate RED by their own rule`);
