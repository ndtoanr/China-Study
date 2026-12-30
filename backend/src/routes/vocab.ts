import { Router } from "express";
import { bumpStudyLog, db, mapVocabRow } from "../db.js";
import { scheduleCloudBackup } from "../cloud-sync.js";
import { applySrsReview } from "../lib/srs.js";
import type { SrsRating } from "../lib/types.js";

export const vocabRouter = Router();

vocabRouter.get("/", (req, res) => {
  const lessonId = req.query.lessonId ? String(req.query.lessonId) : null;
  const dueOnly = req.query.due === "1";

  let rows: Record<string, unknown>[];
  if (lessonId) {
    rows = db
      .prepare("SELECT * FROM vocabulary WHERE lesson_id = ? ORDER BY id ASC")
      .all(lessonId) as Record<string, unknown>[];
  } else if (dueOnly) {
    rows = db
      .prepare("SELECT * FROM vocabulary WHERE next_review_at <= ? ORDER BY next_review_at ASC")
      .all(new Date().toISOString()) as Record<string, unknown>[];
  } else {
    rows = db
      .prepare("SELECT * FROM vocabulary ORDER BY level ASC, lesson_id ASC, id ASC")
      .all() as Record<string, unknown>[];
  }
  res.json({ ok: true, data: rows.map(mapVocabRow) });
});

vocabRouter.post("/", (req, res) => {
  const b = req.body || {};
  const id = b.id || `v-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO vocabulary (
      id, lesson_id, level, hanzi, pinyin, meaning_vi, pos,
      example_hanzi, example_pinyin, example_vi, next_review_at, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new')
  `).run(
    id,
    b.lessonId,
    b.level || "HSK1",
    b.hanzi || "",
    b.pinyin || "",
    b.meaningVi || "",
    b.pos || "",
    b.exampleHanzi || "",
    b.examplePinyin || "",
    b.exampleVi || "",
    now
  );

  const saved = db.prepare("SELECT * FROM vocabulary WHERE id = ?").get(id) as Record<
    string,
    unknown
  >;
  res.status(201).json({ ok: true, data: mapVocabRow(saved) });
});

vocabRouter.patch("/:id", (req, res) => {
  const existing = db.prepare("SELECT * FROM vocabulary WHERE id = ?").get(req.params.id) as
    | Record<string, unknown>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: "Không tìm thấy từ vựng." });
    return;
  }
  const b = req.body || {};
  db.prepare(`
    UPDATE vocabulary SET
      hanzi = ?, pinyin = ?, meaning_vi = ?, pos = ?,
      example_hanzi = ?, example_pinyin = ?, example_vi = ?, status = ?
    WHERE id = ?
  `).run(
    b.hanzi ?? existing.hanzi,
    b.pinyin ?? existing.pinyin,
    b.meaningVi ?? existing.meaning_vi,
    b.pos ?? existing.pos,
    b.exampleHanzi ?? existing.example_hanzi,
    b.examplePinyin ?? existing.example_pinyin,
    b.exampleVi ?? existing.example_vi,
    b.status ?? existing.status,
    req.params.id
  );
  const updated = db.prepare("SELECT * FROM vocabulary WHERE id = ?").get(req.params.id) as Record<
    string,
    unknown
  >;
  res.json({ ok: true, data: mapVocabRow(updated) });
});

vocabRouter.post("/:id/review", (req, res) => {
  const existing = db.prepare("SELECT * FROM vocabulary WHERE id = ?").get(req.params.id) as
    | Record<string, unknown>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: "Không tìm thấy từ vựng." });
    return;
  }
  const rating = Math.max(1, Math.min(4, Number(req.body?.rating) || 3)) as SrsRating;
  const next = applySrsReview(mapVocabRow(existing), rating);

  db.prepare(`
    UPDATE vocabulary SET
      srs_ease = ?, srs_interval = ?, srs_reps = ?,
      next_review_at = ?, last_reviewed_at = ?, status = ?
    WHERE id = ?
  `).run(
    next.srsEase,
    next.srsInterval,
    next.srsReps,
    next.nextReviewAt,
    next.lastReviewedAt || null,
    next.status,
    req.params.id
  );
  bumpStudyLog({ cards: 1, minutes: 1 });
  scheduleCloudBackup();

  res.json({ ok: true, data: next });
});

vocabRouter.delete("/:id", (req, res) => {
  db.prepare("DELETE FROM vocabulary WHERE id = ?").run(req.params.id);
  res.json({ ok: true });
});
