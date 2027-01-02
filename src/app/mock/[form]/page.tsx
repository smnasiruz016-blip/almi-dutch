// RR-442 / RR-484 · one timed mock. Signed out: what the mock is, and sign in. Signed in without the paid plan: the unlock card
// (mocks are never part of the free 48 hours, as lib/billing/free-access.ts says). Paid: the runner, which receives the
// items WITHOUT keys, explanations, transcripts or model answers (toClientItem).
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { hasPaidAccess } from "@/lib/billing/plans";
import { LISTEN_READ_SECONDS, MOCK_FORMS, mockFormBySlug, mockItemsOf, toClientItem } from "@/lib/nl/mock-a";
import { A2_COUNT_NOTE, KNM_COUNT_NOTE } from "@/lib/nl/law";
import { MockARunner } from "@/components/nl/MockARunner";

export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return MOCK_FORMS.map((f) => ({ form: f.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ form: string }> }): Promise<Metadata> {
  const f = mockFormBySlug((await params).form);
  return f ? { title: `${f.name} · ${f.kind} · Form ${f.letter}`, description: `${f.name} · ${f.kind} · Form ${f.letter}: a timed practice test with original AlmiDutch tasks. Practice only, never a result of the real exam.`, alternates: { canonical: `/mock/${f.slug}` } } : {};
}

export default async function MockFormPage({ params }: { params: Promise<{ form: string }> }) {
  const form = mockFormBySlug((await params).form);
  if (!form) notFound();
  const user = await getCurrentUser();
  const items = mockItemsOf(form);
  const total = form.sections.reduce((n, s) => n + s.minutes, 0);

  return (
    <div className="flex flex-1 flex-col bg-almi-bg">
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
        <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep">
          <Link href="/mock" className="hover:underline">Mock tests</Link> · {form.name} · Form {form.letter}
        </p>
        <h1 className="mt-2 text-3xl font-semibold text-almi-ink">{form.kind} · Form {form.letter}</h1>
        <p className="mt-3 text-sm text-almi-text">
          {form.sections.length > 1 ? `${form.sections.length} timed parts` : "One timed part"}, {total} minutes in all. Raw results
          per part at the end, with explanations{form.exam !== "KNM" ? ", transcripts and model answers" : ""}. A practice mock,
          not an official result and not a pass or fail.
        </p>
        <ul className="mt-3 space-y-0.5 text-sm text-almi-text">
          {form.sections.map((s) => {
            const its = items.filter((i) => i.skill === s.skill);
            const q = its.reduce((n, i) => n + (i.payload.questions?.length ?? 0), 0);
            return (
              <li key={s.skill}>
                {s.labelNl} · {s.label}: {q ? `${q} questions` : `${its.length} tasks`}, {s.minutes} minutes
              </li>
            );
          })}
        </ul>
        {form.exam !== "KNM" ? (
          <p className="mt-3 text-xs text-almi-text-muted">
            Listening is audio with a drawing where the exam shows a film. You speak against the clock, can record yourself on
            your own device, and type what you said for AI feedback.{form.exam === "INBURGERING_A2" ? ` In the real exam, Schrijven is done on paper. ${A2_COUNT_NOTE}` : ""}
          </p>
        ) : (
          <p className="mt-3 text-xs text-almi-text-muted">{KNM_COUNT_NOTE}</p>
        )}

        <div className="mt-8">
          {!user ? (
            <div className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-6">
              <p className="font-semibold text-almi-ink">Sign in to sit the mock</p>
              <p className="mt-1 text-sm text-almi-text">The mock tests are part of AlmiDutch at $15/month. Cancel anytime.</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <Link href="/login" className="rounded-full bg-almi-coral px-5 py-2 font-semibold text-almi-ink">Log in</Link>
                <Link href="/pricing" className="rounded-full border border-almi-bg-peach px-5 py-2 font-semibold text-almi-ink">See pricing</Link>
              </div>
            </div>
          ) : !hasPaidAccess(user) ? (
            <div className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-6">
              <p className="font-semibold text-almi-ink">The mock tests are part of the $15/month plan</p>
              <p className="mt-1 text-sm text-almi-text">They are not part of the free 48 hours. Unlock them, with every practice skill, for $15/month.</p>
              <Link href="/pricing" className="mt-4 inline-block rounded-full bg-almi-coral px-5 py-2 font-semibold text-almi-ink">Unlock for $15/month</Link>
            </div>
          ) : (
            <MockARunner form={form} items={items.map(toClientItem)} readSeconds={LISTEN_READ_SECONDS} />
          )}
        </div>
      </main>
    </div>
  );
}
