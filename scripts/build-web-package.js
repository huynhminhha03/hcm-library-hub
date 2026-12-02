import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..");
const outputDir = path.join(projectRoot, ".output");
const distWebDir = path.join(projectRoot, "dist-web");
const zipPath = path.join(projectRoot, "dist-web.zip");

console.log("=======================================================");
console.log("🔨 ĐANG TẠO BẢN BUILD WEB TỰ ĐỘNG KHỞI ĐỘNG (dist-web)...");
console.log("=======================================================\n");

// Step 1: Run Vite / Nitro production build with NITRO_PRESET=node-server
console.log("📦 1. Đang biên dịch dự án với Nitro Node-Server preset...");
execSync("npx vite build", {
  cwd: projectRoot,
  stdio: "inherit",
  env: {
    ...process.env,
    NITRO_PRESET: "node-server",
  },
});

if (!fs.existsSync(outputDir) || !fs.existsSync(path.join(outputDir, "server"))) {
  console.error("❌ Lỗi: Thư mục .output/server không tồn tại sau khi build!");
  process.exit(1);
}

// Step 2: Prepare clean dist-web directory
if (fs.existsSync(distWebDir)) {
  fs.rmSync(distWebDir, { recursive: true, force: true });
}
fs.mkdirSync(distWebDir, { recursive: true });

// Step 3: Copy public & server assets to dist-web
console.log("\n📂 2. Đang đóng gói tài nguyên máy chủ Nitro Web...");
fs.cpSync(path.join(outputDir, "public"), path.join(distWebDir, "public"), { recursive: true });
fs.cpSync(path.join(outputDir, "server"), path.join(distWebDir, "server"), { recursive: true });
if (fs.existsSync(path.join(outputDir, "nitro.json"))) {
  fs.copyFileSync(path.join(outputDir, "nitro.json"), path.join(distWebDir, "nitro.json"));
}

// Prepare local data/thuyet-minh-videos directory inside dist-web
const sourceVideosDir = path.join(projectRoot, "data", "thuyet-minh-videos");
const distVideosDir = path.join(distWebDir, "data", "thuyet-minh-videos");
fs.mkdirSync(distVideosDir, { recursive: true });
if (fs.existsSync(sourceVideosDir)) {
  fs.cpSync(sourceVideosDir, distVideosDir, { recursive: true });
}

// Step 4: Write start-server.mjs launcher using Nitro SSR entry
const startServerJs = `import path from 'node:path';
import fs from 'node:fs';
import { exec } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = process.env.PORT || '3000';
process.env.PORT = String(PORT);
process.env.HOST = process.env.HOST || '0.0.0.0';
process.env.HCM_DATA_DIR = process.env.HCM_DATA_DIR || path.join(__dirname, 'data');

const videoStorageDir = path.join(process.env.HCM_DATA_DIR, 'thuyet-minh-videos');
fs.mkdirSync(videoStorageDir, { recursive: true });

const url = \`http://localhost:\${PORT}\`;

console.log('\\n=======================================================');
console.log('🚀 HỆ THỐNG QUẢN LÝ PHÒNG HỒ CHÍ MINH (BẢN WEB)');
console.log('=======================================================');
console.log(\`🌐 Web App đang chạy tại: \${url}\`);
console.log(\`📁 Thư mục lưu video: \${videoStorageDir}\`);
console.log('💡 Trình duyệt sẽ tự động mở trang web trong giây lát...');
console.log('❌ Để dừng Web App, hãy đóng cửa sổ terminal này.');
console.log('=======================================================\\n');

setTimeout(() => {
  const startCmd = process.platform === 'darwin'
    ? \`open "\${url}"\`
    : process.platform === 'win32'
      ? \`start "" "\${url}"\`
      : \`xdg-open "\${url}"\`;

  exec(startCmd, (err) => {
    if (err) {
      console.log(\`👉 Hãy mở thủ công trình duyệt và truy cập: \${url}\`);
    }
  });
}, 1200);

await import('./server/index.mjs');
`;

fs.writeFileSync(path.join(distWebDir, "start-server.mjs"), startServerJs, "utf-8");

// Step 5: Create 1-click execution scripts for macOS, Windows, Linux
const macScript = `#!/bin/bash
cd "$(dirname "$0")"
node start-server.mjs
`;

const winScript = `@echo off
cd /d "%~dp0"
title HCM Library Hub Web App
node start-server.mjs
pause
`;

const linuxScript = `#!/bin/bash
cd "$(dirname "$0")"
node start-server.mjs
`;

const macPath = path.join(distWebDir, "Chạy Web macOS.command");
const winPath = path.join(distWebDir, "Chạy Web Windows.bat");
const linuxPath = path.join(distWebDir, "Chạy Web Linux.sh");

fs.writeFileSync(macPath, macScript, "utf-8");
fs.chmodSync(macPath, 0o755);

fs.writeFileSync(winPath, winScript, "utf-8");

fs.writeFileSync(linuxPath, linuxScript, "utf-8");
fs.chmodSync(linuxPath, 0o755);

// Step 6: Create dist-web.zip if possible
try {
  if (fs.existsSync(zipPath)) {
    fs.unlinkSync(zipPath);
  }
  execSync(`zip -q -r "${zipPath}" dist-web`, { cwd: projectRoot });
  console.log(`📦 Đã nén thành file zip gửi ngay: ${zipPath}`);
} catch (e) {
  // Zip fallback if zip command not installed
}

console.log("\n=======================================================");
console.log("✅ HOÀN TẤT BUILD BẢN WEB TỰ ĐỘNG KHỞI ĐỘNG!");
console.log(`📂 Thư mục đầu ra: ${distWebDir}`);
console.log(`🎁 File Zip gửi cho người khác: ${zipPath}`);
console.log(`🍏 Launcher macOS: ${macPath}`);
console.log(`🪟 Launcher Windows: ${winPath}`);
console.log("=======================================================\n");
