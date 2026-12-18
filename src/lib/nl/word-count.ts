// RR-456 · a word must contain a letter or a digit (the Goethe #38 rule). Before, the mock counter split on spaces and
// counted every piece, so a lone dash was a word: "Ik woon in Utrecht — dat is fijn." showed 8 words for 7.
// Gate: scripts/gates/rr456-word-rule.mts.
//
// RR-458b · Decision 1: the writing bands are in WORDS (payload.wordBand), the unit the Staatsexamen NT2 counts in
// (its W button shows the words used; Programma II tasks state "hoeveel woorden"). The practice composer counted
// characters before. Decision 2: the AI feedback floor counts real words only, on the server and on screen, like
// almi-danish #22. Gate: scripts/gates/rr458b-units-floor.mts.
export const BAND_UNIT = "words";

const IS_WORD = /[\p{L}\p{N}]/u;
const realWords = (text: string) => text.split(/\s+/).filter((t) => IS_WORD.test(t));

/** Words as a learner counts them: whitespace-separated pieces that contain a letter or a digit. */
export function countWords(text: string): number {
  return realWords(text).length;
}

/** The AI feedback floor: at least this many characters of real words (dashes, dots and extra spaces do not count). */
export const MIN_GRADE_CHARS = 20;

/** Characters of the answer's real words, joined by one space: what the AI floor measures. */
export function gradableLength(text: string): number {
  return realWords(text).join(" ").length;
}
