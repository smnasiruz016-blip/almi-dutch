// RR-442 · AlmiDutch Mock A: Staatsexamen NT2 Programma I, Programma II and KNM.
//
// The items come VERBATIM from src/data/mock-a.json (built from the owner's pack by scripts/seed/build-mock-a.mjs).
// Their shape differs from the practice bank (several questions per item, options {id, text}, the key inside the
// payload, model answers), so this module ADAPTS to them instead of changing them:
//   - toSeed(): the DutchItemSeed view the existing AI grader (/api/nl/grade) needs for a writing/speaking task. The
//     task text becomes `prompt`, the stored marking points become `criteria`. The model answer is never sent.
//   - toClientItem(): what a mock page may send to the browser. No answer, explanation, transcript or model answer.
//   - gradeMockObjective(): marks the objective questions of one form against the server-held keys, and returns the
//     review material (answers, explanations, transcripts, model answers) only after the mock is finished.
// RR-484 adds eight forms from the 2026 pack (src/data/mocks-2026.json, built by scripts/seed/build-mocks-2026.mjs):
// NT2 I and II forms B and C, Inburgering A2 forms A and B, KNM forms B and C. A form is now exam + form letter, so one
// exam can have several mocks; every function below works per FORM. Mock A keeps its slugs (programma-i, …) and its items.
// The KNM pack uses exam "KNM", which is not a DutchExam. The KNM test is one test for both Inburgering routes, so its
// items sit under track INBURGERING, exam INBURGERING_B1 (the current route). The RR-442 report flags this mapping.
import mockAJson from "@/data/mock-a.json";
import mocks2026Json from "@/data/mocks-2026.json";
import { stableItemId } from "./item-id";
import type { DutchItemSeed } from "./items";
import type { DutchExam, DutchSkill, DutchTrack } from "./types";

export type MockExam = "PROGRAMMA_I" | "PROGRAMMA_II" | "INBURGERING_A2" | "KNM";
export type MockLetter = "A" | "B" | "C";
export interface MockOption { id: string; text: string }
export interface MockQuestion { id: string; stem: string; options: MockOption[]; answer: string; explanation: string; evidence?: string }
/** An illustrative answer. Never shown before the mock is marked, never called an official rating. */
export interface MockModel { level: "just_pass" | "strong"; text: string }
export interface MockAItem {
  title: string;
  exam: MockExam;
  skill: "READING" | "LISTENING" | "WRITING" | "SPEAKING" | "KNM";
  taskType: "MCQ_SINGLE" | "WRITING_PROMPT" | "SPEAKING_PROMPT";
  part: string;
  mockForm: MockLetter;
  payload: {
    questions?: MockQuestion[];
    passages?: { id: string; title?: string; body: string }[];
    audioScript?: string;
    speakers?: { role: string; voice: string }[];
    playCount?: number;
    task?: string;
    kind?: string;
    wordRange?: [number, number];
    prepSeconds?: number;
    speakSeconds?: number;
    modelAnswer?: { text: string; markingPoints: string[] };
    /** RR-484 · two model answers per writing/speaking task of the 2026 forms. */
    models?: MockModel[];
    /** Where a fragment plays ("Bij de balie van een tandartspraktijk"). Shown: it does not give an answer away. */
    setting?: string;
    /** What the drawing shows. Server only: for "describe the picture" it IS the answer. */
    picture?: string;
    /** The question a person in the exam's film asks (speaking). Server only during the mock: it is heard, not read. */
    heard?: string;
    /** The situation of a speaking task, in words. */
    situation?: string;
    /** KNM: the official page a fact was checked against, and whether it belongs to the 1 July 2025 end terms. */
    checkUrl?: string;
    since2025?: boolean;
  };
}

export const MOCK_A: MockAItem[] = mockAJson as MockAItem[];
export const MOCKS_2026: MockAItem[] = mocks2026Json as unknown as MockAItem[];
export const ALL_MOCK_ITEMS: MockAItem[] = [...MOCK_A, ...MOCKS_2026];

export interface MockSectionMeta { skill: MockAItem["skill"]; labelNl: string; label: string; minutes: number }
export interface MockFormMeta { slug: string; exam: MockExam; letter: MockLetter; name: string; kind: string; level: string | null; sections: MockSectionMeta[] }

