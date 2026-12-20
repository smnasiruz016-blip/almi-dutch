"use client";

// RR-484 · the word trainer: one theme at a time, a word in its own sentence, four meanings to choose from. A word you miss
// comes back until you know it. Free, no AI, nothing is stored on the server; the themes you finished are kept in the browser.
import { useEffect, useMemo, useState } from "react";

export interface Word { id: string; theme: string; word: string; meaning: string; before: string; shown: string; after: string }
const KEY = "alminl-words";

/** A fixed order per word, so the same word always shows the same four meanings (no Math.random, no hydration mismatch). */
const rank = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

export function WordTrainer({ words }: { words: Word[] }) {
  const themes = useMemo(() => [...new Set(words.map((w) => w.theme))], [words]);
  const [theme, setTheme] = useState<string | null>(null);
  const [queue, setQueue] = useState<Word[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [missed, setMissed] = useState<Set<string>>(new Set());
  const [done, setDone] = useState<string[]>([]);

  useEffect(() => {
    const t = setTimeout(() => {
      try { const v = JSON.parse(localStorage.getItem(KEY) ?? "[]"); if (Array.isArray(v)) setDone(v.filter((x) => typeof x === "string")); } catch { /* nothing stored */ }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  function open(t: string) {
    setTheme(t);
    setQueue(words.filter((w) => w.theme === t));
    setMissed(new Set());
    setChosen(null);
  }
  function next() {
    const [w, ...rest] = queue;
    const q = chosen === w.meaning ? rest : [...rest, w];
    setQueue(q);
    setChosen(null);
    if (!q.length && theme) {
      const d = [...new Set([...done, theme])];
      setDone(d);
      try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* not kept */ }
    }
  }

  if (!theme)
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        {themes.map((t) => (
          <button key={t} onClick={() => open(t)} className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-5 text-left shadow-sm hover:border-almi-coral">
            <span className="block font-semibold text-almi-ink">{t}</span>
            <span className="mt-1 block text-sm text-almi-text-muted">
              {words.filter((w) => w.theme === t).length} words{done.includes(t) ? " · done" : ""}
            </span>
          </button>
        ))}
      </div>
    );

  const all = words.filter((w) => w.theme === theme);
  const w = queue[0];
  if (!w)
    return (
      <div className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-6">
        <p className="font-semibold text-almi-ink">{theme}: all {all.length} words done</p>
        <p className="mt-1 text-sm text-almi-text">{all.length - missed.size} right at the first try.</p>
        {missed.size ? (
          <ul className="mt-3 list-disc pl-5 text-sm text-almi-text">
            {all.filter((x) => missed.has(x.id)).map((x) => <li key={x.id}><strong>{x.word}</strong>: {x.meaning}</li>)}
          </ul>
        ) : null}
        <button onClick={() => setTheme(null)} className="mt-5 min-h-[44px] rounded-full bg-almi-coral px-6 font-semibold text-almi-ink hover:bg-almi-coral-deep">Choose another theme</button>
      </div>
    );

  const options = [w, ...all.filter((x) => x.id !== w.id).sort((a, b) => rank(w.id + a.id) - rank(w.id + b.id)).slice(0, 3)].sort((a, b) => rank(a.id + w.word) - rank(b.id + w.word));
  return (
    <div className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-6">
      <div className="flex justify-between gap-3 text-xs text-almi-text-muted">
        <span>{theme}</span>
        <span>{queue.length} to go</span>
      </div>
      <p className="mt-3 text-2xl font-semibold text-almi-ink" lang="nl">{w.word}</p>
      <p className="mt-1 text-sm text-almi-text" lang="nl">{w.before}<strong>{w.shown}</strong>{w.after}</p>
      <div className="mt-4 grid gap-2">
        {options.map((o) => {
          const right = chosen !== null && o.id === w.id;
          const wrong = chosen === o.meaning && o.id !== w.id;
          return (
            <button
              key={o.id}
              disabled={chosen !== null}
              onClick={() => { setChosen(o.meaning); if (o.id !== w.id) setMissed((m) => new Set(m).add(w.id)); }}
              className={`min-h-[44px] rounded-lg border px-4 text-left text-sm ${right ? "border-almi-teal font-semibold text-almi-teal" : wrong ? "border-almi-coral text-almi-coral-deep line-through" : "border-almi-bg-peach text-almi-text hover:border-almi-coral"}`}
            >
              {o.meaning}{right ? " ✓" : ""}
            </button>
          );
        })}
      </div>
      {chosen !== null ? (
        <button onClick={next} className="mt-5 min-h-[44px] rounded-full bg-almi-coral px-6 font-semibold text-almi-ink hover:bg-almi-coral-deep">
          {chosen === w.meaning ? "Next word" : "Next word (this one comes back)"}
        </button>
      ) : null}
      <button onClick={() => setTheme(null)} className="ml-3 mt-5 min-h-[44px] text-sm text-almi-text-muted underline">All themes</button>
    </div>
  );
}
