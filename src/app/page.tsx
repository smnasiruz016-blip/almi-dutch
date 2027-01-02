import type { Metadata } from "next";
import Link from "next/link";
import { COURSE_ABOUT, COURSE_IN, COURSE_LINE, COURSE_TITLE, ONLY_A1 } from "@/lib/teach/inside";
import { NT2_EXAMS } from "@/lib/nl/registry";
import { HeroAccountLink } from "@/components/HeroAccountLink";
import { BySignIn } from "@/components/BySignIn";
import { InburgeringRoutes } from "@/components/nl/InburgeringRoutes";
import { siteCounts } from "@/lib/nl/counts";
import { KNM_COUNT_NOTE, LAW, NATURALISATION } from "@/lib/nl/law";
import { TestimonialsSection } from "@/components/reviews/TestimonialsSection";
import { CourseLink } from "@/components/CourseLink";

// Re-render hourly so newly approved testimonials appear without a redeploy.
// HOLDING 2026-08-09 — was `3600`. Recurring regeneration is off under holding; content that used to
// appear within the hour now appears on the next deploy. Restore `3600` to reverse.
export const revalidate = false;

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  title: {
    absolute: "Dutch Exam Practice (NT2 & Inburgering) — Honest | AlmiDutch",
  },
  description:
    "Stop guessing your Dutch level for DUO or IND — practise for the NT2 Staatsexamen (B1/B2), inburgering A2 and KNM with timed mocks and honest AI readiness bands.",
  openGraph: {
    title: "AlmiDutch — honest NT2 & Inburgering practice",
    description:
      "Original practice for the NT2 Staatsexamen and the Inburgering exam, with a readiness estimate shown honestly — not an inflated score.",
  },
};

const N = siteCounts();

const PROMISES = [
  {
    title: "Both Dutch tracks",
    detail:
      "The NT2 Staatsexamen, Programma I (B1) and Programma II (B2), which is also the B1/B2 language exam of the 2021 inburgering law; and the inburgering exams at A2 plus KNM (Knowledge of Dutch Society).",
  },
  {
    title: "Honest readiness, not a fake score",
    detail:
      "Objective Reading, Listening and KNM are auto-marked to a clear readiness band. Writing and Speaking get AI feedback labelled an estimate. We never invent an official CvTE or DUO result.",
  },
  {
    title: "100% original material",
    detail:
      "Every reading text, audio transcript, writing task and speaking prompt is written from scratch to mirror the real task types — never copied from a real exam.",
  },
  {
    title: "Feedback you can act on",
    detail:
      "AI feedback on productive tasks points to what to fix next — against each exam's real criteria, level-aware, constructive and never inflated.",
  },
];

const PRICING_LINES = [
  `${N.mocks} timed mocks: ${N.nt2Mocks} Staatsexamen NT2-style, ${N.a2Mocks} inburgering A2-style and ${N.knmMocks} KNM-style, with ${N.mockQuestions} questions and ${N.mockTasks} writing and speaking tasks`,
  "Full access to Writing & Speaking AI-evaluation modules for NT2 and Inburgering",
  "Free auto-marked Reading, Listening and KNM practice, and a free word trainer",
  "AI analysis modelled on the published NT2 / inburgering task formats and criteria — always an estimate, never an official CvTE/DUO score",
  "ONA practice (for people under the Civic Integration Act 2013 only)",
  "Flat $15/month with one-click cancellation inside your account",
];

// RR-495 · what a signed-in learner sees instead of the "Try free for 48 hours" offer (their 48 hours started at sign-up).
const COST_Q = "How much does AlmiDutch cost?";
const PRICE_SIGNED_IN = "$15/month unlocks Writing, Speaking, ONA and the timed mocks. Cancel anytime.";
const COST_SIGNED_IN =
  "$15/month. Cancel anytime. Reading, Listening and KNM practice is free; AI feedback on Writing and Speaking and the timed mocks (Staatsexamen NT2-style, inburgering A2-style and KNM-style) are part of the subscription.";
