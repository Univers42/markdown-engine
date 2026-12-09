// MarkEngine site script: everything that needs the browser, in one small
// file. The page reads and navigates without it; it adds search.
(() => {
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
})();
