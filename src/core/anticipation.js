/**
 * Noyau · anticipation
 * Prépare une rubrique avant le clic : dès que la souris passe sur son lien,
 * que le doigt se pose ou que le clavier l'atteint. Au repos, prépare aussi
 * l'espace que la personne ouvre le plus souvent sur cet appareil. Seul un
 * nombre d'ouvertures par espace est gardé (localStorage), aucune donnée.
 */
import { groupOf } from "../config/navigation.js";
import { viewAllowed } from "./permissions.js";
import { loadView } from "./registry.js";
import { S } from "./state.js";

const CLE = "ssa-habitudes";
const lireHabitudes = () => {
  try {
    return JSON.parse(localStorage.getItem(CLE)) || {};
  } catch {
    return {};
  }
};
/** Espaces habituels, du plus ouvert au moins ouvert : [vue la plus récente de chacun]. */
export function habituelles(h, ici, permise, n = 1) {
  return Object.entries(h)
    .filter(([g, x]) => g !== ici && g !== "accueil" && x && x.n >= 3 && permise(x.v))
    .sort((a, b) => b[1].n - a[1].n)
    .slice(0, n)
    .map(([, x]) => x.v);
}
/** Compte l'ouverture d'une rubrique. */
export function noterOuverture(v) {
  const g = groupOf(v);
  if (!g) return;
  const h = lireHabitudes();
  h[g.id] = { n: Math.min(((h[g.id] || {}).n || 0) + 1, 1000), v };
  try {
    localStorage.setItem(CLE, JSON.stringify(h));
  } catch {}
}

const preparer = (v) => {
  if (v && S.db && viewAllowed(v)) loadView(v).catch(() => {});
};
let survol = 0;
const viser = (e) => {
  clearTimeout(survol);
  const el = e.target.closest && e.target.closest("[data-vue],[data-go],[data-jump],[data-fiche]");
  if (!el) return;
  const d = el.dataset;
  const v = d.vue || d.go || (d.jump ? d.jump.split("|")[0] : "fiche");
  /* La souris qui ne fait que passer sur le menu ne déclenche rien. */
  if (e.type === "pointerover") survol = setTimeout(preparer, 60, v);
  else preparer(v);
};
/** Connexion à économiser : mode économie de données, ou réseau 2G. */
export const reseauCompte = (c = navigator.connection) => !!c && (c.saveData || /2g/.test(c.effectiveType || ""));

const auRepos = (f) =>
  setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 4000 }) : f()), 1500);

/** À appeler une fois la session ouverte. */
export function anticiper() {
  if (reseauCompte()) return;
  for (const ev of ["pointerover", "touchstart", "focusin"])
    document.addEventListener(ev, viser, { passive: true, capture: true });
  auRepos(() => {
    habituelles(lireHabitudes(), (groupOf(S.view) || {}).id, viewAllowed).forEach(preparer);
    /* Les fichiers de l'Académie vont sur le disque de l'appareil, un par un (scripts/sw-modele.js). */
    if (navigator.serviceWorker)
      navigator.serviceWorker.ready.then((r) => r.active && r.active.postMessage("precharger")).catch(() => {});
  });
}
