// デスクトップ版パッチ — 本体HTMLは無改変のまま、後付けで
//  1) 付箋ウィンドウとのデータ同期（BroadcastChannel）
//  2) ボトムナビに「付箋」ボタン追加（日英対応）
//  3) 設定画面に「デスクトップ」セクション（ログイン時自動起動トグル）を注入
//  4) 言語切替時に付箋ウィンドウへ再描画を通知
(function () {
  "use strict";

  // --- 言語判定（本体と同じ規則。本体の LANG があればそれを優先） ---
  function detectLang() {
    try {
      const saved = localStorage.getItem("tsumiLang");
      if (saved === "ja" || saved === "en") return saved;
    } catch (_) {}
    const nav = (navigator.language || "ja").toLowerCase();
    return nav.startsWith("ja") ? "ja" : "en";
  }
  const LANG = (typeof window.LANG === "string" ? window.LANG : detectLang());
  const D = {
    ja: {
      navSticky: "付箋", navStickyAria: "付箋を開く",
      secDesktop: "デスクトップ",
      autoLaunchTitle: "ログイン時に自動起動",
      autoLaunchDesc: "Windows起動時にトレイへ常駐します"
    },
    en: {
      navSticky: "Sticky", navStickyAria: "Open sticky note",
      secDesktop: "Desktop",
      autoLaunchTitle: "Launch at login",
      autoLaunchDesc: "Runs in the tray when Windows starts"
    }
  };
  const d = D[LANG] || D.ja;

  // メインプロセス（トレイ／ウィンドウタイトル）へ現在の言語を通知
  try { if (window.desktop && window.desktop.setLang) window.desktop.setLang(LANG); } catch (_) {}

  // --- 1) 同期: saveData をラップして変更を全ウィンドウへ通知 ---
  const channel = new BroadcastChannel("tsumi-sync");
  if (typeof saveData === "function") {
    const original = saveData;
    // 関数宣言はグローバル束縛なので再代入で内部呼び出しもラップ版を通る
    saveData = function () {
      original();
      try { channel.postMessage("changed"); } catch (_) {}
    };
  }
  channel.addEventListener("message", () => {
    try {
      loadData();
      completedCount = appData.completed.length;
      renderTasks();
      renderHistory();
    } catch (_) {}
  });

  // --- デスクトップではウィンドウ高に常に追従（min-height:640だと低い窓でナビが切れる） ---
  const style = document.createElement("style");
  style.textContent = ".phone { min-height: 0 !important; height: 100vh !important; }";
  document.head.appendChild(style);

  // --- 2) 付箋ボタン ---
  const nav = document.querySelector(".bottom-nav");
  if (nav && window.desktop) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "nav-button";
    button.setAttribute("aria-label", d.navStickyAria);
    button.innerHTML =
      '<svg class="nav-mark" viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M5 4h14v11l-5 5H5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>' +
      '<path d="M14 20v-5h5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>' +
      "</svg><span>" + d.navSticky + "</span>";
    button.addEventListener("click", () => window.desktop.openSticky());
    nav.appendChild(button);
    nav.style.gridTemplateColumns = "repeat(4, 1fr)";
  }

  // --- 3) 設定画面に「デスクトップ」セクション（自動起動トグル）を注入 ---
  //     applyStoreStyleCopy() が settings-list を組み立てた後に実行される前提。
  const settingsList = document.querySelector(".settings-list");
  if (settingsList && window.desktop && window.desktop.getAutoLaunch) {
    const section = document.createElement("div");
    section.className = "settings-section";
    section.textContent = d.secDesktop;
    const row = document.createElement("div");
    row.className = "setting-row";
    row.innerHTML = "<div><strong>" + d.autoLaunchTitle + "</strong><span>" + d.autoLaunchDesc + "</span></div>";
    const sw = document.createElement("button");
    sw.className = "switch";
    sw.type = "button";
    row.appendChild(sw);
    // 「このアプリについて」セクションの手前に差し込む（無ければ末尾）
    const aboutSection = Array.from(settingsList.querySelectorAll(".settings-section"))
      .find(el => el.textContent === "このアプリについて" || el.textContent === "About");
    if (aboutSection) {
      settingsList.insertBefore(section, aboutSection);
      settingsList.insertBefore(row, aboutSection);
    } else {
      settingsList.appendChild(section);
      settingsList.appendChild(row);
    }
    // 現在の状態を反映
    Promise.resolve(window.desktop.getAutoLaunch()).then(on => {
      sw.classList.toggle("on", !!on);
    }).catch(() => {});
    sw.addEventListener("click", () => {
      const next = !sw.classList.contains("on");
      sw.classList.toggle("on", next);
      try { window.desktop.setAutoLaunch(next); } catch (_) {}
    });
  }

  // --- 4) 言語切替を付箋へ通知（本体はこの後 location.reload() される） ---
  //     capture で本体の reload ハンドラより先に走らせ、確実に送出する。
  const langSelect = document.querySelector("#langMode");
  if (langSelect) {
    langSelect.addEventListener("change", () => {
      try { channel.postMessage("changed"); } catch (_) {}
      try { if (window.desktop && window.desktop.setLang) window.desktop.setLang(langSelect.value); } catch (_) {}
    }, { capture: true });
  }
})();
