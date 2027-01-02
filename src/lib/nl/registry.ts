// AlmiDutch — the "Choose a Test" tree + exam metadata.
// Two tracks → exams → skills. Drives navigation, content filtering, and the
// honest readiness thresholds used by the scoring engine. All "pass" figures are
// framed as READINESS estimates, never the official CvTE / DUO result.

import type {
  DutchTrack,
  DutchExam,
  Nt2Exam,
  InburgeringExam,
  DutchSkill,
  LanguageSkill,
  CefrLevel,
} from "./types";

export interface ExamMeta {
  exam: DutchExam;
  track: DutchTrack;
  slug: string; // URL slug
  name: string; // display name
  cefr: string; // CEFR level label
  // The single CEFR level a learner's readiness for THIS exam is banded against —
  // its verified goal. All four Dutch exams are single-level, so this equals `cefr`
  // as a real level. Feeds almi-data's splitByLevel: only at-goal tasks count toward
  // the band. (KNM/ONA are knowledge/orientation, carry no CEFR and no goalCefr.)
  goalCefr?: CefrLevel;
  blurb: string; // one-line description
  skills: DutchSkill[];
  lead?: boolean; // citizenship/naturalisatie-relevant (Inburgering)
  mockMinutes: number; // full timed mock duration guidance
}

// Per-skill readiness thresholds (honest). NT2 parts and the Inburgering exams
// are pass/fail against official criteria; we show a per-skill readiness band as
// an estimate, clearly labelled — never an official CvTE/DUO result.
export const READY_PCT = 70; // CLEAR — comfortably meeting the level's demands
export const BORDERLINE_PCT = 55; // BORDERLINE — close, needs consolidation

export const LANGUAGE_SKILLS: LanguageSkill[] = ["READING", "LISTENING", "WRITING", "SPEAKING"];

export const SKILL_LABELS: Record<DutchSkill, { nl: string; en: string }> = {
  READING: { nl: "Lezen", en: "Reading" },
  LISTENING: { nl: "Luisteren", en: "Listening" },
  WRITING: { nl: "Schrijven", en: "Writing" },
  SPEAKING: { nl: "Spreken", en: "Speaking" },
  KNM: { nl: "Kennis van de Nederlandse Maatschappij", en: "Knowledge of Dutch Society (KNM)" },
  ONA: { nl: "Oriëntatie op de Nederlandse Arbeidsmarkt", en: "Labour-market orientation (ONA, 2013 law only)" },
};

// NT2 Staatsexamen — two programmes. Diploma NT2 requires passing all four parts.
export const NT2_EXAMS: ExamMeta[] = [
  {
    exam: "PROGRAMMA_I", track: "NT2", slug: "programma-i", name: "NT2 Programma I", cefr: "B1", goalCefr: "B1",
    blurb: "Dutch at B1 — for work or vocational training in a Dutch-speaking environment.",
    skills: ["READING", "LISTENING", "WRITING", "SPEAKING"], mockMinutes: 200,
  },
  {
    exam: "PROGRAMMA_II", track: "NT2", slug: "programma-ii", name: "NT2 Programma II", cefr: "B2", goalCefr: "B2",
    blurb: "Dutch at B2 — for higher education (college/university) or professional work.",
    skills: ["READING", "LISTENING", "WRITING", "SPEAKING"], mockMinutes: 230,
  },
];

// Inburgering. Which parts apply depends on the law (lib/nl/law.ts holds the checked sentences, RR-484): the 2013 law =
// A2 + KNM + ONA; the 2021 law = a personal route, with the Staatsexamen NT2 as the B1/B2 language exam, KNM and the MAP
// (a free module, no exam). ONA practice stays reachable on both pages and says it is for the 2013 law only.
export const INBURGERING_EXAMS: ExamMeta[] = [
  {
    exam: "INBURGERING_A2", track: "INBURGERING", slug: "inburgering-a2", name: "Inburgering (A2)", cefr: "A2", goalCefr: "A2",
    blurb: "Civic integration at A2 — if your duty to integrate began before 1 January 2022, or if you may switch from B1 to A2.",
    skills: ["READING", "LISTENING", "WRITING", "SPEAKING", "KNM", "ONA"], lead: true, mockMinutes: 210,
  },
  {
    exam: "INBURGERING_B1", track: "INBURGERING", slug: "inburgering-b1", name: "Inburgering (B1)", cefr: "B1", goalCefr: "B1",
    blurb: "Practice at B1 for the 2021 law. The B1 language exam itself is the Staatsexamen NT2, Programma I.",
    skills: ["READING", "LISTENING", "WRITING", "SPEAKING", "KNM", "ONA"], lead: true, mockMinutes: 220,
  },
];

export const ALL_EXAMS: ExamMeta[] = [...NT2_EXAMS, ...INBURGERING_EXAMS];

export function examBySlug(slug: string): ExamMeta | undefined {
  return ALL_EXAMS.find((e) => e.slug === slug);
}

export function examsByTrack(track: DutchTrack): ExamMeta[] {
  return ALL_EXAMS.filter((e) => e.track === track);
}

export function isNt2Exam(exam: DutchExam): exam is Nt2Exam {
  return exam === "PROGRAMMA_I" || exam === "PROGRAMMA_II";
}

export function isInburgeringExam(exam: DutchExam): exam is InburgeringExam {
  return exam === "INBURGERING_A2" || exam === "INBURGERING_B1";
}
