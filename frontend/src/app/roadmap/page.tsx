"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Check,
  CheckCircle2,
  Headphones,
  Loader2,
  PenTool,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { CATEGORY_COLORS, CATEGORY_LABELS, formatFileSize } from "@/lib/classifier";
import { apiFetch } from "@/lib/api";
import { useHanLo } from "@/lib/store";
import type { HskLevel, Lesson } from "@/lib/types";

const LEVELS: HskLevel[] = ["HSK1", "HSK2", "HSK3", "HSK4"];

interface AiJobStatus {
  id: string;
  level: HskLevel;
  status: "running" | "done" | "error";
  phase: string;
  current: number;
  total: number;
  logs: string[];
  error?: string;
}

export default function RoadmapPage() {
  const { state, setActiveLevel, upsertLesson, deleteLesson, refreshAll } = useHanLo();
  const [showAdd, setShowAdd] = useState(false);
  const [showAiRoadmap, setShowAiRoadmap] = useState(false);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [tocFrom, setTocFrom] = useState("1");
  const [tocTo, setTocTo] = useState("143");
  const [pageOffset, setPageOffset] = useState("0");
  const [generateDetails, setGenerateDetails] = useState(true);
  const [starting, setStarting] = useState(false);
  const [activeJob, setActiveJob] = useState<AiJobStatus | null>(null);
  const [aiMsg, setAiMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [title, setTitle] = useState("");
  const [chineseTitle, setChineseTitle] = useState("");
  const [lessonNum, setLessonNum] = useState("4");

  const level = state.settings.activeLevel;
  const lessons = state.lessons
    .filter((l) => l.level === level)
    .sort((a, b) => a.lessonNumber - b.lessonNumber);
  const textbookDocs = state.documents.filter(
    (d) => d.level === level && (d.fileType === "pdf" || d.fileType === "docx" || d.fileType === "text")
  );
  const selectedSingleDoc =
    selectedDocIds.length === 1
      ? textbookDocs.find((d) => d.id === selectedDocIds[0])
      : undefined;

  // Poll live background job progress
  useEffect(() => {
    if (!activeJob || activeJob.status !== "running") return;
    const timer = window.setInterval(async () => {
      try {
        const res = await apiFetch<{ data: AiJobStatus }>(
          `/api/ai/jobs/${encodeURIComponent(activeJob.id)}`
        );
        setActiveJob(res.data);
        if (res.data.current > 0) {
          void refreshAll();
        }
        if (res.data.status !== "running") {
          window.clearInterval(timer);
          void refreshAll();
        }
      } catch {
        // ignore transient poll errors
      }
    }, 2500);
    return () => window.clearInterval(timer);
  }, [activeJob, refreshAll]);

  const openAiModal = () => {
    // Mặc định chọn toàn bộ tài liệu học của cấp độ (tự bỏ qua Tập viết vì chỉ là ô tô chữ)
    const studyIds = textbookDocs
      .filter((d) => d.category !== "writing")
      .map((d) => d.id);
    const chosen = studyIds.length > 0 ? studyIds : textbookDocs.map((d) => d.id);
    setSelectedDocIds(chosen);
    setTocFrom("1");
    const first = textbookDocs.find((d) => d.id === chosen[0]);
    setTocTo(String(first?.pageCount || 12));
    setPageOffset("0");
    setAiMsg(null);
    setShowAiRoadmap(true);
  };

  const toggleDocId = (id: string) => {
    setSelectedDocIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleGenerateRoadmap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedDocIds.length === 0) return;
    setStarting(true);
    setAiMsg(null);
    try {
      const headers: Record<string, string> = {};
      if (state.settings.geminiApiKey) {
        headers["x-gemini-api-key"] = state.settings.geminiApiKey;
      }
      const res = await apiFetch<{ jobId: string; message: string }>(
        "/api/ai/generate-roadmap",
        {
          method: "POST",
          headers,
          body: JSON.stringify({
            documentIds: selectedDocIds,
            level,
            fromPage: selectedSingleDoc ? Number(tocFrom) || 1 : undefined,
            toPage: selectedSingleDoc
              ? Number(tocTo) || selectedSingleDoc.pageCount || undefined
              : undefined,
            pageOffset: Number(pageOffset) || 0,
            generateDetails,
            model: state.settings.geminiModel,
          }),
        }
      );
      setActiveJob({
        id: res.jobId,
        level,
        status: "running",
        phase: res.message,
        current: 0,
        total: 1,
        logs: [res.message],
      });
      setShowAiRoadmap(false);
    } catch (err) {
      setAiMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Lỗi AI tạo lộ trình.",
      });
    } finally {
      setStarting(false);
    }
  };

  const handleCreateManual = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Math.max(1, Number(lessonNum) || lessons.length + 1);
    const lesson: Partial<Lesson> & { level: HskLevel; lessonNumber: number } = {
      level,
      lessonNumber: num,
      title: title.trim() || `Bài ${num}`,
      chineseTitle: chineseTitle.trim() || `第${num}课`,
      summary: "Bài học tự tạo — bạn có thể gắn file MP3 & nhờ AI bóc tách từ Kho HSK.",
    };
    await upsertLesson(lesson);
    setTitle("");
    setChineseTitle("");
    setShowAdd(false);
  };

  const pct =
    activeJob && activeJob.total > 0
      ? Math.min(100, Math.round((activeJob.current / activeJob.total) * 100))
      : 0;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Bài học HSK</h1>
          <p className="text-sm text-[var(--ink-muted)] mt-0.5">
            Chạm vào từng bài để học đủ 4 phần: Nghe đọc · Từ vựng · Bài tập · Tập viết.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={openAiModal}
            className="px-3.5 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Sparkles className="w-4 h-4" /> Soạn bài từ sách {level}
          </button>
          <button
            type="button"
            onClick={() => {
              setLessonNum(String(lessons.length + 1));
              setShowAdd((s) => !s);
            }}
            className="px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-semibold flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Thêm bài
          </button>
        </div>
      </header>

      {aiMsg && (
        <div
          className={`p-3.5 rounded-2xl text-xs sm:text-sm font-medium border flex items-center justify-between gap-2 ${
            aiMsg.type === "ok"
              ? "bg-[var(--jade-soft)] text-[var(--jade)] border-[var(--jade)]/25"
              : "bg-red-500/10 text-red-600 border-red-500/25"
          }`}
        >
          <span>{aiMsg.text}</span>
          <button type="button" onClick={() => setAiMsg(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Live AI Job Progress Panel */}
      {activeJob && (
        <section
          className={`paper-card p-4 space-y-3 border ${
            activeJob.status === "error"
              ? "border-red-500/35 bg-red-500/5"
              : activeJob.status === "done"
              ? "border-[var(--jade)]/35 bg-[var(--jade-soft)]/50"
              : "border-[var(--accent)]/35 bg-[var(--accent-soft)]/40"
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold min-w-0">
              {activeJob.status === "running" && (
                <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)] shrink-0" />
              )}
              {activeJob.status === "done" && (
                <CheckCircle2 className="w-4 h-4 text-[var(--jade)] shrink-0" />
              )}
              <span className="truncate">{activeJob.phase}</span>
            </div>
            {activeJob.status !== "running" && (
              <button type="button" onClick={() => setActiveJob(null)}>
                <X className="w-4 h-4 text-[var(--ink-muted)]" />
              </button>
            )}
          </div>

          <div className="w-full h-2 rounded-full bg-[var(--surface-muted)] overflow-hidden">
            <div
              className={`h-full transition-all duration-500 ${
                activeJob.status === "done"
                  ? "bg-[var(--jade)]"
                  : activeJob.status === "error"
                  ? "bg-red-500"
                  : "bg-[var(--accent)]"
              }`}
              style={{ width: `${activeJob.status === "done" ? 100 : Math.max(8, pct)}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
            <span>
              Tiến độ {activeJob.level}: {activeJob.current}/{activeJob.total} bài
            </span>
            <span>{activeJob.status === "done" ? "100%" : `${pct}%`}</span>
          </div>

          <div className="max-h-28 overflow-y-auto rounded-xl bg-[var(--surface)]/80 border border-[var(--border)] p-2.5 text-[11px] font-mono space-y-0.5 text-[var(--ink-muted)]">
            {activeJob.logs.slice(-6).map((l, idx) => (
              <div key={idx}>{l}</div>
            ))}
          </div>
        </section>
      )}

      {/* AI Whole-Book Roadmap Modal */}
      {showAiRoadmap && (
        <section className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleGenerateRoadmap}
            className="w-full max-w-lg bg-[var(--surface)] rounded-t-3xl sm:rounded-3xl border border-[var(--border)] p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-[var(--accent)] flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" /> Trợ lý soạn bài tự động
                </div>
                <h2 className="font-bold text-base mt-0.5">
                  Tạo bài học {level} từ tủ sách của bạn
                </h2>
              </div>
              <button type="button" onClick={() => setShowAiRoadmap(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--ink-muted)]">
                  Chọn các sách {level} để AI học đồng thời ({selectedDocIds.length}/{textbookDocs.length})
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedDocIds(textbookDocs.map((d) => d.id))}
                    className="text-[var(--accent)] font-semibold hover:underline"
                  >
                    Chọn hết
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDocIds([])}
                    className="text-[var(--ink-muted)] hover:underline"
                  >
                    Bỏ chọn
                  </button>
                </div>
              </div>

              <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
                {textbookDocs.map((d) => {
                  const checked = selectedDocIds.includes(d.id);
                  const isBig = d.fileSize > 45 * 1024 * 1024;
                  return (
                    <label
                      key={d.id}
                      className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition-colors ${
                        checked
                          ? "bg-[var(--accent-soft)]/50 border-[var(--accent)]/40"
                          : "bg-[var(--bg)] border-[var(--border)]"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleDocId(d.id)}
                        className="w-4 h-4 accent-[var(--accent)] shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold truncate">{d.fileName}</div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[10px] text-[var(--ink-muted)]">
                          <span className={`px-1.5 py-0.5 rounded-full border ${CATEGORY_COLORS[d.category]}`}>
                            {CATEGORY_LABELS[d.category]}
                          </span>
                          <span>{formatFileSize(d.fileSize)}</span>
                          {d.pageCount && <span>· {d.pageCount} trang</span>}
                          {isBig && (
                            <span className="text-[var(--jade)] font-semibold">
                              · Tự chia cụm trang
                            </span>
                          )}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            {selectedSingleDoc?.fileType === "pdf" && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--ink-muted)]">
                    Phạm vi trang (khi chọn 1 sách)
                  </span>
                  {selectedSingleDoc.pageCount && (
                    <button
                      type="button"
                      onClick={() => {
                        setTocFrom("1");
                        setTocTo(String(selectedSingleDoc.pageCount));
                      }}
                      className="text-[var(--accent)] font-semibold hover:underline"
                    >
                      Toàn bộ ({selectedSingleDoc.pageCount} trang)
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  <label className="text-xs space-y-1">
                    <span className="text-[var(--ink-muted)]">Từ trang</span>
                    <input
                      type="number"
                      min={1}
                      max={selectedSingleDoc.pageCount || 1000}
                      value={tocFrom}
                      onChange={(e) => setTocFrom(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                    />
                  </label>
                  <label className="text-xs space-y-1">
                    <span className="text-[var(--ink-muted)]">Đến trang</span>
                    <input
                      type="number"
                      min={1}
                      max={selectedSingleDoc.pageCount || 1000}
                      value={tocTo}
                      onChange={(e) => setTocTo(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                    />
                  </label>
                  <label className="text-xs space-y-1">
                    <span className="text-[var(--ink-muted)]">Lệch trang (±)</span>
                    <input
                      type="number"
                      value={pageOffset}
                      onChange={(e) => setPageOffset(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                    />
                  </label>
                </div>
              </div>
            )}

            <div className="space-y-2 p-3 rounded-2xl bg-[var(--surface-muted)]/70 text-xs">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={generateDetails}
                  onChange={(e) => setGenerateDetails(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[var(--accent)]"
                />
                <span>
                  <strong>Soạn luôn nội dung chi tiết từng bài</strong> (Hội thoại, Từ vựng, Ngữ pháp &amp; Bài tập). Nếu tắt, app chỉ tạo danh sách tên bài trước để bạn tự bấm soạn từng bài khi học.
                </span>
              </label>
            </div>

            <button
              type="submit"
              disabled={starting || selectedDocIds.length === 0}
              className="w-full py-3 rounded-2xl bg-[var(--accent)] text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {starting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Đang khởi chạy...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" /> Bắt đầu soạn bài {level} ({selectedDocIds.length} sách)
                </>
              )}
            </button>
          </form>
        </section>
      )}

      {/* Level Switcher */}
      <div className="grid grid-cols-4 gap-2">
        {LEVELS.map((lv) => {
          const active = lv === level;
          const lvLessons = state.lessons.filter((l) => l.level === lv);
          const done = lvLessons.filter(
            (l) =>
              l.progress.textbook &&
              l.progress.audio &&
              l.progress.workbook &&
              l.progress.writing
          ).length;
          return (
            <button
              key={lv}
              type="button"
              onClick={() => setActiveLevel(lv)}
              className={`rounded-2xl p-2.5 border text-center transition-all ${
                active
                  ? "bg-[var(--ink)] text-[var(--bg)] border-[var(--ink)] shadow-sm"
                  : "bg-[var(--surface)] border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
              }`}
            >
              <div className="text-sm font-bold">{lv}</div>
              <div className="text-[11px] opacity-75">
                {done}/{lvLessons.length} bài
              </div>
            </button>
          );
        })}
      </div>

      {/* Add Manual Lesson Form */}
      {showAdd && (
        <form onSubmit={handleCreateManual} className="paper-card p-4 space-y-3">
          <div className="font-bold text-sm">Tạo nhanh ô bài học {level}</div>
          <div className="grid grid-cols-3 gap-2">
            <input
              type="number"
              min={1}
              max={30}
              value={lessonNum}
              onChange={(e) => setLessonNum(e.target.value)}
              placeholder="Số bài"
              className="px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            />
            <input
              type="text"
              value={chineseTitle}
              onChange={(e) => setChineseTitle(e.target.value)}
              placeholder="Chữ Hán (vd: 她是我的汉语老师)"
              className="col-span-2 px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            />
          </div>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Tiêu đề tiếng Việt"
            className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-3.5 py-1.5 rounded-xl text-xs font-medium bg-[var(--surface-muted)]"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-[var(--accent)] text-white"
            >
              Lưu bài học
            </button>
          </div>
        </form>
      )}

      {/* Lessons List */}
      {lessons.length === 0 ? (
        <div className="paper-card p-8 text-center space-y-3">
          <Sparkles className="w-9 h-9 mx-auto text-[var(--accent)]" />
          <div className="font-bold text-lg">Chưa có bài học nào cho {level}</div>
          <p className="text-sm text-[var(--ink-muted)] max-w-md mx-auto">
            Bấm <strong>AI đọc cả sách {level}</strong> phía trên để Gemini AI tự đọc toàn bộ sách giáo khoa &amp; bài tập của bạn rồi tạo đầy đủ bài học!
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {lessons.map((lesson) => {
            const vocabCount = state.vocab.filter((v) => v.lessonId === lesson.id).length;
            const isReady = lesson.dialogue.length > 0 || vocabCount > 0;
            const hasTbAudio = Boolean(lesson.textbookAudioKey || lesson.textbookAudioUrl);
            const hasWbAudio = Boolean(lesson.workbookAudioKey || lesson.workbookAudioUrl);
            const dots = [
              { label: "Giáo khoa", done: lesson.progress.textbook, icon: BookOpen },
              { label: "MP3", done: lesson.progress.audio, icon: Headphones },
              { label: "Bài tập", done: lesson.progress.workbook, icon: Check },
              { label: "Tập viết", done: lesson.progress.writing, icon: PenTool },
            ];
            const doneCount = dots.filter((d) => d.done).length;

            return (
              <div key={lesson.id} className="paper-card p-4 transition-colors hover:border-[var(--accent)]/40">
                <div className="flex items-start justify-between gap-3">
                  <Link href={`/lesson/${lesson.id}`} className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
                        Bài {lesson.lessonNumber}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                          isReady
                            ? "bg-[var(--jade-soft)] text-[var(--jade)]"
                            : "bg-[var(--surface-muted)] text-[var(--ink-muted)]"
                        }`}
                      >
                        {isReady ? "Sẵn sàng học" : "Chưa soạn nội dung"}
                      </span>
                      <span className="text-[11px] text-[var(--ink-muted)]">
                        {vocabCount} từ · {lesson.exercises.length} câu hỏi
                      </span>
                      {(hasTbAudio || hasWbAudio) && (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#3B5BDB]/10 text-[#3B5BDB] flex items-center gap-1">
                          <Headphones className="w-3 h-3" /> Có file nghe
                        </span>
                      )}
                    </div>
                    <div className="flex items-baseline gap-2.5">
                      <span className="font-hanzi text-xl font-bold">
                        {lesson.chineseTitle}
                      </span>
                      <span className="text-sm font-semibold text-[var(--ink)] truncate">
                        {lesson.title}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--ink-muted)] mt-1 line-clamp-2">
                      {lesson.summary}
                    </p>
                  </Link>

                  <button
                    type="button"
                    aria-label="Xóa bài học"
                    onClick={() => {
                      if (window.confirm(`Xóa "${lesson.title}"?`)) deleteLesson(lesson.id);
                    }}
                    className="p-2 rounded-lg text-[var(--ink-muted)] hover:text-red-600 hover:bg-red-500/10 shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="mt-3 pt-3 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {dots.map((d) => (
                      <span
                        key={d.label}
                        className={`text-[11px] font-medium px-2 py-0.5 rounded-full flex items-center gap-1 ${
                          d.done
                            ? "bg-[var(--jade-soft)] text-[var(--jade)]"
                            : "bg-[var(--surface-muted)] text-[var(--ink-muted)]"
                        }`}
                      >
                        <d.icon className="w-3 h-3" />
                        {d.label}
                      </span>
                    ))}
                  </div>
                  <span className="text-[11px] font-semibold text-[var(--ink-muted)]">
                    {doneCount}/4
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
