/**
 * Interface · onglets
 * Transforme chaque section h2 de #main en onglet, avec une vue d'ensemble.
 */
import { $ } from "../core/dom.js";
import { esc } from "../core/format.js";
import { S } from "../core/state.js";

/* ---------- Sous-pages : chaque section h2 devient un onglet, avec une vue d'ensemble ---------- */
const SUB_CSS = `<style id="subcss">.subtabs{position:sticky;top:0;z-index:5;display:flex;gap:0;flex-wrap:wrap;margin:4px 0 18px;background:var(--bg);border-bottom:1px solid var(--line)}
.subtabs button{font:inherit;font-size:13.5px;background:none;border:0;border-bottom:2px solid transparent;color:var(--muted);padding:11px 16px 10px;cursor:pointer;margin-bottom:-1px}
.subtabs button:hover{color:var(--ink)}.subtabs button[aria-current="true"]{color:var(--ink);border-bottom-color:var(--terra);font-weight:600}
.subtabs .all{margin-left:auto}#main.sub-one section.subsec>h2:first-child{display:none}</style>`;
document.addEventListener(
  "click",
  (ev) => {
    const t =
      ev.target.closest &&
      ev.target.closest(
        "[data-csel],[data-esel],[data-lsel],[data-sel],[data-acc],[data-rsel],[data-psel],[data-fsel]",
      );
    if (t) S.subJump = true;
  },
  true,
);
export function sectionize() {
  const main = $("#main");
  if (!main) return;
  if (!document.getElementById("subcss")) document.head.insertAdjacentHTML("beforeend", SUB_CSS);
  const kids = [...main.children],
    foot = kids.findIndex((k) => k.classList && k.classList.contains("foot-sig")),
    stop = foot >= 0 ? foot : kids.length;
  const idx = kids.map((k, i) => (k.tagName === "H2" && i < stop ? i : -1)).filter((i) => i >= 0);
  main.classList.remove("sub-one");
  if (idx.length < 2) {
    S.subJump = false;
    return;
  }
  const secs = idx.map((s, j) => ({
    title: kids[s].textContent.trim(),
    nodes: kids.slice(s, j + 1 < idx.length ? idx[j + 1] : stop),
  }));
  secs.forEach((sc, i) => {
    const w = document.createElement("section");
    w.className = "subsec";
    w.dataset.sub = i;
    main.insertBefore(w, sc.nodes[0]);
    sc.nodes.forEach((n) => w.appendChild(n));
  });
  const key = S.view,
    T = (S.tabs = S.tabs || {});
  let sel = T[key];
  if (S.subJump) {
    const d = secs.map((s, i) => i).filter((i) => i > 0 && (/:|·/.test(secs[i].title) || /^Fiche/.test(secs[i].title)));
    sel = d.length ? d[d.length - 1] : secs.length - 1;
    S.subJump = false;
  }
  if (typeof sel !== "number" || sel >= secs.length) sel = 0;
  T[key] = sel;
  const bar = document.createElement("nav");
  bar.className = "subtabs";
  bar.setAttribute("aria-label", "Sous-pages");
  bar.innerHTML =
    secs
      .map((s, i) => `<button type="button" data-sub="${i}">${esc(s.title.replace(/\s+/g, " ").slice(0, 48))}</button>`)
      .join("") + `<button type="button" class="all" data-sub="-1">Vue d'ensemble</button>`;
  main.insertBefore(bar, main.querySelector("section.subsec"));
  const apply = () => {
    main.classList.toggle("sub-one", sel !== -1);
    main
      .querySelectorAll("section.subsec")
      .forEach((w) => (w.style.display = sel === -1 || Number(w.dataset.sub) === sel ? "" : "none"));
    bar
      .querySelectorAll("button")
      .forEach((b) => b.setAttribute("aria-current", String(Number(b.dataset.sub) === sel)));
  };
  bar.querySelectorAll("button").forEach(
    (b) =>
      (b.onclick = () => {
        sel = Number(b.dataset.sub);
        T[key] = sel;
        apply();
        const top = bar.getBoundingClientRect().top;
        if (top < 0) bar.scrollIntoView({ block: "start" });
      }),
  );
  apply();
}
