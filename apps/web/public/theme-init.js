/* DSN-052 / DSN-053: Áp dụng chế độ màu trước lần vẽ đầu tiên để không nháy màu khi tải trang. */
(function () {
  try {
    var saved = localStorage.getItem('try2at:theme');
    var theme =
      saved === 'light' || saved === 'dark'
        ? saved
        : window.matchMedia('(prefers-color-scheme: light)').matches
          ? 'light'
          : 'dark';
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  } catch {
    // Bỏ qua khi storage bị chặn.
  }
})();
