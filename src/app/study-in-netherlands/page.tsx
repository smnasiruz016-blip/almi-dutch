import type { Metadata } from "next";
import { SUBJECTS } from "@/lib/seo/axes";

export const metadata: Metadata = {
  title: { absolute: "Study in the Netherlands — the Dutch-language pathway by subject | AlmiDutch" },
  description:
    "For a programme taught in Dutch you have to show your level of Dutch. Explore the NT2 pathway by subject, with honest readiness practice — never a fabricated official result.",
  alternates: { canonical: "/study-in-netherlands" },
};

export default function StudyHub() {
  return (
    <main className="bg-almi-bg text-almi-text">
      <div className="mx-auto max-w-4xl px-6 py-12">
        <h1 className="text-3xl font-semibold text-almi-ink sm:text-4xl">Study in the Netherlands</h1>
        <p className="mt-3 max-w-2xl text-base text-almi-text">
          Whatever you plan to study in the Netherlands, check the language requirement early.
          For programmes taught in Dutch, DUO points to Programma I (B1) for vocational education (mbo) and to Programma II (B2) for hbo and university. Programmes taught in English ask for English instead.
          Choose a field to see the language pathway and practise honestly.
        </p>
        <ul className="mt-8 grid gap-3 sm:grid-cols-2">
          {SUBJECTS.map((s) => (
            <li key={s.slug}>
              <span className="block rounded-2xl border border-almi-bg-peach bg-almi-paper p-4 text-almi-ink">
                {s.name}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