// Section times. Sources (read 18 Dec 2026): staatsexamensnt2.nl/voorbereiden/hoe-ziet-het-examen-eruit (Lezen 110/100,
// Luisteren 90, Schrijven 100) and inburgeren.nl content-exams-a2-b1-b2 (Spreken "about 30"; staatsexamensnt2.nl says
// about 25), A2 65/45/40/35 and KNM 45.
const FORMS_A: MockFormMeta[] = [
  {
    slug: "programma-i", exam: "PROGRAMMA_I", letter: "A", name: "NT2 Programma I", kind: "Staatsexamen NT2-style mock", level: "B1",
    sections: [
      { skill: "READING", labelNl: "Lezen", label: "Reading", minutes: 110 },
      { skill: "LISTENING", labelNl: "Luisteren", label: "Listening", minutes: 90 },
      { skill: "WRITING", labelNl: "Schrijven", label: "Writing", minutes: 100 },
      { skill: "SPEAKING", labelNl: "Spreken", label: "Speaking", minutes: 30 },
    ],
  },
  {
    slug: "programma-ii", exam: "PROGRAMMA_II", letter: "A", name: "NT2 Programma II", kind: "Staatsexamen NT2-style mock", level: "B2",
    sections: [
      { skill: "READING", labelNl: "Lezen", label: "Reading", minutes: 100 },
      { skill: "LISTENING", labelNl: "Luisteren", label: "Listening", minutes: 90 },
      { skill: "WRITING", labelNl: "Schrijven", label: "Writing", minutes: 100 },
      { skill: "SPEAKING", labelNl: "Spreken", label: "Speaking", minutes: 30 },
    ],
  },
  {
    slug: "knm", exam: "KNM", letter: "A", name: "KNM", kind: "KNM-style mock", level: null,
    sections: [{ skill: "KNM", labelNl: "Kennis van de Nederlandse Maatschappij", label: "Knowledge of Dutch society", minutes: 45 }],
  },
];
const again = (slug: string, letter: MockLetter): MockFormMeta => {
  const f = FORMS_A.find((x) => x.slug === slug)!;
  return { ...f, slug: `${slug}-${letter.toLowerCase()}`, letter };
};
const A2_FORM = (letter: MockLetter): MockFormMeta => ({
  slug: `inburgering-a2-${letter.toLowerCase()}`, exam: "INBURGERING_A2", letter, name: "Inburgering A2", kind: "Inburgeringsexamen A2-style mock", level: "A2",
  sections: [
    { skill: "READING", labelNl: "Lezen", label: "Reading", minutes: 65 },
    { skill: "LISTENING", labelNl: "Luisteren", label: "Listening", minutes: 45 },
    { skill: "WRITING", labelNl: "Schrijven", label: "Writing", minutes: 40 },
    { skill: "SPEAKING", labelNl: "Spreken", label: "Speaking", minutes: 35 },
  ],
});
export const MOCK_FORMS: MockFormMeta[] = [
  FORMS_A[0], again("programma-i", "B"), again("programma-i", "C"),
  FORMS_A[1], again("programma-ii", "B"), again("programma-ii", "C"),
  A2_FORM("A"), A2_FORM("B"),
  FORMS_A[2], again("knm", "B"), again("knm", "C"),
];

/** Seconds of reading time before each listening fragment plays (RR-442: "about 25 seconds"). */
export const LISTEN_READ_SECONDS = 25;

export const mockFormBySlug = (slug: string) => MOCK_FORMS.find((f) => f.slug === slug);
export const mockItemsOf = (form: Pick<MockFormMeta, "exam" | "letter">) => ALL_MOCK_ITEMS.filter((i) => i.exam === form.exam && i.mockForm === form.letter);
export const mockFormsOfExam = (exam: MockExam) => MOCK_FORMS.filter((f) => f.exam === exam);
export const isObjectiveMock = (it: MockAItem) => it.taskType === "MCQ_SINGLE";

/** Where a Mock A item sits in the app's own enums (the KNM mapping is explained at the top). */
export function placement(it: Pick<MockAItem, "exam">): { track: DutchTrack; exam: DutchExam } {
  if (it.exam === "KNM") return { track: "INBURGERING", exam: "INBURGERING_B1" };
  return { track: it.exam === "INBURGERING_A2" ? "INBURGERING" : "NT2", exam: it.exam };
}

/** What the AI grader checks on a 2026-pack task, which has model answers but no stored marking points. Practice guidance
 *  written by AlmiDutch; the official assessment models are DUO's and CvTE's own and are not copied. */
export function criteriaFor(it: MockAItem): string[] {
  if (it.payload.modelAnswer) return it.payload.modelAnswer.markingPoints;
  const level = it.exam === "INBURGERING_A2" ? "A2" : it.exam === "PROGRAMMA_I" ? "B1" : "B2";
  if (it.skill === "SPEAKING")
    return [
      it.payload.heard ? `Answers the question that was asked: "${it.payload.heard}"` : "Does everything the task asks",
      it.payload.picture ? `Fits the picture, which shows: ${it.payload.picture}` : "Fits the situation and the person spoken to",
      `Easy to follow at ${level}: suitable words and sentence patterns`,
      `Can be said in about ${it.payload.speakSeconds ?? 30} seconds`,
    ];
  return [
    "Covers every point of the task",
    it.payload.kind === "zinstaak" ? "One complete sentence that fits the text around it" : "Clear to the reader, in a fitting tone, with a logical order",
    `Grammar, spelling and word choice good enough for ${level}`,
  ];
}

