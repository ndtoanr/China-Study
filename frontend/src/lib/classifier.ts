import type { DocumentCategory, HskLevel } from "./types";

export function normalizeForMatch(input: string): string {
  return input
    .normalize("NFC")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function detectHskLevel(fileName: string, fallback: HskLevel = "HSK1"): HskLevel {
  const n = normalizeForMatch(fileName);
  if (/hsk[\s_-]*1\b/.test(n)) return "HSK1";
  if (/hsk[\s_-]*2\b/.test(n)) return "HSK2";
  if (/hsk[\s_-]*3\b/.test(n)) return "HSK3";
  if (/hsk[\s_-]*4\b/.test(n)) return "HSK4";
  return fallback;
}

export function detectDocumentCategory(fileName: string): DocumentCategory {
  const n = normalizeForMatch(fileName);
  const isAudioOrZip = /\.(mp3|wav|m4a|ogg|webm|zip)$/i.test(n);

  if (isAudioOrZip) {
    if (/(bai tap|sach bai tap|workbook|exercise|[-_\s]bt\b)/.test(n)) {
      return "audio_workbook";
    }
    return "audio_textbook";
  }

  if (/(tap viet|luyen viet|viet chu|writing)/.test(n)) return "writing";
  if (/(bai tap|workbook|exercise|[-_\s]bt\b)/.test(n)) return "workbook";
  if (
    /(giao khoa|giao trinh|textbook|[-_\s]bh\b|chuan\s*hsk)/.test(n) ||
    /(上|下)/.test(fileName)
  ) {
    return "textbook";
  }
  return "other";
}

export function detectLessonNumber(fileName: string): number | undefined {
  const base = fileName.split(/[\\/]/).pop() || fileName;
  const clean = normalizeForMatch(base).replace(/\.(mp3|wav|m4a|ogg|webm)$/i, "");
  const patterns = [
    /(?:bai|lesson|unit|课|第)\s*0*(\d{1,2})/,
    /(?:^|[\s_-])l0*(\d{1,2})(?:[\s_-]|$)/,
    /(\d{1,2})\s*[-–_]\s*\d{1,2}/,
  ];
  for (const regex of patterns) {
    const match = clean.match(regex);
    if (match) {
      const n = Number(match[1]);
      if (n >= 1 && n <= 30) return n;
    }
  }
  const lead = clean.match(/^0*(\d{1,2})(?:\D|$)/);
  if (lead) {
    const n = Number(lead[1]);
    if (n >= 1 && n <= 30) return n;
  }
  return undefined;
}

export const CATEGORY_LABELS: Record<DocumentCategory, string> = {
  textbook: "Giáo khoa / Giáo trình",
  workbook: "Bài tập",
  writing: "Tập viết",
  audio_textbook: "MP3 Giáo trình",
  audio_workbook: "MP3 Bài tập",
  other: "Tài liệu khác",
};

export const CATEGORY_COLORS: Record<DocumentCategory, string> = {
  textbook: "bg-[#C83E2B]/10 text-[#C83E2B] border-[#C83E2B]/20",
  workbook: "bg-[#D97706]/10 text-[#B45309] border-[#D97706]/25",
  writing: "bg-[#1F6F66]/10 text-[#1F6F66] border-[#1F6F66]/20",
  audio_textbook: "bg-[#3B5BDB]/10 text-[#3B5BDB] border-[#3B5BDB]/20",
  audio_workbook: "bg-[#7048E8]/10 text-[#7048E8] border-[#7048E8]/20",
  other: "bg-stone-500/10 text-stone-600 border-stone-500/20",
};

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 KB";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
