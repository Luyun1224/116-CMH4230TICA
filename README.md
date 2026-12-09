# 116年度臨床創新教學競賽

奇美醫院 臨床技能中心｜116年度臨床創新教學競賽 活動網頁與線上報名。

- 網站：<https://luyun1224.github.io/116-CMH4230TICA/>
- 收件截止：116年7月23日（五）

## 檔案

| 路徑 | 內容 |
| --- | --- |
| `index.html` | 活動網頁與線上報名表單 |
| `assets/` | 活動海報 |
| `files/` | 活動簡章、附件一評分表、附件二報名表（Word／PDF） |

## 設定

`index.html` 最上方的 `CONFIG`：

- `submitEndpoint`：Google Apps Script 網頁應用程式網址（報名資料會存入主辦單位的 Google 雲端硬碟）
- `deadline`：收件截止時間
- `maxVideoMinutes`／`maxVideoMB`：影片長度與大小上限

修改後 commit 到 `main`，GitHub Pages 約 1 分鐘後自動更新。
