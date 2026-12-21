import type { Metadata } from "next";
import Link from "next/link";
import { BySignIn } from "@/components/BySignIn";
import { InburgeringRoutes } from "@/components/nl/InburgeringRoutes";
import { LAW, NATURALISATION, ROUTES } from "@/lib/nl/law";

const BAND_BTN =
  "mt-4 inline-flex min-h-[48px] items-center justify-center rounded-full bg-almi-coral px-7 py-3 text-base font-semibold text-almi-ink hover:bg-almi-coral-deep";

// Honest requirements explainer: which inburgering law, route and level apply (RR-484: the 2021 law has three routes, so
// "B1 from 2022, A2 otherwise" was too simple; the checked sentences come from lib/nl/law.ts), and how to PREPARE for it. Framed as
// honest preparation — never as beating or getting around DUO/IND. ISR.
export const revalidate = false;

const SITE = "https://almidutch.almiworld.com";
const PATH = "/requirements/netherlands/b1-inburgering-timeline";

export const metadata: Metadata = {
  title: { absolute: "A2 or B1 for inburgering? Laws, routes and levels explained | AlmiDutch" },
  description:
    "Which Dutch do you need for inburgering, A2 or B1? It depends on which law applies and on your route: B1 route, education route, Z-route, or the switch from B1 to A2. Each rule with its official page.",
  alternates: { canonical: PATH },
  openGraph: {
    title: "A2 or B1 for inburgering: laws, routes and levels",
    description:
      "The two laws, the three routes and the switch from B1 to A2, each with its official page.",
  },
};

const FAQ = [
  {
    q: "Do I need A2 or B1 Dutch for inburgering?",
    a: `${LAW.which.text} ${LAW.law2013.text} ${LAW.law2021.text} ${ROUTES[3].fact.text}`,
  },
  {
    q: "What changed on 1 January 2022?",
    a: `${LAW.law2021.text} There are three routes: the B1 route, the education route (onderwijsroute) and the Z-route. ${LAW.map.text}`,
  },
  {
    q: "Is passing inburgering enough for a residence permit or naturalisatie?",
    a: NATURALISATION,
  },
  {
    q: "How does AlmiDutch help?",
    a: "AlmiDutch is honest practice, not the official exam. You practise the four language skills (Reading, Listening, Writing, Speaking) and KNM at A2 or B1, sit timed mocks, and get a per-skill readiness band (Clear or Borderline) against the real task criteria — an estimate to guide your prep, never an official CvTE/DUO result.",
  },
];

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
};

export default function Page() {
  return (
    <main className="bg-almi-bg text-almi-text">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />

      <div className="mx-auto max-w-3xl px-6 py-12">
        <nav aria-label="Breadcrumb" className="mb-6 text-xs text-almi-text-muted">
          <ol className="flex flex-wrap items-center gap-1">
            <li><Link href="/" className="hover:text-almi-coral">Home</Link></li>
            <li className="flex items-center gap-1"><span aria-hidden>/</span><Link href="/exams" className="hover:text-almi-coral">Dutch exams</Link></li>
            <li className="flex items-center gap-1"><span aria-hidden>/</span><span>Inburgering: A2 or B1?</span></li>
          </ol>
        </nav>

        <header>
          <p className="text-sm font-bold uppercase tracking-widest text-almi-accent-deep">Requirements · Netherlands</p>
          <h1 className="mt-2 text-3xl font-semibold leading-tight text-almi-ink sm:text-4xl">
            A2 or B1 for inburgering? It depends on the law and your route.
          </h1>
          <p className="mt-3 text-base text-almi-text">
            The Dutch you need for inburgering isn&apos;t the same for everyone. First comes the law: it depends on when you came
            to the Netherlands. Under the newer law, your route decides the rest.
          </p>
        </header>

        <section className="mt-8">
          <InburgeringRoutes a2 />
        </section>

        <section className="mt-10">
          <h2 className="text-xl font-semibold text-almi-ink">How to prepare — honestly</h2>
          <p className="mt-3 text-base text-almi-text">
            Whichever route applies, the preparation is the same shape: get comfortable with the four language skills —
            Reading, Listening, Writing and Speaking — plus <strong>KNM</strong> (Knowledge of Dutch Society). AlmiDutch lets you practise
            all of them at A2 or B1, with ONA practice for people under the 2013 law, and shows an honest per-skill readiness band (Clear or Borderline) against the real task criteria — an
            estimate to guide your prep, never an official CvTE or DUO result.
          </p>
        </section>

        <section className="mt-10 rounded-2xl border border-almi-bg-peach bg-almi-paper p-6 text-center shadow-sm">
          <p className="text-base font-semibold text-almi-ink">Practise the four skills and KNM at your level.</p>
          {/* RR-495: the offer only to a signed-out visitor */}
          <BySignIn
            signedOut={
              <>
                <Link href="/signup" className={BAND_BTN}>Try free for 48 hours, no card</Link>
                <p className="mt-3 text-xs text-almi-text-muted">Then $12/month · cancel anytime</p>
              </>
            }
            signedIn={<Link href="/practice" className={BAND_BTN}>Go to your practice</Link>}
          />
        </section>

        <section className="mt-10 rounded-2xl border border-almi-accent/40 bg-almi-accent/10 p-5">
          <p className="text-sm text-almi-ink">
            <strong>Always confirm your own requirement with DUO / IND.</strong> Integration and residency rules change,
            and only the official authorities can tell you which level and conditions apply to your situation. AlmiDutch
            helps you prepare — it doesn&apos;t decide or replace the official process.
          </p>
        </section>

        <section className="mt-10">
          <h2 className="text-xl font-semibold text-almi-ink">Questions</h2>
          <dl className="mt-4 space-y-4">
            {FAQ.map((f) => (
              <div key={f.q} className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-5">
                <dt className="font-semibold text-almi-ink">{f.q}</dt>
                <dd className="mt-1 text-sm text-almi-text">{f.a}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="mt-10">
          <h2 className="text-lg font-semibold text-almi-ink">Related</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            <li><Link href="/exams/inburgering-a2" className="inline-block rounded-full border border-almi-bg-peach bg-almi-paper px-3 py-1.5 text-sm text-almi-ink hover:border-almi-coral">Inburgering (A2) guide</Link></li>
            <li><Link href="/exams/inburgering-b1" className="inline-block rounded-full border border-almi-bg-peach bg-almi-paper px-3 py-1.5 text-sm text-almi-ink hover:border-almi-coral">Inburgering (B1) guide</Link></li>
            <li><Link href="/exams" className="inline-block rounded-full border border-almi-bg-peach bg-almi-paper px-3 py-1.5 text-sm text-almi-ink hover:border-almi-coral">All Dutch exams</Link></li>
          </ul>
        </section>
      </div>
    </main>
  );
}
