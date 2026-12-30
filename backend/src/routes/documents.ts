import fs from "node:fs";
import path from "node:path";
import { Router } from "express";
import multer from "multer";
import JSZip from "jszip";
import mammoth from "mammoth";
import { PDFDocument } from "pdf-lib";
import { UPLOADS_DIR, db, mapDocumentRow } from "../db.js";
import {
  detectDocumentCategory,
  detectFileType,
  detectHskLevel,
  detectLessonNumber,
  normalizeForMatch,
} from "../lib/classifier.js";
import type { HskLevel } from "../lib/types.js";

export const documentsRouter = Router();

function safeFileName(original: string): string {
  // Keep readable UTF-8 (including Vietnamese) while stripping unsafe path characters
  const fixed = Buffer.from(original, "latin1").toString("utf8");
  const candidate = fixed.includes("\ufffd") ? original : fixed;
  return candidate.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").trim() || `file-${Date.now()}`;
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const cleanName = safeFileName(file.originalname);
    const hint = (req.body?.level as HskLevel) || "HSK1";
    const level = detectHskLevel(cleanName, hint);
    const dir = path.join(UPLOADS_DIR, level);
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (_req, file, cb) => {
    const clean = safeFileName(file.originalname);
    const unique = `${Date.now()}-${clean}`;
    cb(null, unique);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 500 * 1024 * 1024 }, // Hỗ trợ tới 500MB cho file ZIP MP3 lớn!
});

function ensureLessonSlot(level: HskLevel, lessonNumber: number): string {
  const existing = db
    .prepare("SELECT id FROM lessons WHERE level = ? AND lesson_number = ?")
    .get(level, lessonNumber) as { id: string } | undefined;
  if (existing) return existing.id;

  const id = `${level.toLowerCase()}-lesson-${lessonNumber}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT OR IGNORE INTO lessons (
      id, level, lesson_number, title, chinese_title, summary,
      dialogue_json, grammar_json, exercises_json, progress_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, '[]', '[]', '[]', '{"textbook":false,"audio":false,"workbook":false,"writing":false}', ?, ?)
  `).run(
    id,
    level,
    lessonNumber,
    `Bài ${lessonNumber}`,
    `第${lessonNumber}课`,
    "Ô bài học tạo tự động khi gắn MP3 — hãy dùng Gemini AI để bóc tách nội dung PDF tương ứng.",
    now,
    now
  );
  return id;
}

function attachAudioIfMissing(
  level: HskLevel,
  lessonNumber: number,
  kind: "textbook" | "workbook",
  url: string,
  name: string
) {
  const lessonId = ensureLessonSlot(level, lessonNumber);
  if (kind === "textbook") {
    db.prepare(
      "UPDATE lessons SET textbook_audio_url = COALESCE(textbook_audio_url, ?), textbook_audio_name = COALESCE(textbook_audio_name, ?), updated_at = ? WHERE id = ?"
    ).run(url, name, new Date().toISOString(), lessonId);
  } else {
    db.prepare(
      "UPDATE lessons SET workbook_audio_url = COALESCE(workbook_audio_url, ?), workbook_audio_name = COALESCE(workbook_audio_name, ?), updated_at = ? WHERE id = ?"
    ).run(url, name, new Date().toISOString(), lessonId);
  }
}

documentsRouter.get("/", (req, res) => {
  const level = req.query.level ? String(req.query.level) : null;
  const rows = level
    ? (db
        .prepare("SELECT * FROM documents WHERE level = ? ORDER BY created_at DESC")
        .all(level) as Record<string, unknown>[])
    : (db
        .prepare("SELECT * FROM documents ORDER BY created_at DESC")
        .all() as Record<string, unknown>[]);
  res.json({ ok: true, data: rows.map(mapDocumentRow) });
});

