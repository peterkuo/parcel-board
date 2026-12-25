# parcel-board 素材與授權

起始架構、通用 18 語系外殼翻譯、離線打包與發布工具來自本機 `webapp-kit`（MIT 授權，保留原聲明）。產品程式（`storage.js`、`imaging.js`、`app.js`、`index.html`、`style.css`）與圖示（`tools/icons.mjs` 產生之 `icons/app-180.png`、`app-192.png`、`app-512.png`）皆為原創自製，使用系統字型，無外部字型、無 CDN、無付費 API、無第三方 JS/WASM 函式庫。

TaiOne 僅作個人筆名，商標沿用既有查核紀錄。

| 內容與來源 | 權利人與授權 | 修改與散布條件 | 聲明位置及查核日期 |
| --- | --- | --- | --- |
| `webapp-kit` 共用外殼、18 語系通用字串、工具腳本 | TaiOne / MIT License | 可修改與再散布，須保留著作權聲明與授權全文 | `LICENSE`、`offline.html`（2026-12-25） |
| `parcel-board` 產品程式、介面與原創圖示 | TaiOne / MIT License | 可修改與再散布，須保留著作權聲明與授權全文 | `LICENSE`、`README.md`（2026-12-25） |

## 歷史版本

首版 `v001` 之 `history/index.json` 為空陣列 `[]`。後續每次封存自動核對原版 `LICENSE`、隔離 `localStorage` 與 `IndexedDB` 名稱，禁止連線與統計。

## 瀏覽統計（2026-12-25）

正式站以 [GoatCounter 計數端點](https://www.goatcounter.com/help/pixel) 統計連線瀏覽，僅限 `https://peterkuo.github.io/parcel-board/` 及其 `index.html`。固定路徑與標題，排除網址參數、包裹資料、條碼、影像、操作與輸入。離線版與本機預覽不啟用。
