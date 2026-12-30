import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { DocumentDTO, LessonDTO, VocabDTO } from "./lib/types.js";

const BACKEND_ROOT = path.resolve(import.meta.dirname, "..");
export const DB_PATH = path.resolve(
  process.env.DB_PATH || path.join(BACKEND_ROOT, "data", "hanlo.db")
);
export const UPLOADS_DIR = path.resolve(
  process.env.UPLOADS_DIR || path.join(BACKEND_ROOT, "uploads")
);

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
for (const lv of ["HSK1", "HSK2", "HSK3", "HSK4"]) {
  fs.mkdirSync(path.join(UPLOADS_DIR, lv), { recursive: true });
}

export const db = new DatabaseSync(DB_PATH);
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA foreign_keys = ON;");

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      file_name TEXT NOT NULL,
      level TEXT NOT NULL,
      category TEXT NOT NULL,
      file_type TEXT NOT NULL,
      file_size INTEGER NOT NULL DEFAULT 0,
      page_count INTEGER,
      lesson_number INTEGER,
      file_path TEXT NOT NULL,
      public_url TEXT NOT NULL,
      extracted_text TEXT,
      status TEXT NOT NULL DEFAULT 'ready',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS lessons (
      id TEXT PRIMARY KEY,
      level TEXT NOT NULL,
      lesson_number INTEGER NOT NULL,
      title TEXT NOT NULL,
      chinese_title TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL DEFAULT '',
      source_pages TEXT,
      textbook_audio_url TEXT,
      textbook_audio_name TEXT,
      workbook_audio_url TEXT,
      workbook_audio_name TEXT,
      writing_pdf_url TEXT,
      dialogue_json TEXT NOT NULL DEFAULT '[]',
      grammar_json TEXT NOT NULL DEFAULT '[]',
      exercises_json TEXT NOT NULL DEFAULT '[]',
      progress_json TEXT NOT NULL DEFAULT '{"textbook":false,"audio":false,"workbook":false,"writing":false}',
      last_quiz_score INTEGER,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS vocabulary (
      id TEXT PRIMARY KEY,
      lesson_id TEXT NOT NULL,
      level TEXT NOT NULL,
      hanzi TEXT NOT NULL,
      pinyin TEXT NOT NULL,
      meaning_vi TEXT NOT NULL,
      pos TEXT NOT NULL DEFAULT '',
      example_hanzi TEXT NOT NULL DEFAULT '',
      example_pinyin TEXT NOT NULL DEFAULT '',
      example_vi TEXT NOT NULL DEFAULT '',
      srs_ease REAL NOT NULL DEFAULT 2.5,
      srs_interval INTEGER NOT NULL DEFAULT 0,
      srs_reps INTEGER NOT NULL DEFAULT 0,
      next_review_at TEXT NOT NULL,
      last_reviewed_at TEXT,
      status TEXT NOT NULL DEFAULT 'new',
      FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS study_logs (
      studied_date TEXT PRIMARY KEY,
      cards_reviewed INTEGER NOT NULL DEFAULT 0,
      lessons_completed INTEGER NOT NULL DEFAULT 0,
      minutes_spent INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_lessons_level ON lessons(level, lesson_number);
    CREATE INDEX IF NOT EXISTS idx_vocab_lesson ON vocabulary(lesson_id);
    CREATE INDEX IF NOT EXISTS idx_vocab_review ON vocabulary(next_review_at);
    CREATE INDEX IF NOT EXISTS idx_docs_level ON documents(level, category);
  `);

  // Default settings
  const defaults: Record<string, string> = {
    dailyNewWords: "15",
    speechRate: "0.85",
    showPinyinByDefault: "true",
    showViByDefault: "true",
    geminiModel: process.env.GEMINI_MODEL || "gemini-3.5-flash",
    activeLevel: "HSK1",
  };
  const upsertSetting = db.prepare(
    "INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)"
  );
  for (const [k, v] of Object.entries(defaults)) {
    upsertSetting.run(k, v);
  }
  // Tự nâng cấp nếu DB cũ vẫn lưu model gemini-2.5-flash đã ngừng cho user mới
  db.prepare("UPDATE settings SET value = ? WHERE key = 'geminiModel' AND value = 'gemini-2.5-flash'").run(
    "gemini-3.5-flash"
  );

  // Seed sample HSK1 lessons on first boot only
  const countRow = db.prepare("SELECT COUNT(*) as c FROM lessons").get() as { c: number };
  if (countRow.c === 0) {
    seedSampleHsk1();
  }
}

export function seedSampleHsk1() {
  const now = new Date().toISOString();
  const insertLesson = db.prepare(`
    INSERT OR IGNORE INTO lessons (
      id, level, lesson_number, title, chinese_title, summary, source_pages,
      dialogue_json, grammar_json, exercises_json, progress_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const lessons = [
    {
      id: "hsk1-lesson-1",
      level: "HSK1",
      lesson_number: 1,
      title: "Xin chào",
      chinese_title: "你好",
      summary: "Chào hỏi cơ bản, dùng kính ngữ 您 và đáp lời xin lỗi – không sao đâu.",
      source_pages: "Dữ liệu mẫu HSK1",
      dialogue: [
        { speaker: "A", hanzi: "你好！", pinyin: "Nǐ hǎo!", vi: "Xin chào!" },
        { speaker: "B", hanzi: "你好！", pinyin: "Nǐ hǎo!", vi: "Xin chào!" },
        { speaker: "A", hanzi: "您好！", pinyin: "Nín hǎo!", vi: "Chào ngài / chào thầy cô ạ!" },
        { speaker: "A", hanzi: "对不起！", pinyin: "Duìbuqǐ!", vi: "Xin lỗi!" },
        { speaker: "B", hanzi: "没关系！", pinyin: "Méi guānxi!", vi: "Không có gì đâu!" },
      ],
      grammar: [
        {
          pattern: "Thanh 3 + Thanh 3 → Thanh 2 + Thanh 3",
          title: "Biến điệu của 你好",
          explanation: "Khi hai chữ thanh 3 đứng cạnh nhau, chữ đầu đọc thành thanh 2 (ní hǎo).",
          examples: [{ hanzi: "你好", pinyin: "nǐ hǎo → ní hǎo", vi: "Xin chào" }],
        },
      ],
      exercises: [
        {
          id: "h1l1-q1",
          type: "choice",
          question: "Khi chào thầy cô giáo lần đầu, bạn nên nói câu nào?",
          options: ["你好！", "您好！", "对不起！", "没关系！"],
          correctIndex: 1,
          explanation: "您 (nín) là kính ngữ của 你.",
        },
        {
          id: "h1l1-q2",
          type: "listening",
          question: "Đáp lại câu “对不起！” thế nào cho lịch sự?",
          chinesePrompt: "对不起！",
          pinyinPrompt: "Duìbuqǐ!",
          options: ["没关系！", "谢谢！", "再见！", "你们好！"],
          correctIndex: 0,
          explanation: "没关系 nghĩa là không có gì / không sao đâu.",
        },
      ],
    },
    {
      id: "hsk1-lesson-2",
      level: "HSK1",
      lesson_number: 2,
      title: "Cảm ơn bạn",
      chinese_title: "谢谢你",
      summary: "Luyện cảm ơn, đáp lời đừng khách sáo và tạm biệt.",
      source_pages: "Dữ liệu mẫu HSK1",
      dialogue: [
        { speaker: "A", hanzi: "谢谢你！", pinyin: "Xièxie nǐ!", vi: "Cảm ơn bạn!" },
        { speaker: "B", hanzi: "不客气！", pinyin: "Bú kèqi!", vi: "Đừng khách sáo!" },
        { speaker: "A", hanzi: "再见！", pinyin: "Zàijiàn!", vi: "Tạm biệt!" },
      ],
      grammar: [
        {
          pattern: "不 + Thanh 4 → bú",
          title: "Biến điệu của 不",
          explanation: "Trước chữ mang thanh 4, 不 đọc thành thanh 2 (bú kèqi).",
          examples: [{ hanzi: "不客气", pinyin: "bú kèqi", vi: "Đừng khách sáo" }],
        },
      ],
      exercises: [
        {
          id: "h1l2-q1",
          type: "choice",
          question: "Cụm nào nghĩa là “Đừng khách sáo”?",
          options: ["没关系", "不客气", "对不起", "再见"],
          correctIndex: 1,
          explanation: "不客气 (bú kèqi) dùng đáp lại lời cảm ơn.",
        },
      ],
    },
    {
      id: "hsk1-lesson-3",
      level: "HSK1",
      lesson_number: 3,
      title: "Bạn tên là gì?",
      chinese_title: "你叫什么名字",
      summary: "Hỏi tên, giới thiệu nghề nghiệp/quốc tịch và câu hỏi với 吗.",
      source_pages: "Dữ liệu mẫu HSK1",
      dialogue: [
        { speaker: "A", hanzi: "你叫什么名字？", pinyin: "Nǐ jiào shénme míngzi?", vi: "Bạn tên là gì?" },
        { speaker: "B", hanzi: "我叫李月。", pinyin: "Wǒ jiào Lǐ Yuè.", vi: "Tôi tên là Lý Nguyệt." },
        { speaker: "A", hanzi: "你是老师吗？", pinyin: "Nǐ shì lǎoshī ma?", vi: "Bạn là giáo viên phải không?" },
        { speaker: "B", hanzi: "我不是老师，我是学生。", pinyin: "Wǒ bú shì lǎoshī, wǒ shì xuésheng.", vi: "Tôi không phải giáo viên, tôi là học sinh." },
      ],
      grammar: [
        {
          pattern: "A 是 B / A 是 B 吗？",
          title: "Câu chữ 是 và câu hỏi Có/Không",
          explanation: "Thêm 吗 vào cuối câu trần thuật để tạo câu hỏi có/không.",
          examples: [{ hanzi: "我是越南人。", pinyin: "Wǒ shì Yuènánrén.", vi: "Tôi là người Việt Nam." }],
        },
      ],
      exercises: [
        {
          id: "h1l3-q1",
          type: "choice",
          question: "Điền từ đúng: 我____越南人。",
          options: ["叫", "是", "什么", "吗"],
          correctIndex: 1,
          explanation: "Dùng 是 (là) để giới thiệu quốc tịch.",
        },
      ],
    },
  ];

  for (const l of lessons) {
    insertLesson.run(
      l.id,
      l.level,
      l.lesson_number,
      l.title,
      l.chinese_title,
      l.summary,
      l.source_pages,
      JSON.stringify(l.dialogue),
      JSON.stringify(l.grammar),
      JSON.stringify(l.exercises),
      JSON.stringify({ textbook: false, audio: false, workbook: false, writing: false }),
      now,
      now
    );
  }

  const insertVocab = db.prepare(`
    INSERT OR IGNORE INTO vocabulary (
      id, lesson_id, level, hanzi, pinyin, meaning_vi, pos,
      example_hanzi, example_pinyin, example_vi, next_review_at, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new')
  `);

  const vocab = [
    ["v-1-1", "hsk1-lesson-1", "HSK1", "你", "nǐ", "bạn, cậu", "đại từ", "你好！", "Nǐ hǎo!", "Xin chào!"],
    ["v-1-2", "hsk1-lesson-1", "HSK1", "好", "hǎo", "tốt, khỏe", "tính từ", "老师好！", "Lǎoshī hǎo!", "Chào thầy cô!"],
    ["v-1-3", "hsk1-lesson-1", "HSK1", "您", "nín", "ngài (kính ngữ)", "đại từ", "您好！", "Nín hǎo!", "Chào ngài ạ!"],
    ["v-1-4", "hsk1-lesson-1", "HSK1", "对不起", "duìbuqǐ", "xin lỗi", "động từ", "对不起！", "Duìbuqǐ!", "Xin lỗi!"],
    ["v-1-5", "hsk1-lesson-1", "HSK1", "没关系", "méi guānxi", "không có gì", "cụm từ", "没关系！", "Méi guānxi!", "Không sao đâu!"],
    ["v-2-1", "hsk1-lesson-2", "HSK1", "谢谢", "xièxie", "cảm ơn", "động từ", "谢谢你！", "Xièxie nǐ!", "Cảm ơn bạn!"],
    ["v-2-2", "hsk1-lesson-2", "HSK1", "不客气", "bú kèqi", "đừng khách sáo", "cụm từ", "不客气！", "Bú kèqi!", "Đừng khách sáo!"],
    ["v-2-3", "hsk1-lesson-2", "HSK1", "再见", "zàijiàn", "tạm biệt", "động từ", "再见！", "Zàijiàn!", "Tạm biệt!"],
    ["v-3-1", "hsk1-lesson-3", "HSK1", "叫", "jiào", "gọi là, tên là", "động từ", "我叫李月。", "Wǒ jiào Lǐ Yuè.", "Tôi tên là Lý Nguyệt."],
    ["v-3-2", "hsk1-lesson-3", "HSK1", "什么", "shénme", "cái gì", "đại từ", "你叫什么名字？", "Nǐ jiào shénme míngzi?", "Bạn tên là gì?"],
    ["v-3-3", "hsk1-lesson-3", "HSK1", "名字", "míngzi", "tên", "danh từ", "我的名字很好听。", "Wǒ de míngzi hěn hǎotīng.", "Tên tôi rất hay."],
    ["v-3-4", "hsk1-lesson-3", "HSK1", "老师", "lǎoshī", "giáo viên", "danh từ", "你是老师吗？", "Nǐ shì lǎoshī ma?", "Bạn là giáo viên à?"],
    ["v-3-5", "hsk1-lesson-3", "HSK1", "学生", "xuésheng", "học sinh", "danh từ", "我是学生。", "Wǒ shì xuésheng.", "Tôi là học sinh."],
  ];

  for (const v of vocab) {
    insertVocab.run(...v, now);
  }
}

export function mapLessonRow(r: Record<string, unknown>): LessonDTO {
  return {
    id: String(r.id),
    level: r.level as LessonDTO["level"],
    lessonNumber: Number(r.lesson_number),
    title: String(r.title),
    chineseTitle: String(r.chinese_title || ""),
    summary: String(r.summary || ""),
    sourcePages: r.source_pages ? String(r.source_pages) : undefined,
    textbookAudioUrl: r.textbook_audio_url ? String(r.textbook_audio_url) : undefined,
    textbookAudioName: r.textbook_audio_name ? String(r.textbook_audio_name) : undefined,
    workbookAudioUrl: r.workbook_audio_url ? String(r.workbook_audio_url) : undefined,
    workbookAudioName: r.workbook_audio_name ? String(r.workbook_audio_name) : undefined,
    writingPdfUrl: r.writing_pdf_url ? String(r.writing_pdf_url) : undefined,
    dialogue: JSON.parse(String(r.dialogue_json || "[]")),
    grammar: JSON.parse(String(r.grammar_json || "[]")),
    exercises: JSON.parse(String(r.exercises_json || "[]")),
    progress: JSON.parse(
      String(r.progress_json || '{"textbook":false,"audio":false,"workbook":false,"writing":false}')
    ),
    lastQuizScore: r.last_quiz_score != null ? Number(r.last_quiz_score) : undefined,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

export function mapVocabRow(r: Record<string, unknown>): VocabDTO {
  return {
    id: String(r.id),
    lessonId: String(r.lesson_id),
    level: r.level as VocabDTO["level"],
    hanzi: String(r.hanzi),
    pinyin: String(r.pinyin),
    meaningVi: String(r.meaning_vi),
    pos: String(r.pos || ""),
    exampleHanzi: String(r.example_hanzi || ""),
    examplePinyin: String(r.example_pinyin || ""),
    exampleVi: String(r.example_vi || ""),
    srsEase: Number(r.srs_ease ?? 2.5),
    srsInterval: Number(r.srs_interval ?? 0),
    srsReps: Number(r.srs_reps ?? 0),
    nextReviewAt: String(r.next_review_at),
    lastReviewedAt: r.last_reviewed_at ? String(r.last_reviewed_at) : undefined,
    status: (r.status as VocabDTO["status"]) || "new",
  };
}

export function mapDocumentRow(r: Record<string, unknown>): DocumentDTO {
  return {
    id: String(r.id),
    title: String(r.title),
    fileName: String(r.file_name),
    level: r.level as DocumentDTO["level"],
    category: r.category as DocumentDTO["category"],
    fileType: String(r.file_type),
    fileSize: Number(r.file_size || 0),
    pageCount: r.page_count != null ? Number(r.page_count) : undefined,
    lessonNumber: r.lesson_number != null ? Number(r.lesson_number) : undefined,
    filePath: String(r.file_path),
    publicUrl: String(r.public_url),
    extractedText: r.extracted_text ? String(r.extracted_text) : undefined,
    status: (r.status as DocumentDTO["status"]) || "ready",
    createdAt: String(r.created_at),
  };
}

export function bumpStudyLog(delta: { cards?: number; lessons?: number; minutes?: number }) {
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
  db.prepare(`
    INSERT INTO study_logs (studied_date, cards_reviewed, lessons_completed, minutes_spent)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(studied_date) DO UPDATE SET
      cards_reviewed = cards_reviewed + excluded.cards_reviewed,
      lessons_completed = lessons_completed + excluded.lessons_completed,
      minutes_spent = minutes_spent + excluded.minutes_spent
  `).run(today, delta.cards || 0, delta.lessons || 0, delta.minutes || 0);
}
