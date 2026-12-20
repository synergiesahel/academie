/**
 * Interface · menu
 * Menu latéral : accueil, « Mon espace », groupes de rubriques visibles et
 * compteurs. Les rubriques et les compteurs affichés viennent de
 * config/roles.js ; un groupe sans rubrique visible disparaît.
 */
import { PERSO, VIEWS } from "../config/navigation.js";
import { COMPTEURS, VUES_PERSONNELLES } from "../config/roles.js";
import { $ } from "../core/dom.js";
import { meCid, myReports, peut, teamView, viewAllowed } from "../core/permissions.js";
import { go } from "../core/router.js";
import { documentsEnAttente } from "../core/signature.js";
import { S } from "../core/state.js";
import { paieDue } from "../modules/documents/service.js";
import { elementsATraiter } from "../modules/accueil/pilotage.js";
import { congesADecider, connexionsARelier, mesActionsEnRetard } from "../modules/quotidien/service.js";

/** Nombre d'éléments qui attendent la personne connectée, par compteur de COMPTEURS. */
const COMPTES = {
  congesADecider: () => congesADecider().length,
  mesActionsEnRetard: () => mesActionsEnRetard().length,
  connexionsARelier: () => connexionsARelier().length,
  paieDue: () => paieDue(),
  documentsAValider: () => documentsEnAttente().length,
  /* Même total que la liste « À traiter en priorité » de l'accueil (modules/accueil/pilotage.js). */
  aFaire: () => elementsATraiter().filter((e) => viewAllowed(e.vue)).length,
};
export function compteur(k) {
  const c = COMPTEURS[k];
  if (!c || !S.live || (c.capacite && !peut(c.capacite))) return 0;
  return COMPTES[c.compte]() || 0;
}
function navBadge(k) {
  const n = compteur(k);
  return n ? ` <span class="pill Rouge" aria-label="${n} à traiter">${n}</span>` : "";
}
export function persoItems() {
  const me = meCid();
  if (!me) return [];
  const lead = teamView("tableau");
  const P = PERSO.filter(([k]) => VUES_PERSONNELLES.includes(k) || (!lead && viewAllowed(k)));
  if (!lead && myReports().length) P.splice(2, 0, ["equipe-moi", "Mon équipe"]);
  return P;
}
/* ---------- Groupes repliables ----------
 * Un seul groupe ouvert à la fois. Le groupe de la rubrique affichée s'ouvre à
 * chaque changement de rubrique ; un clic sur un titre ouvre ou referme son
 * groupe sans recharger le menu. Un groupe replié garde la somme de ses
 * compteurs à droite de son titre. */
let ouvert = null,
  vueVue = null,
  filtre = "";
