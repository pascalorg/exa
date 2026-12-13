let mode = "night";
try {
  if (localStorage.getItem("exa-theme") === "day") mode = "day";
} catch {}
document.documentElement.dataset.theme = mode;
