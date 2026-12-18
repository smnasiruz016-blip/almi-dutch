"use client";

// RR-442 · Mock A runner for the Staatsexamen NT2-style mocks (Programma I, II) and the KNM-style mock.
//
// - Sections run one after another, each on its own clock (directional times, RR-442). The clock counts down to a
//   fixed end time, so a slow tab cannot stretch it; at 0:00 the section closes and the next one opens. The learner
//   may end a section early.
// - Listening: each fragment plays ONCE after about 25 s of reading time (PlayOnceFragment). No transcript is shown
//   during the mock.
// - Writing: a text box per task, with the word range where the task has one.
// - Speaking: as everywhere in AlmiDutch, the answer is TYPED (what you would say); the prep and speaking seconds are
//   shown as a guide clock per task. The page says so.
// - Nothing is marked until Finish. Then /api/nl/mock/submit marks the objective questions against server-held keys
//   and returns the review material; each writing/speaking answer goes to the EXISTING AI grader (/api/nl/grade).
// - The review shows raw section results (correct / questions; AI bands for writing/speaking), every question with
//   the right option and its explanation, transcripts, and each task's model answer and marking points. Never an
//   official result, never a pass or fail.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MockClientItem, MockFormMeta, MockMark, MockReveal } from "@/lib/nl/mock-a";
import type { PlayState } from "@/lib/nl/play-once";
import { PlayOnceFragment } from "./PlayOnceFragment";
import { gradeProductive, type AiFeedback } from "./shared";
import { MIN_GRADE_CHARS, countWords, gradableLength } from "@/lib/nl/word-count";

type Phase = "intro" | "running" | "marking" | "done";
type AiResult = { status: "graded"; feedback: AiFeedback } | { status: "unavailable" } | { status: "error"; message: string } | { status: "short" } | { status: "empty" };

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const words = countWords; // RR-456: a word must contain a letter or a digit

