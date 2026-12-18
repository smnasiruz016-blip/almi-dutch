// Exam page — lists the skills for one exam (each → a runner) plus the timed
// mock card (RR-442). Reading/Listening are free; productive skills carry a Pro badge.

import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { examBySlug, SKILL_LABELS } from "@/lib/nl/registry";
import { isFreeSkill } from "@/lib/nl/types";
import type { DutchSkill } from "@/lib/nl/types";

export default async function ExamPage({
  params,
}: {
  params: Promise<{ exam: string }>;
}) {
  await requireUser();
  const { exam: examSlug } = await params;
  const exam = examBySlug(examSlug);
  if (!exam) notFound();

  return (
    <div className="space-y-8">
      <header>
        <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep">
          <Link href="/practice" className="hover:underline">
            Choose a test
          </Link>{" "}
          · {exam.track === "NT2" ? "Staatsexamen NT2" : "Inburgeren"}
        </p>
        <div className="mt-1 flex flex-wrap items-baseline gap-3">
          <h1 className="text-3xl font-semibold text-almi-ink">{exam.name}</h1>
          <span className="rounded-full bg-almi-teal/15 px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-almi-teal">
            {exam.cefr}
          </span>
        </div>
        <p className="mt-2 max-w-2xl text-sm text-almi-text">{exam.blurb}</p>
      </header>

      <section>
        <h2 className="text-lg font-semibold text-almi-ink">Practise by skill</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {exam.skills.map((skill: DutchSkill) => {
            const free = isFreeSkill(skill);
            const label = SKILL_LABELS[skill];
            return (
              <Link
                key={skill}
                href={`/practice/${exam.slug}/${skill.toLowerCase()}`}
                className="flex flex-col rounded-2xl border border-almi-bg-peach bg-almi-paper p-5 shadow-sm transition hover:border-almi-coral"
              >
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="text-base font-semibold text-almi-ink">{label.en}</h3>
                  {free ? (
                    <span className="rounded-full bg-almi-teal/15 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-almi-teal">
                      Free
                    </span>
                  ) : (
                    <span className="rounded-full bg-almi-coral px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-almi-ink">
                      Pro · free 48 h
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm text-almi-text-muted">{label.nl}</p>
                <p className="mt-3 text-sm font-semibold text-almi-coral">Practise →</p>
              </Link>
            );
          })}
        </div>
      </section>

      {/* RR-442 · Mock A: NT2 I and II get their own Staatsexamen NT2-style mock; the Inburgering exams get the KNM-style mock.
          It replaces the old untimed fixed mock and its "Full timed mock" card (retired: /practice/<slug>/mock redirects here). */}
      <Link
        href={`/mock/${exam.exam === "PROGRAMMA_I" || exam.exam === "PROGRAMMA_II" ? exam.slug : "knm"}`}
        className="block rounded-2xl border border-almi-coral bg-almi-paper p-6 shadow-sm transition hover:bg-almi-bg-peach/30"
      >
        <h2 className="text-lg font-semibold text-almi-ink">
          {exam.exam === "PROGRAMMA_I" || exam.exam === "PROGRAMMA_II" ? "Staatsexamen NT2-style mock · Form A" : "KNM-style mock · Form A"}
        </h2>
        <p className="mt-2 max-w-xl text-sm text-almi-text">
          Timed part by part, listening played once, then raw results with explanations
          {exam.exam === "PROGRAMMA_I" || exam.exam === "PROGRAMMA_II" ? ", transcripts and model answers" : ""}.
        </p>
      </Link>

      {/* RR-456 · the Inburgering B1 route tests the same B1 skills as NT2 Programma I, so its track also links to that mock. */}
      {exam.exam === "INBURGERING_B1" && (
        <Link
          href="/mock/programma-i"
          data-testid="b1-nt2-mock"
          className="block rounded-2xl border border-almi-coral bg-almi-paper p-6 shadow-sm transition hover:bg-almi-bg-peach/30"
        >
          <h2 className="text-lg font-semibold text-almi-ink">Staatsexamen NT2-style mock · Programma I (B1)</h2>
          <p className="mt-2 max-w-xl text-sm text-almi-text">
            Reading, listening, writing and speaking at B1, timed part by part, then raw results with explanations, transcripts and model answers.
          </p>
        </Link>
      )}


      <p className="text-xs text-almi-text-muted">
        Original to AlmiDutch — never copied from official test material. Every readout is a
        practice estimate.
      </p>
    </div>
  );
}
