import { Router } from "express";
import { bumpStudyLog, db, mapLessonRow, mapVocabRow } from "../db.js";
import { scheduleCloudBackup } from "../cloud-sync.js";
import type { LessonProgress } from "../lib/types.js";

export const lessonsRouter = Router();

lessonsRouter.get("/", (req, res) => {
  const level = req.query.level ? String(req.query.level) : null;
  const rows = level
    ? (db
        .prepare("SELECT * FROM lessons WHERE level = ? ORDER BY lesson_number ASC")
        .all(level) as Record<string, unknown>[])
    : (db
        .prepare("SELECT * FROM lessons ORDER BY level ASC, lesson_number ASC")
        .all() as Record<string, unknown>[]);
  res.json({ ok: true, data: rows.map(mapLessonRow) });
});

lessonsRouter.get("/:id", (req, res) => {
  const row = db.prepare("SELECT * FROM lessons WHERE id = ?").get(req.params.id) as
    | Record<string, unknown>
    | undefined;
  if (!row) {
    res.status(404).json({ error: "Không tìm thấy bài học." });
    return;
  }
  const vocabRows = db
    .prepare("SELECT * FROM vocabulary WHERE lesson_id = ? ORDER BY id ASC")
    .all(req.params.id) as Record<string, unknown>[];
  res.json({
    ok: true,
    data: { ...mapLessonRow(row), vocab: vocabRows.map(mapVocabRow) },
  });
});

lessonsRouter.post("/", (req, res) => {
  const b = req.body || {};
  const now = new Date().toISOString();
  const level = b.level || "HSK1";
  const lessonNumber = Math.max(1, Number(b.lessonNumber) || 1);
  const id = b.id || `${String(level).toLowerCase()}-lesson-${lessonNumber}-${Date.now()}`;

  db.prepare(`
    INSERT INTO lessons (
      id, level, lesson_number, title, chinese_title, summary, source_pages,
      textbook_audio_url, textbook_audio_name, workbook_audio_url, workbook_audio_name,
      writing_pdf_url, dialogue_json, grammar_json, exercises_json, progress_json,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      chinese_title = excluded.chinese_title,
      summary = excluded.summary,
      source_pages = COALESCE(excluded.source_pages, lessons.source_pages),
      dialogue_json = excluded.dialogue_json,
      grammar_json = excluded.grammar_json,
      exercises_json = excluded.exercises_json,
      updated_at = excluded.updated_at
  `).run(
    id,
    level,
    lessonNumber,
    b.title || `Bài ${lessonNumber}`,
    b.chineseTitle || `第${lessonNumber}课`,
    b.summary || "",
    b.sourcePages || null,
    b.textbookAudioUrl || null,
    b.textbookAudioName || null,
    b.workbookAudioUrl || null,
    b.workbookAudioName || null,
    b.writingPdfUrl || null,
    JSON.stringify(b.dialogue || []),
    JSON.stringify(b.grammar || []),
    JSON.stringify(b.exercises || []),
    JSON.stringify(b.progress || { textbook: false, audio: false, workbook: false, writing: false }),
    now,
    now
  );

  const saved = db.prepare("SELECT * FROM lessons WHERE id = ?").get(id) as Record<string, unknown>;
  scheduleCloudBackup();
  res.status(201).json({ ok: true, data: mapLessonRow(saved) });
});

