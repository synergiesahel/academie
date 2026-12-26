/* Circuits de validation : signatures, séparation des étapes, relais, congés (fonctions pures ou état simulé).
   La base applique les mêmes règles : supabase/tests/scenarios_circuits.sql. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { prevision, regle, reste, solde } from "../src/modules/comptabilite/calculs.js";
import {
  aEngage,
  delaiContestation,
  honoraires,
  honorairesEnAttente,
  joursOuvrables,
  peutSigner,
  semblables,
  signaturesAttendues,
} from "../src/modules/comptabilite/circuits.js";

const roleDe = (u) => ({ g: "Gérante", d: "Direction" })[u] || "";
const op = (o) => ({ statut: "À valider", sens: "decaissement", montant: 100, saisiPar: "c", ...o });
const sig = (par) => ({ par, role: roleDe(par) });

test("la gérante signe chaque paiement ; le sien est signé par la direction", () => {
  assert.deepEqual(signaturesAttendues(op(), roleDe, null), ["Gérante"]);
  assert.deepEqual(signaturesAttendues(op({ saisiPar: "d" }), roleDe, null), ["Gérante"]);
  assert.deepEqual(signaturesAttendues(op({ saisiPar: "g" }), roleDe, null), ["Direction"]);
  const P = (uid) => ({ uid, role: roleDe(uid), roleDe, seuil: null });
  assert.equal(peutSigner(op(), P("g")), true);
  assert.equal(peutSigner(op(), P("d")), false);
  assert.equal(peutSigner(op({ saisiPar: "g" }), P("g")), false);
  assert.equal(peutSigner(op({ saisiPar: "g" }), P("d")), true);
  assert.equal(peutSigner(op({ statut: "Refusée" }), P("g")), false);
});
test("au-dessus du montant : gérante et direction, chacune une fois", () => {
  const s = (o) => signaturesAttendues(o, roleDe, 100);
  assert.deepEqual(s(op({ montant: 100 })), ["Gérante"]);
  assert.deepEqual(s(op({ montant: 101 })), ["Gérante", "Direction"]);
  assert.deepEqual(s(op({ montant: 101, signatures: [sig("g")] })), ["Direction"]);
  assert.deepEqual(s(op({ montant: 101, signatures: [sig("d"), sig("g")] })), []);
  assert.deepEqual(s(op({ montant: 101, saisiPar: "d" })), ["Gérante"]);
  const P = { uid: "g", role: "Gérante", roleDe, seuil: 100 };
  assert.equal(peutSigner(op({ montant: 101, signatures: [sig("g")] }), P), false);
});
test("la personne payée dirige : l'autre signe seule, elle ne signe pas", () => {
  const payee = { cid: "C2", role: "Direction" },
    o = op({ montant: 900 });
  assert.deepEqual(signaturesAttendues(o, roleDe, 100, payee), ["Gérante"]);
  assert.deepEqual(signaturesAttendues(op({ signatures: [sig("g")] }), roleDe, 100, payee), []);
  assert.deepEqual(signaturesAttendues(o, roleDe, 100, { cid: "C1", role: "Gérante" }), ["Direction"]);
  const P = (uid, cid) => ({ uid, cid, role: roleDe(uid), roleDe, seuil: 100, payeeDe: () => payee });
  assert.equal(peutSigner(o, P("d", "C2")), false);
  assert.equal(peutSigner(o, P("g", "C1")), true);
});
test("une opération refusée ne compte nulle part, une annulation compte une fois validée", () => {
  const f = { id: "f", type: "fournisseur", ht: 100, tva: 0, echeance: "2026-02-01", tiers: "X", numero: "1" },
    base = { compte: "bq", date: "2026-01-10", facture: "f", montant: 100 },
    paye = { id: "1", ...base, sens: "decaissement", statut: "Validée" },
    refus = { id: "2", ...base, sens: "decaissement", statut: "Refusée" },
    annule = (statut) => ({ id: "3", ...base, sens: "encaissement", annule: "1", statut });
  assert.equal(regle(f, [refus], true), 0);
  assert.equal(reste(f, [paye, annule("À valider")], true), 0);
  assert.equal(reste(f, [paye, annule("Validée")], true), 100);
  const c = { id: "bq", solde: 1000, du: "2026-01-01" };
  assert.equal(solde(c, [refus, { ...refus, sens: "virement", vers: "ca", statut: "À valider" }], "2026-12-31"), 1000);
  const P = prevision({ cfg: { comptes: [c] }, ops: [refus], factures: [], previsions: [] }, "2026-01-05", 1);
  assert.equal(P.mois[0].sorties, 0);
});
test("délai de contestation : jours ouvrables entiers, achats à plusieurs offres seulement", () => {
  /* 18 décembre 2026 : vendredi. Le samedi et le dimanche ne comptent pas. */
  assert.equal(joursOuvrables("2026-12-18", "2026-12-18"), 0);
  assert.equal(joursOuvrables("2026-12-18", "2026-12-24"), 4);
  assert.equal(joursOuvrables("2026-12-19", "2026-12-20"), 0);
  const r = { offresDes: 500, offresNb: 3, contestation: 5 };
  assert.equal(delaiContestation(r, { montant: 499 }), 0);
  assert.equal(delaiContestation(r, { montant: 500 }), 5);
  assert.equal(delaiContestation(r, { montant: 500, derogation: "urgence" }), 0);
  assert.equal(delaiContestation(r, { montant: 500, derogation: "urgence", offres: [{}, {}, {}] }), 5);
  assert.equal(delaiContestation({ ...r, contestation: null }, { montant: 500 }), 0);
});
test("réception : ni la personne qui autorise, ni celle qui commande", () => {
  const a = { autorisePar: "g", commande: { parUid: "c" } };
  assert.deepEqual(
    ["g", "c", "d"].map((u) => aEngage(a, u)),
    [true, true, false],
  );
});
test("achats semblables du trimestre : le total franchit un seuil", () => {
  const r = { paliers: [{ jusqua: 100, qui: "direction" }, { qui: "gerante" }], offresDes: 300, offresNb: 3 },
    a = (id, montant, plus) => ({ id, montant, categorie: "6055", saisiLe: "2026-11-03T08:00:00Z", ...plus }),
    X = semblables(r, a("1", 90), [
      a("1", 90),
      a("2", 90),
      a("3", 90, { categorie: "2442" }),
      a("4", 90, { statut: "Refusée" }),
      a("5", 90, { saisiLe: "2026-09-30T08:00:00Z" }),
    ]);
  assert.deepEqual([X.liste.map((x) => x.id), X.total, X.seuil], [["2"], 180, "une autorisation plus élevée"]);
  assert.equal(semblables(r, a("1", 200), [a("2", 200)]).seuil, "3 offres");
  assert.equal(semblables(r, a("1", 10), [a("2", 20)]).seuil, "");
});
test("honoraires : l'ancien montant reste en vigueur tant que la gérante n'a pas validé", () => {
  assert.equal(honorairesEnAttente({ montant: 5 }), true);
  assert.equal(honorairesEnAttente({ montant: 5, accord: { montant: 5 } }), false);
  assert.equal(honorairesEnAttente({ montant: 6, accord: { montant: 5 } }), true);
  assert.equal(honoraires({ montant: 6, accord: { montant: 5 } }), 5);
  assert.equal(honorairesEnAttente({ montant: 5, refusHonoraires: { motif: "x" } }), false);
});
