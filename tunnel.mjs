import { spawn } from "node:child_process";
import fs from "node:fs";

const candidates = [
  "C:\\Program Files (x86)\\cloudflared\\cloudflared.exe",
  "C:\\Program Files\\cloudflared\\cloudflared.exe",
  "cloudflared",
];

const bin = candidates.find((p) => p === "cloudflared" || fs.existsSync(p)) || "cloudflared";

const child = spawn(bin, ["tunnel", "--url", "http://localhost:4000"], {
  stdio: "inherit",
});

child.on("error", (err) => {
  console.error("Không chạy được cloudflared:", err.message);
  process.exit(1);
});