const GO = { href: "/practice", label: "Go to your practice" };
const CTA_BTN =
  "inline-flex min-h-[48px] items-center justify-center rounded-full bg-almi-coral px-7 py-3 text-base font-semibold text-almi-ink hover:bg-almi-coral-deep";
const HERO_BTN = `${CTA_BTN} focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-almi-coral/30`;

const FAQ = [
  {
    q: "Which Dutch exams does AlmiDutch cover?",
    a: "Both official tracks. NT2 Staatsexamen: Programma I (B1, for work or vocational training) and Programma II (B2, for higher education or professional work) — each tests Reading, Listening, Writing and Speaking, and the Diploma NT2 requires passing all four parts. Inburgering: the A2 language exams and KNM (Knowledge of Dutch Society), plus ONA practice for people under the 2013 law. You pick your exam in your account, and your practice runs for it. There are timed mocks in the style of the Staatsexamen NT2 (Programma I and II), the A2 exams and the KNM exam.",
  },
  {
    q: "Is the inburgering exam what I need for Dutch citizenship?",
    a: NATURALISATION,
  },
  {
    q: "Is my AlmiDutch estimate my real NT2 or Inburgering result?",
    a: "No. It's a practice readiness estimate to guide your prep — a per-skill band (Clear or Borderline) against the real criteria. KNM practice is clearly labelled practice. Only the official exams (NT2 Staatsexamen from CvTE, administered by DUO; and DUO for inburgering) issue real results.",
  },
  {
    q: "What are KNM, ONA and MAP?",
    a: `KNM (Kennis van de Nederlandse Maatschappij) is an exam about how Dutch society works. ${KNM_COUNT_NOTE} ${LAW.law2013.text} ${LAW.map.text} ${LAW.mapFree.text}`,
  },
  {
    q: "Do I need a separate inburgering B1 exam?",
    a: `${LAW.b1IsNt2.text} ${LAW.noSeparateB1.text}`,
  },
  {
    q: "Is the practice copied from a real exam?",
    a: "No. Every text, audio transcript, writing task and speaking prompt is original, written from scratch to mirror the real task types. We never copy or reproduce official CvTE or DUO material.",
  },
  {
    q: COST_Q,
    a: "Try free for 48 hours, no card. Then $15/month. Cancel anytime. Reading, Listening and KNM practice is free; AI feedback on Writing and Speaking and the timed mocks (Staatsexamen NT2-style, inburgering A2-style and KNM-style) are part of the subscription.",
  },
];

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ.map((f) => ({
    "@type": "Question",
    name: f.q,
    acceptedAnswer: { "@type": "Answer", text: f.a },
  })),
};

// Illustrative sample — clearly labelled, never a real user, never a real result.
const SAMPLE = [
  { skill: "Lezen", band: "Clear", pct: 82 },
  { skill: "Luisteren", band: "Borderline", pct: 64 },
  { skill: "Schrijven", band: "Estimate", pct: 71 },
  { skill: "Spreken", band: "Estimate", pct: 58 },
];

