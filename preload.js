// preload.js — Expose safe APIs to renderer
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
  quit: () => ipcRenderer.send("app:quit"),
  openExternal: (url) => ipcRenderer.send("app:open-external", url),
  platform: process.platform,
});