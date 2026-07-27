// できた！ デスクトップ版 — メインプロセス
// メインウィンドウ（既存アプリUI）＋付箋ウィンドウ（常時最前面ミニウィンドウ・複数枚可）
const { app, BrowserWindow, ipcMain, screen, Tray, Menu } = require("electron");
const path = require("path");
const fs = require("fs");

const SMOKE = !!process.env.DEKITA_SMOKE;
// OSのログイン項目から起動された場合、setLoginItemSettings で付与した引数が渡る
const OPENED_AT_LOGIN = process.argv.includes("--opened-at-login");
let mainWin = null;
let tray = null;
const stickyWins = new Set();

// --- 言語（本体UIの tsumiLang に追従。レンダラーから set-lang で通知される） ---
const L = {
  ja: {
    mainTitle: "できた！",
    stickyTitle: "できた！ 付箋",
    trayTip: "できた！ - がんばりが見えるToDo",
    openApp: "できた！を開く",
    openSticky: "付箋を開く",
    autoLaunch: "Windows起動時に起動",
    quit: "終了",
    trayHintTitle: "できた！ はトレイで動いています",
    trayHintBody: "ウィンドウを閉じても常駐します。完全に終了するには、タスクトレイのアイコンを右クリック →「終了」を選んでください。"
  },
  en: {
    mainTitle: "Dekita!",
    stickyTitle: "Dekita! Sticky",
    trayTip: "Dekita! - ToDo That Shows Your Effort",
    openApp: "Open Dekita!",
    openSticky: "Open sticky note",
    autoLaunch: "Launch at Windows startup",
    quit: "Quit",
    trayHintTitle: "Dekita! is still running in the tray",
    trayHintBody: "Closing the window keeps it running. To quit completely, right-click the tray icon and choose \"Quit\"."
  }
};
let currentLang = "ja";
function tr(k) { return (L[currentLang] || L.ja)[k]; }

// --- ログイン時自動起動 ---
function getAutoLaunch() {
  return app.getLoginItemSettings().openAtLogin;
}
function setAutoLaunch(enabled) {
  app.setLoginItemSettings({
    openAtLogin: !!enabled,
    // Windows: ログイン起動時にこの引数付きで実行される → トレイ常駐（非表示）で起動する目印
    args: ["--opened-at-login"]
  });
}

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
    lang: currentLang,
    trayHintCount,
    main: mainWin && !mainWin.isDestroyed() ? mainWin.getBounds() : (lastState.main || null),
    stickies: [...stickyWins].filter(w => !w.isDestroyed()).map(w => ({
      bounds: w.getBounds(),
      pinned: w.isAlwaysOnTop()
    }))
  };
  try { fs.writeFileSync(statePath(), JSON.stringify(state)); } catch (_) {}
}
let lastState = {};
// トレイ常駐に気付かず「終了したつもり」になるのを防ぐ通知。
// 1回の起動につき最大1度、通算3回まで出したら以後は黙る。
let trayHintCount = 0;
let trayHintShownThisRun = false;
function maybeShowTrayHint() {
  if (SMOKE || trayHintShownThisRun || trayHintCount >= 3) return;
  if (!tray || tray.isDestroyed()) return;
  trayHintShownThisRun = true;
  trayHintCount += 1;
  try {
    tray.displayBalloon({
      title: tr("trayHintTitle"),
      content: tr("trayHintBody"),
      icon: path.join(__dirname, "build", "icon.ico")
    });
  } catch (_) {}
  saveState();
}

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

function createMain({ show = true } = {}) {
  const b = clampToScreen(lastState.main, 440, 860);
  mainWin = new BrowserWindow({
    ...b,
    show,
    minWidth: 360,
    minHeight: 560,
    title: tr("mainTitle"),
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
    title: tr("stickyTitle"),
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
ipcMain.handle("get-auto-launch", () => getAutoLaunch());
ipcMain.on("set-auto-launch", (event, value) => {
  setAutoLaunch(value);
  rebuildTray();
});
ipcMain.on("set-lang", (event, lang) => {
  if (lang !== "ja" && lang !== "en") return;
  if (lang === currentLang) return;
  currentLang = lang;
  rebuildTray();
  if (mainWin && !mainWin.isDestroyed()) mainWin.setTitle(tr("mainTitle"));
  stickyWins.forEach(w => { if (!w.isDestroyed()) w.setTitle(tr("stickyTitle")); });
  saveState();
});

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => showMain());

  app.whenReady().then(() => {
    lastState = loadState();
    trayHintCount = Number(lastState.trayHintCount) || 0;
    // 言語: 保存済み → 無ければ OS ロケール
    currentLang = (lastState.lang === "ja" || lastState.lang === "en")
      ? lastState.lang
      : (String(app.getLocale() || "").toLowerCase().startsWith("ja") ? "ja" : "en");
    createTray();
    // ログイン起動時はトレイ常駐（ウィンドウ非表示）で立ち上げる
    createMain({ show: !OPENED_AT_LOGIN });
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
function rebuildTray() {
  if (!tray || tray.isDestroyed()) return;
  tray.setToolTip(tr("trayTip"));
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: tr("openApp"), click: showMain },
    { label: tr("openSticky"), click: () => createSticky() },
    { type: "separator" },
    {
      label: tr("autoLaunch"),
      type: "checkbox",
      checked: getAutoLaunch(),
      click: item => {
        setAutoLaunch(item.checked);
        rebuildTray();
      }
    },
    { type: "separator" },
    { label: tr("quit"), click: () => app.quit() }
  ]));
}
function createTray() {
  tray = new Tray(path.join(__dirname, "build", "icon.ico"));
  rebuildTray();
  tray.on("click", showMain);
  tray.on("double-click", showMain);
}

app.on("before-quit", saveState);
// トレイ常駐: 全ウィンドウを閉じてもアプリは生存（終了はトレイメニューから）
app.on("window-all-closed", () => {
  if (SMOKE) { app.quit(); return; }
  // 「閉じた＝終了した」と誤解されるのはここ。トレイで生きていることを知らせる。
  maybeShowTrayHint();
});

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
