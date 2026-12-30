import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { GoogleGenAI, Type } from "@google/genai";
import { PDFDocument } from "pdf-lib";
import { Router } from "express";
import { UPLOADS_DIR, db, mapLessonRow, mapVocabRow } from "../db.js";
import { scheduleCloudBackup } from "../cloud-sync.js";
import type { HskLevel } from "../lib/types.js";

export const aiRouter = Router();

interface AiJob {
  id: string;
  level: HskLevel;
  status: "running" | "done" | "error";
  phase: string;
  current: number;
  total: number;
  logs: string[];
  error?: string;
  startedAt: string;
  finishedAt?: string;
}

const jobs = new Map<string, AiJob>();

function pushLog(job: AiJob, msg: string) {
  job.phase = msg;
  job.logs.push(`[${new Date().toLocaleTimeString("vi-VN")}] ${msg}`);
  if (job.logs.length > 60) job.logs.shift();
}

const SYSTEM_PROMPT = `Bạn là giáo viên tiếng Trung giàu kinh nghiệm chuyên dạy người Việt Nam theo giáo trình chuẩn HSK 1-4 (Standard Course).
Đọc tài liệu PDF/văn bản được gửi và tách thành JSON bài học chính xác, SÁT với giáo trình gốc:
- Giữ chuẩn chữ Hán giản thể, Pinyin CÓ DẤU THANH ĐIỆU CHUẨN (ví dụ: nǐ hǎo, bú kèqi, xuésheng).
- Nghĩa và giải thích ngữ pháp viết bằng tiếng Việt rõ ràng, dễ hiểu.
- Tách đầy đủ từ vựng mới của bài (6-20 từ) kèm ví dụ.
- Tạo 4-8 câu hỏi bài tập (choice / listening / reading / true_false) bám sát sách kèm giải thích tiếng Việt.`;

const lessonSchema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    chineseTitle: { type: Type.STRING },
    summary: { type: Type.STRING },
    dialogue: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          speaker: { type: Type.STRING },
          hanzi: { type: Type.STRING },
          pinyin: { type: Type.STRING },
          vi: { type: Type.STRING },
        },
        required: ["speaker", "hanzi", "pinyin", "vi"],
      },
    },
    grammar: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          pattern: { type: Type.STRING },
          title: { type: Type.STRING },
          explanation: { type: Type.STRING },
          examples: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                hanzi: { type: Type.STRING },
                pinyin: { type: Type.STRING },
                vi: { type: Type.STRING },
              },
              required: ["hanzi", "pinyin", "vi"],
            },
          },
        },
        required: ["pattern", "title", "explanation", "examples"],
      },
    },
    vocab: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          hanzi: { type: Type.STRING },
          pinyin: { type: Type.STRING },
          meaningVi: { type: Type.STRING },
          pos: { type: Type.STRING },
          exampleHanzi: { type: Type.STRING },
          examplePinyin: { type: Type.STRING },
          exampleVi: { type: Type.STRING },
        },
        required: ["hanzi", "pinyin", "meaningVi"],
      },
    },
    exercises: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          type: { type: Type.STRING },
          question: { type: Type.STRING },
          chinesePrompt: { type: Type.STRING },
          pinyinPrompt: { type: Type.STRING },
          options: { type: Type.ARRAY, items: { type: Type.STRING } },
          correctIndex: { type: Type.INTEGER },
          explanation: { type: Type.STRING },
        },
        required: ["type", "question", "options", "correctIndex", "explanation"],
      },
    },
  },
  required: ["title", "chineseTitle", "summary", "dialogue", "grammar", "vocab", "exercises"],
};

const roadmapSchema = {
  type: Type.OBJECT,
  properties: {
    bookTitle: { type: Type.STRING },
    lessons: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          lessonNumber: { type: Type.INTEGER },
          chineseTitle: { type: Type.STRING },
          title: { type: Type.STRING },
          summary: { type: Type.STRING },
          startPage: { type: Type.INTEGER },
          endPage: { type: Type.INTEGER },
        },
        required: ["lessonNumber", "chineseTitle", "title", "summary"],
      },
    },
  },
  required: ["lessons"],
};

function resolveApiKey(headerVal: unknown): string {
  return String(headerVal || "").trim() || process.env.GEMINI_API_KEY || "";
}

type GeminiMediaPart =
  | { inlineData: { data: string; mimeType: string } }
  | { fileData: { fileUri: string; mimeType: string } };

