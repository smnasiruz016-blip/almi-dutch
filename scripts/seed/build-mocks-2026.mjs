// RR-484 · builds src/data/mocks-2026.json from the owner's three packs, copied byte for byte into
// scripts/seed/raw/pack-2026 (DUTCH_pack_NT2.json, DUTCH_pack_A2.json, DUTCH_pack_KNM.json).
//
//   node scripts/seed/build-mocks-2026.mjs                     build (checks first, fails loud)
//   node scripts/seed/build-mocks-2026.mjs --audio=<file>      also write the voice manifest for render-audio.py
//
// Texts, questions, options, keys, reasons and model answers are copied verbatim. Only the SHAPE changes, to the shape the
// mock runner reads (one item per text, fragment or task). Nothing here writes or rewrites content.
//
// The spoken line of an A2 film prompt is the line the pack puts in ‘quotes’ in the film's description; the rest of the
// description is the situation the learner reads. The voice follows the speaker the description names.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const RAW = join(ROOT, "scripts", "seed", "raw", "pack-2026");
const read = (f) => JSON.parse(readFileSync(join(RAW, f), "utf8"));
const nt2 = read("DUTCH_pack_NT2.json"), a2 = read("DUTCH_pack_A2.json"), knm = read("DUTCH_pack_KNM.json");

const errors = [], fail = (m) => errors.push(m);
const flat = (s) => s.toLowerCase().replace(/\s+/g, " ").trim();
const LET = ["A", "B", "C"];

/* a description splits in what is heard and what is read */
export function splitPrompt(d) {
  const m = d.match(/[^.?!]*‘([^’]*)’/);
  if (!m || !/(vraagt|zegt)[^‘]*: ‘$/.test(m[0].slice(0, m[0].indexOf("‘") + 1))) return { heard: null, situation: d.trim() };
  return { heard: m[1], situation: (d.slice(0, m.index) + d.slice(m.index + m[0].length)).replace(/\s+/g, " ").trim(), who: m[0].slice(0, m[0].indexOf("‘")) };
}
const voiceFor = (who, n) => {
  const man = /\b(man|buurman|dokter|docent|leidinggevende|Peter|collega)\b/i.test(who) && !/\b(vrouw|buurvrouw|vriendin|kassière)\b/i.test(who);
  return { voice: man ? "nl-NL-MaartenNeural" : n % 2 ? "nl-NL-FennaNeural" : "nl-NL-ColetteNeural", pitch: "+0Hz", rate: "-5%" }; // A2: a little slower
};

const out = [], clips = {};
const questions = (qs, source, where) => qs.map((q) => {
  const opts = LET.map((l) => ({ id: l.toLowerCase(), text: q.options[l] }));
  if (Object.keys(q.options).join() !== "A,B,C" || opts.some((o) => !o.text)) fail(`${q.id}: options are not A, B, C`);
  if (!LET.includes(q.key)) fail(`${q.id}: key ${q.key}`);
  if (!q.reason_en) fail(`${q.id}: no reason`);
  if (source && !flat(source).includes(flat(q.evidence ?? "\u0000"))) fail(`${q.id}: the evidence is not in the text of ${where}`);
  return { id: q.id, stem: q.stem, options: opts, answer: q.key.toLowerCase(), explanation: q.reason_en, evidence: q.evidence };
});

function mock(m, exam, form) {
  const base = { exam, mockForm: form };
  for (const t of m.lezen.texts)
    out.push({ title: t.id, ...base, skill: "READING", taskType: "MCQ_SINGLE", part: "Lezen", payload: { passages: [{ id: "p1", title: t.title, body: t.body }], questions: questions(t.questions, t.body, t.id) } });
  for (const f of m.luisteren.fragments) {
    const script = f.transcript.map((l) => `${l.speaker}: ${l.text}`).join("\n");
    out.push({ title: f.id, ...base, skill: "LISTENING", taskType: "MCQ_SINGLE", part: "Luisteren", payload: { setting: f.setting, ...(f.is_film ? { picture: f.film_description } : {}), playCount: 1, audioScript: script, questions: questions(f.questions, f.transcript.map((l) => l.text).join(" "), f.id) } });
    clips[f.id] = f.transcript.map((l) => {
      const s = f.speakers.find((x) => x.name === l.speaker);
      if (!s) { fail(`${f.id}: no voice for ${l.speaker}`); return null; }
      return { voice: s.voice, pitch: s.pitch, rate: s.rate, text: l.text };
    });
  }
  const models = (t) => {
    const a = t.model_answers;
    if (!a?.just_pass?.text || !a?.strong?.text) fail(`${t.id}: a model answer is missing`);
    return [{ level: "just_pass", text: a.just_pass.text }, { level: "strong", text: a.strong.text }];
  };
  for (const t of m.schrijven.tasks)
    out.push({ title: t.id, ...base, skill: "WRITING", taskType: "WRITING_PROMPT", part: "Schrijven", payload: { task: t.prompt, kind: t.type, wordRange: t.word_range, models: models(t) } });
  m.spreken.tasks.forEach((t, i) => {
    const p = { task: t.prompt, kind: t.type, prepSeconds: t.prep_seconds_almidutch ?? 0, speakSeconds: t.answer_seconds, models: models(t) };
    const d = t.video_description ?? t.visual_description;
    if (d) p.picture = d;
    if (t.video_description) {
      const s = splitPrompt(d);
      // a describe-the-picture task must not say what is in the picture
      if (s.situation && !/op de foto ziet/.test(t.prompt)) p.situation = s.situation;
      if (s.heard) { p.heard = s.heard; clips[t.id] = [{ ...voiceFor(s.who, i), text: s.heard }]; }
    }
    out.push({ title: t.id, ...base, skill: "SPEAKING", taskType: "SPEAKING_PROMPT", part: `Spreken · ${t.part.replace(/^deel\s*/i, "deel ")}`, payload: p });
  });
}
for (const p of nt2.programmes) p.mocks.forEach((m, i) => mock(m, p.id === "I" ? "PROGRAMMA_I" : "PROGRAMMA_II", "BC"[i]));
a2.mocks.forEach((m, i) => mock(m, "INBURGERING_A2", "AB"[i]));

