// RR-484 · how the official exams are marked, next to what our own numbers mean.
import { FACTS_CHECKED, KNM_COUNT_NOTE, KNM_FACTS, NT2_SCORING } from "@/lib/nl/law";
import { FactLine } from "./InburgeringRoutes";

export function ScoringExplainer() {
  return (
    <section className="mt-12 space-y-4 text-sm text-almi-text" id="scoring">
      <h2 className="text-xl font-semibold text-almi-ink">How the Staatsexamen NT2 is marked</h2>
      <ul className="list-disc space-y-1.5 pl-5">
        {NT2_SCORING.map((f) => <li key={f.text}><FactLine fact={f} /></li>)}
      </ul>
      <p>
        Our mocks do not turn your answers into an official score. You see how many you had right, and an AI estimate for
        writing and speaking.
      </p>
      <h2 className="pt-2 text-xl font-semibold text-almi-ink">The KNM exam since 1 July 2025</h2>
      <ul className="list-disc space-y-1.5 pl-5">
        {KNM_FACTS.map((f) => <li key={f.text}><FactLine fact={f} /></li>)}
        <li>{KNM_COUNT_NOTE}</li>
      </ul>
      <p className="text-xs text-almi-text-muted">Checked on the official pages on {FACTS_CHECKED}.</p>
    </section>
  );
}
