# できた！ ToDo — NSIS カスタム処理（electron-builder が build/installer.nsh を自動 include）
#
# 既定の CHECK_APP_RUNNING は tasklist の結果を見て
# 「アプリが起動中です。閉じてください」ダイアログを出す。
# 本アプリは v1.1.0 以降トレイ常駐（全ウィンドウを閉じてもプロセスは生存）なので、
# ユーザーからは「起動していないのに閉じろと言われる」状態になる。
# → 確認ダイアログを出さず、黙って終了させるだけにする。
!macro customCheckAppRunning
  DetailPrint `Closing running "${PRODUCT_NAME}"...`
  # まず通常終了を試みる（保存処理のチャンスを与える）
  nsExec::Exec `"$SYSDIR\cmd.exe" /c taskkill /im "${APP_EXECUTABLE_FILENAME}" /fi "USERNAME eq %USERNAME%"`
  Pop $0
  Sleep 1200
  # 残っていれば強制終了（トレイ常駐は WM_CLOSE では落ちない）
  nsExec::Exec `"$SYSDIR\cmd.exe" /c taskkill /f /im "${APP_EXECUTABLE_FILENAME}" /fi "USERNAME eq %USERNAME%"`
  Pop $0
  # ファイルが in-use のまま削除されないのを避ける
  Sleep 600
!macroend