/** The DutchItemSeed view: the shape getItemById() and the existing AI grader read. */
export function toSeed(it: MockAItem): DutchItemSeed {
  const { track, exam } = placement(it);
  const objective = isObjectiveMock(it);
  return {
    track,
    exam,
    skill: it.skill as DutchSkill,
    taskType: it.taskType,
    difficulty: "CORE",
    cefr: it.exam === "PROGRAMMA_I" ? "B1" : it.exam === "PROGRAMMA_II" ? "B2" : it.exam === "INBURGERING_A2" ? "A2" : undefined,
    title: it.title,
    prompt: objective ? it.part : [it.payload.situation, it.payload.task ?? it.part].filter(Boolean).join("\n"),
    // productive: the grader reads payload.criteria, here the stored marking points. The model answer stays out of it.
    payload: objective
      ? it.payload
      : { stimulus: it.payload.task, criteria: criteriaFor(it), wordRange: it.payload.wordRange },
    answer: null,
    maxPoints: objective ? (it.payload.questions?.length ?? 0) : 0,
  };
}

export const MOCK_SEEDS: DutchItemSeed[] = ALL_MOCK_ITEMS.map(toSeed);
export const mockId = (it: MockAItem) => stableItemId(toSeed(it));
const MOCK_IDS = new Map(ALL_MOCK_ITEMS.map((it) => [mockId(it), it]));
export const mockItemById = (id: string) => MOCK_IDS.get(id);
export const isMockItemId = (id: string) => MOCK_IDS.has(id);

/** What a mock page may send to the browser: no key, explanation, transcript or model answer. */
export interface MockClientItem {
  id: string;
  title: string;
  skill: MockAItem["skill"];
  part: string;
  objective: boolean;
  passages?: { id: string; title?: string; body: string }[];
  questions?: { id: string; stem: string; options: MockOption[] }[];
  audioUrl?: string;
  task?: string;
  kind?: string;
  wordRange?: [number, number];
  prepSeconds?: number;
  speakSeconds?: number;
  setting?: string;
  situation?: string;
  pictureUrl?: string;
  /** true: A2 writing. The exam counts sentences, not words (RR-463), so the word range is guidance only. */
  a2?: boolean;
}

/** Items with a clip: every listening fragment, and the speaking tasks whose question is heard. */
export const hasClip = (it: MockAItem) => it.skill === "LISTENING" || Boolean(it.payload.heard);

export function toClientItem(it: MockAItem): MockClientItem {
  const p = it.payload;
  return {
    id: mockId(it),
    title: it.title,
    skill: it.skill,
    part: it.part,
    objective: isObjectiveMock(it),
    passages: p.passages,
    questions: p.questions?.map((q) => ({ id: q.id, stem: q.stem, options: q.options })),
    audioUrl: hasClip(it) ? `/audio/nl/${it.title}.mp3` : undefined,
    task: p.task,
    kind: p.kind,
    wordRange: p.wordRange,
    prepSeconds: p.prepSeconds,
    speakSeconds: p.speakSeconds,
    setting: p.setting,
    situation: p.situation,
    pictureUrl: p.picture ? `/pictures/nl/${it.title}.svg` : undefined,
    a2: it.exam === "INBURGERING_A2" || undefined,
  };
}

export interface MockMark { itemId: string; questionId: string; chosen: string | null; correct: boolean; answer: string }
export interface MockReveal {
  itemId: string;
  questions?: { id: string; answer: string; explanation: string; evidence?: string }[];
  audioScript?: string;
  modelAnswer?: { text: string; markingPoints: string[] };
  models?: MockModel[];
  heard?: string;
  picture?: string;
  checkUrl?: string;
}

/** Mark every objective question of one form against the server-held keys. `answers` is {itemId: {questionId:
 *  optionId}} from the browser; nothing else from the request is used. A question left blank is wrong. */
export function gradeMockObjective(form: Pick<MockFormMeta, "exam" | "letter">, answers: Record<string, Record<string, string>>) {
  const marks: MockMark[] = [];
  const reveal: MockReveal[] = [];
  for (const it of mockItemsOf(form)) {
    const id = mockId(it);
    if (isObjectiveMock(it)) {
      for (const q of it.payload.questions ?? []) {
        const chosen = answers?.[id]?.[q.id];
        const valid = typeof chosen === "string" && q.options.some((o) => o.id === chosen) ? chosen : null;
        marks.push({ itemId: id, questionId: q.id, chosen: valid, correct: valid === q.answer, answer: q.answer });
      }
    }
    reveal.push({
      itemId: id,
      questions: it.payload.questions?.map((q) => ({ id: q.id, answer: q.answer, explanation: q.explanation, evidence: q.evidence })),
      audioScript: it.payload.audioScript,
      modelAnswer: it.payload.modelAnswer,
      models: it.payload.models,
      heard: it.payload.heard,
      picture: it.payload.picture,
      checkUrl: it.payload.checkUrl,
    });
  }
  return { marks, reveal };
}
