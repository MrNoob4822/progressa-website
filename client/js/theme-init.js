(function () {
  const theme = localStorage.getItem("progressa_theme");
  const language = localStorage.getItem("progressa_language");
  if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
  if (language === "en" || language === "fil") document.documentElement.lang = language;
})();