documentsRouter.post("/upload", upload.array("files", 20), async (req, res) => {
  try {
    const files = (req.files as Express.Multer.File[]) || [];
    if (files.length === 0) {
      res.status(400).json({ error: "Chưa chọn file để tải lên." });
      return;
    }

    const levelHint = (req.body?.level as HskLevel) || "HSK1";
    const created = [];

    for (const f of files) {
      const displayName = safeFileName(f.originalname);
      const level = detectHskLevel(displayName, levelHint);
      const category = detectDocumentCategory(displayName);
      const fileType = detectFileType(displayName);
      const relPath = path.relative(UPLOADS_DIR, f.path).replace(/\\/g, "/");
      const publicUrl = `/uploads/${relPath.split("/").map(encodeURIComponent).join("/")}`;
      const id = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      let pageCount: number | null = null;
      let extractedText: string | null = null;
      let lessonNumber: number | null =
        fileType === "audio" ? detectLessonNumber(displayName) ?? null : null;

      if (fileType === "pdf") {
        try {
          const bytes = fs.readFileSync(f.path);
          const pdf = await PDFDocument.load(bytes, { ignoreEncryption: true });
          pageCount = pdf.getPageCount();
        } catch {
          pageCount = null;
        }
        if (category === "writing") {
          db.prepare("UPDATE lessons SET writing_pdf_url = ? WHERE level = ?").run(
            publicUrl,
            level
          );
        }
      } else if (fileType === "docx") {
        try {
          const result = await mammoth.extractRawText({ path: f.path });
          extractedText = result.value || "";
        } catch {
          extractedText = "";
        }
      } else if (fileType === "text") {
        extractedText = fs.readFileSync(f.path, "utf8");
      } else if (fileType === "audio") {
        const num = lessonNumber || 1;
        lessonNumber = num;
        attachAudioIfMissing(
          level,
          num,
          category === "audio_workbook" ? "workbook" : "textbook",
          publicUrl,
          displayName
        );
      }

      const now = new Date().toISOString();
      db.prepare(`
        INSERT INTO documents (
          id, title, file_name, level, category, file_type, file_size,
          page_count, lesson_number, file_path, public_url, extracted_text, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ready', ?)
      `).run(
        id,
        displayName.replace(/\.[^.]+$/, ""),
        displayName,
        level,
        category,
        fileType,
        f.size,
        pageCount,
        lessonNumber,
        relPath,
        publicUrl,
        extractedText,
        now
      );

      const saved = db.prepare("SELECT * FROM documents WHERE id = ?").get(id) as Record<
        string,
        unknown
      >;
      created.push(mapDocumentRow(saved));
    }

    res.status(201).json({ ok: true, data: created });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Lỗi upload file." });
  }
});

