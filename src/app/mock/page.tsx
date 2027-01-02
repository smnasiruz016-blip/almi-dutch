// RR-442 / RR-484 · the list of timed mocks: Staatsexamen NT2-style (Programma I, II), inburgering A2-style and KNM-style.
// Public page (no sign-in needed to read it). The mocks themselves are part of the paid plan.
import Link from "next/link";
import type { Metadata } from "next";
import { ScoringExplainer } from "@/components/nl/ScoringExplainer";
import { A2_COUNT_NOTE } from "@/lib/nl/law";
import { MOCK_FORMS, mockItemsOf } from "@/lib/nl/mock-a";
import { CourseLink } from "@/components/CourseLink";

export const metadata: Metadata = {
  alternates: { canonical: "/mock" },
  title: "Staatsexamen NT2-style, inburgering A2-style and KNM-style mock tests",
  description:
    "Timed practice mocks in parts: NT2 Programma I (B1), NT2 Programma II (B2), inburgering A2 and KNM. Raw results with explanations, transcripts and model answers. Original AlmiDutch material, not an official exam.",
};

export default function MockListPage() {
  return (
    <div className="flex flex-1 flex-col bg-almi-bg">
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
        <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep">Mock tests</p>
        <h1 className="mt-2 text-3xl font-semibold text-almi-ink">{MOCK_FORMS.length} timed mocks: NT2, inburgering A2 and KNM</h1>
        <p className="mt-3 text-sm text-almi-text">
          Each mock is sat part by part, each part on its own clock, which keeps running if you reload. Listening fragments play once. At the end you
          see your raw result per part, every question with the right answer and an explanation, the transcripts, and model
          answers for each writing and speaking task. All material is original AlmiDutch content. The mocks
          are part of the $15/month plan; they are practice, not an official result.
        </p>
        <div className="mt-5">
          <CourseLink />
        </div>
        <div className="mt-8 space-y-4">
          {MOCK_FORMS.map((f) => {
            const its = mockItemsOf(f);
            const q = its.reduce((n, i) => n + (i.payload.questions?.length ?? 0), 0);
            const t = its.filter((i) => !i.payload.questions).length;
            return (
              <Link key={f.slug} href={`/mock/${f.slug}`} className="block rounded-2xl border border-almi-bg-peach bg-almi-paper p-5 shadow-sm transition hover:border-almi-coral">
                <p className="font-semibold text-almi-ink">
                  {f.name} · {f.kind} · Form {f.letter}{f.level ? ` · ${f.level}` : ""}
                </p>
                <p className="mt-1 text-sm text-almi-text">
                  {q} questions{t ? ` + ${t} writing and speaking tasks` : ""} ·{" "}
                  {f.sections.map((s) => `${s.labelNl} ${s.minutes} min`).join(" · ")}
                </p>
              </Link>
            );
          })}
        </div>
        <p className="mt-4 text-xs text-almi-text-muted">{A2_COUNT_NOTE}</p>
        <ScoringExplainer />
      </main>
    </div>
  );
}
