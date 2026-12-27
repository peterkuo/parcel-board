# 管室速遞哨（parcel-board）接手紀錄

## 目標與使用情境
- 老舊社區管理室免買昂貴包裹系統的純靜態離線工具：3 秒完成「掃宅配條碼拍外觀縮圖＋姓名電話一鍵不可逆馬賽克 → 點樓層戶別貨架入庫（掃碼／點選領取結案）→ 一鍵吐出零住戶個資的 LINE 催領燈號看板 PNG 圖卡與文字」。
- 支援全裝置（手機單手底部 3 分頁、桌機雙欄無水平溢位）。
- 預先內建免相機互動示範模式（`Demo Parcel` 與 `載入示範資料`），無鏡頭桌機與自動化無頭瀏覽器均可跑通全部核心流程。

## 施工前查核與適用條件
- 查核日期：2026-12-25（台灣時間）
- 規範依據：`webapp-kit` 的 `AGENTS.md`、`START.md`、`design.md`、`languages.md`、`legal.md`、`publishing.md`；以及 `project-docs` 的《PM_相機WebApp發想_行政溝通協調記錄待辦_30人腦暴定案.md》。
- 授權依據：使用者批次啟動指令一次授權規格設計、實作、自動化驗收、`offline.html`、Git 提交、GitHub 建庫與 Pages 發布、登記 `webApps` 清單（`v001 · Beta`）並完成收尾。
- 裝置優先順序：手機實戰優先（底部 3 分頁、頂端 `--top-gap` 安全留白、≥44px 觸控區）＋桌機雙欄並排可用。
- R053 分享動機歸類：核心產出為「零個資 LINE 催領燈號看板圖卡」，屬**成果／協作型** App，因此將 PNG 下載、原生分享與複製文字置於「看板」主分頁；同時於「？」說明頁頂端放置「分享此工具連結」。
- 語言狀態（Beta）：18 語系共用外殼完整保留；產品文案完整精寫 `en`、`zh-TW`、`zh-CN`，其餘 15 語系乾淨 fallback 至英文產品文案；轉正前再補齊 15 語系完整產品翻譯。

## 檔案分工、資料保存、版本與快取機制
- `index.html` / `style.css`：無印紙感設計系統、共用 Design Tokens、響應式布局、WCAG AA 對比、`prefers-reduced-motion`、Open Graph。
- `storage.js`：IndexedDB `parcel-board:v1`（自動 fallback 至 `localStorage` + 記憶體）、設定（`schemaVersion: 1`）、30 天自動焚毀舊影像引擎、Web Crypto `PBKDF2-SHA256 (100,000) + AES-GCM-256` 加密換班交接 JSON。
- `imaging.js`：不可逆像素馬賽克覆寫引擎、擬真示範包裹合成、零個資投影 `projectZeroPii`、LINE 催領燈號看板 PNG 與純文字生成器。
- `app.js`：3 分頁互動狀態機、WebRTC + `BarcodeDetector` 掃描、拖曳框選與一鍵打碼、樓層戶號快選、手機號碼誤填防呆、領取結案即時焚毀縮圖與 Undo、全域錯誤逃生出口。
- `site.js` / `download.js` / `versions.js` / `sw.js`：瀏覽器自動查版與安裝版手動更新快取隔離、GoatCounter（僅正式站 `/parcel-board/`）、`Ctrl/⌘+S` 離線單檔下載、按需歷史版本。
- `version.js`：`const RELEASE = 'v003';`（頁首顯示 `v003 · Beta` 與不可點擊純文字 `by TaiOne`）。

## 單檔離線版與授權
- `offline.html` 由 `node tools/offline.mjs` 產生，完整內嵌 CSS、JS、MIT `LICENSE`、版本號、`by TaiOne` 與 R042 `webApps` 連結（無外部執行期依賴、無統計與 Service Worker）。
- 權利紀錄詳見 `docs/RIGHTS.md`。

## 本機預覽、測試、建置及發布指令
```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
node tools/publish.mjs
```

