/**
 * Interface · étapes d'un dossier
 * Un chemin en pointillés : étapes franchies, point orange sur l'étape en
 * cours, étapes à venir en gris. Sous l'étape en cours : ce qui reste à faire,
 * qui doit agir et depuis quand. Une donnée absente n'est pas écrite.
 *
 * Quand le dossier affiché a changé d'étape, le point glisse de l'ancienne à la
 * nouvelle. La page se réaffiche avec la donnée revenue de la base : un
 * enregistrement refusé ne déplace donc rien.
 */
import { esc, fr, todayIso } from "../core/format.js";
import { ORDRE_LIAISONS, registerBinder } from "../core/registry.js";
import { DUREE_POINT } from "./mouvement.js";

const majuscule = (t) => t[0].toUpperCase() + t.slice(1);

/** Détail de l'étape en cours. `pour` : date limite, en rouge une fois passée. */
function detail({ texte, qui, depuis, pour }, t = todayIso()) {
  const L = [qui, depuis && `depuis le ${fr(depuis.slice(0, 10))}`].filter(Boolean).map(esc);
  if (L.length) L[0] = majuscule(L[0]);
  return [
    texte && `<b>${esc(texte)}</b>`,
    ...L.map((x) => `<span>${x}</span>`),
    pour &&
      (pour < t
        ? `<span class="tard">Échéance passée le ${fr(pour)}</span>`
        : `<span>À faire avant le ${fr(pour)}</span>`),
  ]
    .filter(Boolean)
    .join("");
}

/**
 * `cle` : identifiant du dossier. `e` : { etapes: [{ nom, le }], cours, arret, texte, qui, depuis, pour } ;
 * `le` : date où l'étape a été franchie ; `cours` : rang de l'étape en cours, ou le nombre d'étapes quand
 * tout est fait ; `arret` : le mot qui arrête le dossier à cette étape (« Refusé »).
 */
export function echelle(cle, e) {
  const n = e.etapes.length;
  return `<ol class="etapes" data-dossier="${esc(cle)}" data-cours="${Math.min(e.cours, n - 1)}">${e.etapes
    .map(({ nom, le }, i) => {
      const etat = i < e.cours ? "fait" : i > e.cours ? "" : e.arret ? "arret" : "cours",
        lu = { fait: "franchie", cours: "en cours", arret: "arrêt", "": "à venir" }[etat],
        d = etat === "arret" ? `<b class="tard">${esc(e.arret)}</b>` : i === Math.min(e.cours, n - 1) ? detail(e) : "";
      return `<li${etat ? ` class="${etat}"` : ""}${etat === "cours" ? ' aria-current="step"' : ""}><span class="rond" role="img" aria-label="${lu}"></span><span class="nom">${esc(nom)}</span>${etat === "fait" && le ? `<span class="le">${fr(le.slice(0, 10))}</span>` : ""}${d ? `<span class="detail">${d}</span>` : ""}</li>`;
    })
    .join("")}</ol>`;
}

/* Dernière étape affichée de chaque dossier : { cours, de, debut }. */
const vus = new Map();
/** Retient l'étape affichée ; renvoie le glissement à jouer, { de, ecoule }, ou null. */
export function glissement(cle, cours, maintenant) {
  const m = vus.get(cle);
  if (!m || m.cours !== cours) vus.set(cle, { cours, de: m ? m.cours : null, debut: maintenant });
  const v = vus.get(cle),
    ecoule = maintenant - v.debut;
  return v.de != null && ecoule < DUREE_POINT ? { de: v.de, ecoule } : null;
}
function glisser() {
  document.querySelectorAll("#main .etapes[data-dossier]").forEach((ol) => {
    if (!ol.offsetParent) return;
    const cours = Number(ol.dataset.cours),
      g = glissement(ol.dataset.dossier, cours, performance.now()),
      R = ol.querySelectorAll(".rond");
    if (!g || !R[g.de]) return;
    /* Le bouton est plus bas dans le dossier : l'étape franchie revient à l'écran. */
    const y = R[cours].getBoundingClientRect().top;
    if (y < 64 || y > innerHeight - 120) ol.scrollIntoView({ block: "start" });
    const a = R[g.de].getBoundingClientRect(),
      b = R[cours].getBoundingClientRect();
    ol.style.setProperty("--dx", `${Math.round(a.left - b.left)}px`);
    ol.style.setProperty("--dy", `${Math.round(a.top - b.top)}px`);
    ol.style.setProperty("--ecoule", `${-Math.round(g.ecoule)}ms`);
    ol.classList.add("avance");
  });
}
registerBinder(ORDRE_LIAISONS.etapes, glisser);
