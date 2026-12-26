/**
 * Comptabilité · ce qui attend la personne connectée
 * Lu par l'accueil et le menu : décaissements à valider, achats à autoriser,
 * rapports de prestataires à valider, factures clients en retard. Aucune écriture.
 */
import { todayIso } from "../../core/format.js";
import { meCid, peut, roleNow } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import { reste } from "./calculs.js";
import { honorairesEnAttente, peutSigner } from "./circuits.js";
import { exigences, peutAutoriser } from "./regles-achats.js";
import { roleDuCid } from "../quotidien/service.js";

/** Rôle d'un compte ou d'une personne (identifiant de l'équipe), d'après l'annuaire. */
export const roleDe = (id) => ((S.annu || {})[id] || {}).role || roleDuCid(id) || "";
export const seuilDouble = () => (S.compta.cfg.regles || {}).doubleDes ?? null;
/** Personne payée par une opération sur facture de prestataire : { cid, role }, ou null. */
export function payeeDe(o) {
  const f = o.sens === "decaissement" && !o.annule && S.compta.factures.find((x) => x.id === o.facture),
    m = f && S.compta.prestations.find((x) => x.id === f.prestation),
    p = m && S.compta.prestataires.find((x) => x.id === m.prestataire);
  return p && p.cid ? { cid: p.cid, role: roleDuCid(p.cid) } : null;
}
export const profil = () => ({
  uid: S.uid,
  cid: meCid(),
  payeeDe,
  role: roleNow(),
  roleDe,
  seuil: seuilDouble(),
  dirigeant: peut("compta.valider"),
  gerante: peut("compta.seul"),
});
/** Paiements, virements et annulations que la personne connectée doit signer. */
export const decaissementsAValider = () =>
  S.live && peut("compta.valider") ? S.compta.ops.filter((o) => peutSigner(o, profil())) : [];
export const achatsAAutoriser = () =>
  S.live && peut("compta")
    ? S.compta.achats.filter(
        (a) => a.statut === "Demande" && peutAutoriser(exigences(S.compta.cfg.regles, a), a, profil()),
      )
    : [];
/** Rapports à valider : jamais par la personne qui l'a enregistré ni par la personne payée, sauf la gérante. */
export const prestationsAValider = () =>
  S.live && peut("compta.valider")
    ? S.compta.prestations.filter((x) => {
        if (x.statut !== "Reçu") return false;
        if (peut("compta.seul")) return true;
        const p = S.compta.prestataires.find((y) => y.id === x.prestataire) || {};
        return x.rapport.par !== S.uid && !(p.cid && p.cid === meCid());
      })
    : [];
/** Changements de règles d'un bailleur : la gérante seule les valide. */
export const propositionsAValider = () =>
  S.live && peut("compta.seul")
    ? ((S.compta.cfg.regles || {}).propositions || []).filter((p) => !p.refus && p.proposePar !== S.uid)
    : [];
/** Honoraires nouveaux ou changés : la gérante les valide avant tout paiement au nouveau montant. */
export const honorairesAValider = () =>
  S.live && peut("compta.seul") ? S.compta.prestataires.filter(honorairesEnAttente) : [];
export const facturesEnRetard = (t = todayIso()) =>
  S.live && peut("compta")
    ? S.compta.factures.filter((f) => f.type === "client" && f.echeance < t && reste(f, S.compta.ops) > 0)
    : [];
/** Factures fournisseurs à payer dans les sept jours, sans paiement déjà saisi. */
export const facturesAPayer = (jusqua) =>
  S.live && peut("compta")
    ? S.compta.factures.filter(
        (f) => f.type === "fournisseur" && f.echeance <= jusqua && reste(f, S.compta.ops, true) > 0,
      )
    : [];
