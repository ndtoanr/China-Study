"use client";

import React, { Suspense, use, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  Eye,
  EyeOff,
  Languages,
  Loader2,
  PenTool,
  RotateCcw,
  Sparkles,
  Volume2,
  XCircle,
} from "lucide-react";
import { apiFetch, resolveMediaUrl } from "@/lib/api";
import { useHanLo } from "@/lib/store";
import { speakChinese } from "@/lib/speech";
import { getMediaBlob } from "@/lib/audio-db";
import { AudioPlayer, type AudioTrackOption } from "@/components/AudioPlayer";
import { WritingCanvas } from "@/components/WritingCanvas";

type TabId = "textbook" | "vocab" | "workbook" | "writing";

export default function LessonDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return (
    <Suspense
      fallback={
        <div className="paper-card p-6 text-center text-sm text-[var(--ink-muted)]">
          Đang tải bài học...
        </div>
      }
    >
      <LessonDetailContent id={id} />
    </Suspense>
  );
}

function LessonDetailContent({ id }: { id: string }) {
  const searchParams = useSearchParams();
  const initialTab = (searchParams.get("tab") as TabId) || "textbook";

  const { state, hydrated, toggleLessonProgress, recordQuizScore, refreshAll } = useHanLo();
  const [tab, setTab] = useState<TabId>(
    ["textbook", "vocab", "workbook", "writing"].includes(initialTab)
      ? initialTab
      : "textbook"
  );
  const [showPinyinOverride, setShowPinyinOverride] = useState<boolean | null>(null);
  const [showViOverride, setShowViOverride] = useState<boolean | null>(null);
  const showPinyin = showPinyinOverride ?? state.settings.showPinyinByDefault;
  const showVi = showViOverride ?? state.settings.showViByDefault;
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [writingPdfHref, setWritingPdfHref] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);

  const lesson = state.lessons.find((l) => l.id === id);
  const lessonVocab = state.vocab.filter((v) => v.lessonId === id);

  const toTracks = (docs: typeof state.documents): AudioTrackOption[] =>
    docs
      .filter((d) => Boolean(d.publicUrl))
      .sort((a, b) =>
        a.fileName.localeCompare(b.fileName, undefined, { numeric: true, sensitivity: "base" })
      )
      .map((d) => ({
        id: d.id,
        name: d.fileName,
        url: resolveMediaUrl(d.publicUrl) || "",
      }));

  const textbookTracks = lesson
    ? toTracks(
        state.documents.filter(
          (d) =>
            d.level === lesson.level &&
            d.fileType === "audio" &&
            d.category === "audio_textbook" &&
            d.lessonNumber === lesson.lessonNumber
        )
      )
    : [];

  const workbookTracks = lesson
    ? toTracks(
        state.documents.filter(
          (d) =>
            d.level === lesson.level &&
            d.fileType === "audio" &&
            d.category === "audio_workbook" &&
            d.lessonNumber === lesson.lessonNumber
        )
      )
    : [];

  const allTextbookLevelTracks = lesson
    ? toTracks(
        state.documents.filter(
          (d) =>
            d.level === lesson.level &&
            d.fileType === "audio" &&
            d.category === "audio_textbook"
        )
      )
    : [];

  const allWorkbookLevelTracks = lesson
    ? toTracks(
        state.documents.filter(
          (d) =>
            d.level === lesson.level &&
            d.fileType === "audio" &&
            d.category === "audio_workbook"
        )
      )
    : [];

  const handleAutoFillLesson = async (kind: "textbook" | "workbook") => {
    if (!lesson) return;
    const candidate =
      state.documents.find(
        (d) => d.level === lesson.level && d.category === kind && d.fileType === "pdf"
      ) ||
      state.documents.find(
        (d) => d.level === lesson.level && d.fileType === "pdf"
      );
    if (!candidate) {
      setAiNotice(`Chưa tìm thấy file PDF ${kind === "textbook" ? "Giáo khoa" : "Bài tập"} cho ${lesson.level}.`);
      return;
    }

    const match = lesson.sourcePages?.match(/(\d+)\s*[–-]\s*(\d+)/);
    const fromPage = match ? Number(match[1]) : 1;
    const toPage = match ? Math.min(Number(match[2]), fromPage + 10) : 8;

    setAiBusy(true);
    setAiNotice(null);
    try {
      const headers: Record<string, string> = {};
      if (state.settings.geminiApiKey) {
        headers["x-gemini-api-key"] = state.settings.geminiApiKey;
      }
      const res = await apiFetch<{ message: string }>("/api/ai/generate-lesson", {
        method: "POST",
        headers,
        body: JSON.stringify({
          documentId: candidate.id,
          level: lesson.level,
          lessonNumber: lesson.lessonNumber,
          fromPage,
          toPage,
          model: state.settings.geminiModel,
        }),
      });
      await refreshAll();
      setAiNotice(res.message);
    } catch (err) {
      setAiNotice(err instanceof Error ? err.message : "Lỗi AI tách nội dung bài học.");
    } finally {
      setAiBusy(false);
    }
  };

  useEffect(() => {
    let url: string | null = null;
    async function loadPdf() {
      if (lesson?.writingPdfKey) {
        const blob = await getMediaBlob(lesson.writingPdfKey).catch(() => undefined);
        if (blob) {
          url = URL.createObjectURL(blob);
          setWritingPdfHref(url);
          return;
        }
      }
      setWritingPdfHref(lesson?.writingPdfUrl || null);
    }
    loadPdf();
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [lesson?.writingPdfKey, lesson?.writingPdfUrl]);

  if (!hydrated) {
    return (
      <div className="paper-card p-6 text-center text-sm text-[var(--ink-muted)]">
        Đang tải bài học...
      </div>
    );
  }

  if (!lesson) {
    return (
      <div className="paper-card p-8 text-center space-y-3">
        <div className="font-bold text-lg">Không tìm thấy bài học</div>
        <Link
          href="/roadmap"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--accent)] text-white text-sm font-semibold"
        >
          <ArrowLeft className="w-4 h-4" /> Quay lại Lộ trình
        </Link>
      </div>
    );
  }

  const tabs: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }>; done: boolean }> = [
    { id: "textbook", label: "1. Đọc & Nghe", icon: BookOpen, done: lesson.progress.textbook },
    { id: "vocab", label: `2. Từ mới (${lessonVocab.length})`, icon: Languages, done: lessonVocab.length > 0 && lessonVocab.every((v) => v.status !== "new") },
    { id: "workbook", label: "3. Bài tập", icon: ClipboardCheck, done: lesson.progress.workbook },
    { id: "writing", label: "4. Tập viết", icon: PenTool, done: lesson.progress.writing },
  ];

  const handleSubmitQuiz = () => {
    if (lesson.exercises.length === 0) return;
    let correct = 0;
    lesson.exercises.forEach((q) => {
      if (answers[q.id] === q.correctIndex) correct += 1;
    });
    const pct = Math.round((correct / lesson.exercises.length) * 100);
    setSubmitted(true);
    recordQuizScore(lesson.id, pct);
  };

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/roadmap"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--ink-muted)] hover:text-[var(--ink)]"
        >
          <ArrowLeft className="w-4 h-4" /> {lesson.level}
        </Link>
        {lesson.sourcePages && (
          <span className="text-[11px] px-2.5 py-1 rounded-full bg-[var(--surface-muted)] text-[var(--ink-muted)]">
            {lesson.sourcePages}
          </span>
        )}
      </div>

      {/* Lesson Title */}
      <header className="space-y-1">
        <div className="text-xs font-semibold text-[var(--accent)]">
          {lesson.level} · Bài {lesson.lessonNumber}
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold flex flex-wrap items-baseline gap-2.5">
          <span className="font-hanzi">{lesson.chineseTitle}</span>
          <span className="text-lg sm:text-xl font-semibold text-[var(--ink-muted)]">
            {lesson.title}
          </span>
        </h1>
        <p className="text-sm text-[var(--ink-muted)]">{lesson.summary}</p>
      </header>

      {/* 4 Textbook Tabs */}
      <div className="grid grid-cols-4 gap-1.5 p-1 rounded-2xl bg-[var(--surface-muted)]">
        {tabs.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`relative py-2 px-1.5 rounded-xl text-[11px] sm:text-xs font-semibold flex flex-col sm:flex-row items-center justify-center gap-1 transition-all ${
                active
                  ? "bg-[var(--surface)] text-[var(--ink)] shadow-sm"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
              }`}
            >
              <t.icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{t.label}</span>
              {t.done && (
                <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[var(--jade)]" />
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: GIÁO KHOA */}
      {tab === "textbook" && (
        <div className="space-y-5">
          <AudioPlayer
            title={`MP3 Giáo trình — Bài ${lesson.lessonNumber}`}
            subtitle={lesson.textbookAudioName || "Hội thoại & từ mới chuẩn giáo khoa"}
            audioKey={lesson.textbookAudioKey}
            audioUrl={lesson.textbookAudioUrl}
            tracks={textbookTracks}
            allLevelTracks={allTextbookLevelTracks}
            onPlayed={() => toggleLessonProgress(lesson.id, "audio", true)}
          />

          {/* Dialogue Toggle Bar */}
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold text-base">Hội thoại chính</h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowPinyinOverride((v) => !(v ?? state.settings.showPinyinByDefault))}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1 border ${
                  showPinyin
                    ? "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]/25"
                    : "bg-[var(--surface)] text-[var(--ink-muted)] border-[var(--border)]"
                }`}
              >
                {showPinyin ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                Pinyin
              </button>
              <button
                type="button"
                onClick={() => setShowViOverride((v) => !(v ?? state.settings.showViByDefault))}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1 border ${
                  showVi
                    ? "bg-[var(--jade-soft)] text-[var(--jade)] border-[var(--jade)]/25"
                    : "bg-[var(--surface)] text-[var(--ink-muted)] border-[var(--border)]"
                }`}
              >
                {showVi ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                Dịch
              </button>
            </div>
          </div>

          {aiNotice && (
            <div className="p-3 rounded-xl bg-[var(--jade-soft)] text-[var(--jade)] text-xs font-medium">
              {aiNotice}
            </div>
          )}

          {lesson.dialogue.length === 0 ? (
            <div className="paper-card p-5 text-sm text-[var(--ink-muted)] text-center space-y-3">
              <p>
                Bài này chưa có hội thoại &amp; từ vựng. Bấm nút bên dưới để AI tự đọc{" "}
                <strong>{lesson.sourcePages || "trang PDF sách giáo khoa"}</strong> và điền đầy đủ vào bài!
              </p>
              <button
                type="button"
                disabled={aiBusy}
                onClick={() => void handleAutoFillLesson("textbook")}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--accent)] text-white text-xs font-semibold disabled:opacity-60"
              >
                {aiBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> Đang đọc PDF &amp; gọi Gemini AI...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" /> AI tự điền bài học từ sách {lesson.level}
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {lesson.dialogue.map((line, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => speakChinese(line.hanzi, state.settings.speechRate)}
                  className="w-full text-left paper-card p-3.5 flex items-start gap-3 hover:border-[var(--accent)]/40 active:scale-[0.99] transition-all"
                >
                  <span className="w-8 h-8 rounded-full bg-[var(--surface-muted)] text-xs font-bold flex items-center justify-center shrink-0">
                    {line.speaker}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="font-hanzi-sans text-lg font-medium leading-snug">
                      {line.hanzi}
                    </div>
                    {showPinyin && (
                      <div className="text-xs text-[var(--accent)] mt-0.5">{line.pinyin}</div>
                    )}
                    {showVi && (
                      <div className="text-xs text-[var(--ink-muted)] mt-0.5">{line.vi}</div>
                    )}
                  </div>
                  <Volume2 className="w-4 h-4 text-[var(--ink-muted)] shrink-0 mt-1" />
                </button>
              ))}
            </div>
          )}

          {/* Grammar Notes */}
          {lesson.grammar.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-bold text-base">Ngữ pháp trọng tâm</h2>
              {lesson.grammar.map((g, idx) => (
                <div key={idx} className="paper-card p-4 space-y-2">
                  <div className="text-xs font-bold text-[var(--accent)]">{g.pattern}</div>
                  <div className="font-semibold text-sm">{g.title}</div>
                  <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
                    {g.explanation}
                  </p>
                  {g.examples.length > 0 && (
                    <div className="pt-2 space-y-1.5 border-t border-[var(--border)]">
                      {g.examples.map((ex, j) => (
                        <button
                          key={j}
                          type="button"
                          onClick={() => speakChinese(ex.hanzi, state.settings.speechRate)}
                          className="w-full text-left flex items-center justify-between gap-2 p-2 rounded-xl bg-[var(--surface-muted)]/60 hover:bg-[var(--surface-muted)]"
                        >
                          <div>
                            <div className="font-hanzi-sans text-sm font-medium">{ex.hanzi}</div>
                            <div className="text-[11px] text-[var(--accent)]">{ex.pinyin}</div>
                            <div className="text-[11px] text-[var(--ink-muted)]">{ex.vi}</div>
                          </div>
                          <Volume2 className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </section>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => toggleLessonProgress(lesson.id, "textbook")}
              className={`flex-1 py-3 rounded-2xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
                lesson.progress.textbook
                  ? "bg-[var(--jade-soft)] text-[var(--jade)]"
                  : "bg-[var(--accent)] text-white"
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              {lesson.progress.textbook ? "Đã xong Bước 1" : "Đánh dấu đã học xong"}
            </button>
            <button
              type="button"
              onClick={() => setTab("vocab")}
              className="px-4 py-3 rounded-2xl text-sm font-semibold bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent)]"
            >
              Bước 2: Từ mới →
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: TỪ VỰNG */}
      {tab === "vocab" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-[var(--ink-muted)]">
              Chạm vào từng từ để nghe phát âm tiếng Trung miễn phí (Web Speech API).
            </p>
            <Link
              href={`/review?lessonId=${lesson.id}`}
              className="shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--accent)] text-white"
            >
              Ôn thẻ bài này
            </Link>
          </div>

          {lessonVocab.length === 0 ? (
            <div className="paper-card p-6 text-center text-sm text-[var(--ink-muted)]">
              Chưa có từ vựng trong bài này. Hãy dùng <strong>Kho HSK</strong> để AI tách từ từ PDF giáo khoa!
            </div>
          ) : (
            <div className="space-y-2.5">
              {lessonVocab.map((v) => (
                <div key={v.id} className="paper-card p-4 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-baseline gap-2.5">
                        <span className="font-hanzi text-2xl font-bold">{v.hanzi}</span>
                        <span className="text-sm font-medium text-[var(--accent)]">
                          {v.pinyin}
                        </span>
                        {v.pos && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--surface-muted)] text-[var(--ink-muted)]">
                            {v.pos}
                          </span>
                        )}
                      </div>
                      <div className="text-sm font-medium mt-0.5">{v.meaningVi}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => speakChinese(v.hanzi, state.settings.speechRate)}
                      className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>

                  {v.exampleHanzi && (
                    <div className="pt-2 border-t border-[var(--border)] text-xs space-y-0.5">
                      <div className="font-hanzi-sans text-sm">{v.exampleHanzi}</div>
                      <div className="text-[var(--accent)]">{v.examplePinyin}</div>
                      <div className="text-[var(--ink-muted)]">{v.exampleVi}</div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: BÀI TẬP */}
      {tab === "workbook" && (
        <div className="space-y-5">
          <AudioPlayer
            title={`MP3 Bài tập — Bài ${lesson.lessonNumber}`}
            subtitle={lesson.workbookAudioName || "File nghe Sách bài tập / HSK BT"}
            audioKey={lesson.workbookAudioKey}
            audioUrl={lesson.workbookAudioUrl}
            tracks={workbookTracks}
            allLevelTracks={allWorkbookLevelTracks}
          />

          {lesson.lastQuizScore !== undefined && (
            <div className="text-xs font-medium text-[var(--jade)] bg-[var(--jade-soft)] px-3.5 py-2 rounded-xl">
              Điểm làm gần nhất: <strong>{lesson.lastQuizScore}%</strong>
            </div>
          )}

          {lesson.exercises.length === 0 ? (
            <div className="paper-card p-6 text-center text-sm text-[var(--ink-muted)] space-y-3">
              <p>
                Chưa có câu hỏi bài tập cho bài này. Bấm nút bên dưới để tự động tạo câu hỏi từ{" "}
                <strong>Sách bài tập {lesson.level}</strong>!
              </p>
              <button
                type="button"
                disabled={aiBusy}
                onClick={() => void handleAutoFillLesson("workbook")}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--accent)] text-white text-xs font-semibold disabled:opacity-60"
              >
                {aiBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> Đang soạn bài tập...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" /> Tự động tạo bài tập từ sách
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="space-y-3.5">
              {lesson.exercises.map((q, idx) => {
                const picked = answers[q.id];
                const isCorrect = picked === q.correctIndex;
                return (
                  <div key={q.id} className="paper-card p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[var(--surface-muted)] text-[var(--ink-muted)]">
                          Câu {idx + 1} · {q.type === "listening" ? "Luyện nghe" : q.type === "true_false" ? "Đúng / Sai" : "Đọc hiểu"}
                        </span>
                        <div className="text-sm font-semibold leading-snug pt-0.5">
                          {q.question}
                        </div>
                      </div>
                      {q.chinesePrompt && (
                        <button
                          type="button"
                          onClick={() => speakChinese(q.chinesePrompt!, state.settings.speechRate)}
                          className="shrink-0 w-9 h-9 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center"
                          title="Nghe gợi ý"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-2">
                      {q.options.map((opt, optIdx) => {
                        const selected = picked === optIdx;
                        let style =
                          "bg-[var(--bg)] border-[var(--border)] hover:border-[var(--accent)]/40";
                        if (submitted) {
                          if (optIdx === q.correctIndex) {
                            style = "bg-[var(--jade-soft)] border-[var(--jade)] text-[var(--jade)]";
                          } else if (selected && !isCorrect) {
                            style = "bg-red-500/10 border-red-500 text-red-600";
                          }
                        } else if (selected) {
                          style = "bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]";
                        }

                        return (
                          <button
                            key={optIdx}
                            type="button"
                            disabled={submitted}
                            onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                            className={`text-left px-3.5 py-2.5 rounded-xl border text-sm font-medium transition-colors flex items-center justify-between gap-2 ${style}`}
                          >
                            <span className="font-hanzi-sans">{opt}</span>
                            {submitted && optIdx === q.correctIndex && (
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                            )}
                            {submitted && selected && !isCorrect && (
                              <XCircle className="w-4 h-4 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {submitted && (
                      <div className="text-xs leading-relaxed p-3 rounded-xl bg-[var(--surface-muted)] text-[var(--ink-muted)]">
                        <strong className="text-[var(--ink)]">Giải thích:</strong> {q.explanation}
                      </div>
                    )}
                  </div>
                );
              })}

              <div className="flex gap-2">
                {!submitted ? (
                  <button
                    type="button"
                    onClick={handleSubmitQuiz}
                    className="flex-1 py-3 rounded-2xl bg-[var(--accent)] text-white text-sm font-semibold"
                  >
                    Nộp bài &amp; Chấm điểm
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setAnswers({});
                      setSubmitted(false);
                    }}
                    className="flex-1 py-3 rounded-2xl bg-[var(--surface)] border border-[var(--border)] text-sm font-semibold flex items-center justify-center gap-2"
                  >
                    <RotateCcw className="w-4 h-4" /> Làm lại bài tập
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: TẬP VIẾT */}
      {tab === "writing" && (
        <div className="space-y-4">
          <div className="paper-card p-4 space-y-1">
            <div className="font-semibold text-sm">Luyện viết chữ Hán (Ô 米字格)</div>
            <p className="text-xs text-[var(--ink-muted)]">
              Viết trực tiếp bằng ngón tay trên iPhone. Chạm chọn chữ phía trên để đổi chữ mẫu trong bài học.
            </p>
          </div>

          <WritingCanvas
            characters={lessonVocab.map((v) => v.hanzi)}
            speechRate={state.settings.speechRate}
            onPracticeDone={() => toggleLessonProgress(lesson.id, "writing", true)}
          />

          {writingPdfHref && (
            <a
              href={writingPdfHref}
              target="_blank"
              rel="noreferrer"
              className="paper-card p-3.5 flex items-center justify-between text-sm font-medium text-[var(--jade)] hover:border-[var(--jade)]/40"
            >
              <span>Mở file Tập viết PDF gốc ({lesson.level})</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          )}

          <button
            type="button"
            onClick={() => toggleLessonProgress(lesson.id, "writing")}
            className={`w-full py-3 rounded-2xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
              lesson.progress.writing
                ? "bg-[var(--jade-soft)] text-[var(--jade)]"
                : "bg-[var(--surface)] border border-[var(--border)]"
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            {lesson.progress.writing ? "Đã hoàn thành Tập viết" : "Đánh dấu đã luyện viết xong"}
          </button>
        </div>
      )}
    </div>
  );
}
