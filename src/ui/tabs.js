/**
 * Interface · onglets
 * Transforme chaque section h2 de #main en onglet, avec une vue d'ensemble.
 */
import { $ } from "../core/dom.js";
import { esc } from "../core/format.js";
import { vueMoi } from "../core/permissions.js";
import { S } from "../core/state.js";

/* ---------- Sous-pages ----------
 * Chaque section h2 de #main devient une sous-page. Une seule sous-page est
 * affichée : on passe de l'une à l'autre par les onglets, les touches ← → ou
 * un glissé horizontal sur écran tactile. Les flèches de la barre et le bouton
 * « Suivant » en bas de page ne s'affichent que sur téléphone (860 px au plus).
 * Aucune vue ne déroule toutes les sections les unes sous les autres.
 * Quand les h2 portent data-station (Parcours), les onglets forment un chemin de
 * stations ; sur téléphone il est vertical et la sous-page s'ouvre sous sa station.
 * Styles : styles/sous-pages.css. */
document.addEventListener(
  "click",
  (ev) => {
    const t =
      ev.target.closest &&
      ev.target.closest(
        "[data-csel],[data-esel],[data-lsel],[data-sel],[data-acc],[data-rsel],[data-psel],[data-fsel],[data-jump*='Sel|']",
      );
    if (t) S.subJump = true;
  },
  true,
);
let courant = null;
const FLECHE_G =
    '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M10 3.5 5.5 8 10 12.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  FLECHE_D =
    '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const saisie = (t) => t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