/**
 * Chuẩn bị 1 khoảng trang PDF cho Gemini (inline nếu <=12MB & <=20 trang, ngược lại dùng Files API).
 */
async function uploadPdfSlice(
  ai: GoogleGenAI,
  srcPdf: PDFDocument,
  startPage: number,
  endPage: number,
  totalPages: number,
  fullPath: string,
  isWholeBook: boolean,
  onLog?: (m: string) => void
): Promise<{
  part: GeminiMediaPart;
  rangeLabel: string;
  cleanup: () => Promise<void>;
}> {
  let targetPath = fullPath;
  let tempPath: string | null = null;
  let targetSize = fs.statSync(fullPath).size;

  if (!isWholeBook) {
    onLog?.(`Đang cắt trang ${startPage}–${endPage} / ${totalPages}...`);
    const outPdf = await PDFDocument.create();
    const pages = await outPdf.copyPages(
      srcPdf,
      Array.from({ length: endPage - startPage + 1 }, (_, i) => startPage - 1 + i)
    );
    pages.forEach((p) => outPdf.addPage(p));
    const outBytes = await outPdf.save();
    tempPath = path.join(
      os.tmpdir(),
      `hanlo-pdf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.pdf`
    );
    fs.writeFileSync(tempPath, outBytes);
    targetPath = tempPath;
    targetSize = outBytes.length;
  }

  let uploadedName: string | null = null;
  const cleanup = async () => {
    if (tempPath && fs.existsSync(tempPath)) {
      try {
        fs.unlinkSync(tempPath);
      } catch {
        // ignore
      }
    }
    if (uploadedName) {
      await ai.files.delete({ name: uploadedName }).catch(() => undefined);
    }
  };

  if (targetSize <= 12 * 1024 * 1024 && endPage - startPage + 1 <= 20) {
    return {
      part: {
        inlineData: {
          data: fs.readFileSync(targetPath).toString("base64"),
          mimeType: "application/pdf",
        },
      },
      rangeLabel: `Trang ${startPage}–${endPage}`,
      cleanup,
    };
  }

  if (!tempPath) {
    tempPath = path.join(
      os.tmpdir(),
      `hanlo-pdf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.pdf`
    );
    fs.copyFileSync(fullPath, tempPath);
    targetPath = tempPath;
  }

  const asciiDisplayName = `hanlo-${Date.now()}.pdf`;
  onLog?.(
    `Đang tải "${path.basename(fullPath)}" (${startPage}–${endPage}, ${(
      targetSize /
      1024 /
      1024
    ).toFixed(1)} MB) lên Gemini Files API...`
  );
  const uploaded = await ai.files.upload({
    file: targetPath,
    config: { mimeType: "application/pdf", displayName: asciiDisplayName },
  });
  uploadedName = uploaded.name || null;

  let fileState = uploaded;
  for (let i = 0; i < 45; i++) {
    if (fileState.state === "ACTIVE") break;
    if (fileState.state === "FAILED") {
      await cleanup();
      throw new Error("Gemini không đọc được phần PDF này.");
    }
    await new Promise((r) => setTimeout(r, 2000));
    if (uploadedName) {
      fileState = await ai.files.get({ name: uploadedName });
    }
  }

  if (!fileState.uri) {
    await cleanup();
    throw new Error("Không lấy được URI từ Gemini Files API.");
  }

  return {
    part: {
      fileData: {
        fileUri: fileState.uri,
        mimeType: "application/pdf",
      },
    },
    rangeLabel: isWholeBook ? `Toàn bộ (${totalPages} trang)` : `Trang ${startPage}–${endPage}`,
    cleanup,
  };
}

/**
 * Tự động chia nhỏ PDF nếu file > 45 MB (ví dụ file scan 150-276 MB của HSK4)
 * thành các phần <= 45 MB để AI học được TẤT CẢ các quyển không giới hạn trang/dung lượng!
 */
