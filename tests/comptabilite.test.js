/* Comptabilité : calculs, règles d'achat et codes des documents (fonctions pures). */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  amorti,
  balance,
  csv,
  echeances,
  ecriturePaie,
  ecritures,
  parProjet,
  prevision,
  regle,
  reste,
  resultat,
  solde,
  totauxLignes,
  valeurNette,
} from "../src/modules/comptabilite/calculs.js";
import { achatRequis, categories, planDe, serviceRequis } from "../src/modules/comptabilite/plan-comptes.js";
import {
  biensDe,
  codeAuHasard,
  empreinte,
  exigences,
  lireCode,
  modeVaAvec,
  montantEnLettres,
  peutAutoriser,
  quiAutorise,
} from "../src/modules/comptabilite/regles-achats.js";
import { donneesFictives, lecteurFictif } from "./profils/donnees-fictives.mjs";

const V = { statut: "Validée" };
const D = {
  cfg: {
    comptes: [
      { id: "bq", nom: "Banque", num: "521", solde: 1000, du: "2026-01-01" },
      { id: "ca", nom: "Caisse", num: "571", solde: 0, du: "2026-01-01" },
    ],
  },
  ops: [
    { id: "1", ...V, date: "2026-01-10", sens: "encaissement", compte: "bq", montant: 500, facture: "f1" },
    {
      id: "2",
      ...V,
      date: "2026-01-12",
      sens: "virement",
      compte: "bq",
      vers: "ca",
      montant: 200,
      pointeLe: "2026-01-31",
    },
    { id: "3", ...V, date: "2026-02-01", sens: "decaissement", compte: "ca", montant: 50, categorie: "622" },
    {
      id: "4",
      statut: "À valider",
      date: "2026-02-02",
      sens: "decaissement",
      compte: "bq",
      montant: 900,
      facture: "f2",
    },
  ],
  factures: [
    {
      id: "f1",
      type: "client",
      numero: "A",
      tiers: "X",
      date: "2026-01-05",
      echeance: "2026-02-28",
      ht: 700,
      tva: 100,
      categorie: "706",
      projet: "P",
    },
    {
      id: "f2",
      type: "fournisseur",
      numero: "B",
      tiers: "Y",
      date: "2026-01-06",
      echeance: "2026-02-10",
      ht: 900,
      tva: 0,
      categorie: "2442",
    },
  ],
  manuelles: [],
  previsions: [],
  biens: [{ id: "b", nom: "PC", numero: "I", compte: "2442", valeur: 900, service: "2026-01-16", duree: 3 }],
};

