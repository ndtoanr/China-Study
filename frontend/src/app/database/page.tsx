"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Database,
  Download,
  FolderSync,
  HardDrive,
  Pencil,
  Play,
  RefreshCcw,
  Settings,
  Trash2,
  X,
} from "lucide-react";
import { apiFetch, getApiBaseUrl } from "@/lib/api";
import { formatFileSize } from "@/lib/classifier";
import { useHanLo } from "@/lib/store";

interface TableStat {
  name: string;
  primaryKey: string;
  rowCount: number;
}

interface Overview {
  dbPath: string;
  uploadsDir: string;
  dbSizeBytes: number;
  uploadsSizeBytes: number;
  tables: TableStat[];
}

const PRESET_QUERIES = [
  {
    label: "Từ vựng HSK1",
    sql: "SELECT id, hanzi, pinyin, meaning_vi, status FROM vocabulary WHERE level = 'HSK1' LIMIT 50;",
  },
  {
    label: "Danh sách bài học",
    sql: "SELECT id, level, lesson_number, title, textbook_audio_name, workbook_audio_name FROM lessons ORDER BY level, lesson_number;",
  },
  {
    label: "Tài liệu & MP3",
    sql: "SELECT id, level, category, file_name, lesson_number, file_size FROM documents ORDER BY created_at DESC LIMIT 50;",
  },
  {
    label: "Từ cần ôn ngay",
    sql: "SELECT hanzi, pinyin, meaning_vi, srs_interval, next_review_at FROM vocabulary WHERE status != 'mastered' ORDER BY next_review_at ASC LIMIT 30;",
  },
];

