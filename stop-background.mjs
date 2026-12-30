import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const pidFile = path.join(import.meta.dirname, "backend", "data", "bg-pids.json");
if (!fs.existsSync(pidFile)) {
  console.log("Không thấy tiến trình chạy ngầm nào đang lưu.");
  process.exit(0);
}

const { backendPid, tunnelPid } = JSON.parse(fs.readFileSync(pidFile, "utf8"));
for (const pid of [backendPid, tunnelPid]) {
  if (!pid) continue;
  try {
    execSync(`taskkill /PID ${pid} /T /F`, { stdio: "ignore" });
    console.log("Đã tắt PID:", pid);
  } catch {
    // already stopped
  }
}
fs.unlinkSync(pidFile);
console.log("Đã tắt toàn bộ tiến trình chạy ngầm.");
