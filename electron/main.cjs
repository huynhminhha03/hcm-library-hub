const { app, BrowserWindow } = require("electron");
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

let mainWindow = null;
let serverProcess = null;

function startLocalStaticServer(publicPath) {
  return new Promise((resolve, reject) => {
    const mimeTypes = {
      ".html": "text/html; charset=utf-8",
      ".js": "text/javascript; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".json": "application/json; charset=utf-8",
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
      ".woff": "font/woff",
      ".woff2": "font/woff2",
      ".ttf": "font/ttf",
    };

    const indexPath = path.join(publicPath, "index.html");

    const server = http.createServer((req, res) => {
      try {
        const rawUrl = req.url ? req.url.split("?")[0] : "/";
        let filePath = path.join(publicPath, rawUrl);

        if (filePath.endsWith("/") || filePath === publicPath) {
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
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1000,
    minHeight: 650,
    title: "Hệ thống quản lý Phòng Hồ Chí Minh",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
    },
    show: false,
  });

  mainWindow.once("ready-to-show", () => {
    mainWindow.show();
  });

  const isDev = process.env.NODE_ENV === "development" || process.argv.includes("--dev");

  if (isDev) {
    const devUrl = process.env.VITE_DEV_SERVER_URL || "http://localhost:8080";
    console.log(`[Electron] Loading Dev URL: ${devUrl}`);
    await mainWindow.loadURL(devUrl);
  } else {
    let clientPath = path.join(__dirname, "../.output/public");
    if (!fs.existsSync(clientPath)) {
      clientPath = path.join(__dirname, "../dist/client");
    }
    if (!fs.existsSync(clientPath)) {
      clientPath = path.join(__dirname, "../dist");
    }

    if (fs.existsSync(clientPath)) {
      try {
        const { server, port } = await startLocalStaticServer(clientPath);
        serverProcess = server;
        await mainWindow.loadURL(`http://127.0.0.1:${port}/dashboard`);
      } catch (err) {
        console.error("[Electron] Server start error:", err);
      }
    } else {
      console.error("[Electron] Built assets directory not found at:", clientPath);
      mainWindow.loadURL(
        `data:text/html,<h2>Chưa tìm thấy bản build web. Vui lòng chạy build trước khi mở app.</h2>`,
      );
    }
  }

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

app.whenReady().then(createWindow);

app.on("window-all-closed", () => {
  if (serverProcess) {
    try {
      serverProcess.close();
    } catch (e) {
      console.error(e);
    }
  }
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
