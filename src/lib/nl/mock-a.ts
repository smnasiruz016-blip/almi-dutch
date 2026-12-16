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
// The KNM pack uses exam "KNM", which is not a DutchExam. The KNM test is one test for both Inburgering routes, so its
// items sit under track INBURGERING, exam INBURGERING_B1 (the current route). The RR-442 report flags this mapping.
import mockAJson from "@/data/mock-a.json";
import { stableItemId } from "./item-id";
import type { DutchItemSeed } from "./items";
import type { DutchExam, DutchSkill, DutchTrack } from "./types";

export type MockExam = "PROGRAMMA_I" | "PROGRAMMA_II" | "KNM";
export interface MockOption { id: string; text: string }
export interface MockQuestion { id: string; stem: string; options: MockOption[]; answer: string; explanation: string }
export interface MockAItem {
  title: string;
  exam: MockExam;
  skill: "READING" | "LISTENING" | "WRITING" | "SPEAKING" | "KNM";
  taskType: "MCQ_SINGLE" | "WRITING_PROMPT" | "SPEAKING_PROMPT";
  part: string;
  mockForm: "A";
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
  };
}

export const MOCK_A: MockAItem[] = mockAJson as MockAItem[];

export interface MockSectionMeta { skill: MockAItem["skill"]; labelNl: string; label: string; minutes: number }
export interface MockFormMeta { slug: string; exam: MockExam; name: string; kind: string; level: string | null; sections: MockSectionMeta[] }

// Directional section times from the RR-442 command. Not stated as official exam facts on any page.
export const MOCK_FORMS: MockFormMeta[] = [
  {
    slug: "programma-i", exam: "PROGRAMMA_I", name: "NT2 Programma I", kind: "Staatsexamen NT2-style mock", level: "B1",
    sections: [
      { skill: "READING", labelNl: "Lezen", label: "Reading", minutes: 110 },
      { skill: "LISTENING", labelNl: "Luisteren", label: "Listening", minutes: 90 },
      { skill: "WRITING", labelNl: "Schrijven", label: "Writing", minutes: 100 },
      { skill: "SPEAKING", labelNl: "Spreken", label: "Speaking", minutes: 30 },
    ],
  },
  {
    slug: "programma-ii", exam: "PROGRAMMA_II", name: "NT2 Programma II", kind: "Staatsexamen NT2-style mock", level: "B2",
    sections: [
      { skill: "READING", labelNl: "Lezen", label: "Reading", minutes: 100 },
      { skill: "LISTENING", labelNl: "Luisteren", label: "Listening", minutes: 90 },
      { skill: "WRITING", labelNl: "Schrijven", label: "Writing", minutes: 100 },
      { skill: "SPEAKING", labelNl: "Spreken", label: "Speaking", minutes: 30 },
    ],
  },
  {
    slug: "knm", exam: "KNM", name: "KNM", kind: "KNM-style mock", level: null,
    sections: [{ skill: "KNM", labelNl: "Kennis van de Nederlandse Maatschappij", label: "Knowledge of Dutch society", minutes: 45 }],
  },
];

/** Seconds of reading time before each listening fragment plays (RR-442: "about 25 seconds"). */
export const LISTEN_READ_SECONDS = 25;

export const mockFormBySlug = (slug: string) => MOCK_FORMS.find((f) => f.slug === slug);
export const mockItemsOf = (exam: MockExam) => MOCK_A.filter((i) => i.exam === exam);
export const isObjectiveMock = (it: MockAItem) => it.taskType === "MCQ_SINGLE";

/** Where a Mock A item sits in the app's own enums (the KNM mapping is explained at the top). */
export function placement(it: Pick<MockAItem, "exam">): { track: DutchTrack; exam: DutchExam } {
  return it.exam === "KNM" ? { track: "INBURGERING", exam: "INBURGERING_B1" } : { track: "NT2", exam: it.exam };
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
    cefr: it.exam === "PROGRAMMA_I" ? "B1" : it.exam === "PROGRAMMA_II" ? "B2" : undefined,
    title: it.title,
    prompt: objective ? it.part : (it.payload.task ?? it.part),
    // productive: the grader reads payload.criteria, here the stored marking points. The model answer stays out of it.
    payload: objective
      ? it.payload
      : { stimulus: it.payload.task, criteria: it.payload.modelAnswer?.markingPoints ?? [], wordRange: it.payload.wordRange },
    answer: null,
    maxPoints: objective ? (it.payload.questions?.length ?? 0) : 0,
  };
}

export const MOCK_SEEDS: DutchItemSeed[] = MOCK_A.map(toSeed);
export const mockId = (it: MockAItem) => stableItemId(toSeed(it));
const MOCK_IDS = new Map(MOCK_A.map((it) => [mockId(it), it]));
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
}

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
    audioUrl: it.skill === "LISTENING" ? `/audio/nl/${it.title}.mp3` : undefined,
    task: p.task,
    kind: p.kind,
    wordRange: p.wordRange,
    prepSeconds: p.prepSeconds,
    speakSeconds: p.speakSeconds,
  };
}

export interface MockMark { itemId: string; questionId: string; chosen: string | null; correct: boolean; answer: string }
export interface MockReveal {
  itemId: string;
  questions?: { id: string; answer: string; explanation: string }[];
  audioScript?: string;
  modelAnswer?: { text: string; markingPoints: string[] };
}

/** Mark every objective question of one form against the server-held keys. `answers` is {itemId: {questionId:
 *  optionId}} from the browser; nothing else from the request is used. A question left blank is wrong. */
export function gradeMockObjective(exam: MockExam, answers: Record<string, Record<string, string>>) {
  const marks: MockMark[] = [];
  const reveal: MockReveal[] = [];
  for (const it of mockItemsOf(exam)) {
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
      questions: it.payload.questions?.map((q) => ({ id: q.id, answer: q.answer, explanation: q.explanation })),
      audioScript: it.payload.audioScript,
      modelAnswer: it.payload.modelAnswer,
    });
  }
  return { marks, reveal };
}
