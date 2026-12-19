/**
 * Noyau · routeur
 * Choisit la rubrique à afficher, charge son module à la demande, écrit
 * #main puis branche les gestionnaires d'événements. Une rubrique a une
 * adresse lisible (config/navigation.js) ; l'adresse est remplacée, pas
 * empilée, comme avant la refonte.
 */
import { CHEMINS, pathOf } from "../config/navigation.js";
import { $ } from "./dom.js";
import { messageChargementRubrique } from "./errors.js";
import { deM, esc, fr, sit, todayIso } from "./format.js";
import { homeView, meCid, peut, roleNow, viewAllowed } from "./permissions.js";
import { PLAN_INDEX } from "./plan-index.js";
import { ORDRE_LIAISONS, loadView, registerBinder, runBinders, viewFn } from "./registry.js";
import { S } from "./state.js";
import { paieDue } from "../modules/documents/service.js";
import { renderNav } from "../ui/nav.js";
import { staleChip } from "../ui/stale-chip.js";
import { paginate } from "../ui/table.js";
import { sectionize } from "../ui/tabs.js";

export function enterFx() {
  const m = $("#main");
  if (!m) return;
  m.classList.remove("enter");
  void m.offsetWidth;
  m.classList.add("enter");
}
export function go(v, sel) {
  if (!viewAllowed(v)) v = homeView();
  S.view = v;
  if (sel) S.sel = sel;
  try {
    history.replaceState(null, "", pathOf(v));
  } catch (e) {}
  render();
  enterFx();
  window.scrollTo(0, 0);
}
function banner() {
  let h = "";
  if (S.settings.simulation && peut("simulation"))
    h += `<div class="banner">Mode simulation actif depuis le ${fr(S.settings.start)}.</div>`;
  {
    const n = paieDue();
    if (n && S.view !== "paie")
      h += `<div class="banner">Paie ${esc(deM(todayIso().slice(0, 7)))} : ${n} document(s) à traiter. <a href="${pathOf("paie")}" data-go="paie">Ouvrir</a></div>`;
  }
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
      enterFx();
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
    if (roleNow()) {
      /* Rubrique interdite demandée par son adresse : l'adresse suit la rubrique affichée. */
      if (vw !== S.view)
        try {
          history.replaceState(null, "", pathOf(vw));
        } catch (e) {}
      S.view = vw;
    }
    return vw;
  })();
  const cle = CHEMINS[vw] ? vw : "tableau",
    f = viewFn(cle);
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
    `<footer class="foot-sig"><span>Académie  ·  Synergie Sahel</span><b>SYNERGIE SAHEL</b><span>Données au ${fr(sit())}</span></footer>`;
  sectionize();
  paginate();
  runBinders();
}

document.addEventListener("input", (e) => {
  if (e.target.closest && e.target.closest("#main")) S.dirty = true;
});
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
    render();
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
            S.track = PLAN_INDEX.mods[S.mod].track;
            go("toolkits");
            const t = document.getElementById("m-" + S.mod);
            if (t) t.scrollIntoView();
          },
          () => go("toolkits"),
        );
      }),
  );
});