function ReadinessMockup() {
  return (
    <div className="relative mx-auto w-full max-w-sm">
      <div className="rounded-3xl border border-almi-bg-peach bg-almi-paper p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <p className="text-xs font-bold uppercase tracking-wider text-almi-text-muted">Sample readiness · NT2 Programma I (B1)</p>
          <span className="rounded-full bg-almi-bg-peach px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-almi-ink">Sample</span>
        </div>
        <ul className="mt-4 space-y-3">
          {SAMPLE.map((s) => (
            <li key={s.skill}>
              <div className="flex items-baseline justify-between text-sm">
                <span className="font-medium text-almi-ink">{s.skill}</span>
                <span className="font-semibold text-almi-coral-deep">{s.band}</span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-almi-bg-peach">
                <div className="h-2 rounded-full bg-almi-coral" style={{ width: `${s.pct}%` }} />
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-4 rounded-xl border border-almi-bg-peach bg-almi-bg px-4 py-3">
          <p className="text-xs text-almi-text-muted">
            A readiness band per skill against the real criteria — never an invented official result.
          </p>
        </div>
      </div>
      <p className="mt-2 text-center text-xs text-almi-text-muted">Illustrative example — not a real result.</p>
    </div>
  );
}

export default function Home() {
  return (
    <div className="flex flex-1 flex-col bg-almi-bg text-almi-text">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />

      <div className="mx-auto max-w-6xl px-6 pt-4">
        <CourseLink />
      </div>
      {/* Hero */}
      <section className="relative isolate overflow-hidden bg-gradient-to-br from-almi-bg via-almi-bg to-almi-bg-peach px-6 pt-16 pb-20 sm:pt-20">
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 z-0 h-96 w-96 rounded-full bg-almi-accent/20 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-16 -left-16 z-0 h-80 w-80 rounded-full bg-almi-coral/10 blur-3xl" />
        <div className="relative z-10 mx-auto grid max-w-6xl items-center gap-12 md:grid-cols-2">
          <div>
            <p className="text-sm font-bold uppercase tracking-widest text-almi-accent-deep">AlmiDutch · NT2 &amp; Inburgering practice</p>
            <h1 className="mt-4 text-balance text-4xl font-semibold leading-[1.08] text-almi-ink sm:text-5xl">
              Practise Dutch with <span className="text-almi-coral">honest readiness.</span>
            </h1>
            <p className="mt-5 text-lg text-almi-text">
              Original practice for both Dutch tracks — the NT2 Staatsexamen (Programma I B1 · Programma II B2)
              and the inburgering exams (A2 and KNM) — with an honest readiness estimate against each
              exam's real criteria, so you know exactly what to work on next.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <BySignIn
                signedOut={<Link href="/signup" className={HERO_BTN}>Try free for 48 hours</Link>}
                signedIn={<Link href={GO.href} className={HERO_BTN}>Continue practising</Link>}
              />
              <HeroAccountLink />
            </div>
            <p className="mt-4 text-sm font-medium text-almi-ink" data-testid="volumes">
              {N.practice} practice tasks · {N.mocks} timed mocks · {N.words} words in the trainer
            </p>
            <p className="mt-2 text-sm text-almi-text-muted">
              <BySignIn
                signedOut={<>Try free for 48 hours, no card. Then $15/month · cancel anytime · Reading, Listening &amp; KNM free · Original material, never copied</>}
                signedIn={<>{PRICE_SIGNED_IN} · Reading, Listening &amp; KNM free · Original material, never copied</>}
              />
            </p>
          </div>
          <ReadinessMockup />
        </div>
      </section>

      {COURSE_IN && (
        <section className="border-t border-almi-bg-peach px-6 py-12" data-testid="course">
          <div className="mx-auto max-w-3xl rounded-3xl border border-almi-bg-peach bg-almi-paper p-6 sm:p-8">
            <h2 className="text-2xl font-semibold text-almi-ink">{COURSE_TITLE}</h2>
            <p className="mt-3 text-base text-almi-text">{COURSE_ABOUT}</p>
            <h3 className="mt-6 text-lg font-semibold text-almi-ink">New to Dutch? Start from the beginning.</h3>
            <p className="mt-3 text-base text-almi-text">{COURSE_LINE}. A short placement test shows you where to start.</p>
            <p className="mt-2 text-sm text-almi-text-muted">{ONLY_A1}</p>
            <Link href="/learn" className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-full border border-almi-coral/60 px-6 py-2.5 text-sm font-semibold text-almi-ink hover:bg-almi-coral/10">
              Open the course
            </Link>
          </div>
        </section>
      )}

      {/* Honest hook */}
      <section className="border-t border-almi-bg-peach bg-almi-paper px-6 py-16">
        <div className="mx-auto max-w-3xl">
          <h2 className="text-center text-3xl font-semibold text-almi-ink">An honest estimate, not a fake score</h2>
          <p className="mt-5 text-base text-almi-text">
            The real exams are set by the CvTE and administered by DUO — so anyone promising you a precise
            official result from practice is guessing. AlmiDutch does the honest thing instead: we estimate
            your readiness from your practice and show it plainly — a per-skill band (Clear or Borderline)
            against each exam's real criteria.
          </p>
          <p className="mt-4 text-base text-almi-text">
            One principle runs through it: <strong className="text-almi-ink">tell you the truth.</strong> Honest,
            level-aware feedback, 100% original material, and a clear read on what to work on next — then
            confirm the exam you need with the relevant authority (DUO / IND).
          </p>
        </div>
      </section>

      {/* Inburgering / citizenship lead */}
      <section className="border-t border-almi-bg-peach bg-almi-bg-peach/40 px-6 py-16">
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center rounded-full bg-almi-coral/15 px-3 py-1 text-xs font-bold uppercase tracking-wide text-almi-coral-deep">
            Integration &amp; residency route
          </span>
          <h2 className="mt-4 text-3xl font-semibold text-almi-ink">Inburgering, residency and naturalisatie — start here.</h2>
          <p className="mt-4 text-base text-almi-text">
            {NATURALISATION}
          </p>
          <div className="mt-8 text-left"><InburgeringRoutes /></div>
          <div className="mt-8">
            <BySignIn
              signedOut={<Link href="/signup" className={CTA_BTN}>Practise inburgering — free for 48 hours, no card</Link>}
              signedIn={<Link href="/practice" className={CTA_BTN}>Practise inburgering</Link>}
            />
          </div>
        </div>
      </section>

      {/* Two tracks */}
      <section className="px-6 py-16">
        <div className="mx-auto max-w-5xl">
          <h2 className="text-center text-3xl font-semibold text-almi-ink">Two Dutch tracks</h2>
          <p className="mx-auto mt-3 max-w-2xl text-center text-base text-almi-text-muted">
            Reading, Listening and KNM are auto-marked and free to practise. Writing and Speaking are graded
            with honest AI feedback against each exam's real criteria.
          </p>
          <div className="mt-10 grid gap-6 md:grid-cols-2">
            {/* NT2 */}
            <div className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-6">
              <p className="text-xs font-bold uppercase tracking-widest text-almi-coral">NT2 Staatsexamen</p>
              <h3 className="mt-2 text-xl font-semibold text-almi-ink">Two programmes, four skills</h3>
              <ul className="mt-4 space-y-2 text-sm text-almi-text">
                {NT2_EXAMS.map((e) => (
                  <li key={e.exam} className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex h-6 min-w-[2.5rem] items-center justify-center rounded-md bg-almi-bg-peach px-1.5 text-xs font-bold text-almi-ink">
                      {e.cefr}
                    </span>
                    <span className="font-semibold text-almi-ink">{e.name}</span>
                    <span className="text-almi-text-muted">— {e.blurb}</span>
                  </li>
                ))}
                <li className="text-almi-text-muted">Diploma NT2 requires passing all four parts.</li>
              </ul>
            </div>

            {/* Inburgering */}
            <div className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-6">
              <p className="text-xs font-bold uppercase tracking-widest text-almi-teal">Inburgering</p>
              <h3 className="mt-2 text-xl font-semibold text-almi-ink">A2 language exams + KNM</h3>
              <ul className="mt-4 space-y-2 text-sm text-almi-text">
                <li className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex h-6 min-w-[2.5rem] items-center justify-center rounded-md bg-almi-bg-peach px-1.5 text-xs font-bold text-almi-ink">A2</span>
                  <span><strong className="text-almi-ink">Inburgering A2</strong> — for people whose duty to integrate began before 1 January 2022, or who switch from B1 to A2. At B1 the language exam is the Staatsexamen NT2.</span>
                </li>
                <li>• <strong className="text-almi-ink">KNM</strong> — Knowledge of Dutch Society (Kennis van de Nederlandse Maatschappij).</li>
                <li>• <strong className="text-almi-ink">ONA</strong> — practice for people under the Civic Integration Act 2013 only. Under the 2021 law you do the MAP, a free module without an exam.</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Why honest */}
      <section className="border-t border-almi-bg-peach px-6 py-16">
        <div className="mx-auto max-w-4xl">
          <h2 className="text-center text-3xl font-semibold text-almi-ink">Honest readiness, exam by exam</h2>
          <ul className="mt-10 grid gap-4 sm:grid-cols-2">
            {PROMISES.map((p) => (
              <li key={p.title} className="flex items-start gap-3 rounded-2xl border border-almi-bg-peach bg-almi-paper p-5">
                <span aria-hidden className="mt-0.5 flex-shrink-0 select-none font-bold text-almi-teal">✓</span>
                <p className="text-sm text-almi-text">
                  <span className="font-semibold text-almi-ink">{p.title}</span>
                  {" — "}
                  {p.detail}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Pricing */}
      <section className="border-t border-almi-bg-peach bg-almi-paper px-6 py-16">
        <div className="mx-auto max-w-3xl text-center">
          <h2 className="text-3xl font-semibold text-almi-ink">Simple, honest pricing</h2>
          <p className="mt-3 text-xl font-semibold text-almi-ink">
            <BySignIn signedOut="Try free for 48 hours, no card. Then $15/month. Cancel anytime." signedIn={PRICE_SIGNED_IN} />
          </p>
          <ul className="mx-auto mt-6 max-w-xl space-y-2 text-left text-sm text-almi-text">
            {PRICING_LINES.map((line) => (
              <li key={line} className="flex items-start gap-2">
                <span aria-hidden className="mt-0.5 flex-shrink-0 select-none font-bold text-almi-teal">✓</span>
                <span>{line}</span>
              </li>
            ))}
          </ul>
          <p className="mx-auto mt-6 max-w-xl text-sm text-almi-text-muted">
            25% of AlmiDutch proceeds fund the Shamool Foundation's social mission.
          </p>
          <div className="mt-8">
            <BySignIn
              signedOut={<Link href="/signup" className={CTA_BTN}>Try free for 48 hours</Link>}
              signedIn={<Link href={GO.href} className={CTA_BTN}>{GO.label}</Link>}
            />
          </div>
          <p className="mt-4 text-sm text-almi-text-muted">
            <Link href="/pricing" className="underline hover:text-almi-ink">See full pricing</Link>
          </p>
        </div>
      </section>

      {/* FAQ */}
      <section className="px-6 py-16">
        <div className="mx-auto max-w-3xl">
          <h2 className="text-center text-3xl font-semibold text-almi-ink">Common questions</h2>
          <dl className="mt-10 space-y-6">
            {FAQ.map((f) => (
              <div key={f.q} className="rounded-2xl border border-almi-bg-peach bg-almi-bg p-6">
                <dt className="text-lg font-semibold text-almi-ink">{f.q}</dt>
                <dd className="mt-2 text-sm text-almi-text">
                  {f.q === COST_Q ? <BySignIn signedOut={f.a} signedIn={COST_SIGNED_IN} /> : f.a}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <TestimonialsSection />

      {/* Final CTA */}
      <section className="border-t border-almi-bg-peach bg-almi-paper px-6 py-16">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-semibold text-almi-ink">Practise honestly. Walk in ready.</h2>
          <p className="mt-3 text-base text-almi-text">
            Both Dutch tracks at your level, honest readiness estimates, 100% original material.{" "}
            <BySignIn signedOut="Try free for 48 hours, no card. Then $15/month." signedIn={PRICE_SIGNED_IN} />
          </p>
          <div className="mt-8">
            <BySignIn
              signedOut={<Link href="/signup" className={CTA_BTN}>Try free for 48 hours</Link>}
              signedIn={<Link href={GO.href} className={CTA_BTN}>{GO.label}</Link>}
            />
          </div>
        </div>
      </section>
    </div>
  );
}
