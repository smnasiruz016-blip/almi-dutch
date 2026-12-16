// The stable, content-derived item id (moved here from items.ts in RR-442, unchanged, so that items.ts and mock-a.ts
// can both use it without importing each other). See items.ts for why the id hashes track|exam|skill|title.
import type { DutchExam, DutchSkill, DutchTrack } from "./types";

/** Deterministic stable string hash → 32-bit int (FNV-1a). */
export function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Stable, content-derived id for a bundle item — the handle the client posts back. */
export function stableItemId(it: { track: DutchTrack; exam: DutchExam; skill: DutchSkill; title: string }): string {
  return hashSeed(`${it.track}|${it.exam}|${it.skill}|${it.title}`).toString(36);
}
