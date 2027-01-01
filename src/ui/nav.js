/**
 * Interface · menu
 * Un bouton par espace, une recherche (rubriques et personnes), et les
 * onglets des rubriques de l'espace ouvert. Les rubriques et les compteurs
 * affichés viennent de config/roles.js ; un espace sans rubrique disparaît.
 */
import { PERSO, VIEWS, VUES_MOI, pathOf } from "../config/navigation.js";
import { COMPTEURS, VUES_PERSONNELLES, VUES_SAUF } from "../config/roles.js";
import { $ } from "../core/dom.js";
import { meCid, myReports, peut, teamView, viewAllowed, vueMoi } from "../core/permissions.js";
import { go } from "../core/router.js";
import { documentsAValider } from "../core/signature.js";
import { demandesRoleADecider } from "../core/role-du-jour.js";
import { S } from "../core/state.js";
import {
  achatsAAutoriser,
  decaissementsAValider,
  honorairesAValider,
  prestationsAValider,
  propositionsAValider,
} from "../modules/comptabilite/attente.js";
import { paieDue } from "../modules/documents/service.js";
import { elementsATraiter } from "../modules/accueil/pilotage.js";
import { icone } from "./icones.js";
import { congesADecider, connexionsARelier, mesActionsEnRetard } from "../modules/quotidien/service.js";

/** Nombre d'éléments qui attendent la personne connectée, par compteur de COMPTEURS. */
const COMPTES = {
  congesADecider: () => congesADecider().length,
  mesActionsEnRetard: () => mesActionsEnRetard().length,
  accesATraiter: () => connexionsARelier().length + demandesRoleADecider().length,
  paieDue: () => paieDue(),
  decaissementsAValider: () => decaissementsAValider().length,
  achatsAAutoriser: () => achatsAAutoriser().length,
  prestationsAValider: () => prestationsAValider().length + honorairesAValider().length,
  propositionsAValider: () => propositionsAValider().length,
  documentsAValider: () => documentsAValider().length,
  /* Même total que la liste « À traiter en priorité » de l'accueil (modules/accueil/pilotage.js). */
  aFaire: () => elementsATraiter().filter((e) => viewAllowed(e.vue)).length,
};
export function compteur(k) {
  const c = COMPTEURS[k];
  if (!c || !S.live || (c.capacite && !peut(c.capacite))) return 0;
  return COMPTES[c.compte]() || 0;
}
/** Entrées de « Mon espace ». Qui voit toute l'équipe y retrouve les mêmes rubriques, filtrées sur soi. */
export function persoItems() {
  const me = meCid();
  if (!me) return [];
  const lead = teamView("tableau");
  const P = PERSO.filter(
    ([k]) => VUES_PERSONNELLES.includes(k) || ((!lead || VUES_MOI.includes(k) || k in VUES_SAUF) && viewAllowed(k)),
  );
  if (!lead && myReports().length) P.splice(2, 0, ["equipe-moi", "Mon équipe"]);
  return P;
}
/* ---------- Espaces ----------
 * Un bouton par espace. Il ouvre la dernière rubrique vue dans cet espace, ou
 * la première accessible. Les rubriques de l'espace ouvert sont affichées en
 * onglets sous le titre de la page (poserRubriques). */
