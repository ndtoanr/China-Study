import type { SrsRating, StudyLog, VocabItem } from "./types";

/**
 * Thuật toán SM-2 (tương tự Anki) cho ôn tập từ vựng tiếng Trung ngắt quãng.
 * Hoàn toàn chạy offline & miễn phí.
 */
export function reviewVocabCard(item: VocabItem, rating: SrsRating): VocabItem {
  const now = new Date();
  let ease = item.srsEase || 2.5;
  let interval = item.srsInterval || 0;
  let reps = item.srsReps || 0;

  if (rating === 1) {
    // Quên -> học lại sớm (sau 10 phút)
    reps = 0;
    interval = 0;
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
    // Khó
    reps = Math.max(1, reps);
    interval = interval <= 1 ? 1 : Math.round(interval * 1.2);
    ease = Math.max(1.3, ease - 0.15);
  } else if (rating === 3) {
    // Tốt
    if (reps === 0) interval = 1;
    else if (reps === 1) interval = 4;
    else interval = Math.round(interval * ease);
    reps += 1;
  } else {
    // Dễ
    if (reps === 0) interval = 3;
    else if (reps === 1) interval = 7;
    else interval = Math.round(interval * ease * 1.3);
    reps += 1;
    ease = Math.min(3.2, ease + 0.15);
  }

  const next = new Date(now.getTime() + interval * 24 * 60 * 60 * 1000);
  const status: VocabItem["status"] = interval >= 7 ? "mastered" : "learning";

  return {
    ...item,
    srsEase: Number(ease.toFixed(2)),
    srsInterval: interval,
    srsReps: reps,
    status,
    lastReviewedAt: now.toISOString(),
    nextReviewAt: next.toISOString(),
  };
}

export function isCardDue(item: VocabItem): boolean {
  return new Date(item.nextReviewAt).getTime() <= Date.now();
}

export function formatNextInterval(item: VocabItem, rating: SrsRating): string {
  const preview = reviewVocabCard(item, rating);
  if (rating === 1) return "10 phút";
  if (preview.srsInterval === 1) return "1 ngày";
  if (preview.srsInterval < 30) return `${preview.srsInterval} ngày`;
  const months = Math.round(preview.srsInterval / 30);
  return `${months} tháng`;
}

export function getTodayKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function computeStreak(logs: StudyLog[]): number {
  const activeDates = new Set(
    logs
      .filter((l) => l.cardsReviewed > 0 || l.lessonsCompleted > 0 || l.minutesSpent > 0)
      .map((l) => l.date)
  );
  if (activeDates.size === 0) return 0;

  let streak = 0;
  const cursor = new Date();
  // If today has no activity yet, allow streak starting from yesterday
  if (!activeDates.has(getTodayKey())) {
    cursor.setDate(cursor.getDate() - 1);
  }

  while (true) {
    const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(cursor.getDate()).padStart(2, "0")}`;
    if (!activeDates.has(key)) break;
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return streak;
}
