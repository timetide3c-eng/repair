# 拾機維修系統

客人填單、客人查紀錄、店家後台。網頁放在 GitHub Pages，資料放在 Firebase（Firestore），電腦不用開著也能用。

系統由拾機提供 © 2026 拾機手機現場快速維修，未經同意不得複製、轉售。使用的開源元件和授權在 [`licenses.txt`](licenses.txt)。

| 網址 | 給誰用 |
| --- | --- |
| `/repair/` | 首頁，下面三個都從這裡進去 |
| `/repair/form.html` | 客人填維修單，不用登入。加 `?counter` 是店裡平板用的，填完會自動清空 |
| `/repair/my.html` | 客人用 Google 登入，看自己修過什麼、買過什麼、花多少錢 |
| `/repair/admin.html` | 店家後台。每台裝置先用准許的 Google 帳號驗證一次，之後每個人用自己的帳號密碼登入 |
| `/repair/admin.html?root` | 老闆的備用入口：直接用老闆的 Google 進後台，重新整理就登出 |
| 網址後面加 `?demo` | 示範模式，全部是假資料，不會連到真的資料庫。後台加 `?demo&staff` 是員工看到的樣子，`?demo&door=google` 是第一次進門的畫面 |

## 客戶資料在哪裡

**不在這裡。** 這個公開的 repo 只有網頁程式，客戶、維修單、庫存、帳目都在 Firebase。
`config.js` 裡的 `apiKey` 和 `RECAPTCHA_KEY` 本來就是給瀏覽器看的，不是密碼；擋人的是 Firebase 上的安全規則：

- 進後台要過兩關：准許的 Google 帳號驗證過的裝置，加上自己的帳號密碼
- 老闆：全部可以看、可以改，可以加員工、設權限
- 員工：收件、修機、用料、賣東西、交班。看成本和進貨、看財務報表、改庫存、作廢和刪除，由老闆一個一個打開
- 成本另外放在 `costs`，沒有權限的人連資料庫都讀不到，不是只有畫面藏起來
- 密碼存的是算過、還原不回來的樣子（PBKDF2），誰都讀不到；連錯十次以後，一分鐘只能試一次
- 客人（用 Google 登入）：只看得到店家確認過、屬於自己的那一份紀錄
- 其他任何人：只能送出一張維修單，看不到任何資料

請不要把匯出的備份檔、客戶名單、進貨單照片上傳到這個 repo。

## 檔案

| 檔案 | 內容 |
| --- | --- |
| `index.html` | 首頁 |
| `form.html` | 客人填單頁 |
| `shop.js` | 首頁和填單頁下面的店家資訊 |
| `camera.js` | 開鏡頭：拍進貨單、掃 IMEI 條碼 |
| `my.html`、`my.js` | 客人查紀錄的頁面 |
| `admin.html`、`admin.css`、`admin.js` | 後台的外框、樣式、同步資料和換頁 |
| `door.js` | 進門：Google 驗證裝置、帳號密碼、沒人用自動登出 |
| `people.js` | 設定裡的員工帳號、准許的 Google 帳號、驗證過的裝置 |
| `pass.js` | 帳號和密碼的規則、權限清單 |
| `costs.js` | 把成本跟其他資料拆開放、再接回來 |
| `ui-board.css`、`ui-meter.css` | 後台另外兩種介面：看板、儀表（預設的「維修單」在 `admin.css`） |
| `look-board.css`、`look-meter.css` | 客人頁面的另外兩種介面 |
| `core.js` | 後台共用的小工具和畫面元件 |
| `tickets.js` | 維修單 |
| `stock.js`、`purchases.js`、`ng.js`、`sales.js` | 料件庫存、進貨單和廠商、NG 待退和進出紀錄、賣配件 |
| `phones.js`、`customers.js` | 手機庫存、客戶 |
| `money.js` | 每一筆收到、付出的錢。報表和交班都從這裡算 |
| `drawer.js` | 錢櫃該有多少、交班、雜支、店員的「交班」頁 |
| `report.js` | 日報、週報、月報（要有「看財務報表」權限） |
| `cards.js` | 客人 Google 帳號和電話的連結 |
| `settings.js` | 設定、匯出 |
| `data.js` | 讀寫 Firebase 的部分 |
| `demo.js` | 示範模式的假資料 |
| `config.js` | Firebase 設定、品牌、故障選項、型號清單 |
| `firestore.rules` | 安全規則的副本（老闆信箱用 `OWNER_EMAIL` 代替） |
| `lib-*.js`、`zxing_reader.wasm` | 打包好的套件：Preact、Firebase、QR 碼、讀條碼（ZXing，Apache 2.0／MIT） |

## 修改之後

1. 直接在 GitHub 上編輯檔案並 commit，一兩分鐘後網站就會更新，不用另外打包。
2. 動到任何 `.js` 或 `.css` 時，把所有檔案裡 `?v=` 後面的數字一起加 1，瀏覽器才不會用到舊檔。
3. 動到 `firestore.rules` 時，要另外到 Firebase 控制台 → Firestore → 規則，把 `OWNER_EMAIL` 換成老闆的信箱再發布。這裡的檔案只是副本。

## 出狀況時

- **有人一直亂送假的維修單**：到 Firebase 控制台 → Firestore → 規則，把 `match /intakes/{id}` 裡的 `allow create: ...` 整行改成 `allow create: if false;` 再發布，客人填單就會先停掉，後台照常用。
- **員工離職**：後台「設定」把他的帳號停用或刪除，他會馬上被登出。用過自己手機的，再把那台從「驗證過的裝置」移除。
- **老闆忘記密碼**：登入畫面按「忘記密碼」→「我是老闆」，用老闆的 Google 重設。進不去的話用 `admin.html?root`。
- **登入時說還沒開啟匿名登入**：到 Firebase 控制台 → Authentication → 登入方式，把「匿名」打開。裝置和每一次登入的通行證都靠它，光有通行證看不到任何資料。裡面的「自動清理」不要勾，不然每台裝置過 30 天就要重新用 Google 驗證。
- **店裡共用的電腦**：不要登入老闆自己的 Google，不然員工可以從同一個瀏覽器打開老闆的 Gmail 和 Firebase。用另一個店用的 Gmail 驗證裝置。
- **今天的免費額度用完了**：不會收費，下午 4 點左右會自動恢復。
- 不要在同一個 GitHub 帳號下放別人寫的網頁。它們的網址開頭一樣，瀏覽器會讓它們讀到後台的登入狀態。
