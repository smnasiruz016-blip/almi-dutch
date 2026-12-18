// AI grading for the gated productive skills (Writing / Speaking). Sends the task
// + the learner's written answer to Sonnet and returns an HONEST practice
// readiness band (CLEAR / BORDERLINE / BELOW) with constructive, level-aware
// feedback against the exam's own criteria — never an official CvTE or DUO result.
//
// Graceful degradation: if ANTHROPIC_API_KEY is not yet provisioned the route
// returns { ok: true, available: false } (HTTP 200) so the client falls back to
// the honest self-rating flow instead of surfacing a 500.

import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { hasPaidAccess } from "@/lib/billing/plans";
import { aiGate, lockedCopy } from "@/lib/billing/free-access";
import { isTasteActive } from "@/lib/billing/taste";
import { prisma } from "@/lib/prisma";
import { getAnthropicClient, recordCost } from "@/lib/ai/anthropic-client";
import { MODELS } from "@/lib/ai/models";
import { getItemById } from "@/lib/nl/items";
import { MIN_GRADE_CHARS, gradableLength } from "@/lib/nl/word-count";
// ONE prompt assembly, shared with anything that needs to reason about this grader.
// Rebuilding it elsewhere would prove a grader that does not ship.
import { buildGradePrompt, parseFeedback } from "@/lib/nl/productive-prompt";
import type { AiFeedback } from "@/lib/nl/productive-prompt";

export const runtime = "nodejs";
export const maxDuration = 60;

/** EVERYTHING THE CLIENT MAY SAY. Two fields: which task, and what the learner wrote.
 *
 *  This interface used to carry exam, skill, taskType, cefr, title, prompt AND criteria,
 *  and the route graded against all of them. That made the browser the authority on the
 *  standard it was being judged by: a caller could send a B1 Inburgering letter with
 *  `cefr: "A1"` and a rewritten criteria list, and the model would faithfully return a
 *  CLEAR band against the easier standard. Nothing in the response would look wrong —
 *  the feedback would be fluent, specific and confidently addressed to the level it had
 *  been handed. That is the failure mode that matters here: not a crash, a plausible
 *  wrong verdict, which a learner has no way to detect and every reason to believe.
 *
 *  The task now comes from the server-loaded item, keyed by id. The client cannot state
 *  the standard, only the answer. */
interface GradeBody {
  itemId?: string;
  response?: string;
}

function keyAvailable(): boolean {
  const k = process.env.ANTHROPIC_API_KEY;
  return !!k && k.length >= 20 && k !== "TODO_FOUNDER_PROVIDES";
}

export async function POST(req: Request): Promise<NextResponse> {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "Not authenticated" }, { status: 401 });
  }

  // Productive AI feedback is the paid value (owner + comp bypass live inside). RR-397: a free account (48 hours, no card) also
  // gets ONE AI-scored Writing and ONE AI-scored Speaking, within today's free-AI budget; that door is checked below, once the
  // server-loaded item says which kind this is. Not paid and not inside the free 48 hours: refused here, as before.
  if (!hasPaidAccess(user) && !isTasteActive(user)) {
    const c = lockedCopy(user);
    return NextResponse.json({ ok: false, error: `${c.title}. ${c.line}`, upgradeUrl: "/pricing" }, { status: 402 });
  }

  let body: GradeBody;
  try {
    body = (await req.json()) as GradeBody;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid body" }, { status: 400 });
  }

  const response = (body.response ?? "").trim();
  // RR-458b D2: the floor counts real words only, so "— — — — — — — — — — —" is not a gradable answer
  if (gradableLength(response) < MIN_GRADE_CHARS) {
    return NextResponse.json(
      { ok: false, error: "Write a fuller answer before requesting feedback." },
      { status: 400 },
    );
  }

  // Key not provisioned yet → tell the client to fall back to self-rating.
  if (!keyAvailable()) {
    return NextResponse.json({ ok: true, available: false });
  }

  // ── SERVER-AUTHORITATIVE: the task is loaded by id, never taken from the body ──
  // getItemById reads the same bundles the runner serves, so the level, criteria, task
  // text and examiner persona all derive from authored content rather than from a
  // request anyone can shape.
  const itemId = (body.itemId ?? "").trim();
  if (!itemId) {
    return NextResponse.json({ ok: false, error: "Missing itemId" }, { status: 400 });
  }
  const item = getItemById(itemId);
  if (!item) {
    return NextResponse.json({ ok: false, error: "Unknown item" }, { status: 404 });
  }

  // RR-397: the free door. "Used" = an AI scoring this account already RECEIVED, read from AICostLedger (a successful
  // nl.grade.productive.<kind> row is written only after the model answered). RR-399: the ledger count stays (it is correct and
  // simple); the real guard against two requests at once is the atomic FreeAiUse claim inside aiGate().
  const kind = item.skill === "SPEAKING" ? "SPEAKING" : "WRITING";
  const feature = `nl.grade.productive.${kind.toLowerCase()}`;
  const gate = await aiGate(user, kind, () =>
    prisma.aICostLedger.count({ where: { userId: user.id, feature, success: true } }),
  );
  if (!gate.ok) return NextResponse.json(gate.body, { status: gate.status });

  const { system, user: userMsg } = buildGradePrompt(item, response);

  let feedback: AiFeedback | null = null;
  try {
    const client = getAnthropicClient();
    const msg = await client.messages.create({
      model: MODELS.SONNET,
      max_tokens: 700,
      temperature: 0.2,
      system,
      messages: [{ role: "user", content: userMsg }],
    });

    await recordCost({
      userId: user.id,
      feature,
      model: MODELS.SONNET,
      usage: {
        inputTokens: msg.usage.input_tokens,
        outputTokens: msg.usage.output_tokens,
      },
      success: true,
    });

    const text = msg.content
      .map((b) => (b.type === "text" ? b.text : ""))
      .join("");
    feedback = parseFeedback(text);
  } catch (e) {
    await recordCost({
      userId: user.id,
      feature,
      model: MODELS.SONNET,
      usage: { inputTokens: 0, outputTokens: 0 },
      success: false,
      errorMessage: e instanceof Error ? e.message : String(e),
    });
    // RR-399 A3: the learner received nothing, so the free use is given back.
    await gate.release();
    // Fall back to self-rating rather than 500 on a transient model error.
    return NextResponse.json({ ok: true, available: false });
  }

  if (!feedback) {
    await gate.release(); // RR-399 A3: no usable feedback, so the free use is given back
    return NextResponse.json({ ok: true, available: false });
  }

  // Persistence uses the VALIDATED id, not a raw body field: by this point itemId has
  // resolved to a real served item, so the attempt row cannot record an id the bank
  // does not have. (Under the old shape the client never sent one at all, so this
  // branch was dead code and no productive attempt was ever recorded.)
  try {
    await prisma.dutchAttempt.create({
      data: {
        userId: user.id,
        itemId,
        status: "EVALUATED",
        response: { text: response } as object,
        aiFeedback: feedback as unknown as object,
        readiness: feedback.band,
        submittedAt: new Date(),
      },
    });
  } catch (e) {
    // RR-399 A1: the attempt now saves (no foreign key to the empty item table). The learner still gets the feedback if the
    // database fails, but the failure is logged loudly, never swallowed.
    console.error("[nl/grade] DutchAttempt insert FAILED: the learner's history did not save", e);
  }

  return NextResponse.json({ ok: true, available: true, ...feedback });
}