document.addEventListener("keydown", (e) => {
  if (!courant || e.ctrlKey || e.metaKey || e.altKey || saisie(e.target)) return;
  if (e.target.closest && e.target.closest("nav.rail")) return;
  if (e.key === "ArrowRight") courant(1, e);
  else if (e.key === "ArrowLeft") courant(-1, e);
});
let tx = null;
document.addEventListener(
  "touchstart",
  (e) => {
    const t = e.target;
    tx =
      courant &&
      e.touches.length === 1 &&
      t.closest &&
      t.closest("#main") &&
      !t.closest(".tw, .carrousel, input, textarea, select")
        ? { x: e.touches[0].clientX, y: e.touches[0].clientY }
        : null;
  },
  { passive: true },
);
document.addEventListener(
  "touchend",
  (e) => {
    if (!tx || !courant) return;
    const dx = e.changedTouches[0].clientX - tx.x,
      dy = e.changedTouches[0].clientY - tx.y;
    tx = null;
    if (Math.abs(dx) > 70 && Math.abs(dx) > 2 * Math.abs(dy)) courant(dx < 0 ? 1 : -1);
  },
  { passive: true },
);
/* Carrousels : flèches qui font défiler les cartes d'un écran, position « 1-3 sur 10 ». */
function carrousels(main) {
  main.querySelectorAll("[data-carrousel]").forEach((c) => {
    const piste = c.querySelector(".carrousel-piste"),
      pos = c.querySelector(".subtabs-pos"),
      g = c.querySelector('[data-car="-1"]'),
      d = c.querySelector('[data-car="1"]');
    if (!piste) return;
    const maj = () => {
      const cartes = [...piste.children],
        n = cartes.length,
        gauche = piste.scrollLeft,
        larg = piste.clientWidth;
      const vis = cartes.filter(
        (x) =>
          x.offsetLeft - piste.offsetLeft >= gauche - 4 &&
          x.offsetLeft - piste.offsetLeft + x.offsetWidth <= gauche + larg + 4,
      );
      const a = vis.length ? cartes.indexOf(vis[0]) + 1 : 1,
        b = vis.length ? cartes.indexOf(vis[vis.length - 1]) + 1 : n;
      if (pos) pos.textContent = a === b ? `${a} / ${n}` : `${a}-${b} / ${n}`;
      g.disabled = gauche <= 4;
      d.disabled = gauche + larg >= piste.scrollWidth - 4;
      c.querySelector(".carrousel-barre").hidden = piste.scrollWidth <= larg + 4;
    };
    g.onclick = () => piste.scrollBy({ left: -piste.clientWidth, behavior: "smooth" });
    d.onclick = () => piste.scrollBy({ left: piste.clientWidth, behavior: "smooth" });
    piste.onscroll = () => requestAnimationFrame(maj);
    c.maj = maj;
    requestAnimationFrame(maj);
  });
}
/** Une station du chemin : son point, le mois, l'avancement et, s'il y a lieu, un mot. */
function station({ title, station: d }) {
  return `<span class="rond"></span><span class="nom"><span class="court">${esc(d.court)}</span><span class="long">${esc(title)}</span></span><span class="compte">${esc(d.compte)}</span>${d.mot ? `<span class="mot">${esc(d.mot)}</span>` : ""}`;
}
export function sectionize() {
  const main = $("#main");
  courant = null;
  if (!main) return;
  carrousels(main);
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
    station: kids[s].dataset.station === undefined ? null : { ...kids[s].dataset },
    title: (kids[s].dataset.onglet || kids[s].textContent).replace(/\s+/g, " ").trim(),
    nodes: kids.slice(s, j + 1 < idx.length ? idx[j + 1] : stop),
  }));
  const chemin = secs.every((sc) => sc.station);
  secs.forEach((sc, i) => {
    const w = document.createElement("section");
    w.className = "subsec";
    w.id = `sous-page-${i}`;
    w.dataset.sub = i;
    if (chemin) {
      w.style.setProperty("--rang", 2 * i + 2);
      w.classList.toggle("passe", / passe$/.test(sc.station.station));
    }
    w.setAttribute("role", "tabpanel");
    w.setAttribute("aria-labelledby", `onglet-${i}`);
    main.insertBefore(w, sc.nodes[0]);
    sc.nodes.forEach((n) => w.appendChild(n));
    if (i < secs.length - 1 && !chemin) {
      const n = document.createElement("div");
      n.className = "subsuite";
      n.innerHTML = `<button type="button" class="btn ghost" data-pas="1">Suivant : ${esc(secs[i + 1].title.slice(0, 60))} ${FLECHE_D}</button>`;
      w.appendChild(n);
    }
  });
  const key = S.view + (vueMoi(S.view) ? ":moi" : ""),
    T = (S.tabs = S.tabs || {});
  let sel = T[key];
  const avant = sel,
    ouverture = S.subJump;
  if (S.subJump) {
    const d = secs.map((s, i) => i).filter((i) => i > 0 && (/:|·/.test(secs[i].title) || /^Fiche/.test(secs[i].title)));
    sel = d.length ? d[d.length - 1] : secs.length - 1;
    S.subJump = false;
  }
  /* data-defaut : sous-page ouverte tant que la personne n'en a pas choisi une. */
  if (typeof sel !== "number") sel = idx.findIndex((i) => "defaut" in kids[i].dataset);
  if (typeof sel !== "number" || sel < 0 || sel >= secs.length) sel = 0;
  T[key] = sel;
  const bar = document.createElement("div");
  bar.className = chemin ? "subtabs chemin" : "subtabs";
  bar.innerHTML = `<div class="subtabs-liste" role="tablist" aria-label="Sous-pages">${secs
    .map(
      (s, i) =>
        `<button type="button" role="tab" id="onglet-${i}" aria-controls="sous-page-${i}" data-sub="${i}"${chemin ? ` class="${esc(s.station.station)}" style="--rang:${2 * i + 1}" aria-label="${esc(s.station.titre)}"` : ""}>${chemin ? station(s) : esc(s.title.slice(0, 48))}</button>`,
    )
    .join(
      "",
    )}</div><div class="subtabs-pas"><button type="button" class="subtabs-fl" data-pas="-1" aria-label="Sous-page précédente">${FLECHE_G}</button><button type="button" class="subtabs-fl" data-pas="1" aria-label="Sous-page suivante">${FLECHE_D}</button></div>`;
  main.insertBefore(bar, main.querySelector("section.subsec"));
  main.classList.add("sub-one");
  const liste = bar.querySelector(".subtabs-liste");
  const apply = () => {
    main.querySelectorAll("section.subsec").forEach((w) => {
      w.hidden = Number(w.dataset.sub) !== sel;
    });
    bar.querySelectorAll("[role=tab]").forEach((b) => {
      const on = Number(b.dataset.sub) === sel;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
      if (on && liste.scrollWidth > liste.clientWidth)
        liste.scrollTo({
          left: b.offsetLeft - liste.clientWidth / 2 + b.offsetWidth / 2,
          behavior: "auto",
        });
    });
    main.querySelectorAll("[data-carrousel]").forEach((c) => c.maj && requestAnimationFrame(c.maj));
    bar.querySelector('[data-pas="-1"]').disabled = sel === 0;
    bar.querySelector('.subtabs-pas [data-pas="1"]').disabled = sel === secs.length - 1;
  };
  const aller = (n, focus) => {
    if (n < 0 || n >= secs.length || n === sel) return;
    sel = n;
    T[key] = sel;
    apply();
    /* Chemin vertical : la sous-page fermée au-dessus a fait remonter la station choisie. */
    const repere = chemin ? bar.querySelector(`#onglet-${sel}`) : bar;
    if (repere.getBoundingClientRect().top < 0) repere.scrollIntoView({ block: "start" });
    if (focus) bar.querySelector(`#onglet-${sel}`).focus();
  };
  courant = (d, e) => {
    if (e) e.preventDefault();
    aller(sel + d, e && e.target && e.target.closest && e.target.closest(".subtabs"));
  };
  bar.querySelectorAll("[role=tab]").forEach((b) => (b.onclick = () => aller(Number(b.dataset.sub))));
  main.querySelectorAll("[data-pas]").forEach((b) => (b.onclick = () => aller(sel + Number(b.dataset.pas))));
  apply();
  /* Un dossier ouvert depuis le bas d'une liste se lit depuis son début, sous la barre qui reste en haut. */
  if (ouverture && avant !== sel) {
    const y =
      main.querySelector(`section.subsec[data-sub="${sel}"]`).getBoundingClientRect().top - bar.offsetHeight - 16;
    if (y < 0) window.scrollBy(0, y);
  }
}
