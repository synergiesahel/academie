/* Preuves et allègements : menues dépenses, commission, lien, décharge, budget et décompte (fonctions pures).
   La base applique les mêmes règles : supabase/tests/scenarios_appuis.sql. */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  decompte,
  depenses,
  ligneDe,
  lireBudget,
  preuves,
  trimestrePrecedent,
} from "../src/modules/comptabilite/budget.js";
import { solde } from "../src/modules/comptabilite/calculs.js";
import { contestationsOuvertes } from "../src/modules/comptabilite/circuits.js";
import { dechargeRequise, etape } from "../src/modules/comptabilite/prestations.js";
import {
  INFORMATION,
  PV,
  exigences,
  peutAutoriser,
  plafondMenues,
  quiAutorise,
} from "../src/modules/comptabilite/regles-achats.js";

test("menues dépenses : le montant le plus bas, et rien sans l'accord de la fiche du bailleur", () => {
  const r = {
    menues: 25000,
    bailleurs: [
      { id: "a", programme: "Alpha, Beta" },
      { id: "b", programme: "Delta", menues: 10000 },
      { id: "c", programme: "Gamma", menues: 90000 },
      { id: "d", programme: "Epsilon", menues: 9000, suspendu: true },
    ],
  };
  assert.equal(plafondMenues(r), 25000);
  assert.equal(plafondMenues(r, "Autre projet"), 25000);
  assert.equal(plafondMenues(r, " beta "), null);
  assert.equal(plafondMenues(r, "Beta\u00a0"), null);
  assert.equal(plafondMenues(r, "Delta"), 10000);
  assert.equal(plafondMenues(r, "Gamma"), 25000);
  assert.equal(plafondMenues(r, "Epsilon"), null);
  assert.equal(plafondMenues({}), null);
  assert.equal(plafondMenues({ menues: 0 }), null);
});
test("plusieurs offres : le PV signé est demandé avant la commande", () => {
  const r = { offresDes: 500, offresNb: 3 },
    o = [1, 2, 3].map((x) => ({ fournisseur: "F" + x, montant: 500 + x })),
    a = { montant: 501, offres: o, retenue: 0, mode: "Virement" };
  assert.equal(exigences(r, a).pvManque, true);
  assert.ok(exigences(r, a).pieces.includes(PV));
  assert.equal(exigences(r, { ...a, pieces: { [PV]: { code: "SS" } } }).pvManque, true);
  assert.equal(exigences(r, { ...a, pieces: { [PV]: { code: "SS", ref: "Dossier 4" } } }).pvManque, false);
  assert.equal(exigences(r, { ...a, montant: 100 }).commission, false);
  assert.equal(exigences(r, { ...a, offres: [o[0]], derogation: "urgence" }).commission, false);
});
test("lien avec le fournisseur : la personne liée ne décide pas, le bailleur est informé", () => {
  const roleDe = (u) => ({ g: "Gérante", d: "Direction", C1: "Gérante", C2: "Direction" })[u] || "",
    r = { paliers: [{ jusqua: 1000, qui: "comptable" }], bailleurs: [{ id: "b", nom: "B" }] },
    a = { montant: 100, mode: "Virement", saisiPar: "c", lien: "C1", lienDetail: "Associée", bailleur: "b" },
    E = exigences(r, a),
    P = (uid) => ({ uid, cid: { g: "C1", d: "C2" }[uid], dirigeant: uid !== "x", gerante: uid === "g", roleDe });
  assert.equal(quiAutorise(E, a, roleDe), "la direction");
  assert.equal(peutAutoriser(E, a, P("g")), false);
  assert.equal(peutAutoriser(E, a, P("d")), true);
  assert.equal(peutAutoriser(E, a, P("x")), false);
  assert.equal(E.informationManque, true);
  assert.ok(E.pieces.includes(INFORMATION));
  const b = { ...a, lien: "cabinet" };
  assert.equal(quiAutorise(exigences(r, b), b, roleDe), "la gérante");
  assert.deepEqual(
    ["g", "d", "x"].map((u) => peutAutoriser(exigences(r, b), b, P(u))),
    [true, false, false],
  );
  const c = { ...a, saisiPar: "g", lien: "C2" };
  assert.equal(peutAutoriser(exigences(r, c), c, P("d")), false);
  assert.equal(exigences(r, { ...a, lienDetail: "" }).blocages.length, 1);
  assert.equal(exigences(r, { ...a, bailleur: "" }).informationManque, false);
});
test("une contestation sans réponse retient la commande", () => {
  assert.equal(contestationsOuvertes({}).length, 0);
  assert.equal(contestationsOuvertes({ contestations: [{ objet: "x" }, { objet: "y", reponse: "z" }] }).length, 1);
});
test("décharge : espèces, mobile money, ou bailleur qui la demande", () => {
  assert.equal(dechargeRequise({ mode: "Virement" }), false);
  assert.equal(dechargeRequise({ mode: "Chèque" }, { decharge: false }), false);
  assert.equal(dechargeRequise({ mode: "Virement" }, { decharge: true }), true);
  assert.equal(dechargeRequise({ mode: "Mobile money" }), true);
  const pr = { statut: "Validé" },
    f = { id: "f", type: "fournisseur", ht: 100, tva: 0 },
    ops = [{ facture: "f", sens: "decaissement", montant: 100, statut: "Validée" }];
  assert.equal(etape(pr, f, ops, {}, false).cle, "fini");
  assert.equal(etape(pr, f, ops, {}).cle, "decharge");
});
test("budget collé : codes, montants avec espaces, titres et totaux ignorés", () => {
  const { lignes, ignorees } = lireBudget(
    "Code\tLigne\tMontant\n1\tHonoraires\t\n1.1\tChef de mission\t3 000 000\n2.1;Transport;80000,00\n\tTotal\t3 080 000\nTotal général\t\t3 080 000",
  );
  assert.deepEqual(lignes, [
    { code: "1.1", lib: "Chef de mission", montant: 3000000 },
    { code: "2.1", lib: "Transport", montant: 80000 },
  ]);
  assert.equal(ignorees.length, 4);
});
const D = {
  achats: [{ id: "a", projet: "Alpha", ligne: "2", pieces: { [PV]: { ref: "PV 1" }, Facture: { ref: "F" } } }],
  factures: [
    { id: "f1", numero: "F1", achat: "a", tiers: "Papeterie", projet: "Alpha", piece: "Classeur 3" },
    { id: "p_m", numero: "F2", prestation: "m", tiers: "Coach", projet: "Alpha" },
  ],
  prestations: [{ id: "m", prestataire: "c", rapport: { ref: "R1" } }],
  prestataires: [{ id: "c", ligne: "1" }],
  ops: [
    { id: "1", date: "2026-09-30", sens: "decaissement", montant: 50, statut: "Validée", facture: "p_m" },
    { id: "2", date: "2026-10-05", sens: "decaissement", montant: 30, statut: "Validée", facture: "f1" },
    { id: "3", date: "2026-10-06", sens: "encaissement", montant: 30, statut: "Validée", facture: "f1", annule: "2" },
    { id: "4", date: "2026-11-02", sens: "decaissement", montant: 7, statut: "Validée", projet: "alpha", menue: true },
    { id: "5", date: "2026-11-03", sens: "decaissement", montant: 9, statut: "À valider", projet: "Alpha" },
    { id: "6", date: "2026-11-04", sens: "virement", montant: 9, statut: "Validée", projet: "Alpha" },
    { id: "7", date: "2026-11-05", sens: "encaissement", montant: 900, statut: "Validée", projet: "Alpha" },
    { id: "8", date: "2027-01-02", sens: "decaissement", montant: 11, statut: "Validée", projet: "Alpha" },
    { id: "9", date: "2026-11-06", sens: "decaissement", montant: 13, statut: "Validée", projet: "Beta" },
  ],
};
test("dossier : dépenses payées du projet, leur ligne et leurs pièces", () => {
  const X = depenses(D, "Alpha", "2026-12-31");
  assert.deepEqual(
    X.map((x) => [x.o.id, x.montant, x.ligne, x.manque]),
    [
      ["1", 50, "1", false],
      ["2", 30, "2", false],
      ["3", -30, "2", false],
      ["4", 7, "", true],
    ],
  );
  assert.equal(ligneDe({ ...D.ops[1], ligne: "3" }, D), "3");
  assert.deepEqual(preuves(D.ops[1], D), [
    ["Facture F1", "Classeur 3"],
    [PV, "PV 1"],
  ]);
});
test("dossier : décompte dans la forme du budget, dépenses sans ligne à part", () => {
  const b = {
      projet: "Alpha",
      lignes: [
        { code: "1", lib: "Honoraires", montant: 100 },
        { code: "2", lib: "Achats", montant: 40 },
      ],
    },
    d = decompte(b, depenses(D, "Alpha", "2026-12-31"), "2026-10-01");
  assert.deepEqual(
    d.lignes.map((l) => [l.avant, l.periode, l.cumul, l.solde]),
    [
      [50, 0, 50, 50],
      [0, 0, 0, 40],
    ],
  );
  assert.deepEqual(d.hors, { avant: 0, periode: 7, cumul: 7 });
  assert.deepEqual(d.total, { montant: 140, avant: 50, periode: 7, cumul: 57, solde: 83 });
});
test("trimestre précédent", () => {
  assert.deepEqual(trimestrePrecedent("2027-01-10"), ["2026-10-01", "2026-12-31"]);
  assert.deepEqual(trimestrePrecedent("2026-12-25"), ["2026-07-01", "2026-09-30"]);
  assert.deepEqual(trimestrePrecedent("2026-05-31"), ["2026-01-01", "2026-03-31"]);
});
test("dossier : un remboursement du fournisseur vient en moins ; une facture client n'est pas une dépense", () => {
  const V = { statut: "Validée", date: "2026-10-01", projet: "P" },
    X = depenses(
      {
        factures: [
          { id: "f", numero: "1", type: "fournisseur" },
          { id: "c", numero: "2", type: "client" },
        ],
        ops: [
          { ...V, id: "1", sens: "decaissement", montant: 100, facture: "f" },
          { ...V, id: "2", sens: "encaissement", montant: 40, facture: "f" },
          { ...V, id: "3", sens: "encaissement", montant: 900, facture: "c" },
          { ...V, id: "4", sens: "decaissement", montant: 9, annule: "5" },
        ],
      },
      "p",
      "2026-12-31",
    );
  assert.deepEqual(
    X.map((x) => x.montant),
    [100, -40],
  );
});
test("budget collé : un intitulé garde son point-virgule quand les colonnes sont tabulées", () => {
  assert.deepEqual(lireBudget("1\tTransport ; carburant\t500").lignes, [
    { code: "1", lib: "Transport ; carburant", montant: 500 },
  ]);
});
test("rapprochement : la date du relevé compte, et un virement se pointe sur chaque compte", () => {
  const c = { id: "a", solde: 1000, du: "2026-11-01" },
    b = { id: "b", solde: 0, du: "2026-11-01" },
    ops = [
      { statut: "Validée", date: "2026-11-20", sens: "decaissement", compte: "a", montant: 7, pointeLe: "2026-12-31" },
      {
        statut: "Validée",
        date: "2026-11-30",
        sens: "virement",
        compte: "a",
        vers: "b",
        montant: 100,
        pointeLe: "2026-11-30",
      },
    ];
  assert.equal(solde(c, ops, "2026-11-30", true), 900);
  assert.equal(solde(c, ops, "2026-12-31", true), 893);
  assert.equal(solde(b, ops, "2026-12-31", true), 0);
  assert.equal(solde(b, ops, "2026-12-31"), 100);
});
