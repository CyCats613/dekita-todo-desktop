// できた！ デスクトップ版 — メインプロセス
// メインウィンドウ（既存アプリUI）＋付箋ウィンドウ（常時最前面ミニウィンドウ・複数枚可）
const { app, BrowserWindow, ipcMain, screen, Tray, Menu } = require("electron");
const path = require("path");
const fs = require("fs");

const SMOKE = !!process.env.DEKITA_SMOKE;
let mainWin = null;
let tray = null;
const stickyWins = new Set();

function statePath() {
  return path.join(app.getPath("userData"), "window-state.json");
}
function loadState() {
  try {
    return JSON.parse(fs.readFileSync(statePath(), "utf8"));
  } catch (_) {
    return {};
  }
}
function saveState() {
  const state = {
    main: mainWin && !mainWin.isDestroyed() ? mainWin.getBounds() : (lastState.main || null),
    stickies: [...stickyWins].filter(w => !w.isDestroyed()).map(w => ({
      bounds: w.getBounds(),
      pinned: w.isAlwaysOnTop()
    }))
  };
  try { fs.writeFileSync(statePath(), JSON.stringify(state)); } catch (_) {}
}
let lastState = {};

function clampToScreen(bounds, defW, defH) {
  if (!bounds) return { width: defW, height: defH };
  const area = screen.getDisplayMatching(bounds).workArea;
  return {
    width: Math.min(bounds.width || defW, area.width),
    height: Math.min(bounds.height || defH, area.height),
    x: Math.min(Math.max(bounds.x, area.x - 40), area.x + area.width - 80),
    y: Math.min(Math.max(bounds.y, area.y), area.y + area.height - 80)
  };
}

function createMain() {
  const b = clampToScreen(lastState.main, 440, 860);
  mainWin = new BrowserWindow({
    ...b,
    minWidth: 360,
    minHeight: 560,
    title: "できた！",
    icon: path.join(__dirname, "build", "icon.ico"),
    autoHideMenuBar: true,
    backgroundColor: "#fbfff8",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false
    }
  });
  mainWin.loadFile(path.join(__dirname, "renderer", "index.html"));
  mainWin.on("close", saveState);
  mainWin.on("closed", () => { mainWin = null; });
}

function createSticky(saved) {
  const def = { width: 300, height: 400 };
  let b;
  if (saved && saved.bounds) {
    b = clampToScreen(saved.bounds, def.width, def.height);
  } else {
    // 新規付箋は右上寄せ＋既存枚数ぶんずらす
    const area = screen.getPrimaryDisplay().workArea;
    const offset = (stickyWins.size % 6) * 34;
    b = { ...def, x: area.x + area.width - def.width - 24 - offset, y: area.y + 24 + offset };
  }
  const win = new BrowserWindow({
    ...b,
    minWidth: 220,
    minHeight: 200,
    frame: false,
    alwaysOnTop: saved ? saved.pinned !== false : true,
    skipTaskbar: false,
    title: "できた！ 付箋",
    icon: path.join(__dirname, "build", "icon.ico"),
    backgroundColor: "#00000000",
    transparent: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false
    }
  });
  win.loadFile(path.join(__dirname, "renderer", "sticky.html"));
  stickyWins.add(win);
  win.on("close", saveState);
  win.on("closed", () => stickyWins.delete(win));
  return win;
}

ipcMain.on("open-sticky", () => createSticky());
ipcMain.on("sticky-pin", (event, value) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win) win.setAlwaysOnTop(!!value);
});
ipcMain.on("sticky-close", event => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win) win.close();
});
ipcMain.on("open-main", () => showMain());
ipcMain.handle("sticky-is-pinned", event => {
  const win = BrowserWindow.fromWebContents(event.sender);
  return win ? win.isAlwaysOnTop() : false;
});

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => showMain());

  app.whenReady().then(() => {
    lastState = loadState();
    createTray();
    createMain();
    // 前回開いていた付箋を復元
    (lastState.stickies || []).forEach(s => createSticky(s));

    if (SMOKE) runSmoke();
  });
}

// --- タスクトレイ常駐 ---
function showMain() {
  if (mainWin && !mainWin.isDestroyed()) {
    if (mainWin.isMinimized()) mainWin.restore();
    mainWin.show(); mainWin.focus();
  } else {
    createMain();
  }
}
function createTray() {
  tray = new Tray(path.join(__dirname, "build", "icon.ico"));
  tray.setToolTip("できた！ - がんばりが見えるToDo");
  const rebuild = () => {
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: "できた！を開く", click: showMain },
      { label: "付箋を開く", click: () => createSticky() },
      { type: "separator" },
      {
        label: "Windows起動時に起動",
        type: "checkbox",
        checked: app.getLoginItemSettings().openAtLogin,
        click: item => {
          app.setLoginItemSettings({ openAtLogin: item.checked });
          rebuild();
        }
      },
      { type: "separator" },
      { label: "終了", click: () => app.quit() }
    ]));
  };
  rebuild();
  tray.on("click", showMain);
  tray.on("double-click", showMain);
}

app.on("before-quit", saveState);
// トレイ常駐: 全ウィンドウを閉じてもアプリは生存（終了はトレイメニューから）
app.on("window-all-closed", () => { if (SMOKE) app.quit(); });

// --- 起動スモークテスト（DEKITA_SMOKE=1）: 各ウィンドウをキャプチャして終了 ---
async function runSmoke() {
  const outDir = process.env.DEKITA_SMOKE_DIR || app.getPath("temp");
  const sticky = createSticky();
  await new Promise(r => setTimeout(r, 3500));
  try {
    // 付箋からタスク追加→BroadcastChannel経由で本体に反映されるか
    await sticky.webContents.executeJavaScript(
      `document.getElementById("input").value = "同期テスト：付箋から追加";
       document.getElementById("adder").dispatchEvent(new Event("submit"));`
    );
    await new Promise(r => setTimeout(r, 1200));
    const synced = await mainWin.webContents.executeJavaScript(
      `document.body.innerText.includes("同期テスト：付箋から追加")`
    );
    console.log("SYNC sticky->main:", synced ? "OK" : "FAIL");
    if (!synced) process.exitCode = 1;
    const shot1 = await mainWin.webContents.capturePage();
    fs.writeFileSync(path.join(outDir, "smoke-main.png"), shot1.toPNG());
    const shot2 = await sticky.webContents.capturePage();
    fs.writeFileSync(path.join(outDir, "smoke-sticky.png"), shot2.toPNG());
    console.log("SMOKE OK:", outDir);
  } catch (e) {
    console.error("SMOKE FAIL:", e);
    process.exitCode = 1;
  }
  app.quit();
}