async function preparePdfPart(
  ai: GoogleGenAI,
  fullPath: string,
  fromPage?: number,
  toPage?: number,
  onLog?: (m: string) => void
): Promise<{
  parts: GeminiMediaPart[];
  rangeLabel: string;
  totalPages: number;
  cleanup: () => Promise<void>;
}> {
  const fileSize = fs.statSync(fullPath).size;
  const srcPdf = await PDFDocument.load(fs.readFileSync(fullPath), { ignoreEncryption: true });
  const totalPages = srcPdf.getPageCount();
  const s = Math.max(1, Math.min(totalPages, Number(fromPage) || 1));
  const e = Math.max(s, Math.min(totalPages, Number(toPage) || totalPages));
  const isWholeBook = s === 1 && e === totalPages;

  // Nếu toàn khoảng đã chọn đủ nhỏ (<= 45 MB), gửi gọn 1 phần
  if (fileSize <= 45 * 1024 * 1024 || (!isWholeBook && e - s + 1 <= 25)) {
    const single = await uploadPdfSlice(ai, srcPdf, s, e, totalPages, fullPath, isWholeBook, onLog);
    return {
      parts: [single.part],
      rangeLabel: single.rangeLabel,
      totalPages,
      cleanup: single.cleanup,
    };
  }

  // Tự động chia theo cụm trang ước lượng ~35 MB/cụm (không bỏ sót trang nào!)
  const pageCount = e - s + 1;
  const numChunks = Math.max(2, Math.ceil(fileSize / (35 * 1024 * 1024)));
  const pagesPerChunk = Math.max(10, Math.ceil(pageCount / numChunks));
  onLog?.(
    `File "${path.basename(fullPath)}" nặng ${(fileSize / 1024 / 1024).toFixed(
      0
    )} MB — tự động chia thành ${numChunks} phần để AI đọc hết toàn bộ ${pageCount} trang...`
  );

  const parts: GeminiMediaPart[] = [];
  const cleanups: Array<() => Promise<void>> = [];

  for (let cur = s; cur <= e; cur += pagesPerChunk) {
    const endCur = Math.min(e, cur + pagesPerChunk - 1);
    const slice = await uploadPdfSlice(ai, srcPdf, cur, endCur, totalPages, fullPath, false, onLog);
    parts.push(slice.part);
    cleanups.push(slice.cleanup);
  }

  return {
    parts,
    rangeLabel: isWholeBook ? `Toàn bộ (${totalPages} trang)` : `Trang ${s}–${e}`,
    totalPages,
    cleanup: async () => {
      for (const fn of cleanups) await fn();
    },
  };
}

const FALLBACK_MODELS = [
  "gemini-3.5-flash",
  "gemini-3-flash-preview",
  "gemini-3.1-flash-lite",
];

function getCandidateModels(preferred?: string): string[] {
  const envModel = process.env.GEMINI_MODEL;
  const raw = [preferred, envModel, ...FALLBACK_MODELS].filter(
    (m): m is string => Boolean(m && m.trim() && m !== "gemini-2.5-flash")
  );
  return Array.from(new Set(raw));
}

async function generateWithFallback(
  ai: GoogleGenAI,
  preferredModel: string | undefined,
  buildRequest: (model: string) => Parameters<typeof ai.models.generateContent>[0],
  onLog?: (m: string) => void
) {
  const candidates = getCandidateModels(preferredModel);
  let lastErr: unknown;

  for (const model of candidates) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await ai.models.generateContent(buildRequest(model));
      } catch (err) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err);
        if (/404|no longer available|not found/i.test(msg)) {
          onLog?.(`Model ${model} không khả dụng, tự chuyển sang model dự phòng...`);
          break; // try next model immediately
        }
        if (/429|RESOURCE_EXHAUSTED|503|high demand|overloaded/i.test(msg)) {
          if (attempt === 0) {
            onLog?.(`Model ${model} đang bận, đợi 10 giây rồi thử lại...`);
            await new Promise((r) => setTimeout(r, 10000));
            continue;
          }
          onLog?.(`Chuyển sang model dự phòng tiếp theo...`);
          break;
        }
        throw err;
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("Không gọi được Gemini API.");
}

