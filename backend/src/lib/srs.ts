import type { SrsRating, VocabDTO } from "./types.js";

export function applySrsReview(item: VocabDTO, rating: SrsRating): VocabDTO {
  const now = new Date();
  let ease = item.srsEase || 2.5;
  let interval = item.srsInterval || 0;
  let reps = item.srsReps || 0;

  if (rating === 1) {
    ease = Math.max(1.3, ease - 0.2);
    const next = new Date(now.getTime() + 10 * 60 * 1000);
    return {
      ...item,
      srsEase: Number(ease.toFixed(2)),
      srsInterval: 0,
      srsReps: 0,
      status: "learning",
      lastReviewedAt: now.toISOString(),
      nextReviewAt: next.toISOString(),
    };
  }

  if (rating === 2) {
    reps = Math.max(1, reps);
    interval = interval <= 1 ? 1 : Math.round(interval * 1.2);
    ease = Math.max(1.3, ease - 0.15);
  } else if (rating === 3) {
    if (reps === 0) interval = 1;
    else if (reps === 1) interval = 4;
    else interval = Math.round(interval * ease);
    reps += 1;
  } else {
    if (reps === 0) interval = 3;
    else if (reps === 1) interval = 7;
    else interval = Math.round(interval * ease * 1.3);
    reps += 1;
    ease = Math.min(3.2, ease + 0.15);
  }

  const next = new Date(now.getTime() + interval * 24 * 60 * 60 * 1000);
  return {
    ...item,
    srsEase: Number(ease.toFixed(2)),
    srsInterval: interval,
    srsReps: reps,
    status: interval >= 7 ? "mastered" : "learning",
    lastReviewedAt: now.toISOString(),
    nextReviewAt: next.toISOString(),
  };
}

export function getTodayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

export function computeStreak(
  logs: Array<{ studied_date: string; cards_reviewed: number; lessons_completed: number; minutes_spent: number }>
): number {
  const active = new Set(
    logs
      .filter((l) => l.cards_reviewed > 0 || l.lessons_completed > 0 || l.minutes_spent > 0)
      .map((l) => l.studied_date)
  );
  if (active.size === 0) return 0;

  let streak = 0;
  const cursor = new Date();
  if (!active.has(getTodayKey())) cursor.setDate(cursor.getDate() - 1);

  while (true) {
    const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(cursor.getDate()).padStart(2, "0")}`;
    if (!active.has(key)) break;
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}
