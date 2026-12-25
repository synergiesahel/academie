/* Bailleurs (seuils cumulés) et prestataires (étapes, délais, liste collée) : fonctions pures. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { ACCORD, bailleursDuProjet, baremeDe, exigences } from "../src/modules/comptabilite/regles-achats.js";
import {
  delaisDe,
  enMission,
  etape,
  initialesDe,
  lireDelais,
  lireListe,
} from "../src/modules/comptabilite/prestations.js";

const R = {
  especesMax: 50000,
  pieces: ["Facture"],
  bailleurs: [
    {
      id: "b",
      nom: "B",
      bareme: [
        { nature: "Travaux", des: 1000, offres: 5 },
        { nature: "", des: 100, offres: 2, procedure: "Cotations" },
        { nature: "Fournitures", des: 1000, offres: 3, accord: true, procedure: "Appel d'offres", pieces: ["Fiche"] },
      ],
    },
    { id: "vieux", nom: "V", offresDes: 200, offresNb: 4 },
    { id: "s", nom: "S", suspendu: true },
  ],
};
const E = (a) => exigences(R, { mode: "Virement", bailleur: "b", ...a });

test("les seuils atteints se cumulent selon la nature et le montant", () => {
  assert.equal(E({ montant: 99, categorie: "6055" }).offres, 0);
  assert.equal(E({ montant: 100, categorie: "6055" }).offres, 2);
  const f = E({ montant: 1000, categorie: "6055" });
  assert.deepEqual([f.nature, f.offres, f.accord, f.accordManque], ["Fournitures", 3, true, true]);
  assert.deepEqual(f.procedures, ["Appel d'offres"]);
  assert.deepEqual(f.pieces, ["Facture", "Fiche", ACCORD]);
  const t = E({ montant: 1000, categorie: "6055", nature: "Travaux" });
  assert.deepEqual([t.offres, t.accord], [5, false]);
  assert.equal(
    E({ montant: 5000, categorie: "624" }).offres,
    2,
    "une catégorie de service ne suit pas les fournitures",
  );
  assert.equal(E({ montant: 1000, categorie: "6055", pieces: { [ACCORD]: { ref: "L" } } }).accordManque, false);
});
test("anciens champs repris dans le barème ; bailleur suspendu bloqué", () => {
  assert.equal(E({ montant: 200, categorie: "6055", bailleur: "vieux" }).offres, 4);
  assert.deepEqual(baremeDe(R.bailleurs[1]), [{ nature: "", des: 200, offres: 4 }]);
  assert.match(E({ montant: 1, categorie: "6055", bailleur: "s" }).blocages.join(), /suspendu/);
});
test("délais : bailleur, puis cabinet, puis défaut", () => {
  assert.deepEqual(delaisDe({ delais: { paiement: 30 } }, { delais: { rapport: 10 } }), {
    rapport: 10,
    validation: 3,
    paiement: 30,
  });
  assert.deepEqual(lireDelais({ jRapport: "", jValidation: "4", jPaiement: "0" }), { validation: 4 });
});
test("un mois suit rapport, validation, facture, paiement, décharge", () => {
  const D = delaisDe({}),
    pr = { id: "2026-12_a", mois: "2026-12", statut: "À recevoir" },
    f = { id: "p_2026-12_a", type: "fournisseur", ht: 10, tva: 0, echeance: "2027-01-20" },
    op = { facture: f.id, sens: "decaissement", montant: 10 },
    cle = (...a) => etape(...a, D).cle;
  assert.deepEqual(etape(pr, null, [], D).pour, "2027-01-05");
  const recu = { ...pr, statut: "Reçu", rapport: { le: "2026-12-30" } };
  assert.equal(etape(recu, null, [], D).pour, "2027-01-02");
  const v = { ...recu, statut: "Validé" };
  assert.equal(cle(v, null, []), "facturer");
  assert.equal(cle(v, f, []), "payer");
  assert.equal(cle(v, f, [{ ...op, statut: "À valider" }]), "attente");
  const paye = [{ ...op, statut: "Validée" }];
  assert.equal(cle(v, f, paye), "decharge");
  assert.equal(etape({ ...v, decharge: { le: "x" } }, f, paye, D).rang, 5);
});
test("mission, initiales et liste collée", () => {
  const p = { du: "2026-03-15", au: "2026-05-02" };
  assert.deepEqual(
    ["2026-02", "2026-03", "2026-05", "2026-06"].map((m) => enMission(p, m)),
    [false, true, true, false],
  );
  assert.equal(initialesDe("Aïcha Démo-Exemple"), "ADE");
  assert.deepEqual(lireListe("Consultant\tFonction\nAïcha Démo\tCoach\tad\t00\tRue\n\nÉlie Test;Superviseur"), [
    { nom: "Aïcha Démo", fonction: "Coach", initiales: "AD", tel: "00", adresse: "Rue" },
    { nom: "Élie Test", fonction: "Superviseur", initiales: "ET", tel: "", adresse: "" },
  ]);
});
test("un projet cité dans une fiche suit ce bailleur", () => {
  const r = {
    bailleurs: [
      { id: "b", nom: "B", programme: "Alpha, Projet Beta" },
      { id: "s", nom: "S", programme: "Gamma", suspendu: true },
    ],
  };
  assert.deepEqual(
    ["projet beta ", "Alpha", "Gamma", ""].map((p) => bailleursDuProjet(r, p).map((b) => b.id)),
    [["b"], ["b"], [], []],
  );
  const a = { montant: 1, mode: "Virement", projet: "Alpha" };
  assert.match(exigences(r, { ...a, bailleur: "" }).blocages.join(), /suit les règles de « B »/);
  assert.deepEqual(exigences(r, { ...a, bailleur: "b" }).blocages, []);
});
