"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import {
  FileArchive,
  FileAudio,
  FileText,
  FolderSync,
  FolderUp,
  Loader2,
  Scissors,
  Sparkles,
  Trash2,
} from "lucide-react";
import { apiFetch, resolveMediaUrl } from "@/lib/api";
import { useHanLo } from "@/lib/store";
import {
  CATEGORY_COLORS,
  CATEGORY_LABELS,
  formatFileSize,
} from "@/lib/classifier";
import type { DocumentCategory, HskLevel, LibraryDocument } from "@/lib/types";

const LEVELS: HskLevel[] = ["HSK1", "HSK2", "HSK3", "HSK4"];

export default function LibraryPage() {
  const {
    state,
    geminiConfigured,
    refreshAll,
    deleteDocument,
    updateDocument,
    setActiveLevel,
  } = useHanLo();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadLevel, setUploadLevel] = useState<HskLevel>(state.settings.activeLevel);
  const [busyMsg, setBusyMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // AI PDF Splitter modal
  const [selectedDoc, setSelectedDoc] = useState<LibraryDocument | null>(null);
  const [aiLevel, setAiLevel] = useState<HskLevel>(state.settings.activeLevel);
  const [aiLessonNum, setAiLessonNum] = useState("1");
  const [fromPage, setFromPage] = useState("1");
  const [toPage, setToPage] = useState("6");
  const [customPrompt, setCustomPrompt] = useState("");
  const [generating, setGenerating] = useState(false);

  const showToast = (type: "ok" | "err", text: string) => {
    setToast({ type, text });
    window.setTimeout(() => setToast(null), 6000);
  };

  const handleUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setBusyMsg(`Đang tải ${fileList.length} file lên thư mục backend/uploads/${uploadLevel}...`);
    setToast(null);
    try {
      const form = new FormData();
      form.append("level", uploadLevel);
      Array.from(fileList).forEach((f) => form.append("files", f));
      const res = await apiFetch<{ data: LibraryDocument[] }>("/api/documents/upload", {
        method: "POST",
        body: form,
      });
      await refreshAll();
      showToast(
        "ok",
        `Đã đẩy thành công ${res.data.length} file vào backend/uploads/${uploadLevel}! Nếu là file ZIP MP3, bấm "Giải nén ZIP" ngay bên dưới.`
      );
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Lỗi upload file.");
    } finally {
      setBusyMsg(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleExtractZip = async (doc: LibraryDocument) => {
    setBusyMsg(`Đang giải nén "${doc.fileName}" trực tiếp trên ổ cứng backend...`);
    try {
      const res = await apiFetch<{ message: string }>(`/api/documents/${doc.id}/extract-zip`, {
        method: "POST",
      });
      await refreshAll();
      showToast("ok", res.message);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Lỗi giải nén ZIP.");
    } finally {
      setBusyMsg(null);
    }
  };

  const handleScanFolder = async () => {
    setBusyMsg("Đang quét thư mục backend/uploads/HSK1..HSK4...");
    try {
      const res = await apiFetch<{ message: string }>("/api/documents/scan", {
        method: "POST",
      });
      await refreshAll();
      showToast("ok", res.message);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Lỗi quét thư mục.");
    } finally {
      setBusyMsg(null);
    }
  };

  const handleReclassify = async () => {
    setBusyMsg("Đang xóa bản ghi trùng và phân loại lại toàn bộ sách...");
    try {
      const res = await apiFetch<{ message: string }>("/api/documents/reclassify", {
        method: "POST",
      });
      await refreshAll();
      showToast("ok", res.message);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Lỗi phân loại lại.");
    } finally {
      setBusyMsg(null);
    }
  };

  const handleGenerateWithAI = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDoc) return;
    setGenerating(true);
    setToast(null);
    try {
      const headers: Record<string, string> = {};
      if (state.settings.geminiApiKey) {
        headers["x-gemini-api-key"] = state.settings.geminiApiKey;
      }
      const res = await apiFetch<{ message: string }>("/api/ai/generate-lesson", {
        method: "POST",
        headers,
        body: JSON.stringify({
          documentId: selectedDoc.id,
          level: aiLevel,
          lessonNumber: Math.max(1, Number(aiLessonNum) || 1),
          fromPage: Number(fromPage) || 1,
          toPage: Number(toPage) || 6,
          customPrompt,
          model: state.settings.geminiModel,
        }),
      });
      await refreshAll();
      setActiveLevel(aiLevel);
      setSelectedDoc(null);
      showToast("ok", res.message);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Lỗi gọi Gemini AI.");
    } finally {
      setGenerating(false);
    }
  };

  const groupedCats: DocumentCategory[] = [
    "textbook",
    "workbook",
    "writing",
    "audio_textbook",
    "audio_workbook",
    "other",
  ];

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Tủ sách HSK</h1>
          <p className="text-sm text-[var(--ink-muted)] mt-0.5">
            Nơi lưu toàn bộ sách giáo khoa, bài tập, tập viết và file nghe MP3 của bạn.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleReclassify()}
            disabled={Boolean(busyMsg)}
            className="px-3.5 py-2 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-semibold flex items-center gap-1.5"
          >
            <Sparkles className="w-4 h-4" /> Phân loại lại &amp; Xóa trùng
          </button>
          <button
            type="button"
            onClick={() => void handleScanFolder()}
            disabled={Boolean(busyMsg)}
            className="px-3.5 py-2 rounded-xl bg-[var(--jade-soft)] text-[var(--jade)] text-xs font-semibold flex items-center gap-1.5"
          >
            <FolderSync className="w-4 h-4" /> Quét thư mục uploads/
          </button>
        </div>
      </header>

      {toast && (
        <div
          className={`p-3.5 rounded-2xl text-xs sm:text-sm font-medium border ${
            toast.type === "ok"
              ? "bg-[var(--jade-soft)] text-[var(--jade)] border-[var(--jade)]/25"
              : "bg-red-500/10 text-red-600 border-red-500/25"
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Upload Box */}
      <div className="paper-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-[var(--ink-muted)]">
            Chọn cấp độ mặc định khi tải lên:
          </div>
          <div className="flex gap-1.5">
            {LEVELS.map((lv) => (
              <button
                key={lv}
                type="button"
                onClick={() => setUploadLevel(lv)}
                className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                  uploadLevel === lv
                    ? "bg-[var(--ink)] text-[var(--bg)] border-[var(--ink)]"
                    : "bg-[var(--surface-muted)] text-[var(--ink-muted)] border-transparent"
                }`}
              >
                {lv}
              </button>
            ))}
          </div>
        </div>

        <div
          onClick={() => fileInputRef.current?.click()}
          className="p-6 rounded-2xl border-2 border-dashed border-[var(--accent)]/35 hover:border-[var(--accent)] cursor-pointer text-center space-y-2 transition-colors bg-[var(--accent-soft)]/30"
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.docx,.txt,.md,.zip,.mp3,.wav,.m4a,.ogg"
            className="hidden"
            onChange={(e) => void handleUpload(e.target.files)}
          />
          <div className="w-12 h-12 rounded-2xl bg-[var(--accent)] text-white mx-auto flex items-center justify-center shadow-sm">
            {busyMsg ? (
              <Loader2 className="w-6 h-6 animate-spin" />
            ) : (
              <FolderUp className="w-6 h-6" />
            )}
          </div>
          <div className="font-bold text-sm sm:text-base">
            {busyMsg || "Bấm để tải lên PDF, ZIP MP3, DOCX, TXT, MP3 (tới 500 MB/file)"}
          </div>
          <p className="text-xs text-[var(--ink-muted)] max-w-md mx-auto">
            Hoặc bạn có thể chép thẳng thư mục <code>HSK1</code>–<code>HSK4</code> vào{" "}
            <code>backend/uploads/</code> bằng Windows Explorer rồi bấm{" "}
            <strong>Quét thư mục uploads/</strong>!
          </p>
        </div>
      </div>

      {/* AI PDF Splitter Modal */}
      {selectedDoc && (
        <section className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleGenerateWithAI}
            className="w-full max-w-lg bg-[var(--surface)] rounded-t-3xl sm:rounded-3xl border border-[var(--border)] p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-bold text-[var(--accent)] flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" /> Gemini AI → Lưu thẳng SQLite
                </div>
                <h2 className="font-bold text-base truncate mt-0.5">
                  Tách bài học từ {selectedDoc.fileName}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDoc(null)}
                className="text-xs font-medium text-[var(--ink-muted)] px-2 py-1"
              >
                Đóng
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs space-y-1">
                <span className="font-semibold text-[var(--ink-muted)]">Cấp độ</span>
                <select
                  value={aiLevel}
                  onChange={(e) => setAiLevel(e.target.value as HskLevel)}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm font-medium"
                >
                  {LEVELS.map((lv) => (
                    <option key={lv} value={lv}>
                      {lv}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-xs space-y-1">
                <span className="font-semibold text-[var(--ink-muted)]">Số bài học</span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={aiLessonNum}
                  onChange={(e) => setAiLessonNum(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm font-medium"
                />
              </label>
            </div>

            {selectedDoc.fileType === "pdf" && (
              <div className="p-3 rounded-2xl bg-[var(--surface-muted)]/70 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <Scissors className="w-3.5 h-3.5 text-[var(--accent)]" />
                  Backend tự cắt PDF (tổng {selectedDoc.pageCount || "?"} trang)
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-xs space-y-1">
                    <span className="text-[var(--ink-muted)]">Từ trang</span>
                    <input
                      type="number"
                      min={1}
                      max={selectedDoc.pageCount || 500}
                      value={fromPage}
                      onChange={(e) => setFromPage(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm"
                    />
                  </label>
                  <label className="text-xs space-y-1">
                    <span className="text-[var(--ink-muted)]">Đến trang</span>
                    <input
                      type="number"
                      min={1}
                      max={selectedDoc.pageCount || 500}
                      value={toPage}
                      onChange={(e) => setToPage(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm"
                    />
                  </label>
                </div>
              </div>
            )}

            <label className="block text-xs space-y-1">
              <span className="font-semibold text-[var(--ink-muted)]">
                Ghi chú thêm cho AI (tuỳ chọn)
              </span>
              <input
                type="text"
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
                placeholder="VD: Chỉ tách bài tập nghe thành câu trắc nghiệm..."
                className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              />
            </label>

            {!geminiConfigured && (
              <div className="text-[11px] text-[var(--ink-muted)] bg-[var(--surface-muted)] p-2.5 rounded-xl">
                Cần <strong>Gemini API Key miễn phí</strong> (trong <code>backend/.env</code> hoặc mục{" "}
                <Link href="/settings" className="underline text-[var(--accent)]">
                  Cài đặt
                </Link>
                ).
              </div>
            )}

            <button
              type="submit"
              disabled={generating}
              className="w-full py-3 rounded-2xl bg-[var(--accent)] text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Backend đang cắt PDF &amp; gọi Gemini AI...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" /> Bóc tách &amp; Lưu vào Database
                </>
              )}
            </button>
          </form>
        </section>
      )}

      {/* Documents List */}
      {state.documents.length === 0 ? (
        <div className="paper-card p-6 text-center text-sm text-[var(--ink-muted)]">
          Chưa có tài liệu nào trên backend. Tải lên hoặc chép thư mục <code>HSK1</code> vào{" "}
          <code>backend/uploads/HSK1</code> rồi bấm <strong>Quét thư mục uploads/</strong>!
        </div>
      ) : (
        <div className="space-y-4">
          {groupedCats.map((cat) => {
            const list = state.documents.filter((d) => d.category === cat);
            if (list.length === 0) return null;
            return (
              <section key={cat} className="space-y-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  {CATEGORY_LABELS[cat]} ({list.length})
                </h2>
                <div className="space-y-2">
                  {list.map((doc) => (
                    <div
                      key={doc.id}
                      className="paper-card p-3.5 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-10 h-10 rounded-xl bg-[var(--surface-muted)] flex items-center justify-center shrink-0">
                          {doc.fileType === "zip" ? (
                            <FileArchive className="w-5 h-5 text-[#7048E8]" />
                          ) : doc.fileType === "audio" ? (
                            <FileAudio className="w-5 h-5 text-[#3B5BDB]" />
                          ) : (
                            <FileText className="w-5 h-5 text-[var(--accent)]" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <a
                            href={resolveMediaUrl(doc.publicUrl)}
                            target="_blank"
                            rel="noreferrer"
                            className="text-sm font-semibold truncate block hover:underline"
                          >
                            {doc.fileName}
                          </a>
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] text-[var(--ink-muted)]">
                            <span
                              className={`px-1.5 py-0.5 rounded-full border text-[10px] font-semibold ${CATEGORY_COLORS[doc.category]}`}
                            >
                              {doc.level}
                            </span>
                            <span>{formatFileSize(doc.fileSize)}</span>
                            {doc.pageCount && <span>· {doc.pageCount} trang</span>}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <select
                          aria-label="Đổi loại tài liệu"
                          value={doc.category}
                          onChange={(e) =>
                            void updateDocument(doc.id, {
                              category: e.target.value as DocumentCategory,
                            })
                          }
                          className="text-[11px] font-medium px-2 py-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[var(--ink)]"
                        >
                          <option value="textbook">Giáo khoa</option>
                          <option value="workbook">Bài tập</option>
                          <option value="writing">Tập viết</option>
                          <option value="audio_textbook">MP3 Giáo trình</option>
                          <option value="audio_workbook">MP3 Bài tập</option>
                          <option value="other">Khác</option>
                        </select>
                        {doc.fileType === "audio" && (
                          <label className="flex items-center gap-1 text-[11px] text-[var(--ink-muted)]">
                            Bài
                            <input
                              type="number"
                              min={1}
                              max={30}
                              defaultValue={doc.lessonNumber || 1}
                              onBlur={(e) => {
                                const n = Math.max(1, Number(e.target.value) || 1);
                                if (n !== doc.lessonNumber) {
                                  void updateDocument(doc.id, { lessonNumber: n });
                                }
                              }}
                              className="w-12 px-1.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-center font-semibold text-[var(--ink)]"
                            />
                          </label>
                        )}
                        {doc.fileType === "zip" && (
                          <button
                            type="button"
                            disabled={Boolean(busyMsg)}
                            onClick={() => void handleExtractZip(doc)}
                            className="px-2.5 py-1.5 rounded-xl bg-[#7048E8]/10 text-[#7048E8] text-xs font-semibold flex items-center gap-1"
                          >
                            <FileArchive className="w-3.5 h-3.5" /> Giải nén ZIP
                          </button>
                        )}
                        {(doc.fileType === "pdf" ||
                          doc.fileType === "docx" ||
                          doc.fileType === "text") && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedDoc(doc);
                              setAiLevel(doc.level);
                              setFromPage("1");
                              setToPage(String(Math.min(doc.pageCount || 6, 6)));
                            }}
                            className="px-2.5 py-1.5 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-semibold flex items-center gap-1"
                          >
                            <Sparkles className="w-3.5 h-3.5" /> Tách bài
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Xóa "${doc.fileName}" khỏi backend & ổ cứng?`)) {
                              void deleteDocument(doc.id);
                            }
                          }}
                          className="p-2 rounded-xl text-[var(--ink-muted)] hover:text-red-600 hover:bg-red-500/10"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
