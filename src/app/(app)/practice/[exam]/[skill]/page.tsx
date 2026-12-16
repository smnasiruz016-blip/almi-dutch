// Runner page for one exam + skill. Server component: authenticates, applies the
// skill-split guard (productive skills require paid access), loads a deterministic
// practice set, and renders the objective runner or the productive composer.

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { hasPracticeAccess } from "@/lib/billing/free-access";
import { FreeTimeBanner } from "@/components/FreeTimeBanner";
import { examBySlug, SKILL_LABELS } from "@/lib/nl/registry";
import { isFreeSkill } from "@/lib/nl/types";
import type { DutchSkill } from "@/lib/nl/types";
import { pickPracticeFor, practiceDay, stableItemId } from "@/lib/nl/items";
import { PracticeRunner } from "@/components/nl/PracticeRunner";
import { ProductiveComposer } from "@/components/nl/ProductiveComposer";

export default async function SkillRunnerPage({
  params,
  searchParams,
}: {
  params: Promise<{ exam: string; skill: string }>;
  searchParams: Promise<{ set?: string }>;
}) {
  const user = await requireUser();
  const { exam: examSlug, skill: skillParam } = await params;

  const exam = examBySlug(examSlug);
  if (!exam) notFound();

  const skill = exam.skills.find(
    (s) => s.toLowerCase() === skillParam.toLowerCase(),
  ) as DutchSkill | undefined;
  if (!skill) notFound();

  // SKILL-SPLIT GUARD: objective skills (Reading/Listening/KNM) are free to taste;
  // productive skills (Writing/Speaking/ONA) require paid access, or the free 48 hours (no card, RR-397).
  if (!isFreeSkill(skill) && !hasPracticeAccess(user)) {
    redirect("/account");
  }

  const label = SKILL_LABELS[skill];
  const objective = isFreeSkill(skill);
  // RR-442: a set of its own for each learner, changing daily and on "Next set" (pickPracticeFor), so every item of
  // the bank can appear. It used to be the same first 8 (or 4) items for everyone.
  const setNo = Math.min(999, Math.max(0, Number.parseInt((await searchParams).set ?? "0", 10) || 0));
  const items = pickPracticeFor(exam.exam, skill, objective ? 8 : 4, user.id, practiceDay() + setNo);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep">
          <Link href="/practice" className="hover:underline">
            Choose a test
          </Link>{" "}
          ·{" "}
          <Link href={`/practice/${exam.slug}`} className="hover:underline">
            {exam.name}
          </Link>
        </p>
        <h1 className="mt-1 text-3xl font-semibold text-almi-ink">{label.en}</h1>
        <p className="mt-1 text-sm text-almi-text-muted">{label.nl}</p>
      </header>

      {!objective && <FreeTimeBanner user={user} ai={skill === "SPEAKING" ? "SPEAKING" : "WRITING"} />}

      {items.length === 0 ? (
        <div className="rounded-2xl border border-almi-accent/40 bg-almi-accent/10 px-4 py-6 text-sm text-almi-ink">
          No practice items are available for this skill yet. Content is being added — check back
          soon.
        </div>
      ) : objective ? (
        <PracticeRunner key={`${practiceDay()}-${setNo}`}
          examName={exam.name}
          skill={skill}
          goalCefr={exam.goalCefr}
          items={items.map((it) => ({
            // The id replaces the answer key. The runner posts it back and the server
            // re-loads the item to mark against its own key, so nothing on this page
            // tells the browser what the right answer is.
            id: stableItemId(it),
            title: it.title,
            prompt: it.prompt,
            exam: it.exam,
            skill: it.skill,
            taskType: it.taskType,
            cefr: it.cefr,
            payload: it.payload,
            maxPoints: it.maxPoints,
          }))}
        />
      ) : (
        <ProductiveComposer key={`${practiceDay()}-${setNo}`}
          examName={exam.name}
          skill={skill}
          items={items.map((it) => ({
            id: stableItemId(it),
            title: it.title,
            prompt: it.prompt,
            exam: it.exam,
            skill: it.skill,
            taskType: it.taskType,
            cefr: it.cefr,
            payload: it.payload,
          }))}
        />
      )}

      {items.length > 0 ? (
        <Link
          href={`/practice/${exam.slug}/${skillParam}?set=${setNo + 1}`}
          className="inline-block text-sm font-semibold text-almi-coral hover:underline"
        >
          Next set →
        </Link>
      ) : null}

      <p className="text-xs text-almi-text-muted">
        Original to AlmiDutch. Every readout is a practice estimate, not an official CvTE or
        DUO result.
      </p>
    </div>
  );
}
