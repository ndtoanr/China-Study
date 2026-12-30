"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  BookOpen,
  FolderArchive,
  Home,
  Layers,
  RefreshCcw,
  Settings,
} from "lucide-react";
import { useHanLo } from "@/lib/store";
import { isCardDue } from "@/lib/srs";

const NAV_ITEMS = [
  { href: "/", label: "Hôm nay", icon: Home },
  { href: "/roadmap", label: "Bài học", icon: BookOpen },
  { href: "/review", label: "Ôn từ", icon: Layers },
  { href: "/library", label: "Tủ sách", icon: FolderArchive },
  { href: "/settings", label: "Cài đặt", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { state, hydrated, backendOnline, refreshAll } = useHanLo();

  const dueCount = hydrated ? state.vocab.filter(isCardDue).length : 0;

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:flex-col md:w-64 md:fixed md:inset-y-0 border-r border-[var(--border)] bg-[var(--surface)] px-4 py-6">
        <Link href="/" className="flex items-center gap-3 px-2 mb-8">
          <div className="w-10 h-10 rounded-xl bg-[var(--accent)] text-[#FAF7F2] flex items-center justify-center font-hanzi text-2xl font-bold shadow-sm">
            汉
          </div>
          <div>
            <div className="font-bold text-lg leading-tight tracking-tight">HánLộ</div>
            <div className="text-xs text-[var(--ink-muted)]">Tự học tiếng Trung HSK 1–4</div>
          </div>
        </Link>

        <nav className="flex-1 space-y-1.5">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active =
              href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  active
                    ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "text-[var(--ink-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4.5 h-4.5" />
                  {label}
                </span>
                {href === "/review" && dueCount > 0 && (
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--accent)] text-white">
                    {dueCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto pt-4 border-t border-[var(--border)] px-2 space-y-1">
          <div className="flex items-center gap-2 text-xs text-[var(--ink-muted)]">
            <span
              className={`w-2 h-2 rounded-full ${
                backendOnline ? "bg-[var(--jade)]" : "bg-red-500"
              }`}
            />
            {backendOnline ? "Đã kết nối kho bài học" : "Chưa bật máy chủ học tập"}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 md:pl-64 pb-24 md:pb-10 safe-top">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-5 md:py-8">
          {hydrated && !backendOnline && (
            <div className="mb-4 p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span className="truncate">
                  Chưa kết nối Backend API. Hãy chạy <code>npm run dev:backend</code> hoặc chỉnh URL trong{" "}
                  <Link href="/settings" className="underline font-semibold">
                    Cài đặt
                  </Link>
                  .
                </span>
              </div>
              <button
                type="button"
                onClick={() => void refreshAll()}
                className="shrink-0 px-2.5 py-1 rounded-lg bg-[var(--surface)] border border-[var(--border)] font-semibold flex items-center gap-1"
              >
                <RefreshCcw className="w-3 h-3" /> Thử lại
              </button>
            </div>
          )}
          {children}
        </div>
      </main>

      {/* Mobile iOS Bottom Tab Bar */}
      <nav
        aria-label="Điều hướng chính"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[var(--border)] bg-[var(--surface)]/92 backdrop-blur-xl safe-bottom"
      >
        <div className="grid grid-cols-5 h-16">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active =
              href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                  active ? "text-[var(--accent)]" : "text-[var(--ink-muted)]"
                }`}
              >
                <div className="relative">
                  <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 1.9} />
                  {href === "/review" && dueCount > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[var(--accent)] text-white text-[9px] font-bold flex items-center justify-center">
                      {dueCount > 99 ? "99+" : dueCount}
                    </span>
                  )}
                </div>
                <span className="truncate">{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
