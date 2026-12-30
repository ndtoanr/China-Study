export type HskLevel = "HSK1" | "HSK2" | "HSK3" | "HSK4";

export type DocumentCategory =
  | "textbook"
  | "workbook"
  | "writing"
  | "audio_textbook"
  | "audio_workbook"
  | "other";

export interface LibraryDocument {
  id: string;
  title: string;
  fileName: string;
  level: HskLevel;
  category: DocumentCategory;
  fileType: string;
  fileSize: number;
  pageCount?: number;
  lessonNumber?: number;
  filePath?: string;
  publicUrl?: string;
  extractedText?: string;
  status: "ready" | "processing" | "error";
  createdAt: string;
}

export interface DialogueLine {
  speaker: string;
  hanzi: string;
  pinyin: string;
  vi: string;
}

export interface GrammarPoint {
  pattern: string;
  title: string;
  explanation: string;
  examples: Array<{
    hanzi: string;
    pinyin: string;
    vi: string;
  }>;
}

export interface ExerciseItem {
  id: string;
  type: "listening" | "reading" | "choice" | "true_false";
  question: string;
  chinesePrompt?: string;
  pinyinPrompt?: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface LessonProgress {
  textbook: boolean;
  audio: boolean;
  workbook: boolean;
  writing: boolean;
}

export interface VocabItem {
  id: string;
  lessonId: string;
  level: HskLevel;
  hanzi: string;
  pinyin: string;
  meaningVi: string;
  pos?: string;
  exampleHanzi?: string;
  examplePinyin?: string;
  exampleVi?: string;
  srsEase: number;
  srsInterval: number;
  srsReps: number;
  nextReviewAt: string;
  lastReviewedAt?: string;
  status: "new" | "learning" | "mastered";
}

export interface Lesson {
  id: string;
  level: HskLevel;
  lessonNumber: number;
  title: string;
  chineseTitle: string;
  summary: string;
  sourcePages?: string;
  textbookAudioKey?: string;
  textbookAudioUrl?: string;
  textbookAudioName?: string;
  workbookAudioKey?: string;
  workbookAudioUrl?: string;
  workbookAudioName?: string;
  writingPdfUrl?: string;
  writingPdfKey?: string;
  dialogue: DialogueLine[];
  grammar: GrammarPoint[];
  exercises: ExerciseItem[];
  progress: LessonProgress;
  lastQuizScore?: number;
  createdAt: string;
  updatedAt: string;
}

export interface StudyLog {
  date: string;
  cardsReviewed: number;
  lessonsCompleted: number;
  minutesSpent: number;
}

export interface AppSettings {
  dailyNewWords: number;
  speechRate: number;
  showPinyinByDefault: boolean;
  showViByDefault: boolean;
  geminiApiKey?: string;
  geminiModel: string;
  activeLevel: HskLevel;
}

export interface AppStateData {
  lessons: Lesson[];
  vocab: VocabItem[];
  documents: LibraryDocument[];
  studyLogs: StudyLog[];
  settings: AppSettings;
}

export type SrsRating = 1 | 2 | 3 | 4;
