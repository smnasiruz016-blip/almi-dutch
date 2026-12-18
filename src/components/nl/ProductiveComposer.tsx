"use client";

// Productive composer for the gated skills (Writing / Speaking) and the
// Inburgering ONA reflection. Shows the stimulus + criteria, a writing textarea
// with a live length counter (or a speaking notes area with timing guidance).
// Writing / Speaking answers get an honest AI readiness estimate (CLEAR/
// BORDERLINE/BELOW) with feedback against the exam's own criteria — NEVER an
// official CvTE/DUO score. When AI grading isn't available (key not provisioned
// yet, or a transient hiccup) it falls back to a clearly-labelled self-rating.

import { useMemo, useState } from "react";
import type {
  DutchSkill,
  ProductivePayload,
  OnaTaskPayload,
} from "@/lib/nl/types";
import { SKILL_LABELS } from "@/lib/nl/registry";
import {
  submitAttempt,
  gradeProductive,
  type ProductiveItem,
  type AiFeedback,
} from "./shared";
import { BAND_UNIT, MIN_GRADE_CHARS, countWords, gradableLength } from "@/lib/nl/word-count";
import { A2_SOURCE, a2SentenceGuide } from "@/lib/nl/a2-sentences";

const RATINGS = ["CLEAR", "BORDERLINE", "BELOW"] as const;
const RATING_LABEL: Record<string, string> = {
  CLEAR: "I met all the criteria",
  BORDERLINE: "I met some criteria",
  BELOW: "I struggled with this",
};

function isWritingType(t: string): boolean {
  return t === "WRITING_PROMPT" || t === "ONA_TASK";
}

function readDisplay(item: ProductiveItem): {
  stimulus: string | null;
  criteria: string[];
  wordBand: { min: number; max: number } | null;
  sentenceGuide: string | null;
  minSeconds: number | null;
  prompts: string[];
} {
  const base = {
    stimulus: null as string | null,
    criteria: [] as string[],
    wordBand: null as { min: number; max: number } | null,
    sentenceGuide: null as string | null,
    minSeconds: null as number | null,
    prompts: [] as string[],
  };
  switch (item.taskType) {
    case "WRITING_PROMPT":
    case "SPEAKING_PROMPT": {
      const p = item.payload as ProductivePayload;
      return { ...base, stimulus: p.stimulus ?? null, criteria: p.criteria ?? [], wordBand: p.wordBand ?? null, sentenceGuide: a2SentenceGuide(p.a2Task), minSeconds: p.minSeconds ?? null };
    }
    case "ONA_TASK": {
      const p = item.payload as OnaTaskPayload;
      return { ...base, stimulus: p.scenario ?? null, criteria: p.criteria ?? [], prompts: p.prompts ?? [] };
    }
    default:
      return base;
  }
}

