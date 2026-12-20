// RR-484 · the volumes the public pages state. Counted from the same bundles the practice and mock pages serve (server
// only: items.ts reads files), at build time, so a page can never state a number the product does not have.
import { getItems } from "./items";
import { ALL_MOCK_ITEMS, MOCK_FORMS } from "./mock-a";
import woorden from "@/data/woorden.json";

const questionsOf = (payload: unknown) => {
  const q = (payload as { questions?: unknown[] } | null)?.questions;
  return Array.isArray(q) ? q.length : 1;
};

export function siteCounts() {
  const practice = getItems();
  const mockQuestions = ALL_MOCK_ITEMS.reduce((n, i) => n + (i.payload.questions?.length ?? 0), 0);
  const mockTasks = ALL_MOCK_ITEMS.filter((i) => !i.payload.questions).length;
  const formsOf = (exam: string) => MOCK_FORMS.filter((f) => f.exam === exam).length;
  return {
    practice: practice.length,
    practiceKnm: practice.filter((i) => i.skill === "KNM").reduce((n, i) => n + questionsOf(i.payload), 0),
    mocks: MOCK_FORMS.length,
    nt2Mocks: formsOf("PROGRAMMA_I") + formsOf("PROGRAMMA_II"),
    a2Mocks: formsOf("INBURGERING_A2"),
    knmMocks: formsOf("KNM"),
    mockQuestions,
    mockTasks,
    words: woorden.length,
  };
}
