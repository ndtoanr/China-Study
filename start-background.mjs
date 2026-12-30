import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = import.meta.dirname;
const DATA_DIR = path.join(ROOT, "backend", "data");
fs.mkdirSync(DATA_DIR, { recursive: true });

const backendOut = fs.openSync(path.join(DATA_DIR, "bg-backend.log"), "w");
const tunnelLogPath = path.join(DATA_DIR, "bg-tunnel.log");
const tunnelOut = fs.openSync(tunnelLogPath, "w");

// 1. Start compiled backend detached (independent of IDE)
const backend = spawn("node", ["backend/dist/server.js"], {
  cwd: ROOT,
  detached: true,
  stdio: ["ignore", backendOut, backendOut],
  windowsHide: true,
});
backend.unref();

// 2. Start cloudflared detached (independent of IDE)
const cfCandidates = [
  "C:\\Program Files (x86)\\cloudflared\\cloudflared.exe",
  "C:\\Program Files\\cloudflared\\cloudflared.exe",
  "cloudflared",
];
const cfBin = cfCandidates.find((p) => p === "cloudflared" || fs.existsSync(p)) || "cloudflared";

const tunnel = spawn(cfBin, ["tunnel", "--url", "http://localhost:4000"], {
  cwd: ROOT,
  detached: true,
  stdio: ["ignore", tunnelOut, tunnelOut],
  windowsHide: true,
});
tunnel.unref();

fs.writeFileSync(
  path.join(DATA_DIR, "bg-pids.json"),
  JSON.stringify({ backendPid: backend.pid, tunnelPid: tunnel.pid }, null, 2)
);

console.log("Đang khởi động Backend & Cloudflare Tunnel chạy ngầm...");

// Poll tunnel log for up to 15s to print the public URL
let url = "";
for (let i = 0; i < 15; i++) {
  await new Promise((r) => setTimeout(r, 1000));
  if (fs.existsSync(tunnelLogPath)) {
    const txt = fs.readFileSync(tunnelLogPath, "utf8");
    const m = txt.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
    if (m) {
      url = m[0];
      break;
    }
  }
}

console.log("--------------------------------------------------");
console.log("Backend PID :", backend.pid);
console.log("Tunnel  PID :", tunnel.pid);
if (url) {
  console.log("LINK DÁN VÀO IPHONE:", url);
} else {
  console.log("Chưa thấy link ngay, xem thêm trong backend/data/bg-tunnel.log");
}
console.log("Bạn có thể ĐÓNG IDE thoải mái — app vẫn chạy ngầm miễn là máy tính còn bật!");
console.log("Để tắt chạy ngầm sau này, chạy: npm run bg:stop");
console.log("--------------------------------------------------");
