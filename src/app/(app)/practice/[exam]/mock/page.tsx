// RR-442 (owner, 17 Dec) · the old fixed mock is RETIRED. It showed the same 6 or 2 items per skill to everyone, had
// no clock, and its card called it a "Full timed mock". Old links and bookmarks go to the new timed mocks:
// NT2 Programma I/II → their Staatsexamen NT2-style mock; the Inburgering exams → the KNM-style mock (/mock lists all).
import { notFound, permanentRedirect } from "next/navigation";
import { examBySlug } from "@/lib/nl/registry";
import { mockFormBySlug } from "@/lib/nl/mock-a";

export default async function RetiredMockPage({ params }: { params: Promise<{ exam: string }> }) {
  const exam = examBySlug((await params).exam);
  if (!exam) notFound();
  permanentRedirect(mockFormBySlug(exam.slug) ? `/mock/${exam.slug}` : "/mock/knm");
}
