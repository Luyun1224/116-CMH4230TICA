# 116年度臨床創新教學競賽

奇美醫院 臨床技能中心｜116年度臨床創新教學競賽 活動網頁與線上報名。

- 網站：<https://luyun1224.github.io/116-CMH4230TICA/>
- 收件截止：116年7月23日（五）

## 資料夾

```
├── index.html        網頁內容
├── css/
│   └── style.css     版面與動畫樣式
├── js/
│   ├── config.js     網站設定（報名後端網址、截止時間、影片限制）
│   ├── main.js       頁面互動：選單、倒數、海報放大、回到頁首、捲動動畫
│   └── apply.js      線上報名：表單、預估上傳時間、上傳至雲端硬碟
├── files/
│   └── 116-proposal-template.docx  作品說明書範本（含實際應用佐證附件）
└── assets/
    ├── poster.webp   活動海報（網頁顯示用）
    ├── poster.jpg    活動海報（下載用）
    ├── logo-edu.png        教學部標誌（頁首）
    └── logo-edu-light.png  教學部標誌（頁尾，淺色）
```

## 設定

要調整設定時，只需修改 `js/config.js`：

- `submitEndpoint`：Google Apps Script 網頁應用程式網址（報名資料會存入主辦單位的 Google 雲端硬碟）
- `deadline`：收件截止時間
- `maxVideoMinutes`／`maxVideoMB`：影片長度與大小上限
- `slowUploadMinutes`：預估上傳超過幾分鐘時，建議改用雲端連結繳交

修改後 commit 到 `main`，GitHub Pages 約 1 分鐘後自動更新。