## GitHub 儲存庫、分支、Pages 來源、正式網址
- 儲存庫：`https://github.com/peterkuo/parcel-board`（公開，`main` 分支根目錄發布 GitHub Pages）
- 正式網址：`https://peterkuo.github.io/parcel-board/`
- 發布提交：`e614d5a6e0e5a3e78f846e0b4aa8ed318c61ec6d`（`v001 · Beta`，`LOCAL_HEAD === REMOTE_HEAD`）
- GitHub Pages 部署：`success`（deployment `8838568876`，`pages/builds/latest` 為 `built`）
- 公開目錄 `webApps`：已登記為 `app80`（總數 81，`data-beta`，分類 `writingTools`，含 18 語系名稱與摘要、雙語 `about/parcel-board/` 與 `about/zh-tw/parcel-board/` 頁面及 SVG 卡片），`webApps` 已升版發布至 **`v145`**（`8598f4eb73329c9fd84188c6a5c31f562f581be3`，36/36 `verify.mjs` 全過）。
- 本機測試清單 `webapp-kit/catalog.local`：已登記 `"parcel-board": "管室速遞哨"`（執行 `--refresh` 時 `127.0.0.1:4417` 未啟動，開啟清單服務後自動刷新）。
- 待補驗證：`sitemap-sync` 與本機直連 `https://peterkuo.github.io/parcel-board/`（本次環境連線 `peterkuo.github.io:443` 皆逾時，請於一般網路瀏覽器或待網路恢復後複驗線上畫面與 `sitemap-sync`）。

## 已測項目與結果、實機待測項目
- **`v003`（2026-12-27 Wave 3 底線修繕）**：
  - 補齊全域 `[hidden] { display: none !important; }`（R105/R143）與 `.toast:not(:popover-open) { display: none; }`（R098/R154）。
  - 3 處原生 `window.confirm()` 改為內嵌 `<dialog id="confirmDialog">`（保留既有 `<dialog>` 順序於 `#helpDialog` 之後，支援 `confirmTitle`/`confirmOk`/`confirmCancel` 三語回退）；升版 `v003`、重建 `offline.html` 並封存 `history/v002.html`。
  - 驗證結果：`verify.mjs` 13/13 PASS、`stability-lint` 0 error（1 warn）、`stability-smoke` 8/8 PASS（1 warn）。
- **`v002`（2026-12-26 依 `docs/REVIEW.md` 修繕）**：
  - 補上未打碼入庫防呆攔阻（`hasDraftPhoto && !draftRedacted` 須經確認才放行，按取消聚焦 `#btnAutoRedact`）與 `#suggestedRect` 虛線預視框（對齊 Canvas 實繪區域）。
  - 首屏瘦身與視覺焦點校正：`#btnStartCam` 升級 `.btn-primary`；移除條碼欄旁會誤蓋條碼的 `#btnGenCode`；`#btnDemoSnap` 降級為空畫面 placeholder 內低彩度按鈕，`#btnLoadDemo` 收斂至「？」說明頁與貨架空狀態（`#btnShelfLoadDemo`）；`#unitQuickGrid` 改為預設收合（`hidden`＋`aria-expanded`）。
  - 連掃防誤塞與看板去 Emoji：`handleCheckIn()` 送出後一併清空 `#inputUnit` 並收合樓層格；`imaging.js` PNG 看板冷藏／冷凍貨架改用純文字簡稱（`冷藏`/`冷凍`）。
  - i18n 與生活化文案：`updateStorageSummary()` 接入 `locales.js`（`storageSummaryFmt`）；「重設草稿」「加密換班交接包（JSON）」改為「清除這張照片」「換班加密交接檔」並補充密碼提醒。
  - R098 / R099 / R100 與穩定性：`#toast` 加上 `popover="manual"` 進 Top Layer；`#btnClearPicked` 與 `#btnResetAll` 補上 Undo 救回；所有按鈕／chip 熱區補齊 ≥44px；`storage.js` `JSON.parse` 補上 `try/catch`；重建 `offline.html`。
  - 測試結果：`node --test tools/verify.mjs` **13/13 PASS**、`stability-lint` **0 error / 0 warn**、`stability-smoke` **5/5 gates PASS**。
- `v001` 初始紀錄：`node --test tools/verify.mjs` **13/13 PASS**、無頭 Edge CDP E2E **15/15 PASS**。
- **未安裝 `.github/workflows/verify.yml`**：目前 `gh` OAuth token 缺 `workflow` scope，故移除該 workflow 檔並採本機 `node --test tools/verify.mjs` 驗收。
- 實機待測：iPhone Safari（無即時 `BarcodeDetector`，實測拍照匯入與加入主畫面）、Android Chrome（實測 `BarcodeDetector` 即時掃描與 `navigator.share` 分享 PNG 到 LINE）、平板橫向雙欄與 iOS 動態島頂端安全區。

## 已知限制與下一步
- iOS Safari 尚未內建原生 `BarcodeDetector` API，目前透過「立即定格拍／拍照匯入／手動條碼／示範包裹」無縫備援。
- `Beta` 轉正前可評估：補齊剩餘 15 語系產品文案、選擇性評估純 JS 輕量 1D 條碼備援解碼器（若 iOS 社區管理員高頻需求）。
