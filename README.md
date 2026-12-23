# 拾機維修系統

客人填單頁＋店家後台。網頁放在 GitHub Pages，資料放在 Firebase（Firestore），電腦不用開著也能用。

| 網址 | 給誰用 |
| --- | --- |
| `/repair/` | 客人填維修單，不用登入 |
| `/repair/admin.html` | 店家後台，要用授權過的 Google 帳號登入 |
| `/repair/admin.html?demo` | 示範模式，全部是假資料，不會連到真的資料庫 |

## 客戶資料在哪裡

**不在這裡。** 這個公開的 repo 只有網頁程式，客戶、維修單、庫存都在 Firebase。
`config.js` 裡的 `apiKey` 是資料庫的地址，不是密碼，公開沒有關係；擋人的是 Firebase 上的安全規則：

- 老闆的 Google 帳號：可以看、可以改，也可以新增員工
- 員工（在後台「設定」加進來的 Gmail）：可以看、可以改
- 其他任何人：只能送出一張維修單，看不到任何資料

請不要把匯出的備份檔、客戶名單上傳到這個 repo。

## 檔案

| 檔案 | 內容 |
| --- | --- |
| `index.html` | 客人填單頁 |
| `admin.html`、`admin.css`、`admin.js` | 後台的外框、樣式、畫面 |
| `data.js` | 後台讀寫 Firebase 的部分 |
| `demo.js` | 示範模式的假資料 |
| `config.js` | Firebase 設定、品牌、故障選項、iPhone 型號清單 |
| `firestore.rules` | 安全規則的副本（老闆信箱用 `OWNER_EMAIL` 代替） |
| `lib-*.js` | 打包好的套件：Preact、Firebase、QR 碼 |

## 修改之後

1. 直接在 GitHub 上編輯檔案並 commit，一兩分鐘後網站就會更新，不用另外打包。
2. 動到 `admin.js`、`admin.css`、`data.js`、`demo.js`、`config.js` 時，把所有檔案裡的 `?v=1` 一起改成下一個數字，瀏覽器才不會用到舊檔。
3. 動到 `firestore.rules` 時，要另外到 Firebase 控制台 → Firestore → 規則，把 `OWNER_EMAIL` 換成老闆的信箱再發布。這裡的檔案只是副本。