function saveLessonData(
  level: HskLevel,
  lessonNumber: number,
  data: Record<string, unknown>,
  sourcePages: string,
  writingPdfUrl?: string
) {
  const now = new Date().toISOString();
  const existing = db
    .prepare("SELECT * FROM lessons WHERE level = ? AND lesson_number = ?")
    .get(level, lessonNumber) as Record<string, unknown> | undefined;

  const lessonId = existing ? String(existing.id) : `${level.toLowerCase()}-lesson-${lessonNumber}`;
  const prevExercises = existing ? JSON.parse(String(existing.exercises_json || "[]")) : [];
  const newExercises = Array.isArray(data.exercises)
    ? data.exercises.map((q: Record<string, unknown>, i: number) => ({
        id: `${lessonId}-q-${Date.now()}-${i}`,
        type: q.type || "choice",
        question: String(q.question || ""),
        chinesePrompt: q.chinesePrompt ? String(q.chinesePrompt) : undefined,
        pinyinPrompt: q.pinyinPrompt ? String(q.pinyinPrompt) : undefined,
        options: Array.isArray(q.options) ? q.options.map(String) : [],
        correctIndex: Number(q.correctIndex) || 0,
        explanation: String(q.explanation || ""),
      }))
    : [];

  if (existing) {
    const mergedDialogue =
      Array.isArray(data.dialogue) && data.dialogue.length > 0
        ? data.dialogue
        : JSON.parse(String(existing.dialogue_json || "[]"));
    const mergedGrammar =
      Array.isArray(data.grammar) && data.grammar.length > 0
        ? data.grammar
        : JSON.parse(String(existing.grammar_json || "[]"));
    const mergedExercises =
      newExercises.length > 0 ? [...prevExercises, ...newExercises] : prevExercises;

    db.prepare(`
      UPDATE lessons SET
        title = ?, chinese_title = ?, summary = ?, source_pages = ?,
        writing_pdf_url = COALESCE(writing_pdf_url, ?),
        dialogue_json = ?, grammar_json = ?, exercises_json = ?, updated_at = ?
      WHERE id = ?
    `).run(
      String(data.title || existing.title),
      String(data.chineseTitle || existing.chinese_title),
      String(data.summary || existing.summary),
      sourcePages || (existing.source_pages as string | null),
      writingPdfUrl || null,
      JSON.stringify(mergedDialogue),
      JSON.stringify(mergedGrammar),
      JSON.stringify(mergedExercises),
      now,
      lessonId
    );
  } else {
    db.prepare(`
      INSERT INTO lessons (
        id, level, lesson_number, title, chinese_title, summary, source_pages,
        writing_pdf_url, dialogue_json, grammar_json, exercises_json, progress_json,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '{"textbook":false,"audio":false,"workbook":false,"writing":false}', ?, ?)
    `).run(
      lessonId,
      level,
      lessonNumber,
      String(data.title || `Bài ${lessonNumber}`),
      String(data.chineseTitle || `第${lessonNumber}课`),
      String(data.summary || ""),
      sourcePages,
      writingPdfUrl || null,
      JSON.stringify(data.dialogue || []),
      JSON.stringify(data.grammar || []),
      JSON.stringify(newExercises),
      now,
      now
    );
  }

  const existingHanzi = new Set(
    (
      db
        .prepare("SELECT hanzi FROM vocabulary WHERE lesson_id = ?")
        .all(lessonId) as { hanzi: string }[]
    ).map((r) => r.hanzi)
  );
  const insertVocab = db.prepare(`
    INSERT INTO vocabulary (
      id, lesson_id, level, hanzi, pinyin, meaning_vi, pos,
      example_hanzi, example_pinyin, example_vi, next_review_at, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new')
  `);

  let addedVocab = 0;
  if (Array.isArray(data.vocab)) {
    data.vocab.forEach((v: Record<string, unknown>, i: number) => {
      const hanzi = String(v.hanzi || "").trim();
      if (!hanzi || existingHanzi.has(hanzi)) return;
      existingHanzi.add(hanzi);
      insertVocab.run(
        `${lessonId}-v-${Date.now()}-${i}`,
        lessonId,
        level,
        hanzi,
        String(v.pinyin || ""),
        String(v.meaningVi || ""),
        String(v.pos || ""),
        String(v.exampleHanzi || ""),
        String(v.examplePinyin || ""),
        String(v.exampleVi || ""),
        now
      );
      addedVocab += 1;
    });
  }

  return { lessonId, addedVocab, addedExercises: newExercises.length };
}

// Xem tất cả job đang chạy / đã chạy
aiRouter.get("/jobs", (_req, res) => {
  res.json({ ok: true, data: Array.from(jobs.values()).slice(-10).reverse() });
});

// Xem trạng thái job chạy nền (không bao giờ timeout trên trình duyệt!)
aiRouter.get("/jobs/:jobId", (req, res) => {
  const job = jobs.get(req.params.jobId);
  if (!job) {
    res.status(404).json({ error: "Không tìm thấy tiến trình." });
    return;
  }
  res.json({ ok: true, data: job });
});

