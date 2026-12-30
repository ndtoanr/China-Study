import fs from "node:fs";
import path from "node:path";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { UPLOADS_DIR, db } from "./db.js";

const BUCKET = "materials";
let backupTimer: NodeJS.Timeout | null = null;
let backupInFlight = false;

export function getSupabaseClient(): SupabaseClient | null {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

export function isCloudConfigured(): boolean {
  return Boolean(
    (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim() &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim()
  );
}

/**
 * Tự động khôi phục toàn bộ dữ liệu từ Supabase vào SQLite khi Render Free vừa thức dậy.
 */
export async function restoreFromSupabaseIfNeeded(): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;

  try {
    const { data: cloudLessons, error } = await supabase
      .from("lessons")
      .select("*")
      .order("lesson_number", { ascending: true });
    if (error || !cloudLessons || cloudLessons.length === 0) return;

    const localCount = (db.prepare("SELECT COUNT(*) as c FROM lessons").get() as { c: number }).c;
    // Nếu SQLite đang trống hoặc chỉ có 3 bài mẫu mặc định thì nạp toàn bộ từ Supabase
    if (localCount > 3 && localCount >= cloudLessons.length) return;

    console.log(`☁️  Đang khôi phục ${cloudLessons.length} bài học từ Supabase về SQLite...`);
    const upsertLesson = db.prepare(`
      INSERT INTO lessons (
        id, level, lesson_number, title, chinese_title, summary, source_pages,
        textbook_audio_url, textbook_audio_name, workbook_audio_url, workbook_audio_name,
        writing_pdf_url, dialogue_json, grammar_json, exercises_json, progress_json,
        last_quiz_score, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        title = excluded.title,
        chinese_title = excluded.chinese_title,
        summary = excluded.summary,
        source_pages = excluded.source_pages,
        textbook_audio_url = excluded.textbook_audio_url,
        textbook_audio_name = excluded.textbook_audio_name,
        workbook_audio_url = excluded.workbook_audio_url,
        workbook_audio_name = excluded.workbook_audio_name,
        writing_pdf_url = excluded.writing_pdf_url,
        dialogue_json = excluded.dialogue_json,
        grammar_json = excluded.grammar_json,
        exercises_json = excluded.exercises_json,
        progress_json = excluded.progress_json,
        last_quiz_score = excluded.last_quiz_score,
        updated_at = excluded.updated_at
    `);

    for (const l of cloudLessons) {
      upsertLesson.run(
        l.id,
        l.level,
        l.lesson_number,
        l.title,
        l.chinese_title || "",
        l.summary || "",
        l.source_pages || null,
        l.textbook_audio_url || null,
        l.textbook_audio_name || null,
        l.workbook_audio_url || null,
        l.workbook_audio_name || null,
        l.writing_pdf_url || null,
        JSON.stringify(l.dialogue || []),
        JSON.stringify(l.grammar || []),
        JSON.stringify(l.exercises || []),
        JSON.stringify(l.progress || { textbook: false, audio: false, workbook: false, writing: false }),
        l.last_quiz_score ?? null,
        l.created_at || new Date().toISOString(),
        l.updated_at || new Date().toISOString()
      );
    }

    const { data: cloudVocab } = await supabase.from("vocabulary").select("*");
    if (cloudVocab && cloudVocab.length > 0) {
      const upsertVocab = db.prepare(`
        INSERT INTO vocabulary (
          id, lesson_id, level, hanzi, pinyin, meaning_vi, pos,
          example_hanzi, example_pinyin, example_vi,
          srs_ease, srs_interval, srs_reps, next_review_at, last_reviewed_at, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          srs_ease = excluded.srs_ease,
          srs_interval = excluded.srs_interval,
          srs_reps = excluded.srs_reps,
          next_review_at = excluded.next_review_at,
          last_reviewed_at = excluded.last_reviewed_at,
          status = excluded.status
      `);
      for (const v of cloudVocab) {
        upsertVocab.run(
          v.id,
          v.lesson_id,
          v.level,
          v.hanzi,
          v.pinyin,
          v.meaning_vi,
          v.pos || "",
          v.example_hanzi || "",
          v.example_pinyin || "",
          v.example_vi || "",
          v.srs_ease ?? 2.5,
          v.srs_interval ?? 0,
          v.srs_reps ?? 0,
          v.next_review_at || new Date().toISOString(),
          v.last_reviewed_at || null,
          v.status || "new"
        );
      }
    }

    const { data: cloudDocs } = await supabase.from("documents").select("*");
    if (cloudDocs && cloudDocs.length > 0) {
      const upsertDoc = db.prepare(`
        INSERT INTO documents (
          id, title, file_name, level, category, file_type, file_size,
          page_count, lesson_number, file_path, public_url, extracted_text, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          public_url = excluded.public_url,
          lesson_number = excluded.lesson_number,
          category = excluded.category
      `);
      for (const d of cloudDocs) {
        upsertDoc.run(
          d.id,
          d.title,
          d.file_name,
          d.level,
          d.category,
          d.file_type,
          d.file_size || 0,
          d.page_count ?? null,
          d.lesson_number ?? null,
          d.file_path || "",
          d.public_url || "",
          d.extracted_text || null,
          d.status || "ready",
          d.created_at || new Date().toISOString()
        );
      }
    }

    const { data: cloudLogs } = await supabase.from("study_logs").select("*");
    if (cloudLogs && cloudLogs.length > 0) {
      const upsertLog = db.prepare(`
        INSERT INTO study_logs (studied_date, cards_reviewed, lessons_completed, minutes_spent)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(studied_date) DO UPDATE SET
          cards_reviewed = excluded.cards_reviewed,
          lessons_completed = excluded.lessons_completed,
          minutes_spent = excluded.minutes_spent
      `);
      for (const s of cloudLogs) {
        upsertLog.run(s.studied_date, s.cards_reviewed, s.lessons_completed, s.minutes_spent);
      }
    }

    console.log("✅ Khôi phục dữ liệu Supabase hoàn tất!");
  } catch (err) {
    console.error("⚠️ Lỗi khôi phục từ Supabase:", err instanceof Error ? err.message : err);
  }
}

export async function pushTablesToSupabase(): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase || backupInFlight) return;
  backupInFlight = true;

  try {
    const lessons = db.prepare("SELECT * FROM lessons").all() as Record<string, unknown>[];
    if (lessons.length > 0) {
      const rows = lessons.map((l) => ({
        id: l.id,
        level: l.level,
        lesson_number: l.lesson_number,
        title: l.title,
        chinese_title: l.chinese_title,
        summary: l.summary,
        source_pages: l.source_pages,
        textbook_audio_url: l.textbook_audio_url,
        textbook_audio_name: l.textbook_audio_name,
        workbook_audio_url: l.workbook_audio_url,
        workbook_audio_name: l.workbook_audio_name,
        writing_pdf_url: l.writing_pdf_url,
        dialogue: JSON.parse(String(l.dialogue_json || "[]")),
        grammar: JSON.parse(String(l.grammar_json || "[]")),
        exercises: JSON.parse(String(l.exercises_json || "[]")),
        progress: JSON.parse(String(l.progress_json || "{}")),
        last_quiz_score: l.last_quiz_score,
        created_at: l.created_at,
        updated_at: l.updated_at,
      }));
      const { error } = await supabase.from("lessons").upsert(rows, { onConflict: "id" });
      if (error) throw new Error(`lessons: ${error.message}`);
    }

    const vocab = db.prepare("SELECT * FROM vocabulary").all() as Record<string, unknown>[];
    if (vocab.length > 0) {
      const { error } = await supabase.from("vocabulary").upsert(vocab, { onConflict: "id" });
      if (error) throw new Error(`vocabulary: ${error.message}`);
    }

    const docs = db.prepare("SELECT * FROM documents").all() as Record<string, unknown>[];
    if (docs.length > 0) {
      const { error } = await supabase.from("documents").upsert(docs, { onConflict: "id" });
      if (error) throw new Error(`documents: ${error.message}`);
    }

    const logs = db.prepare("SELECT * FROM study_logs").all() as Record<string, unknown>[];
    if (logs.length > 0) {
      const { error } = await supabase
        .from("study_logs")
        .upsert(logs, { onConflict: "studied_date" });
      if (error) throw new Error(`study_logs: ${error.message}`);
    }
  } finally {
    backupInFlight = false;
  }
}