const derniere = {};
let filtre = "";
const sansAccent = (x) =>
  x
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const attr = (x) => String(x).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** Espaces visibles : [{ g, items: [{ k, l, perso, cur, n }] }]. */
export function espaces() {
  const me = meCid(),
    lead = teamView("tableau"),
    P = persoItems(),
    place = new Set(P.map((p) => p[0]).filter((k) => !lead || k in VUES_SAUF));
  const actif = (k) =>
    k === "fiche"
      ? S.view === "fiche" && S.sel === me
      : k === "equipe-moi"
        ? S.view === "fiche" && S.sel !== me
        : lead && !(k in VUES_SAUF)
          ? vueMoi(k)
          : S.view === k;
  const L = [];
  for (const [g, items0] of VIEWS) {
    const items = items0
      .filter(([k]) => !place.has(k) && viewAllowed(k) && (!VUES_PERSONNELLES.includes(k) || teamView(k)))
      .map(([k, l]) => ({ k, l, cur: S.view === k && !(k === "fiche" && S.sel === me) && !vueMoi(k), n: compteur(k) }));
    if (items.length) L.push({ g, items });
    if (g === "Accueil" && P.length)
      L.push({
        g: "Mon espace",
        items: P.map(([k, l]) => ({ k, l, perso: true, cur: actif(k), n: lead ? 0 : compteur(k) })),
      });
  }
  return L;
}
/** Espace affiché. Une fiche hors du menu garde l'espace d'où l'on vient. */
export function espaceCourant(L = espaces()) {
  if (S.introuvable) return null;
  return L.find((x) => x.items.some((i) => i.cur)) || null;
}
const badge = (n, lab) => (n ? ` <span class="pill Rouge" aria-label="${n} ${lab}">${n}</span>` : "");

/** Rubrique ouverte par le bouton d'un espace : la dernière vue, sinon la première. */
const cible = (x) => x.items.find((i) => i.k === derniere[x.g]) || x.items[0];
const vueDe = (it) => (it.k === "equipe-moi" ? "fiche" : it.k);
function ouvrir(it) {
  const me = meCid();
  filtre = "";
  document.body.classList.remove("menu-ouvert");
  /* Par le menu, la rubrique s'ouvre sur toute la liste, pas sur la dernière personne choisie. */
  if (it.k === "renouvellement") S.rnPers = null;
  if (it.k === "projets") S.projSel = "";
  if (!it.perso) {
    /* « Équipe » montre une autre fiche que la sienne, qui est dans « Mon espace ». */
    const autre = it.k === "fiche" && S.sel === me && me ? S.team.find((t) => t.id !== me) : null;
    return go(it.k, autre ? autre.id : undefined);
  }
  if (it.k === "equipe-moi") return go("fiche", myReports()[0].id);
  if (it.k === "actions") {
    S.afC = me;
    S.afB = "";
  }
  if (it.k === "livraison") S.lsel = me;
  go(it.k, it.k === "fiche" ? me : undefined, { moi: true });
}

/** Résultats de la recherche : rubriques, puis personnes. */
function resultats(f, L) {
  const R = L.flatMap((x) => x.items.map((it) => ({ t: it.l, d: x.g, go: () => ouvrir(it) }))).filter((r) =>
    sansAccent(r.t + " " + r.d).includes(f),
  );
  const personnes = viewAllowed("fiche")
    ? S.team
        .filter((t) => (teamView("fiche") || t.id === meCid()) && sansAccent(`${t.nom} ${t.id}`).includes(f))
        .slice(0, 6)
        .map((t) => ({
          t: t.nom,
          d: t.grade || "Fiche",
          go: () => {
            filtre = "";
            document.body.classList.remove("menu-ouvert");
            go("fiche", t.id);
          },
        }))
    : [];
  return [...R.slice(0, 8), ...personnes];
}

