import { Router } from "express";
import { db } from "../db.js";
import { computeStreak, getTodayKey } from "../lib/srs.js";

export const statsRouter = Router();

statsRouter.get("/", (_req, res) => {
  const now = new Date().toISOString();
  const dueRow = db
    .prepare("SELECT COUNT(*) as c FROM vocabulary WHERE next_review_at <= ?")
    .get(now) as { c: number };
  const masteredRow = db
    .prepare("SELECT COUNT(*) as c FROM vocabulary WHERE status = 'mastered'")
    .get() as { c: number };
  const docRow = db.prepare("SELECT COUNT(*) as c FROM documents").get() as { c: number };
  const logs = db
    .prepare("SELECT * FROM study_logs ORDER BY studied_date DESC LIMIT 120")
    .all() as Array<{
    studied_date: string;
    cards_reviewed: number;
    lessons_completed: number;
    minutes_spent: number;
  }>;

  const today = logs.find((l) => l.studied_date === getTodayKey());
  res.json({
    ok: true,
    dueCount: dueRow.c,
    masteredCount: masteredRow.c,
    documentCount: docRow.c,
    streak: computeStreak(logs),
    today: {
      cardsReviewed: today?.cards_reviewed || 0,
      lessonsCompleted: today?.lessons_completed || 0,
      minutesSpent: today?.minutes_spent || 0,
    },
  });
});
