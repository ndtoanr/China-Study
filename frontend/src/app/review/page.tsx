"use client";

import React, { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Eye,
  Headphones,
  Layers,
  PenTool,
  RotateCcw,
  Volume2,
} from "lucide-react";
import { useHanLo } from "@/lib/store";
import { formatNextInterval, isCardDue } from "@/lib/srs";
import { speakChinese } from "@/lib/speech";
import { WritingCanvas } from "@/components/WritingCanvas";
import type { HskLevel, SrsRating } from "@/lib/types";

type Mode = "flashcard" | "listening" | "writing";
const LEVELS: HskLevel[] = ["HSK1", "HSK2", "HSK3", "HSK4"];

export default function ReviewPage() {
  return (
    <Suspense
      fallback={
        <div className="paper-card p-6 text-center text-sm text-[var(--ink-muted)]">
          Đang tải bộ thẻ ôn tập...
        </div>
      }
    >
      <ReviewContent />
    </Suspense>
  );
}

function ReviewContent() {
  const searchParams = useSearchParams();
  const initialLessonId = searchParams.get("lessonId") || "all";

  const { state, hydrated, rateVocab, setActiveLevel } = useHanLo();
  const [mode, setMode] = useState<Mode>("flashcard");
  const [selectedLessonId, setSelectedLessonId] = useState<string>(initialLessonId);
  const [practiceAll, setPracticeAll] = useState(false);
  const [practiceIdx, setPracticeIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showPinyinFront, setShowPinyinFront] = useState(false);
  const [pickedOption, setPickedOption] = useState<string | null>(null);
  const [listenIdx, setListenIdx] = useState(0);

  const level = state.settings.activeLevel;
  const levelLessons = useMemo(
    () =>
      state.lessons
        .filter((l) => l.level === level)
        .sort((a, b) => a.lessonNumber - b.lessonNumber),
    [state.lessons, level]
  );

  // Chỉ giữ selectedLessonId nếu thuộc level hiện tại (hoặc "all")
  const effectiveLessonId =
    selectedLessonId === "all" || levelLessons.some((l) => l.id === selectedLessonId)
      ? selectedLessonId
      : "all";

  const levelVocab = useMemo(
    () => state.vocab.filter((v) => v.level === level),
    [state.vocab, level]
  );

  const filteredVocab = useMemo(() => {
    if (effectiveLessonId === "all") return levelVocab;
    return levelVocab.filter((v) => v.lessonId === effectiveLessonId);
  }, [levelVocab, effectiveLessonId]);

  const dueCards = useMemo(() => {
    if (!hydrated) return [];
    return filteredVocab.filter(isCardDue);
  }, [filteredVocab, hydrated]);

  const activeDeck = practiceAll ? filteredVocab : dueCards;
  const activeCard =
    activeDeck.length > 0
      ? practiceAll
        ? activeDeck[practiceIdx % activeDeck.length]
        : activeDeck[0]
      : undefined;
  const activeCardLesson = activeCard
    ? levelLessons.find((l) => l.id === activeCard.lessonId)
    : undefined;

  const currentListen =
    filteredVocab.length > 0 ? filteredVocab[listenIdx % filteredVocab.length] : null;

  const listenOptions = useMemo(() => {
    if (!currentListen) return [];
    const pool = filteredVocab.length >= 4 ? filteredVocab : state.vocab;
    if (pool.length < 2) return [currentListen.meaningVi];
    const others = pool
      .filter((v) => v.id !== currentListen.id)
      .slice(0, 3)
      .map((v) => v.meaningVi);
    return [currentListen.meaningVi, ...others].sort((a, b) => a.localeCompare(b));
  }, [currentListen, filteredVocab, state.vocab]);

  const ratings: Array<{ rating: SrsRating; label: string; tone: string }> = [
    { rating: 1, label: "Quên", tone: "bg-red-500/10 text-red-600 border-red-500/20" },
    { rating: 2, label: "Khó", tone: "bg-amber-500/10 text-amber-600 border-amber-500/25" },
    { rating: 3, label: "Nhớ rồi", tone: "bg-[var(--jade-soft)] text-[var(--jade)] border-[var(--jade)]/25" },
    { rating: 4, label: "Quá dễ", tone: "bg-[#3B5BDB]/10 text-[#3B5BDB] border-[#3B5BDB]/20" },
  ];

  const selectLesson = (id: string) => {
    setSelectedLessonId(id);
    setPracticeAll(false);
    setPracticeIdx(0);
    setFlipped(false);
    setPickedOption(null);
    setListenIdx(0);
  };

  return (
    <div className="space-y-4">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">Ôn từ vựng</h1>
        <p className="text-sm text-[var(--ink-muted)]">
          Chọn từng bài để ôn gọn nhẹ, không bị dồn quá nhiều từ cùng lúc.
        </p>
      </header>

      {/* Level Switcher */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        {LEVELS.map((lv) => {
          const active = lv === level;
          const lvDue = hydrated
            ? state.vocab.filter((v) => v.level === lv && isCardDue(v)).length
            : 0;
          return (
            <button
              key={lv}
              type="button"
              onClick={() => {
                setActiveLevel(lv);
                selectLesson("all");
              }}
              className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                active
                  ? "bg-[var(--ink)] text-[var(--bg)] border-[var(--ink)]"
                  : "bg-[var(--surface)] text-[var(--ink-muted)] border-[var(--border)]"
              }`}
            >
              {lv} <span className="opacity-70">({lvDue})</span>
            </button>
          );
        })}
      </div>

      {/* Lesson Selector Pills */}
      {levelLessons.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          <button
            type="button"
            onClick={() => selectLesson("all")}
            className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
              effectiveLessonId === "all"
                ? "bg-[var(--accent)] text-white border-[var(--accent)]"
                : "bg-[var(--surface)] text-[var(--ink-muted)] border-[var(--border)]"
            }`}
          >
            Tất cả {level} ({levelVocab.filter(isCardDue).length})
          </button>
          {levelLessons.map((l) => {
            const lessonCards = levelVocab.filter((v) => v.lessonId === l.id);
            if (lessonCards.length === 0) return null;
            const lessonDue = lessonCards.filter(isCardDue).length;
            const active = effectiveLessonId === l.id;
            return (
              <button
                key={l.id}
                type="button"
                onClick={() => selectLesson(l.id)}
                className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                  active
                    ? "bg-[var(--accent)] text-white border-[var(--accent)]"
                    : "bg-[var(--surface)] text-[var(--ink)] border-[var(--border)] hover:border-[var(--accent)]/40"
                }`}
              >
                Bài {l.lessonNumber}: {l.chineseTitle}{" "}
                <span className="opacity-75">
                  ({lessonDue > 0 ? lessonDue : `✓ ${lessonCards.length}`})
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Mode Switcher */}
      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[var(--surface-muted)]">
        {[
          { id: "flashcard" as Mode, label: `Thẻ nhớ (${dueCards.length})`, icon: Layers },
          { id: "listening" as Mode, label: `Nghe đoán (${filteredVocab.length})`, icon: Headphones },
          { id: "writing" as Mode, label: "Tập viết", icon: PenTool },
        ].map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => {
              setMode(m.id);
              setFlipped(false);
            }}
            className={`py-2 px-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
              mode === m.id
                ? "bg-[var(--surface)] text-[var(--ink)] shadow-sm"
                : "text-[var(--ink-muted)]"
            }`}
          >
            <m.icon className="w-3.5 h-3.5" />
            <span className="truncate">{m.label}</span>
          </button>
        ))}
      </div>

      {/* FLASHCARD MODE */}
      {mode === "flashcard" && (
        <div className="space-y-4">
          {!activeCard ? (
            <div className="paper-card p-8 text-center space-y-3">
              <CheckCircle2 className="w-11 h-11 mx-auto text-[var(--jade)]" />
              <div className="font-bold text-lg">
                {filteredVocab.length === 0
                  ? "Bài này chưa có từ vựng!"
                  : "Bạn đã ôn xong phần này rồi!"}
              </div>
              <p className="text-sm text-[var(--ink-muted)]">
                {filteredVocab.length === 0
                  ? "Hãy chọn bài khác ở dãy nút phía trên hoặc mở bài học để soạn từ vựng."
                  : `Đã hoàn thành ${filteredVocab.length} thẻ trong phần đang chọn. Bạn có thể chuyển sang bài tiếp theo hoặc luyện nghe đoán nghĩa!`}
              </p>
              {filteredVocab.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPracticeAll(true);
                      setPracticeIdx(0);
                      setFlipped(false);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--accent)] text-white text-sm font-semibold"
                  >
                    <RotateCcw className="w-4 h-4" /> Ôn lại toàn bộ {filteredVocab.length} thẻ
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("listening")}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--surface-muted)] text-[var(--ink)] text-sm font-semibold"
                  >
                    <Headphones className="w-4 h-4" /> Luyện nghe đoán nghĩa
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
                <span>
                  {activeCard.level}
                  {activeCardLesson ? ` · Bài ${activeCardLesson.lessonNumber}` : ""} ·{" "}
                  {practiceAll ? (
                    <>
                      Chế độ ôn lại: <strong>{(practiceIdx % activeDeck.length) + 1}/{activeDeck.length}</strong>
                    </>
                  ) : (
                    <>
                      Còn <strong>{dueCards.length}</strong> thẻ
                    </>
                  )}
                </span>
                <div className="flex items-center gap-1.5">
                  {practiceAll && (
                    <button
                      type="button"
                      onClick={() => {
                        setPracticeAll(false);
                        setFlipped(false);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[var(--surface-muted)] font-medium"
                    >
                      Thoát ôn lại
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowPinyinFront((v) => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--surface)] border border-[var(--border)] font-medium"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    {showPinyinFront ? "Ẩn Pinyin" : "Hiện Pinyin"}
                  </button>
                </div>
              </div>

              <div
                onClick={() => setFlipped((f) => !f)}
                className="perspective-1000 cursor-pointer select-none"
              >
                <div
                  className={`relative min-h-[290px] transition-transform duration-500 transform-style-3d ${
                    flipped ? "rotate-y-180" : ""
                  }`}
                >
                  <div className="paper-card p-6 absolute inset-0 backface-hidden flex flex-col items-center justify-center text-center shadow-sm">
                    <div className="font-hanzi text-6xl sm:text-7xl font-bold tracking-wide">
                      {activeCard.hanzi}
                    </div>
                    {showPinyinFront && (
                      <div className="text-lg font-medium text-[var(--accent)] mt-3">
                        {activeCard.pinyin}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        speakChinese(activeCard.hanzi, state.settings.speechRate);
                      }}
                      className="mt-5 px-4 py-2 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Volume2 className="w-4 h-4" /> Nghe phát âm
                    </button>
                    <p className="text-[11px] text-[var(--ink-muted)] mt-5">
                      Chạm thẻ để xem nghĩa &amp; ví dụ
                    </p>
                  </div>

                  <div className="paper-card p-6 absolute inset-0 backface-hidden rotate-y-180 flex flex-col items-center justify-center text-center shadow-sm">
                    <div className="font-hanzi text-4xl font-bold">{activeCard.hanzi}</div>
                    <div className="text-lg font-semibold text-[var(--accent)] mt-1">
                      {activeCard.pinyin}
                    </div>
                    <div className="text-xl font-bold mt-2">{activeCard.meaningVi}</div>
                    {activeCard.pos && (
                      <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[var(--surface-muted)] text-[var(--ink-muted)] mt-1.5">
                        {activeCard.pos}
                      </span>
                    )}
                    {activeCard.exampleHanzi && (
                      <div className="mt-4 pt-3 border-t border-[var(--border)] w-full max-w-sm text-xs space-y-0.5">
                        <div className="font-hanzi-sans text-base">{activeCard.exampleHanzi}</div>
                        <div className="text-[var(--accent)]">{activeCard.examplePinyin}</div>
                        <div className="text-[var(--ink-muted)]">{activeCard.exampleVi}</div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {flipped ? (
                <div className="grid grid-cols-4 gap-2">
                  {ratings.map((r) => (
                    <button
                      key={r.rating}
                      type="button"
                      onClick={() => {
                        void rateVocab(activeCard.id, r.rating);
                        if (practiceAll) {
                          setPracticeIdx((i) => i + 1);
                        }
                        setFlipped(false);
                      }}
                      className={`py-2.5 px-1 rounded-2xl border text-center transition-transform active:scale-95 ${r.tone}`}
                    >
                      <div className="text-sm font-bold">{r.label}</div>
                      <div className="text-[10px] opacity-80">
                        {formatNextInterval(activeCard, r.rating)}
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setFlipped(true);
                    speakChinese(activeCard.hanzi, state.settings.speechRate);
                  }}
                  className="w-full py-3.5 rounded-2xl bg-[var(--accent)] text-white text-sm font-semibold"
                >
                  Hiện đáp án
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* LISTENING QUIZ MODE */}
      {mode === "listening" && (
        <div className="space-y-4">
          {!currentListen ? (
            <div className="paper-card p-6 text-center text-sm text-[var(--ink-muted)]">
              Phần này chưa có từ vựng để luyện nghe.
            </div>
          ) : (
            <div className="paper-card p-6 space-y-5 text-center">
              <div className="text-xs font-semibold text-[var(--ink-muted)]">
                Bấm loa nghe từ tiếng Trung rồi chọn nghĩa đúng ({(listenIdx % filteredVocab.length) + 1}/{filteredVocab.length})
              </div>

              <button
                type="button"
                onClick={() => speakChinese(currentListen.hanzi, state.settings.speechRate)}
                className="w-20 h-20 mx-auto rounded-full bg-[var(--accent)] text-white flex items-center justify-center shadow-md active:scale-95 transition-transform"
              >
                <Volume2 className="w-9 h-9" />
              </button>

              {pickedOption && (
                <div>
                  <div className="font-hanzi text-3xl font-bold">{currentListen.hanzi}</div>
                  <div className="text-sm text-[var(--accent)]">{currentListen.pinyin}</div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-2.5 text-left">
                {listenOptions.map((opt) => {
                  const isCorrect = opt === currentListen.meaningVi;
                  const picked = pickedOption === opt;
                  let cls = "bg-[var(--bg)] border-[var(--border)]";
                  if (pickedOption) {
                    if (isCorrect) cls = "bg-[var(--jade-soft)] border-[var(--jade)] text-[var(--jade)]";
                    else if (picked) cls = "bg-red-500/10 border-red-500 text-red-600";
                  }
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={Boolean(pickedOption)}
                      onClick={() => setPickedOption(opt)}
                      className={`px-4 py-3 rounded-xl border text-sm font-medium transition-colors ${cls}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>

              {pickedOption && (
                <button
                  type="button"
                  onClick={() => {
                    setPickedOption(null);
                    setListenIdx((i) => i + 1);
                  }}
                  className="w-full py-3 rounded-2xl bg-[var(--ink)] text-[var(--bg)] text-sm font-semibold flex items-center justify-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" /> Từ tiếp theo
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* QUICK WRITING PRACTICE */}
      {mode === "writing" && (
        <div className="space-y-4">
          <WritingCanvas
            characters={filteredVocab.slice(0, 30).map((v) => v.hanzi)}
            speechRate={state.settings.speechRate}
          />
        </div>
      )}
    </div>
  );
}