/* KNM: two sets of 40, five questions of each of the eight themes; the questions on the new end terms are shared out */
const themes = [...new Set(knm.questions.map((q) => q.theme))];
for (const th of themes) {
  const qs = knm.questions.filter((q) => q.theme === th);
  if (qs.length !== 10) fail(`KNM ${th}: ${qs.length} questions`);
  const fresh = qs.filter((q) => q.added_1_july_2025_topic), rest = qs.filter((q) => !q.added_1_july_2025_topic);
  const sets = [[], []];
  [...fresh, ...rest].forEach((q, i) => sets[i % 2].push(q));
  sets.forEach((s, i) => { for (const q of knm.questions.filter((x) => s.includes(x)))
    out.push({ title: q.id, exam: "KNM", mockForm: "BC"[i], skill: "KNM", taskType: "MCQ_SINGLE", part: th, payload: { checkUrl: q.check_url, ...(q.added_1_july_2025_topic ? { since2025: q.added_1_july_2025_topic } : {}), questions: questions([{ ...q, reason_en: q.explanation_en }], null) } }); });
}
/* each KNM set runs theme by theme, as the exam does */
const order = (i) => (i.exam === "KNM" ? themes.indexOf(i.part) : 0);
out.sort((a, b) => (a.exam === "KNM" && b.exam === "KNM" ? a.mockForm.localeCompare(b.mockForm) || order(a) - order(b) : 0));

/* never a title twice, never a title or a question the site already has */
const live = new Set(), stems = new Set();
const q0 = (p) => (p.questions ?? [p]).filter((q) => q.stem ?? q.question).map((q) => flat(`${p.passage ?? p.transcript ?? p.passages?.[0]?.body ?? p.audioScript ?? ""}|${q.stem ?? q.question}|${q.options.map((o) => o.text ?? o).sort().join("|")}`));
const dir = join(ROOT, "src", "data", "items");
for (const it of [...readdirSync(dir).filter((f) => f.endsWith(".json")).flatMap((f) => JSON.parse(readFileSync(join(dir, f), "utf8"))), ...JSON.parse(readFileSync(join(ROOT, "src", "data", "mock-a.json"), "utf8"))]) {
  live.add(it.title);
  if (it.payload?.options || it.payload?.questions) for (const k of q0(it.payload)) stems.add(k);
}
for (const it of out) {
  if (live.has(it.title)) fail(`${it.title}: this title is already used`);
  live.add(it.title);
  if (it.payload.questions) for (const k of q0(it.payload)) { if (stems.has(k)) fail(`${it.title}: a question the site already has`); stems.add(k); }
}
if (errors.length) { for (const e of errors) console.error(`  ✗ ${e}`); console.error(`✗ ${errors.length} problem(s); nothing written`); process.exit(1); }

writeFileSync(join(ROOT, "src", "data", "mocks-2026.json"), JSON.stringify(out, null, 1) + "\n");
const audio = process.argv.find((a) => a.startsWith("--audio="))?.slice(8);
if (audio) writeFileSync(audio, JSON.stringify(clips, null, 1));
const n = {};
for (const i of out) { const k = `${i.exam} ${i.mockForm} ${i.skill}`; n[k] = (n[k] ?? 0) + (i.payload.questions?.length ?? 1); }
console.log(`✓ ${out.length} items · ${Object.keys(clips).length} clips · ${out.filter((i) => i.payload.picture).length} pictures`);
for (const [k, v] of Object.entries(n)) console.log(`  ${k}: ${v}`);
