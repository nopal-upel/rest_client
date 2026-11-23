// electron.js — Main process (Electron + Express Backend Bersatu)
import { app, BrowserWindow, ipcMain, shell, session } from "electron";
import path from "path";
import { fileURLToPath } from "url";

// Langsung import file server Express kamu di sini!
import "./server.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    title: "Plix",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
    },
  });

  // Load the built web app
  const distPath = path.join(__dirname, "dist", "index.html");
  mainWindow.loadFile(distPath);

  // Buka DevTools otomatis
  mainWindow.webContents.openDevTools();

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  // Handle external links & block pop-ups from stream servers
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("http")) {
      return { action: "deny" };
    }
    return { action: "allow" };
  });
}

app.whenReady().then(async () => {
  // ── ADBLOCK / PEMBLOKIRAN DOMAIN IKLAN STREAM ──
  const blockedAdsPatterns = [
    "*://*.popads.net/*",
    "*://*.trafficjunky.com/*",
    "*://*.ads-domain.com/*",
    "*://*.exdynsrv.com/*",
    "*://*.juicyads.com/*",
    "*://*.tsyndicate.com/*",
  ];

  session.defaultSession.webRequest.onBeforeRequest(
    { urls: blockedAdsPatterns },
    (details, callback) => {
      callback({ cancel: true });
    }
  );
  // ──────────────────────────────────────────────

  // Prevent multiple instances
  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) {
    app.quit();
    return;
  }

  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  // Karena server.js otomatis menyala saat di-import, kita tinggal buka window secara instan!
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

// IPC handlers
ipcMain.on("app:quit", () => app.quit());
ipcMain.on("app:open-external", (event, url) => shell.openExternal(url));