const CHEVRON =
  '<svg class="navchev" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M5 6.5 8 9.5 11 6.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const sansAccent = (x) =>
  x
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const ETROIT = typeof matchMedia === "function" ? matchMedia("(max-width: 860px)") : null;
function appliquerOuverture(nav) {
  const etroit = !!(ETROIT && ETROIT.matches),
    f = sansAccent(filtre.trim());
  nav.querySelectorAll(".navsec").forEach((sec) => {
    let vis = 0;
    sec.querySelectorAll(".navinner > button").forEach((b) => {
      const ok = !f || sansAccent(b.dataset.lab || "").includes(f);
      b.hidden = !ok;
      if (ok) vis++;
    });
    const open = f ? vis > 0 : sec.dataset.g === ouvert;
    sec.hidden = !!f && !vis;
    sec.classList.toggle("open", open);
    sec.querySelector(".navgroup").setAttribute("aria-expanded", String(open));
    const it = sec.querySelector(".navitems");
    if (open || etroit) it.removeAttribute("inert");
    else it.setAttribute("inert", "");
  });
  const vide = nav.querySelector(".navvide");
  if (vide) vide.hidden = !f || !!nav.querySelector(".navinner > button:not([hidden])");
}
export function renderNav() {
  const me = meCid(),
    lead = teamView("tableau"),
    P = persoItems(),
    placed = new Set(lead ? [] : P.map((p) => p[0]));
  const on = (k) =>
    k === "fiche"
      ? S.view === "fiche" && S.sel === me
      : k === "equipe-moi"
        ? S.view === "fiche" && S.sel !== me
        : !lead && S.view === k;
  const groupes = [];
  if (P.length)
    groupes.push({
      g: "Mon espace",
      items: P.map(([k, l]) => ({ attr: `data-me="${k}"`, k, l, cur: on(k), n: lead ? 0 : compteur(k) })),
    });
  for (const [g, items0] of VIEWS) {
    const items = items0.filter(
      ([k]) => k !== "accueil" && !placed.has(k) && viewAllowed(k) && (!VUES_PERSONNELLES.includes(k) || teamView(k)),
    );
    if (items.length)
      groupes.push({
        g,
        items: items.map(([k, l]) => ({
          attr: `data-v="${k}"`,
          k,
          l,
          cur: S.view === k && !(k === "fiche" && S.sel === me),
          n: compteur(k),
        })),
      });
  }
  /* Le groupe de la rubrique affichée s'ouvre quand la rubrique change. */
  if (S.view !== vueVue && groupes.length) {
    const g = groupes.find((x) => x.items.some((i) => i.cur));
    if (g) ouvert = g.g;
    else if (ouvert == null && groupes[0]) ouvert = groupes[0].g;
    vueVue = S.view;
  }
  const badge = (n, lab) => (n ? ` <span class="pill Rouge" aria-label="${n} ${lab}">${n}</span>` : "");
  let h = viewAllowed("accueil")
    ? `<button type="button" class="navhome" data-v="accueil" data-lab="Accueil" ${S.view === "accueil" ? 'aria-current="page"' : ""}>Accueil${navBadge("accueil")}</button>`
    : "";
  if (groupes.reduce((a, x) => a + x.items.length, 0) > 8)
    h += `<div class="navfind"><input type="search" id="navq" placeholder="Rechercher une rubrique" aria-label="Rechercher une rubrique" autocomplete="off" value="${filtre.replace(/"/g, "&quot;")}"><kbd aria-hidden="true">/</kbd></div>`;
  h += groupes
    .map((x, i) => {
      const tot = x.items.reduce((a, it) => a + it.n, 0),
        id = `navg${i}`;
      return `<div class="navsec${x.items.some((it) => it.cur) ? " actif" : ""}" data-g="${x.g}"><button type="button" class="navgroup" aria-expanded="false" aria-controls="${id}"><span>${x.g}</span><span class="navsum">${badge(tot, "à traiter dans ce groupe")}</span>${CHEVRON}</button><div class="navitems" id="${id}"><div class="navinner">${x.items
        .map(
          (it) =>
            `<button type="button" ${it.attr} data-lab="${it.l.replace(/"/g, "&quot;")}" ${it.cur ? 'aria-current="page"' : ""}>${it.l}${badge(it.n, "à traiter")}</button>`,
        )
        .join("")}</div></div></div>`;
    })
    .join("");
  h += `<p class="navvide small muted" hidden>Aucune rubrique ne correspond.</p>`;
  const nav = $("#nav");
  nav.innerHTML = h;
  appliquerOuverture(nav);
  if (ETROIT && !ETROIT.onchange) ETROIT.onchange = () => appliquerOuverture($("#nav"));
  nav.querySelectorAll(".navgroup").forEach(
    (b) =>
      (b.onclick = () => {
        const g = b.parentElement.dataset.g;
        if (filtre) return;
        ouvert = ouvert === g ? null : g;
        appliquerOuverture(nav);
      }),
  );
  const q = nav.querySelector("#navq");
  if (q) {
    q.oninput = () => {
      filtre = q.value;
      appliquerOuverture(nav);
    };
    q.onkeydown = (e) => {
      if (e.key === "Escape") {
        filtre = q.value = "";
        appliquerOuverture(nav);
        q.blur();
      } else if (e.key === "Enter") {
        const b = nav.querySelector(".navinner > button:not([hidden])");
        if (b) {
          filtre = "";
          b.click();
        }
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        const b = nav.querySelector(".navinner > button:not([hidden])");
        if (b) b.focus();
      }
    };
  }
  if (!document.body.dataset.navSlash) {
    document.body.dataset.navSlash = "1";
    document.addEventListener("keydown", (e) => {
      const t = e.target;
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      const x = document.getElementById("navq");
      if (x && x.offsetParent) {
        e.preventDefault();
        x.focus();
      }
    });
  }
  nav.querySelectorAll("button[data-v]").forEach(
    (b) =>
      (b.onclick = () => {
        filtre = "";
        go(b.dataset.v);
      }),
  );
  nav.querySelectorAll("button[data-me]").forEach(
    (b) =>
      (b.onclick = () => {
        const v = b.dataset.me;
        filtre = "";
        if (v === "equipe-moi") {
          go("fiche", myReports()[0].id);
          return;
        }
        if (v === "actions") {
          S.afC = me;
          S.afB = "";
        }
        if (v === "livraison") S.lsel = me;
        go(v, v === "fiche" ? me : undefined);
      }),
  );
}
