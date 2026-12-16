// Bundled item loader for AlmiDutch practice.
//
// Items are authored as JSON bundles under src/data/items/*.json (one per
// surface). The content pipeline may still be generating them, so the loader is
// defensive: any missing, empty, or malformed file falls back to [] rather than
// throwing. Files are read from disk at module load (Node runtime) so we don't
// need every bundle to exist at build/tsc time.

import fs from "fs";
import path from "path";
import { hashSeed, stableItemId } from "./item-id";
import { MOCK_SEEDS } from "./mock-a";
import type {
  DutchTrack,
  DutchExam,
  DutchSkill,
  DutchTaskType,
  DutchDifficulty,
  CefrLevel,
  ObjectiveAnswer,
} from "./types";

/** A single authored item, matching the DutchItem content fields (no DB id). */
export interface DutchItemSeed {
  track: DutchTrack;
  exam: DutchExam;
  skill: DutchSkill;
  taskType: DutchTaskType;
  difficulty: DutchDifficulty;
  /** The CEFR level this task is pitched at (optional). Feeds the goal-readiness band
   *  and the level-aware AI grader. Absent = UNDECLARED (never counted as at-goal). */
  cefr?: CefrLevel;
  title: string;
  prompt: string;
  payload: unknown;
  answer: ObjectiveAnswer | null;
  maxPoints: number;
}

const BUNDLE_FILES = [
  "nt2-reading.json",
  "nt2-listening.json",
  "nt2-productive.json",
  "inburgering-reading.json",
  "inburgering-listening.json",
  "inburgering-productive.json",
  "inburgering-speaking-2.json",
  "inburgering-writing-2.json",
  "inburgering-reading-2.json",
  "inburgering-listening-2.json",
  "inburgering-knm-2.json",
  "inburgering-ona-2.json",
  "nt2-i-reading-2.json",
  "nt2-i-listening-2.json",
  "nt2-i-productive-2.json",
  "nt2-ii-reading-2.json",
  "nt2-ii-listening-2.json",
  "nt2-ii-productive-2.json",
  "inburgering-knm.json",
  "inburgering-ona.json",
];

const ITEMS_DIR = path.join(process.cwd(), "src", "data", "items");

function loadBundle(file: string): DutchItemSeed[] {
  try {
    const full = path.join(ITEMS_DIR, file);
    if (!fs.existsSync(full)) return [];
    const raw = fs.readFileSync(full, "utf8").trim();
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as DutchItemSeed[];
  } catch {
    // Malformed / partially-written bundle — tolerate and skip.
    return [];
  }
}

let cache: DutchItemSeed[] | null = null;

function allItems(): DutchItemSeed[] {
  if (cache) return cache;
  cache = BUNDLE_FILES.flatMap(loadBundle);
  return cache;
}

/** Filtered item lookup by any combination of track / exam / skill. */
export function getItems(filter: {
  track?: DutchTrack;
  exam?: DutchExam;
  skill?: DutchSkill;
} = {}): DutchItemSeed[] {
  return allItems().filter(
    (it) =>
      (filter.track === undefined || it.track === filter.track) &&
      (filter.exam === undefined || it.exam === filter.exam) &&
      (filter.skill === undefined || it.skill === filter.skill),
  );
}

// ── SERVER-SIDE ITEM IDENTITY ───────────────────────────────────────────────
// Items are bundle-served with NO database id. That absence was not a cosmetic gap: it
// was the ROOT of this product's grading P0. With nothing to re-load by, /api/nl/submit
// had no way to find an item server-side, so it graded whatever answer key the browser
// posted — `gradeObjective(body.answer, body.response)` — and /api/nl/grade took the
// CEFR level, title, prompt and criteria off the request too. Both were forgeable, and
// the productive one failed silently: a B1 task tagged `cefr:"A1"` came back with
// fluent, confident, specific feedback against the easier standard.
//
// An id has to exist before grading can be server-authoritative. It is the first fix,
// not a later hardening step.
//
// The id hashes the FULL identifying tuple — track|exam|skill|title — because titles are
// only unique within a surface. assertNoIdCollisions() proves that tuple is unique at
// build time; a collision would make getItemById() return the WRONG item and grade a
// learner against a different task's key, silently.