export function renderNav() {
  const nav = $("#nav"),
    L = espaces(),
    ici = espaceCourant(L),
    saisie = document.activeElement && document.activeElement.id === "navq";
  if (ici) derniere[ici.g] = ici.items.find((i) => i.cur).k;
  const bouton = (x) => {
    const n = x.items.reduce((a, i) => a + i.n, 0);
    return `<button type="button" class="espace" data-g="${attr(x.g)}" data-vue="${vueDe(cible(x))}" ${x === ici ? 'aria-current="page"' : ""}>${icone(x.g)}<span>${x.g}</span>${badge(n, "à traiter")}</button>`;
  };
  nav.innerHTML = `<div class="navfind"><input type="search" id="navq" placeholder="Rechercher" aria-label="Rechercher une rubrique ou une personne" autocomplete="off" value="${attr(filtre)}"><kbd aria-hidden="true">/</kbd></div><div class="navresultats" hidden></div><div class="navespaces">${L.map(bouton).join("")}</div><button type="button" class="espace navplus" aria-expanded="false">${icone("Menu")}<span>Menu</span></button>`;
  nav.querySelectorAll(".espace[data-g]").forEach(
    (b) =>
      (b.onclick = () => {
        const x = L.find((e) => e.g === b.dataset.g);
        ouvrir(cible(x));
      }),
  );
  const plus = nav.querySelector(".navplus");
  const etatMenu = () => {
    const ouvert = document.body.classList.contains("menu-ouvert");
    plus.setAttribute("aria-expanded", String(ouvert));
    plus.querySelector("span").textContent = ouvert ? "Fermer" : "Menu";
  };
  etatMenu();
  plus.onclick = () => {
    document.body.classList.toggle("menu-ouvert");
    etatMenu();
  };
  const q = nav.querySelector("#navq"),
    boite = nav.querySelector(".navresultats");
  const chercher = () => {
    const f = sansAccent(filtre.trim()),
      R = f ? resultats(f, L) : [];
    boite.hidden = !f;
    nav.querySelector(".navespaces").hidden = !!f;
    boite.innerHTML = R.length
      ? R.map((r, i) => `<button type="button" data-r="${i}">${attr(r.t)}<small>${attr(r.d)}</small></button>`).join("")
      : `<p class="small muted">Aucun résultat.</p>`;
    boite.querySelectorAll("[data-r]").forEach((b) => (b.onclick = () => R[b.dataset.r].go()));
  };
  q.oninput = () => {
    filtre = q.value;
    chercher();
  };
  q.onkeydown = (e) => {
    const premier = boite.querySelector("button");
    if (e.key === "Escape") {
      filtre = q.value = "";
      chercher();
      q.blur();
    } else if (e.key === "Enter" && premier) premier.click();
    else if (e.key === "ArrowDown" && premier) {
      e.preventDefault();
      premier.focus();
    }
  };
  boite.onkeydown = (e) => {
    const b = { ArrowDown: "nextElementSibling", ArrowUp: "previousElementSibling" }[e.key];
    if (!b) return;
    e.preventDefault();
    (document.activeElement[b] || q).focus();
  };
  if (filtre) chercher();
  /* Un rendu en arrière-plan ne retire pas le curseur de la recherche. */
  if (saisie) {
    q.focus();
    q.setSelectionRange(filtre.length, filtre.length);
  }
}

/** Onglets des rubriques de l'espace ouvert, dans le bandeau de titre. */
export function poserRubriques() {
  const top = $("#main > .top"),
    ici = espaceCourant();
  if (!top || !ici || ici.items.length < 2) return;
  const n = document.createElement("nav");
  n.className = "rubriques";
  n.setAttribute("aria-label", ici.g);
  n.innerHTML = ici.items
    .map(
      (it, i) =>
        `<a href="${pathOf(vueDe(it))}${it.perso && teamView("tableau") && VUES_MOI.includes(it.k) ? "?de=moi" : ""}" data-i="${i}" data-vue="${vueDe(it)}" ${it.cur ? 'aria-current="page"' : ""}>${it.l}${badge(it.n, "à traiter")}</a>`,
    )
    .join("");
  n.querySelectorAll("a").forEach(
    (a) =>
      (a.onclick = (e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        ouvrir(ici.items[a.dataset.i]);
      }),
  );
  top.append(n);
  const c = n.querySelector("[aria-current]");
  if (c && n.scrollWidth > n.clientWidth) n.scrollLeft = c.offsetLeft - n.clientWidth / 2 + c.offsetWidth / 2;
}

/* « / » place le curseur dans la recherche. */
if (typeof document !== "undefined")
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
