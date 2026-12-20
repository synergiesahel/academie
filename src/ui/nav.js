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
  let h = P.length
    ? `<div class="navgroup">Mon espace</div>` +
      P.map(
        ([k, l]) =>
          `<button type="button" data-me="${k}" ${on(k) ? 'aria-current="page"' : ""}>${l}${lead ? "" : navBadge(k)}</button>`,
      ).join("")
    : "";
  const accueil = viewAllowed("accueil")
    ? `<button type="button" data-v="accueil" ${S.view === "accueil" ? 'aria-current="page"' : ""}>Accueil${navBadge("accueil")}</button>`
    : "";
  h = accueil + h;
  h += VIEWS.map(([g, items0]) => {
    const items = items0.filter(
      ([k]) => k !== "accueil" && !placed.has(k) && viewAllowed(k) && (!VUES_PERSONNELLES.includes(k) || teamView(k)),
    );
    return items.length
      ? `<div class="navgroup">${g}</div>` +
          items
            .map(
              ([k, l]) =>
                `<button type="button" data-v="${k}" ${S.view === k && !(k === "fiche" && S.sel === me) ? 'aria-current="page"' : ""}>${l}${navBadge(k)}</button>`,
            )
            .join("")
      : "";
  }).join("");
  $("#nav").innerHTML = h;
  $("#nav")
    .querySelectorAll("button[data-v]")
    .forEach((b) => (b.onclick = () => go(b.dataset.v)));
  $("#nav")
    .querySelectorAll("button[data-me]")
    .forEach(
      (b) =>
        (b.onclick = () => {
          const v = b.dataset.me;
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