export function scheduleCloudBackup(): void {
  if (!isCloudConfigured()) return;
  if (backupTimer) clearTimeout(backupTimer);
  backupTimer = setTimeout(() => {
    void pushTablesToSupabase().catch((e) =>
      console.error("⚠️ Lỗi đồng bộ Supabase:", e instanceof Error ? e.message : e)
    );
  }, 1500);
}

export function isS3Configured(): boolean {
  return Boolean(
    process.env.S3_ENDPOINT?.trim() &&
      process.env.S3_BUCKET?.trim() &&
      process.env.S3_ACCESS_KEY_ID?.trim() &&
      process.env.S3_SECRET_ACCESS_KEY?.trim()
  );
}

/**
 * Đẩy toàn bộ MP3 & PDF từ PC lên Cloud để iPhone nghe 24/7 khi tắt máy!
 * - Nếu có S3_ENDPOINT (Cloudflare R2 / Backblaze B2): 10 GB miễn phí, không giới hạn 50MB/file!
 * - Nếu chưa có S3: dùng Supabase Storage (1 GB miễn phí, tối đa 50MB/file).
 */
export async function uploadMediaToSupabase(levelFilter?: string): Promise<{
  uploaded: number;
  skipped: number;
  provider: string;
}> {
  const useS3 = isS3Configured();
  const supabase = getSupabaseClient();
  if (!useS3 && !supabase) {
    throw new Error("Thiếu cấu hình Supabase hoặc S3 (R2/B2) trong backend/.env.");
  }

  let s3: S3Client | null = null;
  const s3Bucket = (process.env.S3_BUCKET || "").trim();
  const s3PublicBase = (process.env.S3_PUBLIC_URL || "").trim().replace(/\/+$/, "");

  if (useS3) {
    const rawEp = process.env.S3_ENDPOINT!.trim();
    const endpoint = /^https?:\/\//i.test(rawEp) ? rawEp : `https://${rawEp}`;
    s3 = new S3Client({
      region: "auto",
      endpoint,
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY_ID!.trim(),
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY!.trim(),
      },
    });
  } else if (supabase) {
    await supabase.storage.createBucket(BUCKET, { public: true }).catch(() => undefined);
  }

  const docs = (
    levelFilter
      ? db
          .prepare(
            "SELECT * FROM documents WHERE level = ? AND file_type IN ('audio', 'pdf') ORDER BY file_size ASC"
          )
          .all(levelFilter)
      : db
          .prepare(
            "SELECT * FROM documents WHERE file_type IN ('audio', 'pdf') ORDER BY level ASC, file_size ASC"
          )
          .all()
  ) as Record<string, unknown>[];

  let uploaded = 0;
  let skipped = 0;
  const updDoc = db.prepare("UPDATE documents SET public_url = ? WHERE id = ?");

  for (const d of docs) {
    const oldUrl = String(d.public_url || "");
    if (oldUrl.startsWith("https://") || oldUrl.startsWith("/api/media/")) {
      skipped += 1;
      continue;
    }

    const relPath = String(d.file_path || "");
    const fullPath = path.join(UPLOADS_DIR, relPath);
    if (!fs.existsSync(fullPath)) {
      skipped += 1;
      continue;
    }

    const size = fs.statSync(fullPath).size;
    // Supabase Free giới hạn 50MB/file; R2/B2 cho phép file lớn thoải mái!
    if (!useS3 && size > 49 * 1024 * 1024) {
      console.log(
        `⏭️  Bỏ qua "${d.file_name}" (${(size / 1024 / 1024).toFixed(
          1
        )} MB > 50 MB giới hạn Supabase Free — dùng R2/B2 10GB nếu muốn đẩy file này).`
      );
      skipped += 1;
      continue;
    }

    const safeStoragePath = relPath
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9/._-]/g, "_");

    const mime =
      d.file_type === "pdf"
        ? "application/pdf"
        : String(d.file_name).toLowerCase().endsWith(".mp3")
        ? "audio/mpeg"
        : "application/octet-stream";

    let cdnUrl = "";
    if (useS3 && s3) {
      const bodyPayload = size <= 45 * 1024 * 1024 ? fs.readFileSync(fullPath) : fs.createReadStream(fullPath);
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          await s3.send(
            new PutObjectCommand({
              Bucket: s3Bucket,
              Key: safeStoragePath,
              Body: attempt === 0 ? bodyPayload : size <= 45 * 1024 * 1024 ? bodyPayload : fs.createReadStream(fullPath),
              ContentType: mime,
            })
          );
          break;
        } catch (err) {
          if (attempt === 2) throw err;
          await new Promise((r) => setTimeout(r, 2000));
        }
      }
      cdnUrl = s3PublicBase
        ? `${s3PublicBase}/${safeStoragePath}`
        : `/api/media/${safeStoragePath}`;
    } else if (supabase) {
      const bytes = fs.readFileSync(fullPath);
      const { error } = await supabase.storage.from(BUCKET).upload(safeStoragePath, bytes, {
        contentType: mime,
        upsert: true,
      });
      if (error) {
        console.log(`⚠️ Lỗi upload ${d.file_name}: ${error.message}`);
        skipped += 1;
        continue;
      }
      const { data: pub } = supabase.storage.from(BUCKET).getPublicUrl(safeStoragePath);
      cdnUrl = pub.publicUrl;
    }

    updDoc.run(cdnUrl, d.id as string);

    db.prepare("UPDATE lessons SET textbook_audio_url = ? WHERE textbook_audio_url = ?").run(
      cdnUrl,
      oldUrl
    );
    db.prepare("UPDATE lessons SET workbook_audio_url = ? WHERE workbook_audio_url = ?").run(
      cdnUrl,
      oldUrl
    );
    db.prepare("UPDATE lessons SET writing_pdf_url = ? WHERE writing_pdf_url = ?").run(
      cdnUrl,
      oldUrl
    );

    uploaded += 1;
    if (uploaded % 20 === 0 || d.file_type === "pdf") {
      console.log(`☁️  Đã đẩy ${uploaded} file... (${d.file_name})`);
    }
  }

  return {
    uploaded,
    skipped,
    provider: useS3 ? "S3 / Cloudflare R2 / Backblaze B2 (10GB Free)" : "Supabase Storage (1GB Free)",
  };
}
