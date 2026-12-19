/**
 * Interface · menu
 * Menu latéral : « Mon espace », groupes de rubriques visibles et compteurs.
 */
import { PERSO, VIEWS } from "../config/navigation.js";
import { $ } from "../core/dom.js";
import { meCid, myReports, teamView, viewAllowed } from "../core/permissions.js";
import { go } from "../core/router.js";
import { S } from "../core/state.js";
import { paieDue } from "../modules/documents/service.js";
import { leaveStatus, todo } from "../modules/quotidien/service.js";

function navBadge(k) {
  let n = 0;
  if (k === "tableau") n = todo().reduce((s, t) => s + t.n, 0);
  else if (k === "paie") n = paieDue();
  else if (k === "conges" && S.canAdmin) n = S.leaves.filter((l) => leaveStatus(l) === "En attente").length;
  else if (k === "acces" && S.canAdmin) n = Object.values(S.demandes).filter((d) => !S.annu[d.uid]).length;
  return n ? ` <span class="pill Rouge">${n}</span>` : "";
}
export function persoItems() {
  const me = meCid();
  if (!me) return [];
  const lead = teamView("tableau");
  const P = PERSO.filter(([k]) => k === "fiche" || k === "actions" || (!lead && viewAllowed(k)));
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
  h += VIEWS.map(([g, items0]) => {
    const items = items0.filter(
      ([k]) => !placed.has(k) && viewAllowed(k) && ((k !== "fiche" && k !== "actions") || teamView(k)),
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
