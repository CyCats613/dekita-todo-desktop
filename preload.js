const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("desktop", {
  openSticky: () => ipcRenderer.send("open-sticky"),
  openMain: () => ipcRenderer.send("open-main"),
  pin: value => ipcRenderer.send("sticky-pin", value),
  closeSticky: () => ipcRenderer.send("sticky-close"),
  isPinned: () => ipcRenderer.invoke("sticky-is-pinned")
});
