"use client";

// RR-442 / RR-484 · the runner for every AlmiDutch timed mock: NT2 Programma I and II (forms A, B, C), Inburgering A2
// (A, B) and KNM (A, B, C).
//
// - Sections run one after another, each on its own clock to a fixed end time (a slow tab cannot stretch it). The learner
//   may end a section early.
// - RR-484, the network mock countdown standard (lib/nl/mock-clock.ts): each section's deadline and answers are stored in
//   the browser, so a reload keeps the clock; a stored unfinished attempt asks "Resume mock" / "Start a new mock"; at 0:00
//   while the learner is here the section locks with "Time is up for this section", what was answered is kept and the next
//   section is offered (after the last one the mock is marked); a deadline that passed while the learner was away is never
//   submitted silently: "Submit what I had" / "Start this section again".
// - Listening: each fragment plays ONCE after about 25 s of reading time (PlayOnceFragment). No transcript is shown
//   during the mock. Where the exam shows a film, the mock shows a drawing with the sound.
// - Writing: a text box per task with a live word counter.
// - Speaking: a guide clock per task (preparation, then speaking time, with a beep at the start and the end), an optional
//   recording that stays on the learner's device, and the answer TYPED for the AI feedback. The page says so.
// - Nothing is marked until Finish. Then /api/nl/mock/submit marks the objective questions against server-held keys
//   and returns the review material; each writing/speaking answer goes to the EXISTING AI grader (/api/nl/grade).
// - The review shows raw section results (correct / questions; AI bands for writing/speaking), every question with
//   the right option and its explanation, transcripts, and each task's model answers. Never an official result, never a
//   pass or fail.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MockClientItem, MockFormMeta, MockMark, MockReveal } from "@/lib/nl/mock-a";
import type { PlayState } from "@/lib/nl/play-once";
import { PlayOnceFragment } from "./PlayOnceFragment";
import { useMicRecorder } from "./useMicRecorder";
import { gradeProductive, type AiFeedback } from "./shared";
import { MIN_GRADE_CHARS, countWords, gradableLength } from "@/lib/nl/word-count";

import {
  AWAY_COPY, RESUME_MOCK, START_AGAIN, START_NEW_MOCK, SUBMIT_WHAT_I_HAD, TIME_UP_COPY,
  hasUnfinished, newDeadline, parseStored, phaseOnLoad, resumeIndex, secondsLeft, storageKey, type StoredSection,
} from "@/lib/nl/mock-clock";

// loading: reading the stored clock · intro: no stored attempt · resume: a stored unfinished attempt (ask first) ·
// running: the section clock runs · timeup: the clock reached 0 while the learner was here (locked, next offered) ·
// away: the deadline passed while the learner was away (ask first) · marking / failed / done: the end of the mock
type Phase = "loading" | "intro" | "resume" | "running" | "timeup" | "away" | "marking" | "failed" | "done";
type AiResult = { status: "graded"; feedback: AiFeedback } | { status: "unavailable" } | { status: "error"; message: string } | { status: "short" } | { status: "empty" };

const clock = (s: number) => {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
};
const words = countWords; // RR-456: a word must contain a letter or a digit

// what a section stores with its deadline (see StoredSection in lib/nl/mock-clock.ts)
const PLAYED = "play:";
function packSection(list: MockClientItem[], answers: Record<string, Record<string, string>>, texts: Record<string, string>, plays: Record<string, PlayState>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const it of list) {
    for (const [q, o] of Object.entries(answers[it.id] ?? {})) out[`${it.id}|${q}`] = o;
    if (!it.objective && texts[it.id]) out[it.id] = texts[it.id];
    if (["starting", "playing", "played"].includes(plays[it.id] ?? "ready")) out[`${PLAYED}${it.id}`] = "played";
  }
  return out;
}
function readStore(key: string): StoredSection | null {
  try { return parseStored(localStorage.getItem(key)); } catch { return null; }
}
function writeStore(key: string, v: StoredSection | null) {
  try {
    if (v) localStorage.setItem(key, JSON.stringify(v));
    else localStorage.removeItem(key);
  } catch { /* storage unavailable: the clock still runs for this visit */ }
}

/** Which aids the exam allows in a section (staatsexamensnt2.nl, read 18 Dec 2026). A2 and KNM: no official statement found. */
function dictionaryNote(form: MockFormMeta, skill: string): string | null {
  if (form.exam !== "PROGRAMMA_I" && form.exam !== "PROGRAMMA_II") return null;
  return skill === "READING" || skill === "WRITING"
    ? "Dictionary: in this part of the exam you may use your own Van Dale Pocketwoordenboek NT2, without notes in it. Use it here too."
    : "Dictionary: not allowed in this part of the exam.";
}

