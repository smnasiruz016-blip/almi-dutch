// RR-484 · what the site says about the inburgering rules, in ONE place, so no page can drift back to the old claims
// ("the inburgering exam = language, KNM and ONA", "B1 from 2022, A2 otherwise").
//
// Every sentence was checked against the official page named beside it on 18 Dec 2026 (owner's copy-fix sheet,
// DUTCH_site_copy_fixes.md). Do not add numbers that are not here. Deliberately NOT said, because no official page was
// found: A2 item counts, the KNM question count as official, the Staatsexamen score scale, Schrijven word counts, the
// preparation time of Spreken Deel 3, the year the fees apply to, and any B1 rule for naturalisation.
// Gate: scripts/gates/rr484-world-class.mts.

export interface Fact { text: string; url: string }

const S1 = "https://www.staatsexamensnt2.nl/over-het-staatsexamen-nt2/inburgeren";
const S2 = "https://www.duo.nl/zakelijk/inburgering-ketenpartners/examens/inburgeringsexamen/index.jsp";
const S3 = "https://inburgeren.nl/en/taking-the-integration-exam/content-knowledge-exams.jsp";
const S4 = "https://inburgeren.nl/en/pay-for-integration.jsp";
const S5 = "https://inburgeren.nl/en/taking-the-integration-exam/content-exams-a2-b1-b2.jsp";
const S6 = "https://ind.nl/nl/met-een-verblijfsvergunning-wonen-in-nederland/inburgering-bij-sterkere-verblijfsvergunning-en-naturalisatie";
const S7 = "https://www.rijksoverheid.nl/actueel/nieuws/2025/06/30/inburgeringsexamen-vernieuwd-extra-aandacht-voor-zelfbeschikking-vrouwen-en-kennis-holocaust";
const EXAM = "https://www.staatsexamensnt2.nl/voorbereiden/hoe-ziet-het-examen-eruit";
const MARKING = "https://www.staatsexamensnt2.nl/examen-doen-en-uitslag/beoordeling";
const FEES = "https://duo.nl/particulier/staatsexamen-nt2/examengeld.jsp";
const RESULT = "https://duo.nl/particulier/staatsexamen-nt2/uitslag.jsp";

const S2013 = "https://duo.nl/zakelijk/inburgering-ketenpartners/wet-inburgering-2013/examen-wi2013.jsp";

export const FACTS_CHECKED = "2 January 2027";

export const LAW = {
  which: { text: "Which parts you take depends on which law applies to you.", url: S1 },
  law2013: {
    text: "If your duty to integrate began before 1 January 2022, the Civic Integration Act 2013 (Wet inburgering 2013) applies: you take the language exams at A2 or higher and the KNM exam. If it began on or after 1 January 2015 you also do the ONA (orientation on the Dutch labour market), with some exceptions, and if it began on or after 1 October 2017 also the participation statement (PVT).",
    url: S2013,
  },
  law2021: {
    text: "If your duty to integrate began on or after 1 January 2022, the Civic Integration Act 2021 (Wet inburgering 2021) applies, and your municipality sets your route in a personal plan (PIP).",
    url: S1,
  },
  map: {
    text: "Under the 2021 law, the ONA is not used; instead you complete the MAP (Module Arbeidsmarkt en Participatie), a training module on work and participation.",
    url: S2,
  },
  mapFree: { text: "The MAP is free, and it is a module with assignments and practical tasks, not a timed exam.", url: S4 },
  mapA2: { text: "Because ONA courses are becoming scarce, your municipality can offer you the MAP instead of the ONA. Ask your municipality.", url: S2013 },
  b1IsNt2: {
    text: "Under the 2021 law, “doing the language exam at B1” means taking the Staatsexamen NT2: Programme I (B1), or Programme II (B2) if your personal plan says so.",
    url: S1,
  },
  noSeparateB1: {
    text: "So you do not need a separate “inburgering B1” exam or course: AlmiDutch's Programme I and II mocks are the B1/B2 practice.",
    url: S5,
  },
  permanent: { text: "For a permanent residence permit, the IND requires you to pass the civic integration exam at language level A2.", url: S6 },
} as const satisfies Record<string, Fact>;

export const ROUTES: { name: string; fact: Fact }[] = [
  { name: "B1 route", fact: { text: "On the B1 route you take the language exams at level B1, together with the KNM exam, the MAP and the participation statement (PVT).", url: S2 } },
  { name: "Education route (onderwijsroute)", fact: { text: "On the education route you take the language exams at B1 (or B2), the KNM exam, the PVT and a language bridging programme (taalschakeltraject).", url: S2 } },
  { name: "Z-route", fact: { text: "On the Z-route you do not have to take exams (you may, if it is in your PIP): you sign the PVT, complete the MAP, follow at least 800 hours of language and KNM lessons, and finish with a final interview. Asylum migrants also do at least 800 hours of participation.", url: S2 } },
  { name: "“B1 lukt niet”: from B1 to A2", fact: { text: "If B1 turns out to be too hard (“B1 lukt niet”), you can switch to A2 after at least 600 lesson hours at a school with the Blik op Werk quality mark; your municipality checks this.", url: S2 } },
];

export const KNM_FACTS: Fact[] = [
  { text: "Since 1 July 2025 the KNM exam uses new end terms, with more attention to women's right to self-determination, the Holocaust, and the fact that antisemitism and discrimination are forbidden by law.", url: S7 },
  { text: "The questions test what you know, not how you behave.", url: S7 },
  { text: "The KNM exam is taken on a computer, with questions grouped by theme, and takes 45 minutes.", url: S3 },
];
export const KNM_COUNT_NOTE = "Our KNM mocks have 40 questions (our own choice; DUO does not publish the number).";

export const A2_FACTS: Fact[] = [
  { text: "A2 Reading: on a computer, 65 minutes. A2 Listening: on a computer, short films and listening texts, 45 minutes. A2 Speaking: on a computer, you watch short films and answer, 35 minutes. A2 Writing: on paper, 4 assignments, 40 minutes.", url: S5 },
  { text: "Each civic integration exam (Writing, Speaking, Listening, Reading, KNM) costs €50; the MAP is free.", url: S4 },
];
export const A2_COUNT_NOTE = "DUO does not publish how many questions the A2 Reading, Listening and Speaking exams have, so the number in our A2 mocks is a practice format.";

export const NT2_SCORING: Fact[] = [
  { text: "Reading and Listening are scored by computer: one point per right answer, converted to a score.", url: MARKING },
  { text: "Writing and Speaking are always marked by two trained raters, with a fixed marking guide.", url: MARKING },
  { text: "You pass a part with a score of 500 or more.", url: MARKING },
  { text: "Results come after about 5 weeks, in Mijn DUO. A part you failed can be taken again on its own.", url: RESULT },
  { text: "Each part costs €50; the complete exam, all four parts, costs €200.", url: FEES },
  { text: "In Reading and Writing you may use your own Van Dale Pocketwoordenboek NT2 without notes; in Listening and Speaking no dictionary is allowed.", url: EXAM },
];

/** Naturalisation: a hedge, never a level claim (the only official item found is a proposal about the residence period). */
export const NATURALISATION =
  "Passing inburgering (or NT2) is commonly used as the Dutch-language proof for naturalisatie and a stronger residence permit. " +
  LAW.permanent.text +
  " Rules change, so always confirm the current requirement with DUO / IND before you rely on it.";