/**
 * Đọc TOÀN BỘ quyển sách (không còn giới hạn 18 trang!) bằng Gemini Files API
 * và tạo danh sách toàn bộ bài học + tuỳ chọn tự bóc tách chi tiết từng bài!
 */
aiRouter.post("/generate-roadmap", async (req, res) => {
  const apiKey = resolveApiKey(req.headers["x-gemini-api-key"]);
  if (!apiKey) {
    res.status(400).json({
      error: "Chưa có Gemini API Key. Hãy dán key vào backend/.env (GEMINI_API_KEY) hoặc mục Cài đặt.",
    });
    return;
  }

  const {
    documentId,
    documentIds,
    level = "HSK1",
    fromPage,
    toPage,
    pageOffset = 0,
    generateDetails = true,
    model,
  } = req.body as {
    documentId?: string;
    documentIds?: string[];
    level?: HskLevel;
    fromPage?: number;
    toPage?: number;
    pageOffset?: number;
    generateDetails?: boolean;
    model?: string;
  };

  const selectedIds = Array.isArray(documentIds) && documentIds.length > 0
    ? documentIds
    : documentId
    ? [documentId]
    : [];

  let docRows: Record<string, unknown>[] = [];
  if (selectedIds.length > 0) {
    const placeholders = selectedIds.map(() => "?").join(",");
    docRows = db
      .prepare(`SELECT * FROM documents WHERE id IN (${placeholders})`)
      .all(...selectedIds) as Record<string, unknown>[];
  } else {
    // Mặc định lấy toàn bộ PDF/DOCX/TXT của cấp độ đó (trừ file quá nặng > 48MB)
    docRows = db
      .prepare(
        "SELECT * FROM documents WHERE level = ? AND file_type IN ('pdf', 'docx', 'text') ORDER BY category ASC, file_size ASC"
      )
      .all(level) as Record<string, unknown>[];
  }

  if (docRows.length === 0) {
    res.status(404).json({ error: `Không tìm thấy tài liệu nào cho ${level}.` });
    return;
  }

  const jobId = `job-${level}-${Date.now()}`;
  const job: AiJob = {
    id: jobId,
    level,
    status: "running",
    phase: `Khởi động đọc đồng thời ${docRows.length} file tài liệu ${level}...`,
    current: 0,
    total: 1,
    logs: [],
    startedAt: new Date().toISOString(),
  };
  jobs.set(jobId, job);

  res.json({
    ok: true,
    jobId,
    message: `Đã bắt đầu cho AI học đồng thời ${docRows.length} file của ${level}...`,
  });

  void (async () => {
    const ai = new GoogleGenAI({ apiKey });
    const targetModel = model || process.env.GEMINI_MODEL || "gemini-3.5-flash";
    const cleanups: Array<() => Promise<void>> = [];

    try {
      const writingDoc = db
        .prepare(
          "SELECT public_url FROM documents WHERE level = ? AND category = 'writing' AND file_type = 'pdf' LIMIT 1"
        )
        .get(level) as { public_url?: string } | undefined;

      // Bước 1: Chỉ nạp các sách học (Bỏ qua file Tập viết PDF vì chỉ là ô tô chữ, tốn token vô ích!)
      const studyDocs = docRows.filter((d) => String(d.category) !== "writing");
      const targetDocs = studyDocs.length > 0 ? studyDocs : docRows;

      // Tìm quyển Giáo khoa chính để đọc Mục lục nhanh (15 trang đầu -> chỉ mất ~5-10 giây!)
      const mainTextbook =
        targetDocs.find(
          (d) => String(d.category) === "textbook" && String(d.file_type) === "pdf"
        ) || targetDocs.find((d) => String(d.file_type) === "pdf");

      const sharedParts: Array<
        | { text: string }
        | { inlineData: { data: string; mimeType: string } }
        | { fileData: { fileUri: string; mimeType: string } }
      > = [];
      const loadedNames: string[] = [];
      const isSingleDoc = targetDocs.length === 1;

      if (mainTextbook && !(isSingleDoc && fromPage && toPage)) {
        const tbPath = path.join(UPLOADS_DIR, String(mainTextbook.file_path));
        pushLog(
          job,
          `Đang trích 16 trang đầu của "${mainTextbook.file_name}" để đọc nhanh Mục lục ${level}...`
        );
        const tocPrep = await preparePdfPart(ai, tbPath, 1, 16, (m) => pushLog(job, m));
        cleanups.push(tocPrep.cleanup);

        pushLog(job, `Đang gọi ${targetModel} lập danh sách bài học từ Mục lục...`);
        var tocResp = await generateWithFallback(
          ai,
          targetModel,
          (m) => ({
            model: m,
            contents: [
              {
                role: "user",
                parts: [
                  ...tocPrep.parts,
                  {
                    text: `Hãy đọc MỤC LỤC (Table of Contents) của giáo trình ${level} trong 16 trang đầu này và liệt kê ĐẦY ĐỦ TẤT CẢ các bài học (Lesson 1, 2, 3...) theo đúng thứ tự trong sách.
Trả về JSON:
- lessonNumber: số bài học
- chineseTitle: tiêu đề tiếng Trung chuẩn
- title: tiêu đề dịch tiếng Việt ngắn gọn
- summary: 1 câu tiếng Việt mô tả mục tiêu bài học
- startPage / endPage: số trang in trong sách giáo khoa (nếu mục lục có ghi).`,
                  },
                ],
              },
            ],
            config: {
              systemInstruction:
                "Bạn là chuyên gia giáo trình chuẩn HSK. Hãy đọc chính xác mục lục và xuất đầy đủ danh sách các bài học.",
              responseMimeType: "application/json",
              responseSchema: roadmapSchema,
              temperature: 0.1,
            },
          }),
          (m) => pushLog(job, m)
        );
      } else {
        // Trường hợp người dùng chọn riêng 1 file và chỉ định khoảng trang cụ thể
        for (const docRow of targetDocs) {
          const fName = String(docRow.file_name);
          if (String(docRow.file_type) === "pdf") {
            const prep = await preparePdfPart(
              ai,
              path.join(UPLOADS_DIR, String(docRow.file_path)),
              isSingleDoc ? fromPage : undefined,
              isSingleDoc ? toPage : undefined,
              (m) => pushLog(job, m)
            );
            cleanups.push(prep.cleanup);
            sharedParts.push(...prep.parts);
            loadedNames.push(fName);
          } else if (docRow.extracted_text) {
            sharedParts.push({ text: String(docRow.extracted_text).slice(0, 40000) });
            loadedNames.push(fName);
          }
        }
        var tocResp = await generateWithFallback(
          ai,
          targetModel,
          (m) => ({
            model: m,
            contents: [
              {
                role: "user",
                parts: [
                  ...sharedParts,
                  {
                    text: `Đọc tài liệu ${level} đính kèm và liệt kê đầy đủ các bài học (lessonNumber, chineseTitle, title, summary, startPage, endPage).`,
                  },
                ],
              },
            ],
            config: {
              systemInstruction:
                "Bạn là chuyên gia giáo trình chuẩn HSK. Hãy xuất đầy đủ danh sách các bài học.",
              responseMimeType: "application/json",
              responseSchema: roadmapSchema,
              temperature: 0.1,
            },
          }),
          (m) => pushLog(job, m)
        );
      }

      // Nạp các tài liệu đầy đủ cho Bước 2 (không bỏ qua file lớn — tự chia cụm trang <= 45MB!)
      if (generateDetails && sharedParts.length === 0) {
        for (const docRow of targetDocs) {
          const fName = String(docRow.file_name);
          const fType = String(docRow.file_type);
          const fCat = String(docRow.category);

          if (fType === "pdf") {
            const fullPath = path.join(UPLOADS_DIR, String(docRow.file_path));
            const prep = await preparePdfPart(ai, fullPath, undefined, undefined, (m) =>
              pushLog(job, m)
            );
            cleanups.push(prep.cleanup);
            sharedParts.push({ text: `\n--- TÀI LIỆU (${fCat}): ${fName} (${prep.rangeLabel}) ---` });
            sharedParts.push(...prep.parts);
            loadedNames.push(fName);
          } else if (docRow.extracted_text) {
            sharedParts.push({
              text: `\n--- TÀI LIỆU (${fCat}): ${fName} ---\n${String(docRow.extracted_text).slice(
                0,
                40000
              )}`,
            });
            loadedNames.push(fName);
          }
        }
      }

      if (!tocResp.text) throw new Error("Gemini không trả về danh sách bài học.");
      const parsed = JSON.parse(tocResp.text) as {
        lessons?: Array<{
          lessonNumber: number;
          chineseTitle: string;
          title: string;
          summary: string;
          startPage?: number;
          endPage?: number;
        }>;
      };

      const items = (parsed.lessons || [])
        .filter((l) => l && Number(l.lessonNumber) >= 1)
        .sort((a, b) => Number(a.lessonNumber) - Number(b.lessonNumber));

      if (items.length === 0) {
        throw new Error("AI chưa tìm thấy danh sách bài học trong các tài liệu này.");
      }

      const offset = Number(pageOffset) || 0;
      const now = new Date().toISOString();
      job.total = generateDetails ? items.length : 1;
      job.current = 0;

      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const num = Number(item.lessonNumber);
        const startP = item.startPage ? item.startPage + offset : undefined;
        const nextStart = items[i + 1]?.startPage ? items[i + 1].startPage! + offset - 1 : undefined;
        const endP = item.endPage ? item.endPage + offset : nextStart;
        const sourcePages =
          startP && endP && endP >= startP
            ? `Trang ${startP}–${endP}`
            : startP
            ? `Từ trang ${startP}`
            : `${loadedNames.length} sách ${level}`;

        saveLessonData(
          level,
          num,
          { title: item.title, chineseTitle: item.chineseTitle, summary: item.summary },
          sourcePages,
          writingDoc?.public_url
        );
      }
      pushLog(job, `Đã tạo khung ${items.length} bài học từ ${loadedNames.length} file ${level}!`);

      // Bước 2: Bóc tách chi tiết từng bài bằng TẤT CẢ các file đã nạp!
      if (generateDetails) {
        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          const num = Number(item.lessonNumber);
          job.current = i + 1;
          pushLog(
            job,
            `Đang bóc tách Bài ${num}/${items.length}: ${item.chineseTitle} (${item.title})...`
          );

          try {
            const lessonResp = await generateWithFallback(
              ai,
              targetModel,
              (m) => ({
                model: m,
                contents: [
                  {
                    role: "user",
                    parts: [
                      ...sharedParts,
                      {
                        text: `Đối chiếu TẤT CẢ ${loadedNames.length} tài liệu đính kèm (${loadedNames.join(", ")}), hãy bóc tách ĐẦY ĐỦ và SÁT SÁCH nội dung của **Bài ${num}: ${item.chineseTitle} (${item.title})** thành JSON gồm:
- dialogue: toàn bộ đoạn hội thoại chính của Bài ${num} (speaker, hanzi, pinyin có dấu, nghĩa tiếng Việt)
- grammar: các điểm ngữ pháp trọng tâm của Bài ${num} kèm ví dụ (kết hợp ghi chú từ sách giáo khoa / BH nếu có)
- vocab: đầy đủ từ mới của Bài ${num} (hanzi, pinyin có dấu, meaningVi, pos, exampleHanzi, examplePinyin, exampleVi)
- exercises: 5-10 câu hỏi bài tập bám sát Bài ${num} (ưu tiên lấy câu từ Sách bài tập / BT nếu có!) kèm đáp án & giải thích tiếng Việt.`,
                      },
                    ],
                  },
                ],
                config: {
                  systemInstruction: SYSTEM_PROMPT,
                  responseMimeType: "application/json",
                  responseSchema: lessonSchema,
                  temperature: 0.15,
                },
              }),
              (m) => pushLog(job, m)
            );
            if (lessonResp.text) {
              const lData = JSON.parse(lessonResp.text);
              const startP = item.startPage ? item.startPage + offset : undefined;
              const nextStart = items[i + 1]?.startPage ? items[i + 1].startPage! + offset - 1 : undefined;
              const endP = item.endPage ? item.endPage + offset : nextStart;
              const srcPages =
                startP && endP && endP >= startP
                  ? `Trang ${startP}–${endP}`
                  : `${loadedNames.length} sách ${level}`;
              const saved = saveLessonData(level, num, lData, srcPages, writingDoc?.public_url);
              pushLog(
                job,
                `Xong Bài ${num}: +${saved.addedVocab} từ mới, +${saved.addedExercises} câu bài tập.`
              );
            }
          } catch (lessonErr) {
            pushLog(
              job,
              `Lưu ý Bài ${num}: ${
                lessonErr instanceof Error ? lessonErr.message : "lỗi tạm thời"
              }, đã giữ khung bài.`
            );
          }

          if (i < items.length - 1) {
            await new Promise((r) => setTimeout(r, 2500));
          }
        }
      } else {
        job.current = 1;
      }

      db.prepare("UPDATE lessons SET updated_at = ? WHERE level = ?").run(now, level);
      scheduleCloudBackup();
      job.status = "done";
      job.finishedAt = new Date().toISOString();
      pushLog(
        job,
        `Hoàn tất! Đã tạo xong lộ trình ${level} gồm ${items.length} bài từ ${loadedNames.length} file tài liệu.`
      );
    } catch (err) {
      job.status = "error";
      job.error = err instanceof Error ? err.message : "Lỗi xử lý AI.";
      job.finishedAt = new Date().toISOString();
      pushLog(job, `Lỗi: ${job.error}`);
    } finally {
      for (const fn of cleanups) {
        await fn();
      }
    }
  })();
});

