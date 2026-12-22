// electron.js — Main process (Electron + Express Backend Bersatu)
import { app, BrowserWindow, ipcMain, shell, session } from "electron";
import path from "path";
import { fileURLToPath } from "url";

// The desktop app owns its local Express server; no separate terminal process
// is required when users open the packaged app.
import { serverReady } from "./server.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let mainWindow = null;

async function createWindow() {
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

  // Serve the built app from Express rather than loadFile(). The latter uses a
  // file:// origin, which third-party embedded players commonly reject.
  await serverReady;
  await mainWindow.loadURL("http://127.0.0.1:3000");

  // DevTools consumes substantial CPU/GPU resources. Open it only for an
  // explicit development session.
  if (process.env.ELECTRON_DEV === "1") {
    mainWindow.webContents.openDevTools();
  }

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
  try {
    await createWindow();
  } catch (err) {
    console.error("Tidak dapat memulai server lokal Plix:", err);
    app.quit();
  }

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
