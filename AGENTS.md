# parcel-board 專案規則

此為獨立的 GitHub Pages Web App「管室速遞哨（ParcelBoard）」。開工先讀相鄰 `../webapp-kit/AGENTS.md` 與其共用章節，再依序讀本專案 `README.md` → `docs/HANDOFF.md` → `docs/KNOWLEDGE.md`（必先完整讀完第一層與第二層，絕不擅改真人原話與憲法）→ `docs/RIGHTS.md`。用繁體中文（台灣）溝通。

## 本專案特有需求與不可妥協底線

- **零上傳與零個資輸出**：所有影像、條碼、戶別紀錄 100% 留在本機 IndexedDB（不支援時安全降級 `localStorage`）；LINE 催領燈號看板（PNG 與文字）結構上只讀 `{ unit, shelf, days, status, count, cold }`，絕不含姓名、電話、完整條碼、備註或照片。
- **不可逆馬賽克**：打碼操作直接覆寫 Canvas 像素矩陣，確認入庫僅存扁平 JPEG 縮圖，未打碼原圖即時丟棄。
- **30 天自動焚毀**：結案當下立即焚毀縮圖；超過 30 天的舊縮圖與已領紀錄自動清理防爆容量。
- **加密換班交接包**：透過 Web Crypto `PBKDF2-SHA256`（100,000 次）+ `AES-GCM-256` 加密匯出與解密匯入 JSON。
- **免相機示範模式**：必須保留「Demo Parcel（示範包裹）」與「載入示範資料」，確保無鏡頭桌機、iOS Safari 或無頭瀏覽器皆可完整體驗。
- **v001 · Beta**：首版以 `v001 · Beta` 發表；`version.js` 維持標準 `const RELEASE = 'v001';`，頁首顯示 `v001 · Beta` 與純文字不可點擊的 `by TaiOne`。18 語系外殼完整，產品文案完整涵蓋 `en` / `zh-TW` / `zh-CN`，其餘 15 語系乾淨 fallback 至英文。

## 常用指令

```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
node tools/publish.mjs
```