lessonsRouter.patch("/:id", (req, res) => {
  const existing = db.prepare("SELECT * FROM lessons WHERE id = ?").get(req.params.id) as
    | Record<string, unknown>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: "Không tìm thấy bài học." });
    return;
  }
  const b = req.body || {};
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE lessons SET
      title = ?, chinese_title = ?, summary = ?, source_pages = ?,
      textbook_audio_url = ?, textbook_audio_name = ?,
      workbook_audio_url = ?, workbook_audio_name = ?,
      writing_pdf_url = ?, dialogue_json = ?, grammar_json = ?,
      exercises_json = ?, updated_at = ?
    WHERE id = ?
  `).run(
    String(b.title ?? existing.title ?? ""),
    String(b.chineseTitle ?? existing.chinese_title ?? ""),
    String(b.summary ?? existing.summary ?? ""),
    (b.sourcePages ?? existing.source_pages ?? null) as string | null,
    (b.textbookAudioUrl ?? existing.textbook_audio_url ?? null) as string | null,
    (b.textbookAudioName ?? existing.textbook_audio_name ?? null) as string | null,
    (b.workbookAudioUrl ?? existing.workbook_audio_url ?? null) as string | null,
    (b.workbookAudioName ?? existing.workbook_audio_name ?? null) as string | null,
    (b.writingPdfUrl ?? existing.writing_pdf_url ?? null) as string | null,
    b.dialogue ? JSON.stringify(b.dialogue) : String(existing.dialogue_json || "[]"),
    b.grammar ? JSON.stringify(b.grammar) : String(existing.grammar_json || "[]"),
    b.exercises ? JSON.stringify(b.exercises) : String(existing.exercises_json || "[]"),
    now,
    req.params.id
  );

  const updated = db.prepare("SELECT * FROM lessons WHERE id = ?").get(req.params.id) as Record<
    string,
    unknown
  >;
  scheduleCloudBackup();
  res.json({ ok: true, data: mapLessonRow(updated) });
});

lessonsRouter.post("/:id/progress", (req, res) => {
  const existing = db.prepare("SELECT * FROM lessons WHERE id = ?").get(req.params.id) as
    | Record<string, unknown>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: "Không tìm thấy bài học." });
    return;
  }
  const { key, value } = req.body as { key: keyof LessonProgress; value?: boolean };
  const prog: LessonProgress = JSON.parse(String(existing.progress_json || "{}"));
  const wasAll = prog.textbook && prog.audio && prog.workbook && prog.writing;
  prog[key] = value !== undefined ? Boolean(value) : !prog[key];
  const isAll = prog.textbook && prog.audio && prog.workbook && prog.writing;

  db.prepare("UPDATE lessons SET progress_json = ?, updated_at = ? WHERE id = ?").run(
    JSON.stringify(prog),
    new Date().toISOString(),
    req.params.id
  );
  if (!wasAll && isAll) {
    bumpStudyLog({ lessons: 1, minutes: 5 });
  }

  const updated = db.prepare("SELECT * FROM lessons WHERE id = ?").get(req.params.id) as Record<
    string,
    unknown
  >;
  scheduleCloudBackup();
  res.json({ ok: true, data: mapLessonRow(updated) });
});

lessonsRouter.post("/:id/quiz-score", (req, res) => {
  const existing = db.prepare("SELECT * FROM lessons WHERE id = ?").get(req.params.id) as
    | Record<string, unknown>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: "Không tìm thấy bài học." });
    return;
  }
  const score = Math.max(0, Math.min(100, Number(req.body?.score) || 0));
  const prog: LessonProgress = JSON.parse(String(existing.progress_json || "{}"));
  if (score >= 60) prog.workbook = true;

  db.prepare(
    "UPDATE lessons SET last_quiz_score = ?, progress_json = ?, updated_at = ? WHERE id = ?"
  ).run(score, JSON.stringify(prog), new Date().toISOString(), req.params.id);
  bumpStudyLog({ minutes: 5 });

  const updated = db.prepare("SELECT * FROM lessons WHERE id = ?").get(req.params.id) as Record<
    string,
    unknown
  >;
  scheduleCloudBackup();
  res.json({ ok: true, data: mapLessonRow(updated) });
});

lessonsRouter.delete("/:id", (req, res) => {
  db.prepare("DELETE FROM lessons WHERE id = ?").run(req.params.id);
  scheduleCloudBackup();
  res.json({ ok: true });
});
