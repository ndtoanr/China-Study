import fs from "node:fs";
import path from "node:path";
import { Router } from "express";
import { DB_PATH, UPLOADS_DIR, db } from "../db.js";

export const adminRouter = Router();

const ALLOWED_TABLES = new Map<string, string>([
  ["lessons", "id"],
  ["vocabulary", "id"],
  ["documents", "id"],
  ["study_logs", "studied_date"],
  ["settings", "key"],
]);

function folderSizeBytes(dir: string): number {
  if (!fs.existsSync(dir)) return 0;
  let total = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) total += folderSizeBytes(p);
    else total += fs.statSync(p).size;
  }
  return total;
}

// Optional token guard if user sets ADMIN_TOKEN in backend/.env
function requireAdminToken(req: import("express").Request, res: import("express").Response): boolean {
  const token = process.env.ADMIN_TOKEN?.trim();
  if (!token) return true;
  const provided = String(req.headers["x-admin-token"] || req.query.token || "").trim();
  if (provided !== token) {
    res.status(401).json({ error: "ADMIN_TOKEN không hợp lệ." });
    return false;
  }
  return true;
}

adminRouter.get("/overview", (_req, res) => {
  const tables = Array.from(ALLOWED_TABLES.entries()).map(([name, pk]) => {
    const row = db.prepare(`SELECT COUNT(*) as c FROM ${name}`).get() as { c: number };
    return { name, primaryKey: pk, rowCount: row.c };
  });
  const dbSize = fs.existsSync(DB_PATH) ? fs.statSync(DB_PATH).size : 0;
  const uploadsSize = folderSizeBytes(UPLOADS_DIR);
  res.json({
    ok: true,
    dbPath: DB_PATH,
    uploadsDir: UPLOADS_DIR,
    dbSizeBytes: dbSize,
    uploadsSizeBytes: uploadsSize,
    tables,
  });
});

adminRouter.get("/tables/:table", (req, res) => {
  const table = req.params.table;
  if (!ALLOWED_TABLES.has(table)) {
    res.status(400).json({ error: "Bảng không hợp lệ." });
    return;
  }
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string; type: string }>;
  const rows = db.prepare(`SELECT * FROM ${table} LIMIT ?`).all(limit);
  res.json({
    ok: true,
    table,
    primaryKey: ALLOWED_TABLES.get(table),
    columns: cols,
    rows,
  });
});

adminRouter.patch("/tables/:table/:id", (req, res) => {
  if (!requireAdminToken(req, res)) return;
  const table = req.params.table;
  const pk = ALLOWED_TABLES.get(table);
  if (!pk) {
    res.status(400).json({ error: "Bảng không hợp lệ." });
    return;
  }

  const validCols = new Set(
    (db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>).map((c) => c.name)
  );
  const body = req.body || {};
  const entries = Object.entries(body).filter(([k]) => validCols.has(k) && k !== pk);
  if (entries.length === 0) {
    res.status(400).json({ error: "Không có cột hợp lệ để cập nhật." });
    return;
  }

  const setClause = entries.map(([k]) => `"${k}" = ?`).join(", ");
  const values = entries.map(([, v]) =>
    v === null || v === undefined ? null : typeof v === "object" ? JSON.stringify(v) : v
  ) as (string | number | null)[];
  db.prepare(`UPDATE ${table} SET ${setClause} WHERE "${pk}" = ?`).run(...values, req.params.id);

  const updated = db.prepare(`SELECT * FROM ${table} WHERE "${pk}" = ?`).get(req.params.id);
  res.json({ ok: true, row: updated });
});

adminRouter.delete("/tables/:table/:id", (req, res) => {
  if (!requireAdminToken(req, res)) return;
  const table = req.params.table;
  const pk = ALLOWED_TABLES.get(table);
  if (!pk) {
    res.status(400).json({ error: "Bảng không hợp lệ." });
    return;
  }
  db.prepare(`DELETE FROM ${table} WHERE "${pk}" = ?`).run(req.params.id);
  res.json({ ok: true });
});

// Trình chạy SQL trực tiếp để bạn toàn quyền kiểm soát database
adminRouter.post("/query", (req, res) => {
  if (!requireAdminToken(req, res)) return;
  const sql = String(req.body?.sql || "").trim();
  if (!sql) {
    res.status(400).json({ error: "Vui lòng nhập câu lệnh SQL." });
    return;
  }
  try {
    const upper = sql.replace(/^--.*$/gm, "").trim().toUpperCase();
    if (upper.startsWith("SELECT") || upper.startsWith("PRAGMA") || upper.startsWith("EXPLAIN")) {
      const rows = db.prepare(sql).all() as Record<string, unknown>[];
      const columns = rows.length > 0 ? Object.keys(rows[0]) : [];
      res.json({ ok: true, kind: "read", columns, rows: rows.slice(0, 200), total: rows.length });
    } else {
      const result = db.prepare(sql).run();
      res.json({
        ok: true,
        kind: "write",
        changes: Number(result.changes),
        message: `Đã thực thi thành công (${result.changes} dòng bị ảnh hưởng).`,
      });
    }
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Lỗi SQL." });
  }
});

// Tải về file SQLite .db thật
adminRouter.get("/download-db", (req, res) => {
  if (!requireAdminToken(req, res)) return;
  if (!fs.existsSync(DB_PATH)) {
    res.status(404).json({ error: "Chưa có file database." });
    return;
  }
  res.download(DB_PATH, `hanlo-backup-${new Date().toISOString().slice(0, 10)}.db`);
});

adminRouter.get("/export-json", (_req, res) => {
  const dump: Record<string, unknown[]> = {};
  for (const table of ALLOWED_TABLES.keys()) {
    dump[table] = db.prepare(`SELECT * FROM ${table}`).all() as unknown[];
  }
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="hanlo-dump-${new Date().toISOString().slice(0, 10)}.json"`
  );
  res.json(dump);
});

adminRouter.get("/settings", (_req, res) => {
  const rows = db.prepare("SELECT key, value FROM settings").all() as Array<{
    key: string;
    value: string;
  }>;
  const obj: Record<string, unknown> = {};
  for (const r of rows) {
    if (r.value === "true") obj[r.key] = true;
    else if (r.value === "false") obj[r.key] = false;
    else if (!Number.isNaN(Number(r.value)) && r.value !== "") obj[r.key] = Number(r.value);
    else obj[r.key] = r.value;
  }
  res.json({ ok: true, data: obj });
});

adminRouter.patch("/settings", (req, res) => {
  const body = req.body || {};
  const upsert = db.prepare(`
    INSERT INTO settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `);
  for (const [k, v] of Object.entries(body)) {
    if (v === undefined) continue;
    upsert.run(k, String(v));
  }
  res.json({ ok: true });
});