/** Stable, content-derived id for a bundle item — the handle the client posts back. */
// RR-442: the function now lives in ./item-id (unchanged), so mock-a.ts can use it without a circular import.
export { stableItemId };

/** Re-load the full item, INCLUDING its answer key, by its stable id — server-side only.
 *  This is the function that makes grading authoritative: the route calls it instead of
 *  believing the request. */
export function getItemById(id: string): DutchItemSeed | undefined {
  // RR-442: the Mock A items are found here too, so the existing AI grader (/api/nl/grade) can mark a mock
  // writing/speaking answer by id. The practice pages never list them: pickPractice() reads the bundles only.
  return allItems().find((it) => stableItemId(it) === id) ?? MOCK_SEEDS.find((it) => stableItemId(it) === id);
}

/**
 * Build-time guard: no two items may share a stable id. A collision would make
 * getItemById() return the wrong item, so the submit route would grade a learner's
 * answer against a DIFFERENT item's key — with no error and a plausible score.
 *
 * SEEN RED: duplicate a (track,exam,skill,title) tuple in any bundle and this throws.
 */
export function assertNoIdCollisions(): void {
  const seen = new Map<string, string>();
  for (const it of [...allItems(), ...MOCK_SEEDS]) {
    const id = stableItemId(it);
    const key = `${it.track}|${it.exam}|${it.skill}|${it.title}`;
    const prior = seen.get(id);
    if (prior) {
      throw new Error(
        `stableItemId collision: "${key}" and "${prior}" both hash to ${id} — grading would key against the wrong item`,
      );
    }
    seen.set(id, key);
  }
}

// hashSeed (the deterministic string hash behind both the id and the practice shuffle) is imported from ./item-id.

/** Deterministic PRNG (mulberry32) for a stable shuffle from a numeric seed. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function stableShuffle<T>(arr: T[], seed: number): T[] {
  const out = arr.slice();
  const rng = mulberry32(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Deterministically pick up to n practice items for an exam + skill. With no
 * seed the natural (authored) order is preserved; a numeric seed produces a
 * stable reshuffle for variety. Never uses Math.random.
 */
export function pickPractice(
  exam: DutchExam,
  skill: DutchSkill,
  n: number,
  seed?: number,
): DutchItemSeed[] {
  const pool = getItems({ exam, skill });
  const ordered =
    seed === undefined
      ? pool
      : stableShuffle(pool, seed ^ hashSeed(`${exam}:${skill}`));
  return ordered.slice(0, Math.max(0, n));
}

/**
 * RR-442 (owner, 17 Dec) · the practice set a LEARNER sees. The pages used to call pickPractice() with no seed, so
 * everyone always got the same first 8 (or 4) items of each 15-item pool: 120 of the 300 items could never appear.
 *
 * Now each learner has their own order of the pool (seeded by their id), and the set is a window that moves along it:
 * round r shows positions r·n … r·n+n−1 (wrapping). The pages pass round = the day number + the learner's "Next set"
 * count, so the set changes every day and on request, and EVERY item of the pool appears within ⌈pool ÷ n⌉ rounds.
 * Deterministic (no Math.random), so a reload shows the same set and the server can re-load any item by id.
 */
export function pickPracticeFor(
  exam: DutchExam,
  skill: DutchSkill,
  n: number,
  learnerId: string,
  round: number,
): DutchItemSeed[] {
  const pool = stableShuffle(getItems({ exam, skill }), hashSeed(`${learnerId}|${exam}:${skill}`));
  const size = Math.min(Math.max(0, n), pool.length);
  if (!size) return [];
  const r = Math.max(0, Math.floor(round));
  const start = ((r % pool.length) * size) % pool.length;
  return Array.from({ length: size }, (_, i) => pool[(start + i) % pool.length]);
}

/** The day number used as the base practice round: it changes once a day (UTC). */
export const practiceDay = (now: Date = new Date()) => Math.floor(now.getTime() / 86_400_000);
