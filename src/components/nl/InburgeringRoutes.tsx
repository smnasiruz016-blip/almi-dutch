// RR-484 · the two laws and the three routes, in the sentences of lib/nl/law.ts, each with the official page it comes from.
import { A2_FACTS, FACTS_CHECKED, LAW, ROUTES, type Fact } from "@/lib/nl/law";

export function FactLine({ fact }: { fact: Fact }) {
  return (
    <>
      {fact.text}{" "}
      <a href={fact.url} target="_blank" rel="noopener noreferrer" className="whitespace-nowrap text-xs text-almi-coral hover:underline">Official page</a>
    </>
  );
}

export function InburgeringRoutes({ a2 = false }: { a2?: boolean }) {
  return (
    <div className="space-y-4 text-sm text-almi-text">
      <p className="text-base text-almi-ink">{LAW.which.text}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-5">
          <p className="font-semibold text-almi-ink">Before 1 January 2022: the 2013 law</p>
          <p className="mt-2"><FactLine fact={LAW.law2013} /></p>
          <p className="mt-2"><FactLine fact={LAW.mapA2} /></p>
        </div>
        <div className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-5">
          <p className="font-semibold text-almi-ink">On or after 1 January 2022: the 2021 law</p>
          <p className="mt-2"><FactLine fact={LAW.law2021} /></p>
          <p className="mt-2"><FactLine fact={LAW.map} /></p>
          <p className="mt-2"><FactLine fact={LAW.mapFree} /></p>
        </div>
      </div>
      <p className="text-base font-semibold text-almi-ink">The three routes under the 2021 law</p>
      <ul className="grid gap-4 sm:grid-cols-2">
        {ROUTES.map((r) => (
          <li key={r.name} className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-5">
            <p className="font-semibold text-almi-ink">{r.name}</p>
            <p className="mt-2"><FactLine fact={r.fact} /></p>
          </li>
        ))}
      </ul>
      <p className="rounded-2xl border border-almi-accent/40 bg-almi-accent/10 p-5 text-almi-ink">
        <FactLine fact={LAW.b1IsNt2} /> <FactLine fact={LAW.noSeparateB1} />
      </p>
      {a2 ? A2_FACTS.map((f) => <p key={f.text}><FactLine fact={f} /></p>) : null}
      <p className="text-xs text-almi-text-muted">Checked on the official pages on {FACTS_CHECKED}. Your own situation is decided by your municipality and DUO.</p>
    </div>
  );
}
