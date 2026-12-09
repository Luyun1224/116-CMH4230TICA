/* =========================================================
   116年度臨床創新教學競賽｜網站設定
   之後若要更換報名後端網址、截止時間等，只要改這個檔案即可
   ========================================================= */
const CONFIG = {
  // ★ 報名資料送出網址：部署 Google Apps Script 後，把「網頁應用程式網址」貼在這裡
  //   （留空＝預覽模式，可試填但不會真的送出）
  submitEndpoint: "https://script.google.com/macros/s/AKfycby7x5jpGkLct2IZafUGHbRwtgYKeJG9OMcv_jxoaJzaiuNFupE5OlMpzPbIAm55WinRSA/exec",
  // 收件截止（台灣時間）
  deadline: "2027-07-23T23:59:59+08:00",
  // 影片限制
  maxVideoMinutes: 10,
  maxVideoMB: 2048,
  bigVideoMB: 500,      // 超過此大小時，提醒先壓縮影片
  slowUploadMinutes: 10, // 預估上傳超過此分鐘數時，建議改用雲端連結繳交
  posterUrl: "assets/poster.webp",
  email: "B20401@chimei.org.tw"
};
