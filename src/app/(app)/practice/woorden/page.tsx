// RR-484 · the word trainer (free for every signed-in learner). The words are original AlmiDutch material.
import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { WordTrainer, type Word } from "@/components/nl/WordTrainer";
import woorden from "@/data/woorden.json";

export const metadata: Metadata = { title: "Dutch word trainer" };

export default async function WordsPage() {
  await requireUser();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep"><Link href="/practice" className="hover:underline">Choose a test</Link></p>
        <h1 className="mt-1 text-3xl font-semibold text-almi-ink">Word trainer</h1>
        <p className="mt-2 text-sm text-almi-text">
          {woorden.length} words for work, daily life and KNM, each in a sentence. Pick the meaning; a word you miss comes back.
        </p>
      </header>
      <WordTrainer words={woorden as Word[]} />
    </div>
  );
}
