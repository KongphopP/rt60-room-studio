// Appearance: "auto" follows the device setting; "light" and "dark" override it. Loaded in <head> to avoid a flash.
(() => {
  const KEY = "rt60.theme", dark = matchMedia("(prefers-color-scheme: dark)");
  let choice = "auto";
  try { choice = localStorage.getItem(KEY) || "auto"; } catch { /* storage blocked: keep auto */ }
  if (!["auto", "light", "dark"].includes(choice)) choice = "auto";

  function apply() {
    document.documentElement.dataset.theme = choice === "auto" ? (dark.matches ? "dark" : "light") : choice;
    for (const b of document.querySelectorAll("#themeSeg button")) b.setAttribute("aria-pressed", b.dataset.value === choice);
  }

  apply();
  dark.addEventListener("change", apply);
  document.addEventListener("DOMContentLoaded", () => {
    apply();
    document.getElementById("themeSeg").addEventListener("click", (e) => {
      if (!e.target.dataset.value) return;
      choice = e.target.dataset.value;
      try { localStorage.setItem(KEY, choice); } catch { /* not remembered */ }
      apply();
    });
  });
})();