test("un solde ne compte que les opérations validées, et le virement va d'un compte à l'autre", () => {
  assert.equal(solde(D.cfg.comptes[0], D.ops, "2026-12-31"), 1300);
  assert.equal(solde(D.cfg.comptes[1], D.ops, "2026-12-31"), 150);
  assert.equal(solde(D.cfg.comptes[0], D.ops, "2026-12-31", true), 800);
  assert.equal(solde(D.cfg.comptes[0], D.ops, "2025-12-31"), 0);
});
test("reste d'une facture : réglé, à valider, avoir", () => {
  assert.equal(reste(D.factures[0], D.ops), 300);
  assert.equal(reste(D.factures[1], D.ops), 900);
  assert.equal(reste(D.factures[1], D.ops, true), 0);
  const avoir = { id: "a", type: "client", ht: -100, tva: 0 };
  assert.equal(regle(avoir, [{ facture: "a", sens: "decaissement", montant: 100, ...V }]), -100);
});
test("chaque écriture est équilibrée, la balance et le résultat concordent", () => {
  const E = ecritures(D, "2026-12-31");
  for (const e of E) {
    const t = totauxLignes(e.lignes);
    assert.equal(t.debit, t.credit, e.id);
    for (const l of e.lignes) assert.match(l.compte, /^\d{2,8}$/, e.id);
  }
  const B = balance(E, "2026-01-01", "2026-12-31");
  assert.equal(
    B.reduce((s, c) => s + c.solde, 0),
    0,
  );
  assert.equal(B.find((c) => c.compte === "521").solde, 1300);
  const R = resultat(E, "2026-01-01", "2026-12-31");
  assert.equal(R.produits, 700);
  assert.equal(R.charges, 50 + amorti(D.biens[0], "2026-12-31"));
  assert.equal(parProjet(E, "2026-01-01", "2026-12-31")[0].marge, 700);
  /* L'année suivante, charges et produits passent au report à nouveau. */
  const B2 = balance(E, "2027-01-01", "2027-01-31");
  assert.equal(B2.find((c) => c.compte === "12").solde, -R.net);
  assert.ok(!B2.some((c) => /^[67]/.test(c.compte)));
});
test("amortissement : prorata du premier exercice, total exact, arrêt à la sortie", () => {
  const b = D.biens[0];
  assert.equal(amorti(b, "2026-01-15"), 0);
  assert.equal(amorti(b, "2026-12-31"), Math.round((900 * 345) / 1080));
  assert.equal(amorti(b, "2040-01-01"), 900);
  assert.equal(amorti({ ...b, duree: 0 }, "2040-01-01"), 0);
  const s = { ...b, sortie: { date: "2026-06-30", motif: "Don" } };
  assert.equal(amorti(s, "2030-01-01"), amorti(b, "2026-06-30"));
  assert.equal(valeurNette(s, "2026-06-30"), 0);
});
test("prévision : échéances, fin de mois, creux", () => {
  assert.deepEqual(echeances({ du: "2026-01-31", periode: "Chaque mois" }, "2026-02-01", "2026-04-30"), [
    "2026-02-28",
    "2026-03-31",
    "2026-04-30",
  ]);
  const P = prevision(D, "2026-02-05", 2);
  assert.equal(P.depart, 1450);
  assert.equal(P.mois[0].bas, 550);
  assert.equal(P.mois[1].fin, 850);
});
test("écriture de paie équilibrée, sans nom", () => {
  const e = ecriturePaie(
    [
      {
        mois: "2026-01",
        kind: "bulletin",
        statut: "Validé",
        irpp: 10,
        avance: 20,
        totals: { brut: 1000, ret: 65, net: 935, pat: 165 },
      },
      { mois: "2026-01", kind: "note", statut: "Produit", totals: { brut: 500, ret: 50, net: 450 } },
      { mois: "2026-01", kind: "bulletin", statut: "Brouillon", totals: { brut: 9, ret: 0, net: 9 } },
    ],
    "2026-01",
  );
  const t = totauxLignes(e.lignes);
  assert.equal(e.nb, 2);
  assert.equal(t.debit, t.credit);
});
test("export : point-virgule, guillemets, formule neutralisée", () => {
  assert.equal(csv([["a;b", '"', "=1+1", -5]]), '\ufeff"a;b";"""";\'=1+1;-5\r\n');
});
test("biens et consommables passent par la procédure d'achat ; les services aussi, sauf prestataire au mois", () => {
  for (const n of ["621", "624", "627", "632", "633", "634"]) assert.ok(serviceRequis(n) && !achatRequis(n), n);
  for (const n of ["622", "6051", "628", "631", "64", "422", "40111", ""]) assert.ok(!serviceRequis(n), n);
  for (const n of ["2442", "213", "6053", "6055", "601"]) assert.ok(achatRequis(n), n);
  for (const n of ["6051", "6052", "622", "422", "281", ""]) assert.ok(!achatRequis(n), n);
  assert.ok(planDe({})["28442"]);
  assert.ok(categories("decaissement", { plan: [{ num: "6181", nom: "X" }] }).some(([n]) => n === "6181"));
});

