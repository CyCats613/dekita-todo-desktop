// デスクトップ版パッチ — 本体HTMLは無改変のまま、後付けで
//  1) 付箋ウィンドウとのデータ同期（BroadcastChannel）
//  2) ボトムナビに「付箋」ボタン追加
(function () {
  "use strict";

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
    button.setAttribute("aria-label", "付箋を開く");
    button.innerHTML =
      '<svg class="nav-mark" viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M5 4h14v11l-5 5H5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>' +
      '<path d="M14 20v-5h5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>' +
      "</svg><span>付箋</span>";
    button.addEventListener("click", () => window.desktop.openSticky());
    nav.appendChild(button);
    nav.style.gridTemplateColumns = "repeat(4, 1fr)";
  }
})();
