/**
 * Noyau · routeur
 * Choisit la rubrique à afficher, charge son module à la demande, écrit
 * #main puis branche les gestionnaires d'événements. Une rubrique a une
 * adresse lisible (config/navigation.js), avec l'élément ouvert.
 */
import { dansParcours, PISTES } from "../config/constants.js";
import {
  adresseDe,
  adresseInconnue,
  CHEMINS,
  pathOf,
  SELECTION,
  selectionOfLocation,
  viewOfLocation,
  VUES_MOI,
} from "../config/navigation.js";
import { noterOuverture } from "./anticipation.js";
import { $ } from "./dom.js";
import { messageChargementRubrique } from "./errors.js";
import { fr, sit } from "./format.js";
import { homeView, meCid, peut, roleNow, viewAllowed, vueMoi } from "./permissions.js";
import { PLAN_INDEX } from "./plan-index.js";
import { ORDRE_LIAISONS, loadView, registerBinder, runBinders, viewFn } from "./registry.js";
import { S } from "./state.js";
import { poserRubriques, renderNav } from "../ui/nav.js";
import { intituler } from "../ui/intitules.js";
import { pageIntrouvable } from "../ui/page-header.js";
import { annoncerArrivee, marquerArrivee } from "../ui/mouvement.js";
import { lienRegles } from "../ui/liens-regles.js";
import { staleChip } from "../ui/stale-chip.js";
import { paginate } from "../ui/table.js";
import { sectionize } from "../ui/tabs.js";

export function go(v, sel, { moi = false } = {}) {
  if (!viewAllowed(v)) v = homeView();
  S.moi = moi && VUES_MOI.includes(v) ? v : "";
  S.view = v;
  S.introuvable = false;
  if (sel) S.sel = sel;
  if (sel && SELECTION[v]) S[SELECTION[v]] = sel;
  nouvelleEtape = true;
  noterOuverture(v);
  annoncerArrivee();
  render();
  window.scrollTo(0, 0);
}
/* ---------- Adresse et bouton Précédent ----------
 * Chaque rubrique ouverte, et chaque élément ouvert dans une rubrique, ajoute
 * une étape à l'historique du navigateur. Un rendu qui ne change pas de page
 * (nouvelles données) met seulement l'adresse à jour. */
let nouvelleEtape = false;
function suivreAdresse() {
  const k = SELECTION[S.view],
    a = vueMoi(S.view) ? pathOf(S.view) + "?de=moi" : adresseDe(S.view, k && S[k]),
    ici = location.pathname + location.search,
    /* Une autre personne choisie dans la même rubrique compte aussi pour une étape. */
    autre = location.pathname === a.split("?")[0] && !!location.search && a.includes("?");
  if (a !== ici)
    try {
      history[nouvelleEtape || S.subJump || autre ? "pushState" : "replaceState"](null, "", a);
    } catch (e) {}
  nouvelleEtape = false;
}
/** Lit la rubrique et l'élément désignés par l'adresse (ouverture, Précédent, Suivant). */
export function lireAdresse() {
  const v = viewOfLocation();
  S.introuvable = adresseInconnue();
  if (!v) return;
  S.view = v;
  const k = SELECTION[v],
    de = selectionOfLocation();
  S.moi = de === "moi" && VUES_MOI.includes(v) ? v : "";
  if (!k || S.moi) return;
  if (de) S[k] = de;
  else if (v === "renouvellement") S.rnPers = null;
  else if (v === "projets") S.projSel = "";
  if (v === "paie") S.pdraft = null;
  if (!de && S.tabs) delete S.tabs[v];
  S.subJump = !!de && v !== "fiche";
}
if (typeof window !== "undefined")
  window.addEventListener("popstate", () => {
    lireAdresse();
    annoncerArrivee();
    render();
    window.scrollTo(0, 0);
  });

function banner() {
  let h = "";
  if (S.view === "accueil" && S.settings.simulation && peut("simulation"))
    h += `<div class="banner">Mode simulation actif depuis le ${fr(S.settings.start)}.</div>`;
  if (S.live && S.user && !peut("equipe.ecrire") && S.uid !== null && !meCid())
    h += `<div class="banner">Compte non activé. Contactez la direction.</div>`;
  if (!S.live) h += `<div class="banner info">Consultation seule : les saisies ne sont pas enregistrées.</div>`;
  return h;
}

let attente = null;
/* Le module de la rubrique n'est pas encore chargé : on garde l'écran courant,
   on charge, puis on rend. Un échec de chargement s'affiche dans #main. */
function attendre(v) {
  const m = $("#main");
  m.setAttribute("aria-busy", "true");
  if (attente === v) return;
  attente = v;
  loadView(v).then(
    () => {
      if (attente !== v) return;
      attente = null;
      render();
    },
    (e) => {
      if (attente !== v) return;
      attente = null;
      m.removeAttribute("aria-busy");
      console.error(e);
      m.innerHTML = banner() + messageChargementRubrique();
    },
  );
}