aiRouter.post("/generate-lesson", async (req, res) => {
  const apiKey = resolveApiKey(req.headers["x-gemini-api-key"]);
  if (!apiKey) {
    res.status(400).json({
      error: "Chưa có Gemini API Key. Hãy đặt GEMINI_API_KEY trong backend/.env hoặc mục Cài đặt.",
    });
    return;
  }

  const ai = new GoogleGenAI({ apiKey });
  let cleanupPdf: (() => Promise<void>) | null = null;

  try {
    const {
      documentId,
      level = "HSK1",
      lessonNumber = 1,
      fromPage,
      toPage,
      customPrompt = "",
      model,
    } = req.body as {
      documentId: string;
      level?: HskLevel;
      lessonNumber?: number;
      fromPage?: number;
      toPage?: number;
      customPrompt?: string;
      model?: string;
    };

    const docRow = db.prepare("SELECT * FROM documents WHERE id = ?").get(documentId) as
      | Record<string, unknown>
      | undefined;
    if (!docRow) {
      res.status(404).json({ error: "Không tìm thấy tài liệu trong database." });
      return;
    }

    const parts: Array<
      | { text: string }
      | { inlineData: { data: string; mimeType: string } }
      | { fileData: { fileUri: string; mimeType: string } }
    > = [
      {
        text: `Bóc tách dữ liệu JSON bài học sát giáo trình cho ${level}, Bài ${lessonNumber} (loại file: ${docRow.category}). ${
          customPrompt ? `Yêu cầu thêm: ${customPrompt}` : ""
        }`,
      },
    ];

    let sourcePages = String(docRow.file_name);

    if (docRow.file_type === "pdf") {
      const prep = await preparePdfPart(
        ai,
        path.join(UPLOADS_DIR, String(docRow.file_path)),
        fromPage,
        toPage
      );
      cleanupPdf = prep.cleanup;
      parts.push(...prep.parts);
      sourcePages = `${prep.rangeLabel} (${docRow.file_name})`;
    } else if (docRow.extracted_text) {
      parts.push({ text: `Nội dung:\n${String(docRow.extracted_text).slice(0, 60000)}` });
    } else {
      res.status(400).json({ error: "Định dạng file này chưa hỗ trợ bóc tách bằng AI." });
      return;
    }

    const targetModel = model || process.env.GEMINI_MODEL || "gemini-3.5-flash";
    const response = await generateWithFallback(ai, targetModel, (m) => ({
      model: m,
      contents: [{ role: "user", parts }],
      config: {
        systemInstruction: SYSTEM_PROMPT,
        responseMimeType: "application/json",
        responseSchema: lessonSchema,
        temperature: 0.15,
      },
    }));

    if (!response.text) {
      res.status(502).json({ error: "Gemini không trả về kết quả." });
      return;
    }

    const data = JSON.parse(response.text);
    const num = Math.max(1, Number(lessonNumber) || 1);
    const saved = saveLessonData(level, num, data, sourcePages);
    const savedLesson = db.prepare("SELECT * FROM lessons WHERE id = ?").get(saved.lessonId) as Record<
      string,
      unknown
    >;
    const savedVocab = db
      .prepare("SELECT * FROM vocabulary WHERE lesson_id = ?")
      .all(saved.lessonId) as Record<string, unknown>[];

    res.json({
      ok: true,
      message: `Đã lưu ${level} · Bài ${num} vào database (${saved.addedVocab} từ mới, ${saved.addedExercises} câu bài tập)!`,
      data: {
        lesson: mapLessonRow(savedLesson),
        vocab: savedVocab.map(mapVocabRow),
      },
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Lỗi gọi Gemini AI." });
  } finally {
    if (cleanupPdf) await cleanupPdf();
  }
});
