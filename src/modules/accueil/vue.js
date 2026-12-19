/**
 * Accueil · page d'accueil selon le profil
 * Assemble les blocs prévus pour le rôle de la personne connectée
 * (config/roles.js, ACCUEIL), plus les blocs de l'encadrement si elle
 * encadre quelqu'un. Les liens n'apparaissent que vers les rubriques que la
 * personne peut ouvrir.
 */
import { pathOf, VIEWS } from "../../config/navigation.js";
import { ACCUEIL, ACCUEIL_PAR_DEFAUT, BLOCS_ENCADRANT } from "../../config/roles.js";
import { esc, fr, sit } from "../../core/format.js";
import { myNom, myReports, roleNow, viewAllowed } from "../../core/permissions.js";
import { head } from "../../ui/page-header.js";
import { BLOCS } from "./blocs.js";

const LIBELLE = Object.fromEntries(VIEWS.flatMap(([, it]) => it));

/** Clés des blocs de la personne connectée, dans l'ordre, sans doublon. */
export function blocsDuProfil() {
  const base = ACCUEIL[roleNow()] || ACCUEIL_PAR_DEFAUT,
    plus = myReports().length ? BLOCS_ENCADRANT : [];
  return [...new Set([...base, ...plus])];
}
function lienBloc(l) {
  if (!l || !viewAllowed(l.vue)) return "";
  const attr = l.fiche
    ? `data-fiche="${esc(l.fiche)}"`
    : l.jump
      ? `data-jump="${esc(l.jump)}"`
      : `data-go="${esc(l.vue)}"`;
  return `<p class="bloc-lien"><a href="${pathOf(l.vue)}" ${attr} aria-label="Ouvrir ${esc((LIBELLE[l.vue] || l.vue).toLowerCase())}">Ouvrir</a></p>`;
}
function rendreBloc(k, b, i) {
  const id = `bloc-${i}`;
  return `<section class="panel bloc-accueil" data-bloc="${k}" aria-labelledby="${id}">
  <h2 id="${id}">${esc(b.titre)}</h2>
  <p class="constat">${b.constat}</p>
  ${b.lignes && b.lignes.length ? `<ul class="liste-accueil">${b.lignes.map((l) => `<li>${l}</li>`).join("")}</ul>` : b.vide ? `<p class="small muted">${esc(b.vide)}</p>` : ""}
  ${lienBloc(b.lien)}
</section>`;
}
export function vAccueil() {
  const blocs = blocsDuProfil()
    .map((k) => [k, BLOCS[k] ? BLOCS[k]() : null])
    .filter(([, b]) => b);
  const nom = myNom(),
    role = roleNow();
  let h = head("Accueil");
  h += `<p class="accueil-profil">${esc(nom)}${role ? ` · ${esc(role)}` : ""} · situation au ${fr(sit())}</p>`;
  h += blocs.length
    ? `<div class="accueil-grille">${blocs.map(([k, b], i) => rendreBloc(k, b, i)).join("")}</div>`
    : `<div class="panel empty">Votre compte n'est relié à aucune fiche consultant : demandez à la gérante de compléter votre inscription.</div>`;
  return h;
}
