"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Flame,
  FolderArchive,
  Headphones,
  Layers,
  PenTool,
} from "lucide-react";
import { useHanLo } from "@/lib/store";
import { isCardDue } from "@/lib/srs";
import type { HskLevel } from "@/lib/types";

const LEVELS: HskLevel[] = ["HSK1", "HSK2", "HSK3", "HSK4"];

export default function HomePage() {
  const { state, hydrated, streak, setActiveLevel } = useHanLo();

  const level = state.settings.activeLevel;
  const levelLessons = state.lessons
    .filter((l) => l.level === level)
    .sort((a, b) => a.lessonNumber - b.lessonNumber);

  const completedLessons = levelLessons.filter(
    (l) =>
      l.progress.textbook &&
      l.progress.audio &&
      l.progress.workbook &&
      l.progress.writing
  ).length;

  // Ưu tiên gợi ý bài chưa hoàn thành và đã có nội dung sẵn để học ngay
  const nextLesson =
    levelLessons.find(
      (l) =>
        l.dialogue.length > 0 &&
        !(
          l.progress.textbook &&
          l.progress.audio &&
          l.progress.workbook &&
          l.progress.writing
        )
    ) ||
    levelLessons.find(
      (l) =>
        !(
          l.progress.textbook &&
          l.progress.audio &&
          l.progress.workbook &&
          l.progress.writing
        )
    ) ||
    levelLessons[0];

  const dueCount = hydrated ? state.vocab.filter(isCardDue).length : 0;
  const masteredCount = hydrated
    ? state.vocab.filter((v) => v.status === "mastered").length
    : 0;
  const todayLog = hydrated ? state.studyLogs[0] : undefined;

  const dailyTasks = [
    {
      step: "Bước 1",
      label: "Đọc & Nghe hội thoại bài mới",
      time: "5 phút",
      done: Boolean(nextLesson?.progress.textbook),
      href: nextLesson ? `/lesson/${nextLesson.id}?tab=textbook` : "/roadmap",
      icon: Headphones,
    },
    {
      step: "Bước 2",
      label: `Ôn từ vựng bằng thẻ ghi nhớ (${dueCount} thẻ chờ)`,
      time: "7 phút",
      done: (todayLog?.cardsReviewed || 0) >= 5,
      href: "/review",
      icon: Layers,
    },
    {
      step: "Bước 3",
      label: "Làm bài tập trắc nghiệm của bài",
      time: "8 phút",
      done: Boolean(nextLesson?.progress.workbook),
      href: nextLesson ? `/lesson/${nextLesson.id}?tab=workbook` : "/roadmap",
      icon: BookOpen,
    },
    {
      step: "Bước 4",
      label: "Tập viết chữ Hán trên ô mẫu",
      time: "5 phút",
      done: Boolean(nextLesson?.progress.writing),
      href: nextLesson ? `/lesson/${nextLesson.id}?tab=writing` : "/roadmap",
      icon: PenTool,
    },
  ];

  const doneTaskCount = dailyTasks.filter((t) => t.done).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
            HánLộ · 汉路
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-0.5">
            Hôm nay học gì?
          </h1>
          <p className="text-sm text-[var(--ink-muted)] mt-1">
            Mỗi ngày chỉ cần hoàn thành 4 bước nhỏ (~25 phút) theo đúng sách của bạn.
          </p>
        </div>

        <div className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] font-semibold text-sm">
          <Flame className="w-4 h-4" />
          <span>{streak} ngày</span>
        </div>
      </header>

      {/* Level Switcher */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        {LEVELS.map((lv) => {
          const active = lv === level;
          const count = state.lessons.filter((l) => l.level === lv).length;
          return (
            <button
              key={lv}
              type="button"
              onClick={() => setActiveLevel(lv)}
              className={`shrink-0 px-4 py-2 rounded-full text-sm font-semibold border transition-all ${
                active
                  ? "bg-[var(--ink)] text-[var(--bg)] border-[var(--ink)]"
                  : "bg-[var(--surface)] text-[var(--ink-muted)] border-[var(--border)] hover:text-[var(--ink)]"
              }`}
            >
              {lv}{" "}
              <span className="opacity-70 font-normal text-xs">({count} bài)</span>
            </button>
          );
        })}
      </div>

      {/* Hero Continue Card */}
      {nextLesson ? (
        <Link
          href={`/lesson/${nextLesson.id}`}
          className="block rounded-3xl p-5 sm:p-6 bg-gradient-to-br from-[#C83E2B] to-[#942518] text-[#FAF7F2] shadow-md active:scale-[0.99] transition-transform"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full bg-white/18">
              Học tiếp · {nextLesson.level} · Bài {nextLesson.lessonNumber}
            </span>
            <span className="text-xs opacity-90">
              Đã xong {completedLessons}/{levelLessons.length} bài
            </span>
          </div>

          <div className="mt-4 flex items-end justify-between gap-4">
            <div className="min-w-0">
              <div className="font-hanzi text-3xl sm:text-4xl font-bold leading-tight">
                {nextLesson.chineseTitle}
              </div>
              <div className="text-base sm:text-lg font-semibold mt-1">
                {nextLesson.title}
              </div>
              <p className="text-xs sm:text-sm opacity-85 mt-1 line-clamp-2">
                {nextLesson.summary}
              </p>
            </div>
            <div className="shrink-0 w-11 h-11 rounded-full bg-white text-[#C83E2B] flex items-center justify-center shadow">
              <ArrowRight className="w-5 h-5" />
            </div>
          </div>
        </Link>
      ) : (
        <Link
          href="/roadmap"
          className="block paper-card p-6 border-dashed text-center hover:border-[var(--accent)] transition-colors"
        >
          <FolderArchive className="w-9 h-9 mx-auto text-[var(--accent)] mb-2" />
          <div className="font-bold text-lg">Chưa có bài học {level}</div>
          <p className="text-sm text-[var(--ink-muted)] mt-1">
            Vào mục <strong>Bài học</strong> rồi bấm <strong>Soạn bài từ sách {level}</strong> để bắt đầu học ngay.
          </p>
        </Link>
      )}

      {/* Quick Stats */}
      <section className="grid grid-cols-3 gap-3">
        <div className="paper-card p-3.5 text-center">
          <div className="text-2xl font-bold text-[var(--accent)]">{dueCount}</div>
          <div className="text-[11px] text-[var(--ink-muted)] mt-0.5">Từ cần ôn</div>
        </div>
        <div className="paper-card p-3.5 text-center">
          <div className="text-2xl font-bold text-[var(--jade)]">{masteredCount}</div>
          <div className="text-[11px] text-[var(--ink-muted)] mt-0.5">Từ đã thuộc</div>
        </div>
        <div className="paper-card p-3.5 text-center">
          <div className="text-2xl font-bold">{levelLessons.length}</div>
          <div className="text-[11px] text-[var(--ink-muted)] mt-0.5">Bài {level}</div>
        </div>
      </section>

      {/* 4 Daily Steps */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-base">4 bước học hôm nay</h2>
          <span className="text-xs font-medium text-[var(--ink-muted)]">
            {doneTaskCount}/4 bước
          </span>
        </div>

        <div className="space-y-2.5">
          {dailyTasks.map(({ step, label, time, done, href, icon: Icon }) => (
            <Link
              key={label}
              href={href}
              className="paper-card p-3.5 flex items-center justify-between gap-3 hover:border-[var(--accent)]/40 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    done
                      ? "bg-[var(--jade-soft)] text-[var(--jade)]"
                      : "bg-[var(--surface-muted)] text-[var(--ink)]"
                  }`}
                >
                  {done ? (
                    <CheckCircle2 className="w-5 h-5" />
                  ) : (
                    <Icon className="w-5 h-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-[var(--accent)]">{step} · {time}</div>
                  <div
                    className={`text-sm font-semibold truncate ${
                      done ? "line-through text-[var(--ink-muted)]" : ""
                    }`}
                  >
                    {label}
                  </div>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-[var(--ink-muted)] shrink-0" />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
