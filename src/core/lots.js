/**
 * Noyau · collections lues à la demande
 * Les documents édités contiennent leur texte entier et la signature : ce sont
 * eux qui font grossir la mémoire. Ces collections ne sont lues qu'à
 * l'ouverture d'un espace qui s'en sert (lot, config/navigation.js), et la
 * rubrique n'est rendue qu'une fois son lot complet. À l'ouverture de
 * l'Académie, seuls les documents en attente de validation sont lus, pour
 * l'accueil et les compteurs du menu.
 */
import { lireDocuments } from "../auth/chargement.js";
import { D, oublier, prevenir, recevoir } from "./store.js";
import { sb } from "./supabase.js";

export const A_LA_DEMANDE = ["edites", "modeles", "pieces", "ecritures", "immobilisations", "previsions"];
/* Lecture demandée ou finie, par collection ; collections entièrement reçues. */
const lectures = new Map();
const complets = new Set();

const lire = (filtrer) =>
  lireDocuments((de, a) =>
    filtrer(sb().schema("academie").from("docs").select("path,data,updated_at")).order("path").range(de, a),
  );
const lireCollection = (c) => lire((q) => q.eq("col", c));

/** Tout ce que l'Académie garde en mémoire : l'essentiel, les documents en attente et les lots déjà ouverts. */
export async function lireTout() {
  const L = await Promise.all([
    lire((q) => q.not("col", "in", `(${A_LA_DEMANDE.join(",")})`)),
    lire((q) => q.eq("col", "edites").eq("data->>statut", "attente")),
    ...[...lectures.keys()].map(lireCollection),
  ]);
  return L.flat();
}

/** Une ligne annoncée par le temps réel concerne-t-elle la mémoire de cette page ? */
export function suivie(path, data) {
  const c = path.split("/")[0];
  if (!A_LA_DEMANDE.includes(c) || lectures.has(c) || path in D) return true;
  return c === "edites" && !!data && data.statut === "attente";
}

export const lotPret = (cols) => cols.every((c) => complets.has(c));

const ouvrirLot = (c) => {
  const p = lireCollection(c).then(
    (lignes) => {
      /* Vidé pendant la lecture (droit retiré) : ce qui arrive n'est pas gardé. */
      if (lectures.get(c) !== p) return;
      lignes.forEach(recevoir);
      complets.add(c);
      prevenir(c);
    },
    (e) => {
      if (lectures.get(c) === p) lectures.delete(c);
      throw e;
    },
  );
  lectures.set(c, p);
  return p;
};
/** Lit les collections d'un espace, une seule fois. Un échec permet un nouvel essai. */
export const chargerLot = (cols) => Promise.all(cols.map((c) => lectures.get(c) || ouvrirLot(c)));

/** Retire une collection de la mémoire ; elle sera relue si un espace la redemande. */
export function viderLot(c) {
  lectures.delete(c);
  complets.delete(c);
  for (const p of Object.keys(D)) if (p.startsWith(c + "/")) oublier(p);
}
