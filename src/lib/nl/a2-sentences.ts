// RR-463 · Owner decision (18 Dec 2026): the Inburgeringsexamen A2 Schrijven counts SENTENCES, not words, so A2
// writing tasks carry no word target (no payload.wordBand) and show the official sentence guidance instead.
// B1, NT2 Programma I and II keep their word bands (scripts/gates/rr458b-units-floor.mts, rule U1).
//
// Source, read 18 Dec 2026 (structure and instructions only; no exam text is copied):
//   https://inburgeren.nl/en/taking-the-integration-exam/practicing.jsp → DUO's three official A2 Writing practice
//   exams: /en/images/oefenexamen-schrijven-1.pdf, -2.pdf, -3.pdf. Each has 4 tasks; the language-exams page
//   (https://inburgeren.nl/examen-doen/inhoud-taalexamens-a2-b1-b2.jsp) says 4 writing tasks in 40 minutes.
//   - e-mail / note tasks: a bullet list of 3–4 points, then "Schrijf in hele zinnen" (write in full sentences);
//     one note task asks for three things ("Schrijf drie dingen op").
//   - free text (a piece for the neighbourhood paper): "Schrijf minimaal drie zinnen op" (at least three
//     sentences), "Schrijf in hele zinnen".
//   - form: "Vul het formulier in. Sommige gegevens moet u zelf bedenken" (fill in the form; make up some details).
//   No task in any of the three gives a word count.
// Gate: scripts/gates/rr458b-units-floor.mts, rules S1–S3.

/** The official A2 Schrijven task kinds, as the DUO practice exams set them. */
export type A2Task = "MESSAGE" | "FREE_TEXT" | "FORM";

export const A2_SOURCE = {
  url: "https://inburgeren.nl/en/taking-the-integration-exam/practicing.jsp",
  files: [
    "https://inburgeren.nl/en/images/oefenexamen-schrijven-1.pdf",
    "https://inburgeren.nl/en/images/oefenexamen-schrijven-2.pdf",
    "https://inburgeren.nl/en/images/oefenexamen-schrijven-3.pdf",
  ],
  read: "2026-12-18",
} as const;

export const A2_SENTENCE_GUIDE: Record<A2Task, string> = {
  MESSAGE: "Write in full sentences, with at least one sentence for every point the task asks for. The A2 exam sets no word count.",
  FREE_TEXT: "Write at least three full sentences. The A2 exam sets no word count.",
  FORM: "Fill in every part of the form; you may make up some details yourself. A form sets no number of sentences and no word count.",
};

/** The sentence guidance for an A2 item's payload.a2Task, or null when the item is not an A2 writing task. */
export function a2SentenceGuide(kind: unknown): string | null {
  return typeof kind === "string" && kind in A2_SENTENCE_GUIDE ? A2_SENTENCE_GUIDE[kind as A2Task] : null;
}
