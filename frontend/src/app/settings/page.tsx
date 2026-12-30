"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Database,
  Download,
  RefreshCcw,
  Server,
  Share,
  Smartphone,
} from "lucide-react";
import {
  getAdminToken,
  getApiBaseUrl,
  setAdminToken,
  setApiBaseUrl,
} from "@/lib/api";
import { useHanLo } from "@/lib/store";

export default function SettingsPage() {
  const {
    state,
    backendOnline,
    geminiConfigured,
    refreshAll,
    updateSettings,
  } = useHanLo();

  const [apiUrl, setApiUrl] = useState("http://localhost:4000");
  const [adminTokenInput, setAdminTokenInput] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    queueMicrotask(() => {
      setApiUrl(getApiBaseUrl());
      setAdminTokenInput(getAdminToken());
    });
  }, []);

  const handleSaveBackend = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiBaseUrl(apiUrl);
    setAdminToken(adminTokenInput);
    await refreshAll();
    setMsg("Đã lưu địa chỉ Backend API và thử kết nối lại!");
  };

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">Cài đặt</h1>
        <p className="text-sm text-[var(--ink-muted)] mt-0.5">
          Kết nối Frontend ↔ Backend, quản lý Database SQLite &amp; cài lên iPhone.
        </p>
      </header>

      {msg && (
        <div className="p-3.5 rounded-2xl text-xs font-medium bg-[var(--jade-soft)] text-[var(--jade)] border border-[var(--jade)]/20">
          {msg}
        </div>
      )}

      {/* Backend Connection */}
      <form onSubmit={handleSaveBackend} className="paper-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-bold text-sm flex items-center gap-2">
            <Server className="w-4 h-4 text-[var(--accent)]" /> Kết nối Backend API
          </h2>
          <span
            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
              backendOnline
                ? "bg-[var(--jade-soft)] text-[var(--jade)]"
                : "bg-red-500/10 text-red-600"
            }`}
          >
            {backendOnline ? "Đang hoạt động" : "Mất kết nối"}
          </span>
        </div>

        <label className="block text-xs space-y-1">
          <span className="text-[var(--ink-muted)] font-medium">
            Backend URL (trên iPhone dùng IP LAN máy tính, VD: http://192.168.1.10:4000 hoặc link Cloudflare Tunnel miễn phí)
          </span>
          <input
            type="text"
            value={apiUrl}
            onChange={(e) => setApiUrl(e.target.value)}
            placeholder="http://localhost:4000"
            className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm font-mono"
          />
        </label>

        <label className="block text-xs space-y-1">
          <span className="text-[var(--ink-muted)] font-medium">
            Admin Token (tuỳ chọn — khớp với ADMIN_TOKEN trong backend/.env)
          </span>
          <input
            type="password"
            value={adminTokenInput}
            onChange={(e) => setAdminTokenInput(e.target.value)}
            placeholder="Để trống nếu chỉ dùng cá nhân trên máy"
            className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
          />
        </label>

        <button
          type="submit"
          className="px-4 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-semibold flex items-center gap-1.5"
        >
          <RefreshCcw className="w-3.5 h-3.5" /> Lưu &amp; Kết nối lại
        </button>
      </form>

      {/* Database Quick Actions */}
      <section className="paper-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-bold text-sm flex items-center gap-2">
            <Database className="w-4 h-4 text-[var(--jade)]" /> Kiểm soát Cơ sở dữ liệu
          </h2>
          <span className="text-[11px] font-medium text-[var(--jade)] flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" /> SQLite thật (hanlo.db)
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/database"
            className="px-3.5 py-2 rounded-xl bg-[var(--ink)] text-[var(--bg)] text-xs font-semibold"
          >
            Mở trang Quản trị Database
          </Link>
          <a
            href={`${getApiBaseUrl()}/api/admin/download-db`}
            className="px-3.5 py-2 rounded-xl bg-[var(--surface-muted)] text-xs font-semibold flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Tải hanlo.db
          </a>
          <a
            href={`${getApiBaseUrl()}/api/admin/export-json`}
            className="px-3.5 py-2 rounded-xl bg-[var(--surface-muted)] text-xs font-semibold flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Xuất JSON
          </a>
        </div>
      </section>

      {/* Gemini Key */}
      <section className="paper-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-bold text-sm">Gemini API Key miễn phí</h2>
          <span
            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
              geminiConfigured
                ? "bg-[var(--jade-soft)] text-[var(--jade)]"
                : "bg-amber-500/10 text-amber-600"
            }`}
          >
            {geminiConfigured ? "Đã cấu hình" : "Chưa có key"}
          </span>
        </div>
        <p className="text-[11px] text-[var(--ink-muted)]">
          Lấy miễn phí tại <strong>aistudio.google.com/apikey</strong>. Khuyên đặt trong{" "}
          <code>backend/.env</code> hoặc nhập nhanh tại đây.
        </p>
        <input
          type="password"
          value={state.settings.geminiApiKey || ""}
          onChange={(e) => void updateSettings({ geminiApiKey: e.target.value })}
          placeholder="AIzaSy..."
          className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
        />
      </section>

      {/* Study Preferences */}
      <section className="paper-card p-4 space-y-3">
        <h2 className="font-bold text-sm">Tuỳ chỉnh học tập</h2>
        <div className="space-y-3 text-xs">
          <div className="flex items-center justify-between gap-4">
            <span>Tốc độ đọc tiếng Trung ({state.settings.speechRate}x)</span>
            <input
              type="range"
              min={0.6}
              max={1.2}
              step={0.05}
              value={state.settings.speechRate}
              onChange={(e) => void updateSettings({ speechRate: Number(e.target.value) })}
              className="w-36 accent-[var(--accent)]"
            />
          </div>
          <label className="flex items-center justify-between">
            <span>Mặc định hiện Pinyin trong hội thoại</span>
            <input
              type="checkbox"
              checked={state.settings.showPinyinByDefault}
              onChange={(e) => void updateSettings({ showPinyinByDefault: e.target.checked })}
              className="w-4 h-4 accent-[var(--accent)]"
            />
          </label>
          <label className="flex items-center justify-between">
            <span>Mặc định hiện dịch tiếng Việt</span>
            <input
              type="checkbox"
              checked={state.settings.showViByDefault}
              onChange={(e) => void updateSettings({ showViByDefault: e.target.checked })}
              className="w-4 h-4 accent-[var(--accent)]"
            />
          </label>
        </div>
      </section>

      {/* iPhone Install Guide */}
      <section className="paper-card p-5 space-y-2.5 bg-gradient-to-br from-[var(--accent-soft)]/70 to-[var(--surface)]">
        <div className="flex items-center gap-2 font-bold text-sm text-[var(--accent)]">
          <Smartphone className="w-4 h-4" />
          Cài HánLộ lên màn hình chính iPhone (0đ)
        </div>
        <ol className="text-xs leading-relaxed space-y-1.5 list-decimal list-inside">
          <li>
            Mở link Frontend (deploy miễn phí trên Vercel hoặc chạy qua Wi-Fi/Cloudflare Tunnel) bằng{" "}
            <strong>Safari</strong> trên iPhone.
          </li>
          <li>
            Chạm nút <strong>Chia sẻ</strong> (<Share className="w-3.5 h-3.5 inline -mt-0.5" />) →{" "}
            <strong>Thêm vào Màn hình chính</strong> → <strong>Thêm</strong>.
          </li>
        </ol>
      </section>
    </div>
  );
}