// Giải nén file ZIP MP3 trực tiếp trên ổ cứng backend (cực nhanh, không tốn RAM trình duyệt!)
documentsRouter.post("/:id/extract-zip", async (req, res) => {
  try {
    const row = db.prepare("SELECT * FROM documents WHERE id = ?").get(req.params.id) as
      | Record<string, unknown>
      | undefined;
    if (!row) {
      res.status(404).json({ error: "Không tìm thấy file ZIP." });
      return;
    }

    const fullZipPath = path.join(UPLOADS_DIR, String(row.file_path));
    if (!fs.existsSync(fullZipPath)) {
      res.status(404).json({ error: "File ZIP không tồn tại trên ổ cứng backend." });
      return;
    }

    const level = row.level as HskLevel;
    const isWorkbook = row.category === "audio_workbook";
    const kind: "textbook" | "workbook" = isWorkbook ? "workbook" : "textbook";
    const outDir = path.join(
      UPLOADS_DIR,
      level,
      `mp3-${kind}-${String(row.id).slice(-6)}`
    );
    fs.mkdirSync(outDir, { recursive: true });

    const zipBytes = fs.readFileSync(fullZipPath);
    const zip = await JSZip.loadAsync(zipBytes);
    const entries = Object.values(zip.files).filter(
      (e) => !e.dir && /\.(mp3|wav|m4a|ogg)$/i.test(e.name) && !e.name.includes("__MACOSX")
    );

    const extracted = [];
    const now = new Date().toISOString();

    for (const entry of entries) {
      const baseName = (entry.name.split("/").pop() || entry.name).replace(
        /[<>:"/\\|?*\x00-\x1f]/g,
        "_"
      );
      const buf = await entry.async("nodebuffer");
      const outPath = path.join(outDir, baseName);
      fs.writeFileSync(outPath, buf);

      const relPath = path.relative(UPLOADS_DIR, outPath).replace(/\\/g, "/");
      const publicUrl = `/uploads/${relPath.split("/").map(encodeURIComponent).join("/")}`;
      const lessonNum = detectLessonNumber(baseName) || 1;
      const docId = `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      attachAudioIfMissing(level, lessonNum, kind, publicUrl, baseName);

      db.prepare(`
        INSERT INTO documents (
          id, title, file_name, level, category, file_type, file_size,
          lesson_number, file_path, public_url, status, created_at
        ) VALUES (?, ?, ?, ?, ?, 'audio', ?, ?, ?, ?, 'ready', ?)
      `).run(
        docId,
        baseName.replace(/\.[^.]+$/, ""),
        baseName,
        level,
        kind === "workbook" ? "audio_workbook" : "audio_textbook",
        buf.length,
        lessonNum,
        relPath,
        publicUrl,
        now
      );

      extracted.push({ id: docId, fileName: baseName, lessonNumber: lessonNum, publicUrl });
    }

    res.json({
      ok: true,
      count: extracted.length,
      data: extracted,
      message: `Đã giải nén ${extracted.length} file MP3 vào backend/uploads/${level} và tự ghép vào bài học!`,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Lỗi giải nén ZIP." });
  }
});

let isScanningUploads = false;

// Quét thư mục backend/uploads/HSK1..HSK4 nếu bạn chép file thủ công bằng Windows Explorer
documentsRouter.post("/scan", async (_req, res) => {
  if (isScanningUploads) {
    res.json({ ok: true, added: 0, message: "Đang quét thư mục, vui lòng chờ hoàn tất..." });
    return;
  }
  isScanningUploads = true;
  try {
    let added = 0;
    const existingPaths = new Set(
      (db.prepare("SELECT file_path FROM documents").all() as { file_path: string }[]).map(
        (r) => r.file_path
      )
    );

    const walk = async (dir: string, level: HskLevel) => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const e of entries) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) {
          await walk(full, level);
          continue;
        }
        const rel = path.relative(UPLOADS_DIR, full).replace(/\\/g, "/");
        if (existingPaths.has(rel)) continue;

        const stat = fs.statSync(full);
        const category = detectDocumentCategory(e.name);
        const fileType = detectFileType(e.name);
        if (fileType === "other") continue;

        const publicUrl = `/uploads/${rel.split("/").map(encodeURIComponent).join("/")}`;
        let pageCount: number | null = null;
        if (fileType === "pdf") {
          try {
            const pdf = await PDFDocument.load(fs.readFileSync(full), { ignoreEncryption: true });
            pageCount = pdf.getPageCount();
          } catch {
            pageCount = null;
          }
        }

        const lessonNum =
          fileType === "audio" ? detectLessonNumber(e.name) ?? null : null;
        if (fileType === "audio" && lessonNum) {
          attachAudioIfMissing(
            level,
            lessonNum,
            category === "audio_workbook" ? "workbook" : "textbook",
            publicUrl,
            e.name
          );
        } else if (fileType === "pdf" && category === "writing") {
          db.prepare("UPDATE lessons SET writing_pdf_url = ? WHERE level = ?").run(
            publicUrl,
            level
          );
        }

        db.prepare(`
          INSERT INTO documents (
            id, title, file_name, level, category, file_type, file_size,
            page_count, lesson_number, file_path, public_url, status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ready', ?)
        `).run(
          `scan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          e.name.replace(/\.[^.]+$/, ""),
          e.name,
          level,
          category,
          fileType,
          stat.size,
          pageCount,
          lessonNum,
          rel,
          publicUrl,
          new Date().toISOString()
        );
        existingPaths.add(rel);
        added += 1;
      }
    };

    for (const lv of ["HSK1", "HSK2", "HSK3", "HSK4"] as HskLevel[]) {
      const dir = path.join(UPLOADS_DIR, lv);
      if (fs.existsSync(dir)) await walk(dir, lv);
    }

    res.json({
      ok: true,
      added,
      message:
        added > 0
          ? `Đã quét và thêm ${added} file mới từ thư mục backend/uploads!`
          : "Không có file mới nào trong backend/uploads/HSK1..HSK4.",
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Lỗi quét thư mục." });
  } finally {
    isScanningUploads = false;
  }
});

// Tự động xóa bản ghi trùng lặp và phân loại lại toàn bộ tài liệu theo chuẩn Unicode mới
documentsRouter.post("/reclassify", (_req, res) => {
  try {
    // 1. Xóa trùng theo file_path (giữ dòng đầu tiên)
    const del = db.prepare(`
      DELETE FROM documents
      WHERE rowid NOT IN (
        SELECT MIN(rowid) FROM documents GROUP BY file_path
      )
    `).run();

    // 2. Phân loại lại từng dòng dựa trên ĐƯỜNG DẪN + TÊN FILE (giữ nguyên phân biệt mp3-workbook vs mp3-textbook!)
    const rows = db.prepare("SELECT id, file_name, file_path, file_type, level, public_url FROM documents").all() as Array<{
      id: string;
      file_name: string;
      file_path: string;
      file_type: string;
      level: HskLevel;
      public_url: string;
    }>;

    const updateStmt = db.prepare(
      "UPDATE documents SET category = ?, lesson_number = ? WHERE id = ?"
    );
    let updated = 0;

    for (const r of rows) {
      let cat = detectDocumentCategory(r.file_name);
      const fp = normalizeForMatch(r.file_path || "");
      if (r.file_type === "audio") {
        if (fp.includes("mp3-workbook") || fp.includes("bai tap") || fp.includes("workbook")) {
          cat = "audio_workbook";
        } else if (fp.includes("mp3-textbook") || fp.includes("giao trinh") || fp.includes("textbook")) {
          cat = "audio_textbook";
        }
      }
      const lessonNum = r.file_type === "audio" ? detectLessonNumber(r.file_name) ?? null : null;
      updateStmt.run(cat, lessonNum, r.id);
      if (r.file_type === "pdf" && cat === "writing") {
        db.prepare("UPDATE lessons SET writing_pdf_url = ? WHERE level = ?").run(
          r.public_url,
          r.level
        );
      }
      updated += 1;
    }

    res.json({
      ok: true,
      removedDuplicates: Number(del.changes),
      reclassified: updated,
      message: `Đã xóa ${del.changes} bản ghi trùng và phân loại lại chuẩn xác ${updated} tài liệu!`,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Lỗi phân loại lại." });
  }
});

documentsRouter.patch("/:id", (req, res) => {
  const existing = db.prepare("SELECT * FROM documents WHERE id = ?").get(req.params.id) as
    | Record<string, unknown>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: "Không tìm thấy tài liệu." });
    return;
  }
  const b = req.body || {};
  const level = (b.level || existing.level) as HskLevel;
  const lessonNumber =
    b.lessonNumber !== undefined ? Number(b.lessonNumber) : Number(existing.lesson_number || 0);
  const category = b.category || existing.category;

  db.prepare(
    "UPDATE documents SET title = ?, level = ?, category = ?, lesson_number = ? WHERE id = ?"
  ).run(b.title ?? existing.title, level, category, lessonNumber || null, req.params.id);

  // If user re-maps an audio file to a different lesson, attach it right away!
  if (existing.file_type === "audio" && lessonNumber > 0) {
    const lessonId = ensureLessonSlot(level, lessonNumber);
    if (category === "audio_workbook") {
      db.prepare(
        "UPDATE lessons SET workbook_audio_url = ?, workbook_audio_name = ?, updated_at = ? WHERE id = ?"
      ).run(
        String(existing.public_url || ""),
        String(existing.file_name || ""),
        new Date().toISOString(),
        lessonId
      );
    } else {
      db.prepare(
        "UPDATE lessons SET textbook_audio_url = ?, textbook_audio_name = ?, updated_at = ? WHERE id = ?"
      ).run(
        String(existing.public_url || ""),
        String(existing.file_name || ""),
        new Date().toISOString(),
        lessonId
      );
    }
  }

  const updated = db.prepare("SELECT * FROM documents WHERE id = ?").get(req.params.id) as Record<
    string,
    unknown
  >;
  res.json({ ok: true, data: mapDocumentRow(updated) });
});

documentsRouter.delete("/:id", (req, res) => {
  const existing = db.prepare("SELECT * FROM documents WHERE id = ?").get(req.params.id) as
    | Record<string, unknown>
    | undefined;
  if (existing) {
    const full = path.join(UPLOADS_DIR, String(existing.file_path));
    if (fs.existsSync(full)) {
      try {
        fs.unlinkSync(full);
      } catch {
        // ignore if locked
      }
    }
    db.prepare("DELETE FROM documents WHERE id = ?").run(req.params.id);
  }
  res.json({ ok: true });
});
