// Light or dark: by default what the computer says, or the choice made with the button of the header.
// Loaded in <head>, before the page is drawn, so there is no flash of the other theme. A file of the
// site (not inline): the pages of the rehearsals refuse scripts written in the page.
(function () {
  var KEY = "ts-theme";
  var CHOICES = ["light", "dark"];
  var system = window.matchMedia("(prefers-color-scheme: dark)");
  var choice = "auto";
  try {
    var saved = localStorage.getItem(KEY);
    if (CHOICES.indexOf(saved) >= 0) choice = saved;
  } catch (e) {
    // Storage blocked: the choice lasts as long as the page.
  }

  function theme() {
    return choice === "auto" ? (system.matches ? "dark" : "light") : choice;
  }

  function paint() {
    document.documentElement.setAttribute("data-theme", theme());
    var button = document.querySelector("[data-theme-toggle]");
    if (!button) return;
    button.hidden = false;
    button.setAttribute("data-choice", choice);
    button.title = button.getAttribute("data-" + choice);
    button.setAttribute("aria-label", button.title);
  }

  paint();
  system.addEventListener("change", paint);
  // On paper always light: dark text on white.
  window.addEventListener("beforeprint", function () {
    document.documentElement.setAttribute("data-theme", "light");
  });
  window.addEventListener("afterprint", paint);
  document.addEventListener("DOMContentLoaded", function () {
    paint();
    var button = document.querySelector("[data-theme-toggle]");
    if (!button) return;
    button.addEventListener("click", function () {
      // Auto, then the other theme (so the first press always shows something), then the computer's.
      var order = system.matches ? ["auto", "light", "dark"] : ["auto", "dark", "light"];
      choice = order[(order.indexOf(choice) + 1) % order.length];
      try {
        if (choice === "auto") localStorage.removeItem(KEY);
        else localStorage.setItem(KEY, choice);
      } catch (e) {
        // See above.
      }
      paint();
    });
  });
})();