export function render() {
  S.dirty = false;
  S.stale = false;
  staleChip(false);
  renderNav();
  const vw = (() => {
    const vw = viewAllowed(S.view) ? S.view : homeView();
    if (roleNow() && S.annuLu) {
      /* Rubrique interdite demandée par son adresse : l'adresse suit la rubrique affichée. On attend
         l'annuaire : avant lui, les rubriques personnelles paraissent toutes interdites. */
      S.view = vw;
    }
    return vw;
  })();
  const cle = CHEMINS[vw] ? vw : "tableau",
    f = S.introuvable ? pageIntrouvable : viewFn(cle);
  /* Avant l'ouverture de la session, l'écran de connexion couvre la page : on ne télécharge
     aucune rubrique tant que les données ne sont pas là. */
  if (!f) {
    if (S.db) attendre(cle);
    return;
  }
  attente = null;
  const m = $("#main");
  m.removeAttribute("aria-busy");
  const bandeau = banner(),
    avant = S.sel,
    html = f();
  /* Certaines vues fixent la personne affichée (S.sel) pendant leur rendu : le menu est alors
     recalculé pour surligner la bonne entrée, comme le faisait le rendu suivant avant la refonte. */
  if (S.sel !== avant) renderNav();
  m.innerHTML =
    bandeau +
    html +
    `<footer class="foot-sig"><span>Académie  ·  Synergie Sahel</span><b>SYNERGIE SAHEL</b><span>${lienRegles()}</span><span>Données au ${fr(sit())}</span></footer>`;
  if (roleNow()) marquerArrivee(m);
  if (roleNow() && !S.introuvable) suivreAdresse();
  /* Les longs tableaux sont repliés avant toute mesure de la page : sinon le navigateur met en page
     des milliers de lignes qui ne seront pas affichées. */
  paginate();
  poserRubriques();
  sectionize();
  intituler(m);
  runBinders();
}

document.addEventListener("input", (e) => {
  if (e.target.closest && e.target.closest("#main")) S.dirty = true;
});
/* Une donnée reçue ne referme pas un volet que la personne a ouvert (details[data-garder]) et ne déplace pas la page. */
function garderVolets() {
  const V = document.querySelectorAll("#main details[data-garder]");
  if (!V.length) return () => {};
  const ouverts = new Map([...V].map((d) => [d.dataset.garder, d.open])),
    y = window.scrollY;
  return () => {
    document.querySelectorAll("#main details[data-garder]").forEach((d) => {
      if (ouverts.has(d.dataset.garder)) d.open = ouverts.get(d.dataset.garder);
    });
    window.scrollTo(0, y);
  };
}
let pending = false;
export function rerender() {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => {
    pending = false;
    const a = document.activeElement;
    const typing =
      a &&
      a.closest &&
      a.closest("#main") &&
      (a.tagName === "INPUT" || a.tagName === "SELECT" || a.tagName === "TEXTAREA");
    if (typing || S.dirty) {
      S.stale = true;
      renderNav();
      staleChip(true);
      return;
    }
    const remettre = garderVolets();
    render();
    remettre();
  });
}

/* Liens communs à toutes les rubriques : fiche, rubrique, rubrique filtrée, module toolkit */
registerBinder(ORDRE_LIAISONS.navigation, function bindNavigation() {
  document.querySelectorAll("[data-fiche]").forEach((el) => (el.onclick = () => go("fiche", el.dataset.fiche)));
  document.querySelectorAll("[data-go]").forEach(
    (el) =>
      (el.onclick = (e) => {
        e.preventDefault();
        go(el.dataset.go);
      }),
  );
  document.querySelectorAll("[data-jump]").forEach(
    (el) =>
      (el.onclick = (e) => {
        e.preventDefault();
        const [v, k, val] = el.dataset.jump.split("|");
        if (k && val) {
          S[k] = val;
          if (k === "psel") S.pdraft = null;
        }
        go(v);
      }),
  );
});
registerBinder(ORDRE_LIAISONS.moduleToolkit, function bindModuleToolkit() {
  /* Le module Formation est chargé avant d'ouvrir la rubrique, pour pouvoir défiler jusqu'au module */
  document.querySelectorAll("[data-mod]").forEach(
    (el) =>
      (el.onclick = (e) => {
        e.preventDefault();
        const mod = el.dataset.mod;
        loadView("toolkits").then(
          () => {
            S.mod = mod;
            /* Un atelier peut figurer dans plusieurs parcours : on garde celui qui est affiché, sinon celui du grade. */
            const etape = PLAN_INDEX.plan.find((x) => x.code === mod),
              moi = S.team.find((t) => t.id === meCid());
            S.track = [S.piste, moi && moi.grade, S.track, ...PISTES].find(
              (p) => PISTES.includes(p) && dansParcours(etape, p),
            );
            go("toolkits");
            const t = document.getElementById("m-" + S.mod);
            if (t) t.scrollIntoView();
          },
          () => go("toolkits"),
        );
      }),
  );
});