export function MockARunner({ form, items, readSeconds }: { form: MockFormMeta; items: MockClientItem[]; readSeconds: number }) {
  const sections = form.sections;
  const bySection = useMemo(() => {
    const m = new Map<string, MockClientItem[]>();
    for (const s of sections) m.set(s.skill, items.filter((i) => i.skill === s.skill));
    return m;
  }, [items, sections]);

  const [phase, setPhase] = useState<Phase>("intro");
  const [idx, setIdx] = useState(0);
  const [endsAt, setEndsAt] = useState(0);
  const [now, setNow] = useState(0);
  const [answers, setAnswers] = useState<Record<string, Record<string, string>>>({});
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [plays, setPlays] = useState<Record<string, PlayState>>({});
  const [marks, setMarks] = useState<MockMark[]>([]);
  const [reveal, setReveal] = useState<Map<string, MockReveal>>(new Map());
  const [ai, setAi] = useState<Record<string, AiResult>>({});
  const [error, setError] = useState<string | null>(null);
  const answersRef = useRef(answers);
  answersRef.current = answers;
  const textsRef = useRef(texts);
  textsRef.current = texts;
  const closing = useRef(false);

  const section = sections[idx];
  const remaining = phase === "running" ? Math.max(0, Math.ceil((endsAt - now) / 1000)) : 0;
  const last = idx === sections.length - 1;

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
      // each writing/speaking answer → the existing AI grader, a few at a time
      const productive = items.filter((i) => !i.objective);
      const queue = [...productive];
      const work = async () => {
        for (let it = queue.shift(); it; it = queue.shift()) {
          const text = (textsRef.current[it.id] ?? "").trim();
          if (!text) { setAi((a) => ({ ...a, [it!.id]: { status: "empty" } })); continue; }
          if (gradableLength(text) < MIN_GRADE_CHARS) { setAi((a) => ({ ...a, [it!.id]: { status: "short" } })); continue; }
          const r = await gradeProductive({ itemId: it.id, response: text });
          setAi((a) => ({ ...a, [it!.id]: r }));
        }
      };
      await Promise.all([work(), work(), work()]);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPhase("running");
    }
  }, [form.slug, items]);

  const endSection = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    if (last) {
      void finish();
    } else {
      setIdx((i) => i + 1);
      setEndsAt(Date.now() + sections[idx + 1].minutes * 60_000);
    }
    window.scrollTo({ top: 0 });
    setTimeout(() => (closing.current = false), 300);
  }, [finish, idx, last, sections]);

  useEffect(() => {
    if (phase !== "running") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [phase]);
  useEffect(() => {
    if (phase === "running" && endsAt > 0 && now >= endsAt) endSection();
  }, [endSection, endsAt, now, phase]);

  function start() {
    setIdx(0);
    setEndsAt(Date.now() + sections[0].minutes * 60_000);
    setNow(Date.now());
    setPhase("running");
  }

  if (phase === "intro") {
    return (
      <div className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-6">
        <p className="font-semibold text-almi-ink">{form.name} · {form.kind} · Form A</p>
        <ul className="mt-3 space-y-1 text-sm text-almi-text">
          {sections.map((s) => (
            <li key={s.skill}>
              {s.labelNl} · {s.label}: {countOf(bySection.get(s.skill) ?? [])}, {s.minutes} minutes
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-almi-text">
          Each part has its own clock, which starts when you press Start. When it reaches 0:00 the part closes and the next one
          opens. {form.exam !== "KNM" ? `In Luisteren each fragment plays once, after ${readSeconds} seconds of reading time, with no replay and no transcript. Speaking answers are typed: write what you would say. ` : ""}
          Nothing is marked until the end. Then you see your raw result per part, the explanations
          {form.exam !== "KNM" ? ", the transcripts, model answers, and AI feedback on your writing and speaking" : ""}. This is a
          practice mock, not an official result and not a pass or fail.
        </p>
        <button onClick={start} className="mt-5 rounded-full bg-almi-coral px-7 py-3 font-semibold text-almi-ink hover:bg-almi-coral-deep">
          Start the mock
        </button>
      </div>
    );
  }

  if (phase === "done") return <Review form={form} items={items} marks={marks} reveal={reveal} ai={ai} answers={answers} texts={texts} />;

  const list = bySection.get(section.skill) ?? [];
  const busy = Object.values(plays).some((s) => s === "reading" || s === "starting" || s === "playing");
  return (
    <div>
      <div className="sticky top-0 z-10 mb-5 flex items-center justify-between rounded-xl border border-almi-bg-peach bg-almi-paper/95 px-4 py-3 backdrop-blur">
        <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep">
          {form.name} · {section.labelNl} ({idx + 1}/{sections.length})
        </p>
        <span role="timer" aria-label="Time left in this part" className="font-mono text-lg font-semibold text-almi-ink">
          {clock(remaining)}
        </span>
      </div>
      <div className="space-y-5">
        {list.map((it, i) => (
          <div key={it.id}>
            {i === 0 || list[i - 1].part !== it.part ? <p className="pb-2 text-sm font-semibold text-almi-ink">{it.part}</p> : null}
            <div className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-5">
              {it.audioUrl ? (
                <PlayOnceFragment
                  src={it.audioUrl}
                  readSeconds={readSeconds}
                  state={plays[it.id] ?? "ready"}
                  onState={(s) => setPlays((p) => ({ ...p, [it.id]: s }))}
                  otherBusy={busy && !["reading", "starting", "playing"].includes(plays[it.id] ?? "ready")}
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
                            disabled={phase !== "running"}
                            onChange={() => setAnswers((a) => ({ ...a, [it.id]: { ...(a[it.id] ?? {}), [q.id]: o.id } }))}
                          />
                          <span className="text-almi-text">{o.text}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ))
              ) : (
                <ProductiveTask it={it} text={texts[it.id] ?? ""} disabled={phase !== "running"} onText={(t) => setTexts((x) => ({ ...x, [it.id]: t }))} />
              )}
            </div>
          </div>
        ))}
      </div>
      {error && <p className="mt-5 rounded-xl bg-almi-coral/10 px-4 py-3 text-sm text-almi-coral-deep">{error}</p>}
      <button
        onClick={endSection}
        disabled={phase !== "running"}
        className="mt-6 rounded-full bg-almi-coral px-7 py-3 font-semibold text-almi-ink hover:bg-almi-coral-deep disabled:opacity-40"
      >
        {phase === "marking" ? "Marking…" : last ? "Finish & see my results" : `End this part · next: ${sections[idx + 1].labelNl}`}
      </button>
    </div>
  );
}

function countOf(list: MockClientItem[]): string {
  const q = list.reduce((n, i) => n + (i.objective ? (i.questions?.length ?? 0) : 0), 0);
  const t = list.filter((i) => !i.objective).length;
  return q ? `${q} questions` : `${t} tasks`;
}

function ProductiveTask({ it, text, disabled, onText }: { it: MockClientItem; text: string; disabled: boolean; onText: (t: string) => void }) {
  const speaking = it.skill === "SPEAKING";
  const [phase, setPhase] = useState<"idle" | "prep" | "speak" | "over">("idle");
  const [left, setLeft] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);
  function run(next: "prep" | "speak", secs: number): void {
    if (timer.current) clearInterval(timer.current);
    if (secs <= 0) {
      if (next === "prep") run("speak", it.speakSeconds ?? 0);
      else setPhase("over");
      return;
    }
    setPhase(next);
    const until = Date.now() + secs * 1000;
    setLeft(secs);
    timer.current = setInterval(() => {
      const s = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) {
        if (timer.current) clearInterval(timer.current);
        if (next === "prep") run("speak", it.speakSeconds ?? 0);
        else setPhase("over");
      }
    }, 250);
  }
  const n = words(text);
  return (
    <div className="space-y-2">
      <p className="whitespace-pre-line text-sm text-almi-ink">{it.task}</p>
      {speaking ? (
        <div className="flex flex-wrap items-center gap-3 text-xs text-almi-text-muted">
          <span>Guide: {it.prepSeconds ? `${it.prepSeconds} s to prepare, then ` : ""}{it.speakSeconds} s to speak.</span>
          {phase === "idle" ? (
            <button type="button" onClick={() => run("prep", it.prepSeconds ?? 0)} disabled={disabled} className="rounded-full border border-almi-coral px-3 py-1 font-semibold text-almi-ink">
              Start the guide clock
            </button>
          ) : (
            <span className="font-mono text-almi-ink">{phase === "prep" ? `Prepare: ${left} s` : phase === "speak" ? `Speak: ${left} s` : "Time is up"}</span>
          )}
        </div>
      ) : null}
      <textarea
        value={text}
        disabled={disabled}
        onChange={(e) => onText(e.target.value)}
        rows={speaking || it.kind === "zin" ? 3 : 7}
        placeholder={speaking ? "Type what you would say" : "Type your answer"}
        className="w-full rounded-lg border border-almi-bg-peach bg-almi-paper p-3 text-sm text-almi-ink"
      />
      <p className="text-xs text-almi-text-muted">
        {n} words{it.wordRange ? ` · aim for ${it.wordRange[0]}–${it.wordRange[1]}` : ""}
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
}: {
  form: MockFormMeta;
  items: MockClientItem[];
  marks: MockMark[];
  reveal: Map<string, MockReveal>;
  ai: Record<string, AiResult>;
  answers: Record<string, Record<string, string>>;
  texts: Record<string, string>;
}) {
  const markOf = (itemId: string, q: string) => marks.find((m) => m.itemId === itemId && m.questionId === q);
  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-6">
        <p className="font-semibold text-almi-ink">{form.name} · {form.kind} · your raw results</p>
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
            {r?.audioScript ? (
              <details className="my-2">
                <summary className="cursor-pointer text-almi-text-muted">Transcript</summary>
                <p className="mt-2 whitespace-pre-wrap text-almi-text">{r.audioScript}</p>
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
                    </div>
                  );
                })
              : (
                <div className="mt-2 space-y-2">
                  <p className="whitespace-pre-line text-almi-ink">{it.task}</p>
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