export function ProductiveComposer({
  examName,
  skill,
  items,
}: {
  examName: string;
  skill: DutchSkill;
  items: ProductiveItem[];
}) {
  const [step, setStep] = useState(0);
  const [text, setText] = useState("");
  const [rating, setRating] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ratings, setRatings] = useState<string[]>([]);
  const [done, setDone] = useState(false);
  // AI feedback state.
  const [ai, setAi] = useState<AiFeedback | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [selfRate, setSelfRate] = useState(false); // revealed when AI is unavailable

  const item = items[step];
  const d = useMemo(() => readDisplay(item), [item]);
  const writing = isWritingType(item.taskType);
  const isLast = step === items.length - 1;
  // RR-458b D2: the AI floor counts real words only, the same check as the server route
  const canGrade = gradableLength(text) >= MIN_GRADE_CHARS;

  async function getFeedback() {
    if (aiBusy || saved || !canGrade) return;
    setAiBusy(true);
    setAiError(null);
    // Which task, and what the learner wrote. `d.criteria` is still read here — but
    // only to DISPLAY the criteria to the learner. It is no longer sent: the grader
    // reads them off the authored item, so what is shown and what is marked cannot
    // drift apart, and neither can be edited by the browser.
    const outcome = await gradeProductive({ itemId: item.id, response: text });
    setAiBusy(false);
    if (outcome.status === "graded") {
      setAi(outcome.feedback);
      setSaved(true);
      setRatings((prev) => [...prev, outcome.feedback.band]);
    } else if (outcome.status === "unavailable") {
      setSelfRate(true); // fall back to the honest self-rating flow
    } else {
      setAiError(outcome.message);
    }
  }

  async function save() {
    if (saved || busy || rating === null) return;
    setBusy(true);
    await submitAttempt({
      itemId: item.id,
      response: { text },
      selfScore: rating,
    });
    setBusy(false);
    setSaved(true);
    setRatings((prev) => [...prev, rating]);
  }

  function next() {
    if (isLast) {
      setDone(true);
      return;
    }
    setStep((s) => s + 1);
    setText("");
    setRating(null);
    setSaved(false);
    setAi(null);
    setAiError(null);
    setSelfRate(false);
  }

  if (done) {
    return (
      <Summary
        examName={examName}
        skill={skill}
        ratings={ratings}
        onReset={() => { setStep(0); setText(""); setRating(null); setSaved(false); setRatings([]); setDone(false); }}
      />
    );
  }

  // RR-458b D1: the band is a WORD target (the Staatsexamen NT2 counts words), so the counter counts words
  const wordCount = countWords(text);
  const inBand = d.wordBand ? wordCount >= d.wordBand.min && wordCount <= d.wordBand.max : true;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between text-sm text-almi-text-muted">
        <span>Task {step + 1} of {items.length}</span>
        <span>{SKILL_LABELS[skill].en}</span>
      </div>

      <div className="space-y-4 rounded-2xl border border-almi-bg-peach bg-almi-bg-peach/30 p-5">
        <h3 className="text-base font-semibold text-almi-ink">{item.title}</h3>
        <p className="text-sm text-almi-text">{item.prompt}</p>

        {d.stimulus && (
          <p className="whitespace-pre-wrap rounded-xl border border-almi-bg-peach bg-almi-paper p-4 text-sm text-almi-text">
            {d.stimulus}
          </p>
        )}

        {d.prompts.length > 0 && (
          <div className="rounded-xl border border-almi-bg-peach bg-almi-paper p-4 text-sm text-almi-text">
            <p className="font-semibold text-almi-ink">Reflect on</p>
            <ul className="mt-1 list-disc pl-5">
              {d.prompts.map((q, i) => <li key={i}>{q}</li>)}
            </ul>
          </div>
        )}

        {d.criteria.length > 0 && (
          <div className="rounded-xl border border-almi-bg-peach bg-almi-paper p-4 text-sm">
            <p className="font-semibold text-almi-ink">What your answer should show</p>
            <ul className="mt-1 list-disc pl-5 text-almi-text">
              {d.criteria.map((c, i) => <li key={i}>{c}</li>)}
            </ul>
          </div>
        )}

        {writing && d.sentenceGuide && (
          // RR-463: the official A2 Schrijven guidance is in sentences, not words
          <div data-testid="a2-sentence-guide" className="rounded-xl border border-almi-bg-peach bg-almi-paper p-4 text-sm">
            <p className="font-semibold text-almi-ink">How much to write (official A2 guidance)</p>
            <p className="mt-1 text-almi-text">{d.sentenceGuide}</p>
            <p className="mt-1 text-xs text-almi-text-muted">
              From DUO&apos;s official A2 Writing practice exams,{" "}
              <a href={A2_SOURCE.url} target="_blank" rel="noopener noreferrer" className="underline">inburgeren.nl</a>.
            </p>
          </div>
        )}

        <div>
          <label className="text-sm font-semibold text-almi-ink">
            {writing ? "Your written answer" : "Your speaking notes"}
          </label>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={writing ? 8 : 5}
            disabled={saved}
            placeholder={writing ? "Schrijf hier je antwoord…" : "Jot down what you would say…"}
            className="mt-2 w-full rounded-xl border border-almi-bg-peach bg-almi-paper p-3 text-sm text-almi-text"
          />
          <div className="mt-1 flex flex-wrap justify-between gap-2 text-xs">
            {/* RR-463: A2 counts sentences, so an A2 task has no word target; the counter is a plain count */}
            {writing && d.wordBand ? (
              <span className={inBand ? "text-almi-teal" : "text-almi-text-muted"}>
                {wordCount} {BAND_UNIT} · target {d.wordBand.min}–{d.wordBand.max} {BAND_UNIT}
              </span>
            ) : writing ? (
              <span className="text-almi-text-muted">{wordCount} {BAND_UNIT}</span>
            ) : (
              <span className="text-almi-text-muted">
                {d.minSeconds ? `Aim to speak for at least ${d.minSeconds} seconds.` : "Practise aloud from your notes."}
              </span>
            )}
          </div>
        </div>

        {selfRate && !saved && (
          <fieldset>
            <legend className="text-sm font-semibold text-almi-ink">
              Practice estimate — your own self-rating (not an official score)
            </legend>
            <p className="mt-1 text-xs text-almi-text-muted">
              AI feedback isn&apos;t available right now — rate your own answer honestly instead.
            </p>
            <div className="mt-2 space-y-2">
              {RATINGS.map((r) => (
                <label key={r} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-2 text-sm ${rating === r ? "border-almi-coral bg-almi-coral/5" : "border-almi-bg-peach bg-almi-paper"}`}>
                  <input type="radio" name="self-rate" disabled={saved} checked={rating === r} onChange={() => setRating(r)} />
                  <span className="text-almi-text">{RATING_LABEL[r]}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
      </div>

      {/* AI feedback result */}
      {ai && <AiFeedbackCard feedback={ai} />}

      {aiError && (
        <div className="rounded-xl bg-almi-accent/15 px-4 py-3 text-sm text-almi-ink">{aiError}</div>
      )}

      {saved && selfRate && (
        <div className="rounded-xl bg-almi-teal/15 px-4 py-3 text-sm font-semibold text-almi-teal">
          Saved. This is your own practice estimate — an honest self-rating, not an official result.
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        {!saved && !selfRate && (
          <button type="button" onClick={getFeedback} disabled={aiBusy || !canGrade} className="inline-flex min-h-[44px] items-center rounded-full bg-almi-coral px-6 py-2 text-sm font-semibold text-almi-ink hover:bg-almi-coral-deep disabled:opacity-40">
            {aiBusy ? "Getting feedback…" : "Get AI feedback"}
          </button>
        )}
        {!saved && selfRate && (
          <button type="button" onClick={save} disabled={busy || rating === null} className="inline-flex min-h-[44px] items-center rounded-full bg-almi-coral px-6 py-2 text-sm font-semibold text-almi-ink hover:bg-almi-coral-deep disabled:opacity-40">
            {busy ? "Saving…" : "Save & self-rate"}
          </button>
        )}
        {saved && (
          <button type="button" onClick={next} className="inline-flex min-h-[44px] items-center rounded-full bg-almi-ink px-6 py-2 text-sm font-semibold text-almi-paper hover:opacity-90">
            {isLast ? "See estimate →" : "Next task →"}
          </button>
        )}
      </div>
    </div>
  );
}

function AiFeedbackCard({ feedback }: { feedback: AiFeedback }) {
  const label =
    feedback.band === "CLEAR" ? "On track" : feedback.band === "BORDERLINE" ? "Borderline" : "Below target";
  return (
    <div className="space-y-3 rounded-2xl border border-almi-bg-peach bg-almi-paper p-5">
      <div className="flex items-center gap-2">
        <span className="rounded-full bg-almi-coral/15 px-3 py-0.5 text-xs font-bold uppercase tracking-wide text-almi-coral-deep">
          AI estimate · {label}
        </span>
      </div>
      <p className="text-sm text-almi-text">{feedback.summary}</p>
      {feedback.strengths.length > 0 && (
        <div className="text-sm">
          <p className="font-semibold text-almi-ink">Strengths</p>
          <ul className="mt-1 list-disc pl-5 text-almi-text">
            {feedback.strengths.map((s, i) => <li key={i}>{s}</li>)}
          </ul>
        </div>
      )}
      {feedback.improvements.length > 0 && (
        <div className="text-sm">
          <p className="font-semibold text-almi-ink">To improve</p>
          <ul className="mt-1 list-disc pl-5 text-almi-text">
            {feedback.improvements.map((s, i) => <li key={i}>{s}</li>)}
          </ul>
        </div>
      )}
      <p className="text-xs text-almi-text-muted">
        An honest practice estimate against the exam&apos;s criteria — not the official CvTE/DUO result.
      </p>
    </div>
  );
}

function Summary({
  examName,
  skill,
  ratings,
  onReset,
}: {
  examName: string;
  skill: DutchSkill;
  ratings: string[];
  onReset: () => void;
}) {
  // Conservative overall = weakest self-rating.
  const order = ["CLEAR", "BORDERLINE", "BELOW"];
  const worst = ratings.reduce((w, r) => (order.indexOf(r) > order.indexOf(w) ? r : w), "CLEAR");
  const label = worst === "CLEAR" ? "On track" : worst === "BORDERLINE" ? "Borderline" : "Below target";

  return (
    <div className="space-y-5 rounded-2xl border border-almi-bg-peach bg-almi-paper p-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep">
          {examName} · {SKILL_LABELS[skill].en} · practice estimate
        </p>
        <h2 className="mt-1 text-2xl font-semibold text-almi-ink">{label}</h2>
        <p className="text-sm text-almi-text-muted">Your own self-rating across {ratings.length || "the"} task(s)</p>
      </div>
      <p className="text-xs text-almi-text-muted">
        This is a self-assessment for practice only — an estimate, not the official CvTE/DUO result.
      </p>
      <button type="button" onClick={onReset} className="inline-flex min-h-[44px] items-center rounded-full bg-almi-coral px-6 py-2 text-sm font-semibold text-almi-ink hover:bg-almi-coral-deep">
        Practise again
      </button>
    </div>
  );
}
