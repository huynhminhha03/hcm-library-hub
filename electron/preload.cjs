const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
  isElectron: true,
  platform: process.platform,
  getDesktopStatus: () => ipcRenderer.invoke("app:get-desktop-status"),
  setAutoLaunch: (enabled) => ipcRenderer.invoke("app:set-auto-launch", enabled),
  hideToTray: () => ipcRenderer.invoke("app:hide-to-tray"),
  notifyBroadcast: (title, gioPhat) => ipcRenderer.send("broadcast:notify", { title, gioPhat }),
});