export function MockARunner({ form, items, readSeconds }: { form: MockFormMeta; items: MockClientItem[]; readSeconds: number }) {
  const sections = form.sections;
  const steps = useMemo(() => sections.map((s) => items.filter((i) => i.skill === s.skill)), [items, sections]);
  const keys = useMemo(() => sections.map((s) => storageKey(form.exam, form.slug, s.skill)), [form.exam, form.slug, sections]);
  const hasListening = sections.some((s) => s.skill === "LISTENING");
  const hasSpeaking = sections.some((s) => s.skill === "SPEAKING");
  const hasProductive = items.some((i) => !i.objective);

  const [phase, setPhase] = useState<Phase>("loading");
  const [idx, setIdx] = useState(0);
  const [endsAt, setEndsAt] = useState(0);
  const [now, setNow] = useState(0);
  const [answers, setAnswers] = useState<Record<string, Record<string, string>>>({});
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [plays, setPlays] = useState<Record<string, PlayState>>({});
  const [recordings, setRecordings] = useState<Record<string, string>>({});
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [marks, setMarks] = useState<MockMark[]>([]);
  const [reveal, setReveal] = useState<Map<string, MockReveal>>(new Map());
  const [ai, setAi] = useState<Record<string, AiResult>>({});
  const [error, setError] = useState<string | null>(null);
  const [lastTimeUp, setLastTimeUp] = useState(false);
  const answersRef = useRef(answers);
  answersRef.current = answers;
  const textsRef = useRef(texts);
  textsRef.current = texts;
  const playsRef = useRef(plays);
  playsRef.current = plays;
  const closing = useRef(false);
  const shell = useRef<HTMLDivElement | null>(null);

  const section = sections[idx];
  const remaining = phase === "running" ? secondsLeft(endsAt, now) : 0;
  const last = idx === sections.length - 1;

  // Read the stored clocks once, in the browser (after the first paint, so the server markup and the first client render
  // agree). A stored, unfinished attempt is never resumed or thrown away without asking.
  useEffect(() => {
    const t = setTimeout(() => setPhase(hasUnfinished(keys.map(readStore)) ? "resume" : "intro"), 0);
    return () => clearTimeout(t);
  }, [keys]);

  // Keep the running section's answers next to its deadline, so a reload loses nothing.
  useEffect(() => {
    if (phase !== "running" || endsAt <= 0) return;
    writeStore(keys[idx], { deadline: endsAt, answers: packSection(steps[idx], answers, texts, plays) });
  }, [answers, texts, plays, phase, idx, endsAt, keys, steps]);

  // Open section i with a new clock (first visit, the next section, or "Start this section again").
  const openStep = useCallback(
    (i: number, clear = false) => {
      const d = newDeadline(Date.now(), sections[i].minutes);
      if (clear) {
        const ids = new Set(steps[i].map((it) => it.id));
        const keep = <T,>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).filter(([k]) => !ids.has(k)));
        setAnswers(keep);
        setTexts(keep);
        setPlays(keep);
        setRecordings(keep);
      }
      setSpeakingId(null);
      setIdx(i);
      setEndsAt(d);
      setNow(Date.now());
      setPhase("running");
      writeStore(keys[i], { deadline: d, answers: clear ? {} : packSection(steps[i], answersRef.current, textsRef.current, playsRef.current) });
      window.scrollTo({ top: 0 });
    },
    [keys, sections, steps],
  );

  // Close section i: what was answered stays stored with it and is sent with the mock at Finish.
  const closeSection = useCallback(
    (i: number) => {
      const prev = readStore(keys[i]);
      writeStore(keys[i], { deadline: prev?.deadline ?? Date.now(), answers: packSection(steps[i], answersRef.current, textsRef.current, playsRef.current), done: true });
    },
    [keys, steps],
  );

  const finish = useCallback(async () => {
    setPhase("marking");
    setError(null);
    try {
      const res = await fetch("/api/nl/mock/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ form: form.slug, answers: answersRef.current }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; marks?: MockMark[]; reveal?: MockReveal[] } | null;
      if (!res.ok || !data?.ok) throw new Error(data?.error ?? "The mock could not be marked. Your answers are still here; try again.");
      setMarks(data.marks ?? []);
      setReveal(new Map((data.reveal ?? []).map((r) => [r.itemId, r])));
      setPhase("done");
      for (const k of keys) writeStore(k, null); // the mock is finished: nothing left to resume
      // each writing/speaking answer → the existing AI grader, a few at a time
      const queue = items.filter((i) => !i.objective);
      const work = async () => {
        for (let it = queue.shift(); it; it = queue.shift()) {
          const id = it.id;
          const text = (textsRef.current[id] ?? "").trim();
          if (!text) { setAi((a) => ({ ...a, [id]: { status: "empty" } })); continue; }
          if (gradableLength(text) < MIN_GRADE_CHARS) { setAi((a) => ({ ...a, [id]: { status: "short" } })); continue; }
          const r = await gradeProductive({ itemId: id, response: text });
          setAi((a) => ({ ...a, [id]: r }));
        }
      };
      await Promise.all([work(), work(), work()]);
    } catch (e) {
      // locked, with the answers kept (stored) and a retry: never back to a running clock that has already ended
      setError(e instanceof Error ? e.message : String(e));
      setPhase("failed");
    }
  }, [form.slug, items, keys]);

  // Ends the section: by the learner's click (early), or by the clock at 0:00 while the learner is here.
  const endSection = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    const atZero = Date.now() >= endsAt;
    closeSection(idx);
    if (last) {
      void finish();
      if (atZero) setLastTimeUp(true);
    } else if (atZero) {
      setPhase("timeup"); // locked: "Time is up for this section", the next section is offered
    } else {
      openStep(idx + 1);
    }
    window.scrollTo({ top: 0 });
    setTimeout(() => (closing.current = false), 300);
  }, [closeSection, endsAt, finish, idx, last, openStep]);

  useEffect(() => {
    if (phase !== "running") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [phase]);
  useEffect(() => {
    if (phase === "running" && endsAt > 0 && now >= endsAt) endSection();
  }, [endSection, endsAt, now, phase]);

  function start() {
    for (const k of keys) writeStore(k, null);
    setAnswers({});
    setTexts({});
    setPlays({});
    setRecordings({});
    setLastTimeUp(false);
    answersRef.current = {};
    textsRef.current = {};
    playsRef.current = {};
    openStep(0);
  }

  // "Resume mock": restore every stored answer, then the first section not closed: its clock goes on, or, if its deadline
  // passed while the learner was away, ask first (never submitted silently).
  function resume() {
    const stored = keys.map(readStore);
    const a: Record<string, Record<string, string>> = {};
    const x: Record<string, string> = {};
    const p: Record<string, PlayState> = {};
    for (const s of stored)
      for (const [k, v] of Object.entries(s?.answers ?? {})) {
        if (k.startsWith(PLAYED)) p[k.slice(PLAYED.length)] = "played";
        else if (k.includes("|")) { const [it, q] = k.split("|"); a[it] = { ...(a[it] ?? {}), [q]: v }; }
        else x[k] = v;
      }
    answersRef.current = a;
    textsRef.current = x;
    playsRef.current = p;
    setAnswers(a);
    setTexts(x);
    setPlays(p);
    const i = resumeIndex(stored);
    if (i < 0) return start();
    const s = stored[i];
    const ph = phaseOnLoad(s, Date.now());
    if (ph === "fresh" || !s) return openStep(i);
    setIdx(i);
    setEndsAt(s.deadline);
    setNow(Date.now());
    setPhase(ph === "expired-away" ? "away" : "running");
  }

  // "Submit what I had" (away): the section closes with what was stored; the next one is offered, or the mock is marked.
  function submitWhatIHad() {
    closeSection(idx);
    if (last) void finish();
    else setPhase("timeup");
  }

  if (phase === "loading" || phase === "intro" || phase === "resume") {
    return (
      <div className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-6">
        <p className="font-semibold text-almi-ink">{form.name} · {form.kind} · Form {form.letter}</p>
        <ul className="mt-3 space-y-1 text-sm text-almi-text">
          {sections.map((s, i) => (
            <li key={s.skill}>
              {s.labelNl} · {s.label}: {countOf(steps[i])}, {s.minutes} minutes
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-almi-text">
          {sections.length > 1 ? "Each part has its own clock, which starts when the part opens." : "The clock starts when you press Start."}{" "}
          When it reaches 0:00 the part locks and what you answered is kept
          {sections.length > 1 ? "; then the next part is offered, and after the last part " : "; then "}your answers are
          submitted. The clock keeps running if you reload or leave the page; if it ran out while you were away, you choose
          whether to submit what you had or start that part again.
        </p>
        {hasListening ? (
          <p className="mt-2 text-sm text-almi-text">
            Luisteren: each fragment plays once, after {readSeconds} seconds of reading time, with no replay and no transcript.
            Where the exam shows a film, you see a drawing with the sound.
          </p>
        ) : null}
        {hasSpeaking ? (
          <p className="mt-2 text-sm text-almi-text">
            Spreken: say your answer aloud against the clock. You can record yourself; the recording stays on this device and
            you can listen back with the results. Type what you said to get AI feedback: it reads the text, not your
            pronunciation.
          </p>
        ) : null}
        <p className="mt-2 text-sm text-almi-text">
          Nothing is marked until the end. Then you see your raw result per part and the explanations
          {hasListening ? ", the transcripts" : ""}
          {hasProductive ? ", model answers, and AI feedback on your writing and speaking" : ""}. This is a practice mock, not
          an official result and not a pass or fail.
        </p>
        {phase === "resume" ? (
          <div className="mt-5 rounded-xl border-2 border-almi-coral p-4" role="alert">
            <p className="text-sm font-semibold text-almi-ink">You have an unfinished attempt at this mock.</p>
            <div className="mt-3 flex flex-wrap gap-3">
              <button onClick={resume} className="rounded-full bg-almi-coral px-6 py-2.5 font-semibold text-almi-ink hover:bg-almi-coral-deep">
                {RESUME_MOCK}
              </button>
              <button onClick={start} className="rounded-full border border-almi-bg-peach px-6 py-2.5 font-semibold text-almi-ink hover:border-almi-coral">
                {START_NEW_MOCK}
              </button>
            </div>
          </div>
        ) : (
          <button onClick={start} disabled={phase === "loading"} className="mt-5 rounded-full bg-almi-coral px-7 py-3 font-semibold text-almi-ink hover:bg-almi-coral-deep disabled:opacity-40">
            {phase === "loading" ? "Loading the clock…" : "Start the mock"}
          </button>
        )}
      </div>
    );
  }

  if (phase === "done")
    return (
      <div className="space-y-4">
        {lastTimeUp ? <p className="rounded-xl border-2 border-almi-coral bg-almi-paper p-4 text-sm font-medium text-almi-ink" role="alert">{TIME_UP_COPY}. Your answers were submitted.</p> : null}
        <Review form={form} items={items} marks={marks} reveal={reveal} ai={ai} answers={answers} texts={texts} recordings={recordings} />
      </div>
    );

  const list = steps[idx];
  const busy = Object.values(plays).some((s) => s === "reading" || s === "starting" || s === "playing");
  const locked = phase !== "running";
  const note = dictionaryNote(form, section.skill);
  return (
    <div ref={shell} className="bg-almi-bg [&:fullscreen]:overflow-y-auto [&:fullscreen]:p-6">
      <div className="sticky top-[7.25rem] z-10 mb-5 [:fullscreen_&]:top-0 flex items-center justify-between gap-3 rounded-xl border border-almi-bg-peach bg-almi-paper/95 px-4 py-3 backdrop-blur">
        <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep">
          {form.name} · {section.labelNl} ({idx + 1}/{sections.length})
        </p>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => { if (document.fullscreenElement) void document.exitFullscreen(); else void shell.current?.requestFullscreen?.().catch(() => {}); }}
            className="hidden rounded-full border border-almi-bg-peach px-3 py-1 text-xs font-medium text-almi-text hover:border-almi-coral md:inline-block"
          >
            Full screen
          </button>
          <span role="timer" aria-label="Time left in this part" className="whitespace-nowrap font-mono text-lg font-semibold text-almi-ink">
            {phase === "running" ? clock(remaining) : phase === "away" ? "0:00" : "Part closed"}
          </span>
        </div>
      </div>
      {phase === "timeup" ? (
        <div className="mb-5 rounded-2xl border-2 border-almi-coral bg-almi-paper p-5" role="alert">
          <p className="font-semibold text-almi-ink">{TIME_UP_COPY}.</p>
          <p className="mt-1 text-sm text-almi-text">Your answers to {section.labelNl} are kept and will be marked with the mock.</p>
          {!last ? (
            <button onClick={() => openStep(idx + 1)} className="mt-4 rounded-full bg-almi-coral px-6 py-2.5 font-semibold text-almi-ink hover:bg-almi-coral-deep">
              Next part: {sections[idx + 1].labelNl}
            </button>
          ) : null}
        </div>
      ) : null}
      {phase === "away" ? (
        <div className="mb-5 rounded-2xl border-2 border-almi-coral bg-almi-paper p-5" role="alert">
          <p className="font-semibold text-almi-ink">{AWAY_COPY}.</p>
          <p className="mt-1 text-sm text-almi-text">Nothing has been submitted. Your answers to {section.labelNl} are below as you left them.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button onClick={submitWhatIHad} className="rounded-full bg-almi-coral px-5 py-2 text-sm font-semibold text-almi-ink hover:bg-almi-coral-deep">
              {SUBMIT_WHAT_I_HAD}
            </button>
            <button onClick={() => openStep(idx, true)} className="rounded-full border border-almi-bg-peach px-5 py-2 text-sm font-medium text-almi-ink hover:border-almi-coral">
              {START_AGAIN}
            </button>
          </div>
        </div>
      ) : null}
      {phase === "marking" && lastTimeUp ? (
        <p className="mb-5 rounded-xl border-2 border-almi-coral bg-almi-paper p-4 text-sm font-medium text-almi-ink" role="alert">{TIME_UP_COPY}. Your answers are being marked.</p>
      ) : null}
      {note ? <p className="mb-5 text-xs text-almi-text-muted">{note}</p> : null}
      <div className="space-y-5">
        {list.map((it, i) => (
          <div key={it.id}>
            {i === 0 || list[i - 1].part !== it.part ? <p className="pb-2 text-sm font-semibold text-almi-ink">{it.part}</p> : null}
            <div className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-5">
              {it.setting ? <p className="mb-2 text-sm font-medium text-almi-ink">{it.setting}</p> : null}
              {it.pictureUrl ? <TaskPicture it={it} /> : null}
              {it.audioUrl ? (
                <PlayOnceFragment
                  src={it.audioUrl}
                  readSeconds={it.objective ? readSeconds : 0}
                  state={plays[it.id] ?? "ready"}
                  onState={(s) => setPlays((p) => ({ ...p, [it.id]: s }))}
                  otherBusy={locked || (busy && !["reading", "starting", "playing"].includes(plays[it.id] ?? "ready"))}
                />
              ) : null}
              {it.passages?.map((p) => (
                <div key={p.id} className="mb-3 rounded-lg bg-almi-bg-peach/30 p-3 text-sm text-almi-text">
                  {p.title ? <p className="mb-1 font-semibold text-almi-ink">{p.title}</p> : null}
                  <p className="whitespace-pre-line">{p.body}</p>
                </div>
              ))}
              {it.objective ? (
                it.questions?.map((q) => (
                  <fieldset key={q.id} className="mb-3">
                    <legend className="text-sm font-medium text-almi-ink">{q.stem}</legend>
                    <div className="mt-2 grid gap-1.5">
                      {q.options.map((o) => (
                        <label key={o.id} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${answers[it.id]?.[q.id] === o.id ? "border-almi-coral" : "border-almi-bg-peach"}`}>
                          <input
                            type="radio"
                            name={`${it.id}:${q.id}`}
                            checked={answers[it.id]?.[q.id] === o.id}
                            disabled={locked}
                            onChange={() => setAnswers((a) => ({ ...a, [it.id]: { ...(a[it.id] ?? {}), [q.id]: o.id } }))}
                          />
                          <span className="text-almi-text">{o.text}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ))
              ) : (
                <ProductiveTask
                  it={it}
                  text={texts[it.id] ?? ""}
                  disabled={locked}
                  onText={(t) => setTexts((x) => ({ ...x, [it.id]: t }))}
                  recorded={Boolean(recordings[it.id])}
                  otherSpeaking={speakingId !== null && speakingId !== it.id}
                  onSpeaking={(on) => setSpeakingId((cur) => (on ? it.id : cur === it.id ? null : cur))}
                  onRecording={(url) => setRecordings((x) => ({ ...x, [it.id]: url }))}
                />
              )}
            </div>
          </div>
        ))}
      </div>
      {error && <p className="mt-5 rounded-xl bg-almi-coral/10 px-4 py-3 text-sm text-almi-coral-deep">{error}</p>}
      {phase === "failed" ? (
        <button onClick={() => void finish()} className="mt-6 rounded-full bg-almi-coral px-7 py-3 font-semibold text-almi-ink hover:bg-almi-coral-deep">
          Try again: mark my mock
        </button>
      ) : phase === "running" || phase === "marking" ? (
        <button
          onClick={endSection}
          disabled={phase !== "running"}
          className="mt-6 rounded-full bg-almi-coral px-7 py-3 font-semibold text-almi-ink hover:bg-almi-coral-deep disabled:opacity-40"
        >
          {phase === "marking" ? "Marking…" : last ? "Finish & see my results" : `End this part · next: ${sections[idx + 1].labelNl}`}
        </button>
      ) : null}
    </div>
  );
}

function countOf(list: MockClientItem[]): string {
  const q = list.reduce((n, i) => n + (i.objective ? (i.questions?.length ?? 0) : 0), 0);
  const t = list.filter((i) => !i.objective).length;
  return q ? `${q} questions` : `${t} tasks`;
}

/** A drawing for the task. The alt text does not describe it: for some tasks the description is the answer. */
function TaskPicture({ it }: { it: MockClientItem }) {
  return (
    <figure className="mb-3">
      {/* eslint-disable-next-line @next/next/no-img-element -- a static SVG, nothing to optimise */}
      <img src={it.pictureUrl} alt="Drawing for this task" loading="lazy" className="w-full max-w-lg rounded-lg border border-almi-bg-peach" />
      <figcaption className="mt-1 text-xs text-almi-text-muted">
        {it.skill === "LISTENING" || it.a2 ? "Picture in place of the exam's film." : "AlmiDutch drawing for this task."}
      </figcaption>
    </figure>
  );
}

/** A short beep, as in the exam: it marks the start and the end of the speaking time. */
function beep() {
  try {
    const ctx = new AudioContext();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = 880;
    g.gain.value = 0.15;
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.25);
    o.onended = () => void ctx.close();
  } catch { /* no sound: the clock on screen still says it */ }
}

function ProductiveTask({
  it,
  text,
  disabled,
  onText,
  recorded,
  otherSpeaking,
  onSpeaking,
  onRecording,
}: {
  it: MockClientItem;
  text: string;
  disabled: boolean;
  onText: (t: string) => void;
  recorded: boolean;
  otherSpeaking: boolean;
  onSpeaking: (on: boolean) => void;
  onRecording: (url: string) => void;
}) {
  const speaking = it.skill === "SPEAKING";
  const [phase, setPhase] = useState<"idle" | "prep" | "mic" | "speak" | "over">("idle");
  const [left, setLeft] = useState(0);
  const [record, setRecord] = useState(true);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const mic = useMicRecorder(it.speakSeconds ?? 30);
  const { stop: stopMic, recording } = mic;
  const onRecordingRef = useRef(onRecording);
  onRecordingRef.current = onRecording;
  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);
  useEffect(() => { if (recording) onRecordingRef.current(URL.createObjectURL(recording.blob)); }, [recording]);
  useEffect(() => {
    if (!disabled) return;
    if (timer.current) clearInterval(timer.current);
    stopMic();
  }, [disabled, stopMic]);

  function countdown(secs: number, then: () => void) {
    if (timer.current) clearInterval(timer.current);
    const until = Date.now() + secs * 1000;
    setLeft(secs);
    timer.current = setInterval(() => {
      const s = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) {
        if (timer.current) clearInterval(timer.current);
        then();
      }
    }, 250);
  }
  async function speak() {
    if (record) {
      setPhase("mic");
      await mic.start(); // resolves when the recording runs, or when there is no microphone: the clock runs either way
    }
    beep();
    setPhase("speak");
    countdown(it.speakSeconds ?? 30, stopSpeaking);
  }
  function stopSpeaking() {
    if (timer.current) clearInterval(timer.current);
    beep();
    stopMic();
    setPhase("over");
    onSpeaking(false);
  }
  function begin() {
    onSpeaking(true);
    if (it.prepSeconds) {
      setPhase("prep");
      countdown(it.prepSeconds, () => void speak());
    } else void speak();
  }
  const n = words(text);
  const range = it.wordRange;
  return (
    <div className="space-y-2">
      {it.situation ? <p className="whitespace-pre-line text-sm text-almi-text">{it.situation}</p> : null}
      <p className="whitespace-pre-line text-sm text-almi-ink">{it.task}</p>
      {speaking ? (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3 text-xs text-almi-text-muted">
            <span>{it.prepSeconds ? `${it.prepSeconds} s to prepare (practice guidance), then ` : ""}{it.speakSeconds} s to speak.</span>
            {phase === "idle" || phase === "over" ? (
              <>
                <button type="button" onClick={begin} disabled={disabled || otherSpeaking} className="min-h-[40px] rounded-full border border-almi-coral px-4 font-semibold text-almi-ink disabled:opacity-50">
                  {phase === "idle" ? "Start speaking clock" : "Once more"}
                </button>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={record} disabled={disabled} onChange={(e) => setRecord(e.target.checked)} /> Record me (stays on this device)
                </label>
              </>
            ) : phase === "mic" ? (
              <span className="text-almi-ink">Waiting for the microphone…</span>
            ) : (
              <>
                <span className="font-mono text-sm text-almi-ink">{phase === "prep" ? `Prepare: ${left} s` : `Speak: ${left} s`}</span>
                {phase === "speak" ? (
                  <button type="button" onClick={stopSpeaking} className="min-h-[40px] rounded-full border border-almi-bg-peach px-4 text-almi-ink">I&apos;m done</button>
                ) : null}
                {mic.state === "recording" ? <span className="font-semibold text-almi-coral-deep">● Recording</span> : null}
              </>
            )}
          </div>
          {mic.error ? <p className="text-xs text-almi-coral-deep">{mic.error} You can still speak and type your answer.</p> : null}
          {recorded ? <p className="text-xs text-almi-teal">Recorded. You can listen back with your results, if you stay on this page.</p> : null}
        </div>
      ) : null}
      <textarea
        value={text}
        disabled={disabled}
        onChange={(e) => onText(e.target.value)}
        rows={speaking || it.kind === "zin" || it.kind === "zinstaak" ? 3 : 7}
        placeholder={speaking ? "Type what you said, for AI feedback" : "Type your answer"}
        className="w-full rounded-lg border border-almi-bg-peach bg-almi-paper p-3 text-sm text-almi-ink"
      />
      <p className={`text-xs ${range && n > range[1] ? "font-semibold text-almi-coral-deep" : "text-almi-text-muted"}`}>
        {n} words{range ? ` · practice guidance ${range[0]}–${range[1]}` : ""}
        {range && n > range[1] ? ` · ${n - range[1]} over` : ""}
        {range && it.a2 ? " · the A2 exam sets no word count: write in full sentences and cover every point" : ""}
      </p>
    </div>
  );
}

function Review({
  form,
  items,
  marks,
  reveal,
  ai,
  answers,
  texts,
  recordings,
}: {
  form: MockFormMeta;
  items: MockClientItem[];
  marks: MockMark[];
  reveal: Map<string, MockReveal>;
  ai: Record<string, AiResult>;
  answers: Record<string, Record<string, string>>;
  texts: Record<string, string>;
  recordings: Record<string, string>;
}) {
  const markOf = (itemId: string, q: string) => marks.find((m) => m.itemId === itemId && m.questionId === q);
  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-6">
        <p className="font-semibold text-almi-ink">{form.name} · {form.kind} · Form {form.letter} · your raw results</p>
        <table className="mt-3 w-full text-sm">
          <tbody>
            {form.sections.map((s) => {
              const its = items.filter((i) => i.skill === s.skill);
              if (its.some((i) => i.objective)) {
                const ms = marks.filter((m) => its.some((i) => i.id === m.itemId));
                return (
                  <tr key={s.skill} className="border-t border-almi-bg-peach">
                    <td className="py-2 text-almi-ink">{s.labelNl}</td>
                    <td className="py-2 text-right font-mono text-almi-ink">{ms.filter((m) => m.correct).length} / {ms.length} correct</td>
                  </tr>
                );
              }
              const rs = its.map((i) => ai[i.id]);
              const done = rs.filter((r) => r && r.status === "graded") as { status: "graded"; feedback: AiFeedback }[];
              const band = (b: string) => done.filter((r) => r.feedback.band === b).length;
              const waiting = rs.filter((r) => !r).length;
              return (
                <tr key={s.skill} className="border-t border-almi-bg-peach">
                  <td className="py-2 text-almi-ink">{s.labelNl}</td>
                  <td className="py-2 text-right text-almi-ink">
                    {waiting ? `AI feedback: ${its.length - waiting} of ${its.length} ready… ` : ""}
                    {done.length ? `CLEAR ${band("CLEAR")} · BORDERLINE ${band("BORDERLINE")} · BELOW ${band("BELOW")}` : waiting ? "" : "no AI feedback"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-3 text-xs text-almi-text-muted">
          Raw practice results and AI estimates for study, not an official result and not a pass or fail.
        </p>
      </div>

      {items.map((it) => {
        const r = reveal.get(it.id);
        return (
          <div key={it.id} className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-5 text-sm">
            <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep">{it.part} · {it.title}</p>
            {it.audioUrl ? <audio controls preload="none" src={it.audioUrl} className="my-2 min-h-[40px] w-full" /> : null}
            {it.pictureUrl ? <TaskPicture it={it} /> : null}
            {r?.audioScript || r?.heard ? (
              <details className="my-2">
                <summary className="cursor-pointer text-almi-text-muted">Transcript</summary>
                <p className="mt-2 whitespace-pre-wrap text-almi-text">{r.audioScript ?? r.heard}</p>
              </details>
            ) : null}
            {it.objective
              ? it.questions?.map((q) => {
                  const m = markOf(it.id, q.id);
                  const ex = r?.questions?.find((x) => x.id === q.id);
                  return (
                    <div key={q.id} className="mt-3">
                      <p className="font-medium text-almi-ink">{m?.correct ? "✓" : "✗"} {q.stem}</p>
                      <ul className="mt-1 space-y-0.5">
                        {q.options.map((o) => (
                          <li key={o.id} className={o.id === ex?.answer ? "font-semibold text-almi-teal" : answers[it.id]?.[q.id] === o.id ? "text-almi-coral-deep line-through" : "text-almi-text"}>
                            {o.id}. {o.text}
                            {o.id === ex?.answer ? " (right answer)" : answers[it.id]?.[q.id] === o.id ? " (your answer)" : ""}
                          </li>
                        ))}
                      </ul>
                      {ex?.explanation ? <p className="mt-1 text-almi-text-muted">{ex.explanation}</p> : null}
                      {ex?.evidence ? <p className="mt-1 text-xs text-almi-text-muted">In the text: “{ex.evidence}”</p> : null}
                      {r?.checkUrl ? <p className="mt-1 text-xs"><a href={r.checkUrl} target="_blank" rel="noopener noreferrer" className="text-almi-coral hover:underline">Official page about this</a></p> : null}
                    </div>
                  );
                })
              : (
                <div className="mt-2 space-y-2">
                  {it.situation ? <p className="whitespace-pre-line text-almi-text">{it.situation}</p> : null}
                  <p className="whitespace-pre-line text-almi-ink">{it.task}</p>
                  {recordings[it.id] ? (
                    <div>
                      <p className="font-semibold text-almi-ink">Your recording (only on this device)</p>
                      <audio controls src={recordings[it.id]} className="mt-1 min-h-[40px] w-full" />
                    </div>
                  ) : null}
                  <p className="text-almi-text"><span className="font-semibold">Your answer:</span> {texts[it.id]?.trim() || "(no answer)"}</p>
                  <AiLine r={ai[it.id]} />
                  {r?.modelAnswer ? (
                    <div className="rounded-lg bg-almi-bg-peach/30 p-3">
                      <p className="font-semibold text-almi-ink">Model answer</p>
                      <p className="mt-1 whitespace-pre-line text-almi-text">{r.modelAnswer.text}</p>
                      <p className="mt-2 font-semibold text-almi-ink">Marking points</p>
                      <ul className="list-disc pl-5 text-almi-text">
                        {r.modelAnswer.markingPoints.map((p) => <li key={p}>{p}</li>)}
                      </ul>
                    </div>
                  ) : null}
                  {r?.models?.map((m) => (
                    <div key={m.level} className="rounded-lg bg-almi-bg-peach/30 p-3">
                      <p className="font-semibold text-almi-ink">{m.level === "strong" ? "Model answer: strong" : "Model answer: simple but complete"}</p>
                      <p className="text-xs text-almi-text-muted">Illustrative example, not an official rating.</p>
                      <p className="mt-1 whitespace-pre-line text-almi-text">{m.text}</p>
                    </div>
                  ))}
                </div>
              )}
          </div>
        );
      })}
    </div>
  );
}

function AiLine({ r }: { r?: AiResult }) {
  if (!r) return <p className="text-almi-text-muted">AI feedback: on its way…</p>;
  if (r.status === "empty") return <p className="text-almi-text-muted">AI feedback: no answer was written.</p>;
  if (r.status === "short") return <p className="text-almi-text-muted">AI feedback: the answer is too short to grade (under {MIN_GRADE_CHARS} characters of real words).</p>;
  if (r.status === "unavailable") return <p className="text-almi-text-muted">AI feedback is not available right now. Compare your answer with the model answer below.</p>;
  if (r.status === "error") return <p className="text-almi-coral-deep">AI feedback: {r.message}</p>;
  const f = r.feedback;
  return (
    <div className="rounded-lg border border-almi-bg-peach p-3">
      <p className="font-semibold text-almi-ink">AI estimate: {f.band}</p>
      <p className="mt-1 text-almi-text">{f.summary}</p>
      {f.strengths.length ? <p className="mt-1 text-almi-text"><span className="font-semibold">Strengths:</span> {f.strengths.join(" · ")}</p> : null}
      {f.improvements.length ? <p className="mt-1 text-almi-text"><span className="font-semibold">To improve:</span> {f.improvements.join(" · ")}</p> : null}
    </div>
  );
}