export default function DatabaseAdminPage() {
  const { refreshAll } = useHanLo();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [activeTable, setActiveTable] = useState("lessons");
  const [columns, setColumns] = useState<Array<{ name: string; type: string }>>([]);
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [primaryKey, setPrimaryKey] = useState("id");
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Edit modal
  const [editingRow, setEditingRow] = useState<Record<string, unknown> | null>(null);
  const [editDraft, setEditDraft] = useState<Record<string, string>>({});

  // SQL Runner
  const [sql, setSql] = useState(PRESET_QUERIES[0].sql);
  const [sqlResult, setSqlResult] = useState<{
    kind: "read" | "write";
    columns?: string[];
    rows?: Record<string, unknown>[];
    total?: number;
    message?: string;
  } | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      const data = await apiFetch<Overview>("/api/admin/overview");
      setOverview(data);
    } catch (err) {
      setMsg({ type: "err", text: err instanceof Error ? err.message : "Không tải được overview DB" });
    }
  }, []);

  const loadTable = useCallback(async (tableName: string) => {
    try {
      const data = await apiFetch<{
        columns: Array<{ name: string; type: string }>;
        rows: Record<string, unknown>[];
        primaryKey: string;
      }>(`/api/admin/tables/${tableName}?limit=100`);
      setColumns(data.columns || []);
      setRows(data.rows || []);
      setPrimaryKey(data.primaryKey || "id");
    } catch (err) {
      setMsg({ type: "err", text: err instanceof Error ? err.message : "Lỗi đọc bảng" });
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      void loadOverview();
      void loadTable(activeTable);
    });
  }, [activeTable, loadOverview, loadTable]);

  const openEdit = (row: Record<string, unknown>) => {
    setEditingRow(row);
    const draft: Record<string, string> = {};
    for (const col of columns) {
      const val = row[col.name];
      draft[col.name] = val === null || val === undefined ? "" : String(val);
    }
    setEditDraft(draft);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRow) return;
    const id = String(editingRow[primaryKey]);
    const patch: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(editDraft)) {
      if (k === primaryKey) continue;
      patch[k] = v === "" ? null : v;
    }
    try {
      await apiFetch(`/api/admin/tables/${activeTable}/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      setEditingRow(null);
      setMsg({ type: "ok", text: `Đã cập nhật bản ghi "${id}" trong bảng ${activeTable}.` });
      await Promise.all([loadTable(activeTable), loadOverview(), refreshAll()]);
    } catch (err) {
      setMsg({ type: "err", text: err instanceof Error ? err.message : "Lỗi cập nhật bản ghi" });
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm(`Xóa vĩnh viễn bản ghi "${id}" khỏi bảng ${activeTable}?`)) return;
    try {
      await apiFetch(`/api/admin/tables/${activeTable}/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      setMsg({ type: "ok", text: `Đã xóa "${id}" khỏi ${activeTable}.` });
      await Promise.all([loadTable(activeTable), loadOverview(), refreshAll()]);
    } catch (err) {
      setMsg({ type: "err", text: err instanceof Error ? err.message : "Lỗi xóa bản ghi" });
    }
  };

  const handleRunSql = async () => {
    setMsg(null);
    try {
      const res = await apiFetch<{
        kind: "read" | "write";
        columns?: string[];
        rows?: Record<string, unknown>[];
        total?: number;
        message?: string;
      }>("/api/admin/query", {
        method: "POST",
        body: JSON.stringify({ sql }),
      });
      setSqlResult(res);
      if (res.kind === "write") {
        await Promise.all([loadOverview(), loadTable(activeTable), refreshAll()]);
      }
    } catch (err) {
      setMsg({ type: "err", text: err instanceof Error ? err.message : "Lỗi SQL" });
    }
  };

  const handleScanUploads = async () => {
    try {
      const res = await apiFetch<{ message: string }>("/api/documents/scan", {
        method: "POST",
      });
      setMsg({ type: "ok", text: res.message });
      await Promise.all([loadOverview(), loadTable(activeTable), refreshAll()]);
    } catch (err) {
      setMsg({ type: "err", text: err instanceof Error ? err.message : "Lỗi quét thư mục" });
    }
  };

  const displayVal = (v: unknown) => {
    if (v === null || v === undefined) return "—";
    const s = String(v);
    return s.length > 60 ? `${s.slice(0, 60)}…` : s;
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Database className="w-6 h-6 text-[var(--accent)]" />
            Quản trị Database (SQLite)
          </h1>
          <p className="text-sm text-[var(--ink-muted)] mt-0.5">
            Toàn quyền xem, sửa, xóa dữ liệu, chạy SQL và tải backup file <code>hanlo.db</code> thật.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/settings"
            className="px-3 py-2 rounded-xl text-xs font-semibold border border-[var(--border)] bg-[var(--surface)] flex items-center gap-1.5"
          >
            <Settings className="w-3.5 h-3.5" /> Cài đặt
          </Link>
          <button
            type="button"
            onClick={() => {
              void loadOverview();
              void loadTable(activeTable);
            }}
            className="px-3 py-2 rounded-xl text-xs font-semibold bg-[var(--surface-muted)] flex items-center gap-1.5"
          >
            <RefreshCcw className="w-3.5 h-3.5" /> Tải lại
          </button>
        </div>
      </header>

      {msg && (
        <div
          className={`p-3 rounded-2xl text-xs font-medium border flex items-center justify-between gap-2 ${
            msg.type === "ok"
              ? "bg-[var(--jade-soft)] text-[var(--jade)] border-[var(--jade)]/25"
              : "bg-red-500/10 text-red-600 border-red-500/25"
          }`}
        >
          <span>{msg.text}</span>
          <button type="button" onClick={() => setMsg(null)}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Storage & Backup Actions */}
      {overview && (
        <section className="paper-card p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[var(--surface-muted)]/70 flex items-start gap-2.5">
              <Database className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="font-semibold">File SQLite ({formatFileSize(overview.dbSizeBytes)})</div>
                <div className="text-[var(--ink-muted)] truncate">{overview.dbPath}</div>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[var(--surface-muted)]/70 flex items-start gap-2.5">
              <HardDrive className="w-4 h-4 text-[var(--jade)] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="font-semibold">
                  Thư mục uploads ({formatFileSize(overview.uploadsSizeBytes)})
                </div>
                <div className="text-[var(--ink-muted)] truncate">{overview.uploadsDir}</div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href={`${getApiBaseUrl()}/api/admin/download-db`}
              className="px-3.5 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> Tải file hanlo.db
            </a>
            <a
              href={`${getApiBaseUrl()}/api/admin/export-json`}
              className="px-3.5 py-2 rounded-xl bg-[var(--surface-muted)] text-xs font-semibold flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> Xuất JSON toàn bộ
            </a>
            <button
              type="button"
              onClick={handleScanUploads}
              className="px-3.5 py-2 rounded-xl bg-[var(--jade-soft)] text-[var(--jade)] text-xs font-semibold flex items-center gap-1.5"
            >
              <FolderSync className="w-3.5 h-3.5" /> Quét thư mục uploads/
            </button>
          </div>
        </section>
      )}

      {/* Table Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        {(overview?.tables || [
          { name: "lessons", rowCount: 0, primaryKey: "id" },
          { name: "vocabulary", rowCount: 0, primaryKey: "id" },
          { name: "documents", rowCount: 0, primaryKey: "id" },
          { name: "study_logs", rowCount: 0, primaryKey: "studied_date" },
          { name: "settings", rowCount: 0, primaryKey: "key" },
        ]).map((t) => (
          <button
            key={t.name}
            type="button"
            onClick={() => setActiveTable(t.name)}
            className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
              activeTable === t.name
                ? "bg-[var(--ink)] text-[var(--bg)] border-[var(--ink)]"
                : "bg-[var(--surface)] text-[var(--ink-muted)] border-[var(--border)]"
            }`}
          >
            {t.name} <span className="opacity-70">({t.rowCount})</span>
          </button>
        ))}
      </div>

      {/* Table Rows Viewer */}
      <section className="paper-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--surface-muted)] border-b border-[var(--border)]">
              <tr>
                <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Thao tác</th>
                {columns.slice(0, 7).map((c) => (
                  <th key={c.name} className="px-3 py-2.5 font-semibold whitespace-nowrap">
                    {c.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-center text-[var(--ink-muted)]">
                    Bảng <strong>{activeTable}</strong> chưa có dữ liệu.
                  </td>
                </tr>
              ) : (
                rows.map((r) => {
                  const id = String(r[primaryKey]);
                  return (
                    <tr key={id} className="hover:bg-[var(--surface-muted)]/40">
                      <td className="px-3 py-2 whitespace-nowrap">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(r)}
                            className="p-1.5 rounded-lg hover:bg-[var(--accent-soft)] text-[var(--accent)]"
                            title="Sửa"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(id)}
                            className="p-1.5 rounded-lg hover:bg-red-500/10 text-red-600"
                            title="Xóa"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                      {columns.slice(0, 7).map((c) => (
                        <td
                          key={c.name}
                          className="px-3 py-2 whitespace-nowrap max-w-[220px] truncate"
                        >
                          {displayVal(r[c.name])}
                        </td>
                      ))}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Edit Modal */}
      {editingRow && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-lg max-h-[85vh] overflow-y-auto bg-[var(--surface)] rounded-t-3xl sm:rounded-3xl border border-[var(--border)] p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-sm">
                Sửa bản ghi · {activeTable} ({String(editingRow[primaryKey])})
              </h2>
              <button type="button" onClick={() => setEditingRow(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2.5">
              {columns.map((c) => (
                <label key={c.name} className="block text-xs space-y-1">
                  <span className="font-semibold text-[var(--ink-muted)]">
                    {c.name} ({c.type || "TEXT"})
                  </span>
                  <textarea
                    rows={editDraft[c.name]?.length > 80 ? 3 : 1}
                    disabled={c.name === primaryKey}
                    value={editDraft[c.name] ?? ""}
                    onChange={(e) =>
                      setEditDraft((prev) => ({ ...prev, [c.name]: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-mono disabled:opacity-60"
                  />
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingRow(null)}
                className="px-4 py-2 rounded-xl bg-[var(--surface-muted)] text-xs font-semibold"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-semibold"
              >
                Lưu thay đổi
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SQL Query Runner */}
      <section className="paper-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold text-sm">Trình chạy SQL trực tiếp</h2>
          <div className="flex flex-wrap gap-1.5">
            {PRESET_QUERIES.map((q) => (
              <button
                key={q.label}
                type="button"
                onClick={() => setSql(q.sql)}
                className="text-[11px] px-2.5 py-1 rounded-full bg-[var(--surface-muted)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
              >
                {q.label}
              </button>
            ))}
          </div>
        </div>

        <textarea
          rows={3}
          value={sql}
          onChange={(e) => setSql(e.target.value)}
          className="w-full px-3 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-mono"
        />

        <button
          type="button"
          onClick={handleRunSql}
          className="px-4 py-2 rounded-xl bg-[var(--jade)] text-white text-xs font-semibold flex items-center gap-1.5"
        >
          <Play className="w-3.5 h-3.5" /> Chạy SQL
        </button>

        {sqlResult && (
          <div className="pt-2 border-t border-[var(--border)]">
            {sqlResult.kind === "write" ? (
              <div className="text-xs font-medium text-[var(--jade)]">{sqlResult.message}</div>
            ) : (
              <div className="overflow-x-auto">
                <div className="text-[11px] text-[var(--ink-muted)] mb-1.5">
                  Trả về {sqlResult.total} dòng:
                </div>
                <table className="w-full text-left text-xs">
                  <thead className="bg-[var(--surface-muted)]">
                    <tr>
                      {(sqlResult.columns || []).map((c) => (
                        <th key={c} className="px-2.5 py-1.5 font-semibold whitespace-nowrap">
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {(sqlResult.rows || []).map((r, i) => (
                      <tr key={i}>
                        {(sqlResult.columns || []).map((c) => (
                          <td key={c} className="px-2.5 py-1.5 whitespace-nowrap">
                            {displayVal(r[c])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
