/**
 * Noyau · registre des rubriques
 * Chaque module de rubriques s'enregistre ici au chargement : ses vues
 * (fonctions qui rendent le HTML de #main) et ses liaisons (fonctions qui
 * branchent les gestionnaires d'événements après chaque rendu).
 *
 * Les liaisons s'exécutent dans un ordre fixe, celui de l'ancienne fonction
 * bind() : quand deux liaisons visent le même élément, la dernière l'emporte.
 */
import { groupOf } from "../config/navigation.js";
import { chargerLot, lotPret } from "./lots.js";

const vues = new Map();
const liaisons = [];
const chargements = new Map();

/** Enregistre les vues d'un module : { cle: fonction }. */
export function registerViews(map) {
  for (const [k, f] of Object.entries(map)) vues.set(k, f);
}

/** Enregistre une liaison à son rang d'exécution (voir ORDRE_LIAISONS). */
export function registerBinder(rang, fn) {
  if (liaisons.some((l) => l.fn === fn)) return;
  liaisons.push({ rang, fn });
  liaisons.sort((a, b) => a.rang - b.rang);
}

/** Rang de chaque liaison, dans l'ordre de l'ancienne fonction bind(). */
export const ORDRE_LIAISONS = {
  navigation: 10,
  documentSuivant: 20,
  documentOuvert: 25,
  preparerPaie: 30,
  moduleToolkit: 40,
  pisteToolkit: 50,
  consultant: 60,
  decisions: 65,
  quinzaine: 66,
  rechercheOutils: 70,
  rechercheCatalogue: 80,
  domaineCatalogue: 90,
  progression: 100,
  equipe: 110,
  parametres: 130,
  rh: 140,
  recrutement: 150,
  actions: 160,
  projets: 165,
  attestations: 170,
  registre: 180,
  signature: 185,
  paie: 190,
  livraison: 200,
  acces: 210,
  renouvellements: 220,
  reglement: 230,
  evaluation: 240,
  comptabilite: 250,
  retour: 260,
  etapes: 270,
};

const lotDe = (v) => (groupOf(v) || {}).lot || [];

/** Fonction de rendu d'une rubrique, si son module et ses données sont là. */
export function viewFn(v) {
  return lotPret(lotDe(v)) ? vues.get(v) : undefined;
}

/** Exécute toutes les liaisons enregistrées. */
export function runBinders() {
  for (const l of liaisons) l.fn();
}

/** Charge le code d'une rubrique, sans ses données (une seule fois). */
export function chargerModule(v) {
  const g = groupOf(v);
  if (!g) return Promise.reject(new Error("Rubrique inconnue : " + v));
  if (!chargements.has(g.id)) {
    const p = g.charger().catch((e) => {
      chargements.delete(g.id);
      throw e;
    });
    chargements.set(g.id, p);
  }
  return chargements.get(g.id);
}
/** Charge le code et les données d'une rubrique, en même temps. */
export const loadView = (v) => Promise.all([chargerModule(v), chargerLot(lotDe(v))]);
