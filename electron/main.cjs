const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  nativeImage,
  ipcMain,
  Notification,
  powerSaveBlocker,
} = require("electron");
const path = require("path");
const http = require("http");
const fs = require("fs");

// Global exception & promise rejection handlers
process.on("uncaughtException", (error) => {
  console.error("[Electron Error] Uncaught Exception:", error);
});

process.on("unhandledRejection", (reason) => {
  console.error("[Electron Error] Unhandled Rejection:", reason);
});

// Allow audio autoplay without prior user gesture and keep scheduler timers running when hidden in tray
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
app.commandLine.appendSwitch("disable-renderer-backgrounding");
app.commandLine.appendSwitch("disable-background-timer-throttling");

let mainWindow = null;
let tray = null;
let serverProcess = null;
let isQuitting = false;
let hasShownTrayHint = false;
let powerSaveBlockerId = null;

const startHidden = process.argv.includes("--hidden");

// Ensure single instance so background scheduled audio never plays twice
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    showMainWindow();
  });
}

function resolveIconPath() {
  const candidates = [
    path.join(__dirname, "../public/logo.png"),
    path.join(__dirname, "../.output/public/logo.png"),
    path.join(__dirname, "../dist/client/logo.png"),
    path.join(__dirname, "../dist/logo.png"),
    path.join(__dirname, "../public/favicon.ico"),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function getAutoLaunchEnabled() {
  try {
    return Boolean(app.getLoginItemSettings().openAtLogin);
  } catch {
    return false;
  }
}

function setAutoLaunchEnabled(enabled) {
  if (!app.isPackaged) {
    return {
      ok: false,
      isPackaged: false,
      openAtLogin: false,
      message: "Tính năng tự khởi động cùng hệ thống áp dụng cho bản đóng gói Desktop.",
    };
  }
  try {
    if (process.platform === "darwin") {
      app.setLoginItemSettings({
        openAtLogin: enabled,
        openAsHidden: enabled,
      });
    } else {
      app.setLoginItemSettings({
        openAtLogin: enabled,
        args: enabled ? ["--hidden"] : [],
      });
    }
    return {
      ok: true,
      isPackaged: true,
      openAtLogin: getAutoLaunchEnabled(),
    };
  } catch (err) {
    console.error("[Electron] Failed to update login item settings:", err);
    return {
      ok: false,
      isPackaged: app.isPackaged,
      openAtLogin: getAutoLaunchEnabled(),
      message: err instanceof Error ? err.message : "Không thể cập nhật tự khởi động",
    };
  }
}

function showMainWindow() {
  if (!mainWindow) {
    createWindow();
    return;
  }
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.show();
  mainWindow.focus();
  updateTrayMenu();
}

function updateTrayMenu() {
  if (!tray) return;
  const isVisible = Boolean(mainWindow && mainWindow.isVisible());
  const openAtLogin = getAutoLaunchEnabled();

  const contextMenu = Menu.buildFromTemplate([
    {
      label: "Mở giao diện Phòng Hồ Chí Minh",
      click: () => showMainWindow(),
    },
    ...(isVisible
      ? [
          {
            label: "Thu gọn xuống khay hệ thống",
            click: () => {
              if (mainWindow) {
                mainWindow.hide();
                updateTrayMenu();
              }
            },
          },
        ]
      : []),
    { type: "separator" },
    {
      label: "Tự động phát thanh nền: Đang hoạt động",
      enabled: false,
    },
    {
      label: "Tự khởi động cùng hệ thống",
      type: "checkbox",
      checked: openAtLogin,
      enabled: app.isPackaged,
      click: (menuItem) => {
        setAutoLaunchEnabled(menuItem.checked);
        updateTrayMenu();
      },
    },
    { type: "separator" },
    {
      label: "Thoát hoàn toàn",
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);
}

function createTray() {
  if (tray) return;
  const iconPath = resolveIconPath();
  let trayImage = iconPath ? nativeImage.createFromPath(iconPath) : nativeImage.createEmpty();
  if (!trayImage.isEmpty()) {
    trayImage = trayImage.resize({ width: 18, height: 18 });
  }

  tray = new Tray(trayImage);
  tray.setToolTip("Phòng Hồ Chí Minh — Tự động phát thanh nền");
  tray.on("click", () => {
    if (mainWindow && mainWindow.isVisible()) {
      mainWindow.focus();
    } else {
      showMainWindow();
    }
  });
  tray.on("double-click", () => {
    showMainWindow();
  });

  updateTrayMenu();
}

function resolveClientDir() {
  const candidates = [
    path.join(__dirname, "../dist/client"),
    path.join(__dirname, "../.output/public"),
    path.join(__dirname, "../dist"),
  ];
  for (const dir of candidates) {
    if (
      fs.existsSync(path.join(dir, "index.html")) ||
      fs.existsSync(path.join(dir, "_shell.html"))
    ) {
      return dir;
    }
  }
  return null;
}

function startLocalStaticServer(publicPath) {
  return new Promise((resolve, reject) => {
    const mimeTypes = {
      ".html": "text/html; charset=utf-8",
      ".js": "text/javascript; charset=utf-8",
      ".mjs": "text/javascript; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".json": "application/json; charset=utf-8",
      ".wasm": "application/wasm",
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".gif": "image/gif",
      ".svg": "image/svg+xml",
      ".ico": "image/x-icon",
      ".mp3": "audio/mpeg",
      ".wav": "audio/wav",
      ".ogg": "audio/ogg",
      ".m4a": "audio/mp4",
      ".mp4": "video/mp4",
      ".webm": "video/webm",
      ".woff": "font/woff",
      ".woff2": "font/woff2",
      ".ttf": "font/ttf",
    };

    const resolvedPublic = path.resolve(publicPath);
    const indexPath = fs.existsSync(path.join(resolvedPublic, "index.html"))
      ? path.join(resolvedPublic, "index.html")
      : path.join(resolvedPublic, "_shell.html");

    const server = http.createServer((req, res) => {
      try {
        const rawUrl = decodeURIComponent((req.url || "/").split("?")[0]);
        if (rawUrl.startsWith("/api/")) {
          res.writeHead(404, { "Content-Type": "application/json; charset=utf-8" });
          res.end(JSON.stringify({ ok: false, error: "Not available in desktop static mode" }));
          return;
        }

        const relPath = rawUrl.replace(/^\/+/, "");
        let filePath =
          rawUrl === "/" || rawUrl === "" ? indexPath : path.resolve(resolvedPublic, relPath);

        if (!filePath.startsWith(resolvedPublic)) {
          filePath = indexPath;
        }

        fs.stat(filePath, (err, stats) => {
          // If requested path is not a static file on disk, fallback to index.html (SPA routing)
          if (err || !stats.isFile()) {
            filePath = indexPath;
          }

          const ext = path.extname(filePath).toLowerCase();
          const contentType = mimeTypes[ext] || "application/octet-stream";

          fs.readFile(filePath, (error, content) => {
            if (error) {
              res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
              res.end("404 Not Found");
            } else {
              res.writeHead(200, { "Content-Type": contentType });
              res.end(content);
            }
          });
        });
      } catch (err) {
        console.error("[Static Server Error]:", err);
        res.writeHead(500, { "Content-Type": "text/plain" });
        res.end("Internal Server Error");
      }
    });

    server.listen(0, "127.0.0.1", () => {
      const assignedPort = server.address().port;
      console.log(`[Electron] Desktop SPA Server running on http://127.0.0.1:${assignedPort}`);
      resolve({ server, port: assignedPort });
    });

    server.on("error", (err) => {
      console.error("[Static Server Startup Error]:", err);
      reject(err);
    });
  });
}

async function createWindow() {
  const iconPath = resolveIconPath();

  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1000,
    minHeight: 650,
    icon: iconPath || undefined,
    title: "Hệ thống quản lý Phòng Hồ Chí Minh",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
      backgroundThrottling: false,
    },
    show: false,
  });

  mainWindow.once("ready-to-show", () => {
    if (!startHidden) {
      mainWindow.show();
    }
    updateTrayMenu();
  });

  mainWindow.on("show", () => updateTrayMenu());
  mainWindow.on("hide", () => updateTrayMenu());

  mainWindow.on("close", (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
      updateTrayMenu();
      if (!hasShownTrayHint && Notification.isSupported()) {
        hasShownTrayHint = true;
        new Notification({
          title: "Phòng Hồ Chí Minh đang chạy ngầm",
          body: "Ứng dụng tiếp tục chạy ở khay hệ thống để tự động phát thanh đúng giờ.",
          silent: true,
        }).show();
      }
    }
  });

  const isDev = process.env.NODE_ENV === "development" || process.argv.includes("--dev");

  if (isDev) {
    const devUrl = process.env.VITE_DEV_SERVER_URL || "http://localhost:8080";
    console.log(`[Electron] Loading Dev URL: ${devUrl}`);
    await mainWindow.loadURL(devUrl);
  } else {
    const clientPath = resolveClientDir();

    if (clientPath) {
      try {
        const { server, port } = await startLocalStaticServer(clientPath);
        serverProcess = server;
        await mainWindow.loadURL(`http://127.0.0.1:${port}/dashboard`);
      } catch (err) {
        console.error("[Electron] Server start error:", err);
      }
    } else {
      console.error("[Electron] Built SPA directory with index.html not found.");
      mainWindow.loadURL(
        `data:text/html,<h2>Chưa tìm thấy bản build Electron (index.html). Vui lòng chạy lệnh electron:build trước khi mở app.</h2>`,
      );
    }
  }

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

ipcMain.handle("app:get-desktop-status", () => ({
  isPackaged: app.isPackaged,
  openAtLogin: getAutoLaunchEnabled(),
  platform: process.platform,
}));

ipcMain.handle("app:set-auto-launch", (_event, enabled) => {
  const result = setAutoLaunchEnabled(Boolean(enabled));
  updateTrayMenu();
  return result;
});

ipcMain.handle("app:hide-to-tray", () => {
  if (mainWindow) {
    mainWindow.hide();
    updateTrayMenu();
  }
  return true;
});

ipcMain.on("broadcast:notify", (_event, payload) => {
  if (
    Notification.isSupported() &&
    payload &&
    payload.title &&
    (!mainWindow || !mainWindow.isVisible())
  ) {
    new Notification({
      title: "Đang tự động phát thanh nội bộ",
      body: payload.gioPhat ? `${payload.title} (${payload.gioPhat})` : String(payload.title),
      silent: true,
    }).show();
  }
});

app.whenReady().then(() => {
  if (!gotTheLock) return;
  try {
    powerSaveBlockerId = powerSaveBlocker.start("prevent-app-suspension");
  } catch (err) {
    console.warn("[Electron] Could not start powerSaveBlocker:", err);
  }
  createTray();
  createWindow();
});

app.on("before-quit", () => {
  isQuitting = true;
});

app.on("will-quit", () => {
  if (powerSaveBlockerId !== null && powerSaveBlocker.isStarted(powerSaveBlockerId)) {
    try {
      powerSaveBlocker.stop(powerSaveBlockerId);
    } catch {
      // Ignore cleanup error
    }
  }
  if (serverProcess) {
    try {
      serverProcess.close();
    } catch (e) {
      console.error(e);
    }
  }
});

app.on("window-all-closed", () => {
  if (isQuitting && process.platform !== "darwin") {
    app.quit();
  }
});

app.on("activate", () => {
  showMainWindow();
});