const regles = {
  paliers: [{ jusqua: 50, qui: "comptable" }, { jusqua: 200, qui: "direction" }, { qui: "gerante" }],
  especesMax: 50,
  offresDes: 500,
  offresNb: 3,
  pieces: ["Facture"],
  bailleurs: [
    { id: "b", nom: "B", modes: ["Virement", "Espèces"], offresDes: 100, offresNb: 2, pieces: ["Autocertification"] },
  ],
};
test("règles d'achat : la plus exigeante du cabinet et du bailleur", () => {
  assert.equal(exigences(regles, { montant: 50, mode: "Espèces" }).qui, "comptable");
  assert.equal(exigences(regles, { montant: 51, mode: "Virement" }).qui, "direction");
  assert.equal(exigences(regles, { montant: 201, mode: "Virement" }).qui, "gerante");
  assert.equal(exigences(undefined, { montant: 1, mode: "Virement" }).qui, "gerante");
  assert.equal(exigences(regles, { montant: 51, mode: "Espèces" }).blocages.length, 1);
  const a = { montant: 100, bailleur: "b", mode: "Virement", offres: [{ fournisseur: "x", montant: 100 }], retenue: 0 };
  const E = exigences(regles, a);
  assert.equal(E.offres, 2);
  assert.deepEqual(E.modes, ["Virement"]);
  assert.deepEqual(E.pieces, ["Facture", "Autocertification"]);
  assert.equal(E.blocages.length, 1);
  assert.equal(exigences(regles, { ...a, derogation: "seul fournisseur" }).derogation, true);
  const cher = { ...a, offres: [...a.offres, { fournisseur: "y", montant: 90 }] };
  assert.equal(exigences(regles, cher).blocages.length, 1);
  assert.equal(exigences(regles, { ...cher, justification: "délai" }).blocages.length, 0);
});
test("autorisation : jamais sa propre demande ; celle de la gérante revient à la direction ; dérogation réservée", () => {
  const a = { saisiPar: "u" },
    E = { qui: "comptable" },
    roleDe = (u) => (u === "g" ? "Gérante" : "");
  assert.equal(peutAutoriser(E, a, { uid: "u" }), false);
  assert.equal(peutAutoriser(E, a, { uid: "v" }), true);
  assert.equal(peutAutoriser({ qui: "direction" }, a, { uid: "v" }), false);
  assert.equal(peutAutoriser({ qui: "direction" }, a, { uid: "v", dirigeant: true }), true);
  assert.equal(peutAutoriser({ qui: "direction", derogation: true }, a, { uid: "v", dirigeant: true }), false);
  assert.equal(peutAutoriser({ qui: "gerante" }, a, { uid: "g", gerante: true }), true);
  assert.equal(peutAutoriser(E, a, { uid: "u", gerante: true, dirigeant: true }), false);
  const repris = { saisiPar: "v", auteurs: ["d", "v"] };
  assert.equal(peutAutoriser({ qui: "direction" }, repris, { uid: "d", dirigeant: true, roleDe }), false);
  assert.equal(peutAutoriser({ qui: "direction" }, repris, { uid: "g", dirigeant: true, gerante: true, roleDe }), true);
  const g = { saisiPar: "g" };
  assert.equal(peutAutoriser({ qui: "gerante" }, g, { uid: "d", dirigeant: true, roleDe }), true);
  assert.equal(peutAutoriser({ qui: "gerante", derogation: true }, g, { uid: "d", dirigeant: true, roleDe }), true);
  assert.equal(peutAutoriser({ qui: "gerante" }, g, { uid: "v", roleDe }), false);
  assert.equal(quiAutorise({ qui: "gerante" }, g, roleDe), "la direction");
});
test("mode de paiement et compte vont ensemble", () => {
  assert.ok(modeVaAvec("Virement", "5211"));
  assert.ok(!modeVaAvec("Espèces", "521"));
});
test("biens d'un achat : un par unité, total exact malgré l'arrondi", () => {
  const B = biensDe({ montant: 1000, lignes: [{ lib: "PC", qte: 3, pu: 300 }] });
  assert.equal(B.length, 3);
  assert.equal(
    B.reduce((s, b) => s + b.valeur, 0),
    1000,
  );
});
test("code des documents : au hasard, relu malgré la casse et les espaces", () => {
  const C = new Set(Array.from({ length: 500 }, () => codeAuHasard()));
  assert.equal(C.size, 500);
  for (const c of C) {
    assert.match(c, /^SS-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/);
    assert.equal(lireCode(" " + c.toLowerCase().replace(/-/g, " ")), c);
    assert.equal(lireCode(c.slice(3)), c);
  }
  assert.equal(lireCode("SS-0000-0000-0000"), "");
});
test("empreinte identique à celle de la base (SHA-256, UTF-8)", async () => {
  assert.equal(await empreinte("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});
test("montants en lettres", () => {
  for (const [n, t] of [
    [0, "zéro"],
    [21, "vingt et un"],
    [71, "soixante et onze"],
    [80, "quatre-vingts"],
    [81, "quatre-vingt-un"],
    [91, "quatre-vingt-onze"],
    [99, "quatre-vingt-dix-neuf"],
    [200, "deux cents"],
    [80000, "quatre-vingt mille"],
    [200000, "deux cent mille"],
    [1250300, "un million deux cent cinquante mille trois cents"],
    [200000000, "deux cents millions"],
  ])
    assert.equal(montantEnLettres(n), t);
});
test("la comptabilité se lit avec la section ou un rôle de direction, pas avec RH seul", () => {
  const D = donneesFictives(),
    C = Object.keys(D).filter((p) =>
      /^(compta|tresorerie|factures|achats|pieces|immobilisations|previsions|prestataires|prestations)\//.test(p),
    );
  assert.ok(C.length > 30);
  const lit = (role) => C.filter((p) => lecteurFictif(D, role).peutLire(p, D[p])).length;
  assert.equal(lit("Gérante"), C.length);
  assert.equal(lit("Direction"), C.length);
  assert.equal(lit("RH et support"), C.length);
  assert.equal(lit("Associate"), 0);
  D["acces/youssouf-demo-exemple-org"].sections = [];
  assert.equal(lit("RH et support"), 0);
});
