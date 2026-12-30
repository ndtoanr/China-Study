import type { DocumentCategory, HskLevel } from "./types.js";

/**
 * Chuẩn hoá tên file (hỗ trợ cả Unicode NFD từ macOS/Google Drive và NFC Windows,
 * đồng thời tạo bản bỏ dấu tiếng Việt để phân loại chính xác 100%).
 */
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

  // Tập viết (Writing practice sheet)
  if (/(tap viet|luyen viet|viet chu|writing)/.test(n)) {
    return "writing";
  }

  // Sách bài tập / HSK-X-BT
  if (/(bai tap|workbook|exercise|[-_\s]bt\b)/.test(n)) {
    return "workbook";
  }

  // Sách giáo khoa / Giáo trình / HSK-X-BH / Chuẩn HSK 4 上/下
  if (
    /(giao khoa|giao trinh|textbook|[-_\s]bh\b|chuan\s*hsk)/.test(n) ||
    /(上|下)/.test(fileName)
  ) {
    return "textbook";
  }

  return "other";
}

/**
 * CHỈ dùng để tách số bài từ tên file MP3/audio đơn lẻ.
 * Không gọi cho sách PDF nguyên cuốn hay file ZIP tổng!
 */
export function detectLessonNumber(fileName: string): number | undefined {
  const base = fileName.split(/[\\/]/).pop() || fileName;
  const clean = normalizeForMatch(base).replace(/\.(mp3|wav|m4a|ogg|webm)$/i, "");
  const patterns = [
    /(?:bai|lesson|unit|课|第)\s*0*(\d{1,2})/,
    /(?:^|[\s_-])l0*(\d{1,2})(?:[\s_-]|$)/,
    /^0*(\d{1,2})\s*[-–_]\s*\d{1,2}/,
    /(\d{1,2})\s*[-–_]\s*\d{1,2}/,
  ];
  for (const re of patterns) {
    const m = clean.match(re);
    if (m) {
      const num = Number(m[1]);
      if (num >= 1 && num <= 30) return num;
    }
  }
  const lead = clean.match(/^0*(\d{1,2})(?:\D|$)/);
  if (lead) {
    const num = Number(lead[1]);
    if (num >= 1 && num <= 30) return num;
  }
  return undefined;
}

export function detectFileType(fileName: string): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".pdf")) return "pdf";
  if (lower.endsWith(".zip")) return "zip";
  if (lower.endsWith(".docx")) return "docx";
  if (lower.endsWith(".txt") || lower.endsWith(".md")) return "text";
  if (/\.(mp3|wav|m4a|ogg|webm)$/i.test(lower)) return "audio";
  return "other";
}
