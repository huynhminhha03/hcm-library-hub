import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..");
const clientOutDir = path.join(projectRoot, "dist", "client");
const builderArgs = process.argv.slice(2).join(" ");

if (fs.existsSync(clientOutDir)) {
  fs.rmSync(clientOutDir, { recursive: true, force: true });
}

console.log("[Electron Build] Đang build giao diện SPA (dist/client)...");
execSync("npx vite build", {
  cwd: projectRoot,
  stdio: "inherit",
  env: {
    ...process.env,
    ELECTRON_SPA: "1",
  },
});

const indexPath = path.join(clientOutDir, "index.html");
const shellPath = path.join(clientOutDir, "_shell.html");

if (!fs.existsSync(indexPath) && fs.existsSync(shellPath)) {
  fs.copyFileSync(shellPath, indexPath);
}

if (!fs.existsSync(indexPath)) {
  console.error("[Electron Build] Lỗi: Không tìm thấy dist/client/index.html sau khi build.");
  process.exit(1);
}

console.log("[Electron Build] Đã tạo dist/client/index.html. Đang đóng gói Electron...");
const cmd = builderArgs ? `npx electron-builder ${builderArgs}` : "npx electron-builder";
execSync(cmd, {
  cwd: projectRoot,
  stdio: "inherit",
  env: process.env,
});
