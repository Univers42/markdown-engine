// MarkEngine site script: everything that needs the browser, in one small
// file. The page reads and navigates without it; it adds search, the theme
// switch, copy buttons on code, and the current section in the page contents.
// CI keeps it under 10 KB gzipped (tests/site-seo.test.cjs).
(() => {
  let words = {};
  try {
    words = JSON.parse(document.body.dataset.meStrings ?? "{}");
  } catch {
    // A broken attribute leaves the English words below.
  }
  const say = (key, fallback) => words[key] ?? fallback;
  const fold = (text) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

  const box = document.querySelector(".me-search");
  if (box) {
    box.hidden = false;
    const input = box.querySelector("input");
    const list = box.querySelector("ul");
    let entries;
    const load = () => {
      entries ??= fetch(box.dataset.index)
        .then((response) => response.json())
        .then((data) => data.map((entry) => ({ ...entry, f: fold(`${entry.t} ${entry.h} ${entry.x}`), fh: fold(`${entry.t} ${entry.h}`) })))
        .catch(() => []);
      return entries;
    };
    const show = async () => {
      const words = fold(input.value).split(/\s+/).filter(Boolean);
      list.replaceChildren();
      if (words.length === 0) return;
      const found = (await load())
        .filter((entry) => words.every((word) => entry.f.includes(word)))
        .map((entry) => ({ entry, score: words.filter((word) => entry.fh.includes(word)).length }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 8);
      for (const { entry } of found) {
        const link = document.createElement("a");
        link.href = entry.u;
        const title = document.createElement("strong");
        title.textContent = entry.h ? `${entry.t} › ${entry.h}` : entry.t;
        const at = fold(entry.x).indexOf(words[0]);
        const snippet = document.createElement("span");
        snippet.textContent = entry.x.slice(Math.max(0, at - 40), at + 80);
        link.append(title, snippet);
        const item = document.createElement("li");
        item.append(link);
        list.append(item);
      }
      if (found.length === 0) {
        const item = document.createElement("li");
        item.textContent = box.dataset.empty;
        list.append(item);
      }
    };
    input.addEventListener("focus", load, { once: true });
    input.addEventListener("input", show);
    input.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        input.value = "";
        list.replaceChildren();
      } else if (event.key === "Enter") {
        list.querySelector("a")?.click();
      }
    });
  }

  const root = document.documentElement;
  const themeButton = document.querySelector(".me-theme");
  if (themeButton) {
    const themes = ["auto", "light", "dark", "high-contrast"];
    const names = { auto: say("themeAuto", "Auto"), light: say("themeLight", "Light"), dark: say("themeDark", "Dark"), "high-contrast": say("themeHighContrast", "High contrast") };
    const label = () => {
      const theme = root.dataset.theme ?? "auto";
      themeButton.textContent = names[theme] ?? theme;
      themeButton.setAttribute("aria-label", `${say("theme", "Theme")}: ${names[theme] ?? theme}`);
    };
    themeButton.hidden = false;
    label();
    themeButton.addEventListener("click", () => {
      const next = themes[(themes.indexOf(root.dataset.theme ?? "auto") + 1) % themes.length];
      if (next === "auto") delete root.dataset.theme;
      else root.dataset.theme = next;
      try {
        if (next === "auto") localStorage.removeItem("me-theme");
        else localStorage.setItem("me-theme", next);
      } catch {
        // Storage off: the choice lasts for this page.
      }
      label();
    });
  }

  if (navigator.clipboard) {
    for (const pre of document.querySelectorAll(".me-main pre")) {
      const code = pre.querySelector("code") ?? pre;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "me-copy";
      button.textContent = say("copy", "Copy");
      button.setAttribute("aria-live", "polite");
      button.addEventListener("click", () => {
        navigator.clipboard.writeText(code.textContent).then(
          () => (button.textContent = say("copied", "Copied")),
          () => (button.textContent = say("copyFailed", "Copy failed")),
        );
        setTimeout(() => (button.textContent = say("copy", "Copy")), 1500);
      });
      const frame = document.createElement("div");
      frame.className = "me-code";
      pre.replaceWith(frame);
      frame.append(pre, button);
    }
  }

  const tocLinks = [...document.querySelectorAll(".me-toc a")];
  const sections = tocLinks.map((link) => document.getElementById(decodeURIComponent(link.hash.slice(1)))).filter(Boolean);
  if (sections.length > 0) {
    let current;
    let queued = false;
    const mark = () => {
      queued = false;
      const line = innerHeight * 0.25;
      const at = sections.filter((section) => section.getBoundingClientRect().top <= line).pop() ?? sections[0];
      if (at === current) return;
      current = at;
      for (const link of tocLinks) {
        if (link.hash === `#${encodeURIComponent(at.id)}` || link.hash === `#${at.id}`) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      }
    };
    addEventListener("scroll", () => {
      if (!queued) requestAnimationFrame(mark);
      queued = true;
    }, { passive: true });
    mark();
  }
})();
