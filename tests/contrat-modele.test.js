/* Contrats : remplissage d'un modèle, règles qui bloquent la production. Modèles et personnes fictifs. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { champsManquants, identiteCabinet } from "../src/core/cabinet.js";
import { aUnBloc } from "../src/core/signature.js";
import { blocages, corps, depasse, valeurs } from "../src/modules/documents/contrat-modele.js";
import { MODELES_FICTIFS } from "./profils/modeles-fictifs.mjs";

const O = identiteCabinet({
  forme: "Association fictive",
  adresse: "Rue fictive",
  representant: "Mme Fictive",
  qualite: "Gérante",
});
const K = {
  type: "Contrat à durée déterminée",
  start: "2027-02-01",
  end: "2027-07-31",
  poste: "Chargé d'essai",
  lieu: "Ville fictive",
  essai: "10",
  preavis: 15,
  remuneration: 200000,
  periode: "mois",
};
const SAISIE = { categorie: "Catégorie fictive", nationalite: "tchadienne" };
function produire(cle, k = {}, saisie = {}, plus = {}) {
  const ctx = {
      k: { ...K, ...k },
      c: { nom: "Awa Essai", civ: "Mme" },
      o: O,
      aujourdhui: "2027-01-10",
      saisie: { ...SAISIE, ...saisie },
      ...plus,
    },
    m = MODELES_FICTIFS[cle],
    V = valeurs(cle, m, ctx),
    html = corps(m, V, ctx, { inclus: MODELES_FICTIFS });
  return { V, html, manque: champsManquants(html), regles: blocages(cle, V, ctx) };
}

test("CDD complet : rien ne manque, un bloc signature, l'annexe vierge n'en a pas", () => {
  const { html, manque, regles } = produire("cdd");
  assert.deepEqual(manque, []);
  assert.deepEqual(regles, []);
  assert.ok(aUnBloc(html));
  assert.equal(html.match(/<!--sig:contrat-->/g).length, 1);
  assert.match(html, /Pour Synergie Sahel<br>.*<b>Mme Fictive<\/b><br>Présidente/);
  assert.match(html, /née, de nationalité tchadienne\./);
  assert.match(html, /deux cent mille francs CFA \(200.000.FCFA\)\./);
  assert.match(html, /soit six mois\./);
  assert.match(html, /Sans visa\./, "six mois, nationalité tchadienne");
  assert.doesNotMatch(html, /\[\[|\]\]|\{\{|@|plus ,/);
  for (const b of ["table", "ul", "div", "tr", "p"])
    assert.equal(html.match(new RegExp(`<${b}[ >]`, "g")).length, html.split(`</${b}>`).length - 1, b);
});

test("clauses, primes et télétravail : présents seulement s'ils existent", () => {
  const sans = produire("cdd").html,
    avec = produire(
      "cdd",
      { clauses: "Clause <b>fictive</b>", regime: "Hybride", teleJours: "2" },
      { primes: "une prime" },
    );
  assert.doesNotMatch(sans, /Clauses particulières|Télétravail|, plus/);
  assert.match(avec.html, /Clauses particulières<\/h2><p>Clause &lt;b&gt;fictive&lt;\/b&gt;/);
  assert.match(avec.html, /Télétravail\s: 2 jours/);
  assert.match(avec.html, /, plus une prime\./);
});

test("un champ vide est nommé et bloque ; un champ sans objet n'est pas demandé", () => {
  assert.deepEqual(produire("cdd", { poste: "" }, { categorie: "" }).manque, [
    "poste (fiche contractuelle)",
    "catégorie et échelon",
  ]);
  assert.deepEqual(produire("cdd", {}, { terme: "Imprécis" }).manque, ["événement"]);
});

test("règles du CDD : durée, essai, visa, salaire au mois", () => {
  assert.match(produire("cdd", { end: "2029-02-01" }).regles.join(), /vingt-quatre mois/);
  assert.equal(produire("cdd", { end: "2029-01-31" }, { visa: "Obligatoire" }).regles.length, 0);
  assert.match(produire("cdd", { essai: 16 }).regles.join(), /15 jours ouvrables/);
  assert.match(produire("cdd", { essai: 9 }, { remplacement: "Oui" }).regles.join(), /8 jours ouvrables/);
  assert.match(produire("cdd", { end: "2027-08-01" }, { visa: "Dispensé" }).regles.join(), /visa de l'ONAPE/);
  assert.match(produire("cdd", {}, { nationalite: "fictive", visa: "Dispensé" }).regles.join(), /étrangère/);
  assert.equal(produire("cdd", { end: "2027-08-01" }).V.v.visa, "Obligatoire");
  assert.match(produire("cdd", { modePaie: "Par livrable" }).regles.join(), /se paie au mois/);
  assert.match(produire("cdd", {}, {}, { estSignataire: true }).regles.join(), /vice-présidente/);
});

test("avenant : avant le terme, une seule fois, vingt-quatre mois au plus", () => {
  const a = { renewedTo: "2028-01-31", decision: "Renouveler" };
  const ok = produire("avenant", a, {}, { contratInitial: { ref: "SS/RH/2027/001" } });
  assert.deepEqual([...ok.manque, ...ok.regles], []);
  assert.match(ok.html, /SS\/RH\/2027\/001, du 1<sup>er<\/sup> août 2027 au 31 janvier 2028, total douze mois/);
  assert.match(produire("avenant", a, {}, { aujourdhui: "2027-08-02" }).regles.join(), /terme du contrat est passé/);
  assert.match(produire("avenant", { ...a, historique: [{ type: K.type }] }).regles.join(), /une seule fois/);
  assert.match(produire("avenant", { renewedTo: "2029-03-31" }).regles.join(), /vingt-quatre mois/);
});

test("consultant : forfait par livrable, temps passé, jamais au mois", () => {
  const livrables = [{ lib: "Rapport", montant: 300000, echeance: "2027-03-15" }],
    forfait = { modePaie: "Par livrable", livrables };
  assert.match(produire("consultant").regles.join(), /pas au mois/);
  assert.deepEqual(produire("consultant", forfait).manque, ["livrable 1 : critères de validation"]);
  const ok = produire("consultant", forfait, { livrables: "Rapport ; Word, français ; 15/03/2027 ; 300 000" });
  assert.deepEqual([...ok.manque, ...ok.regles], []);
  assert.match(ok.html, /Forfait de trois cent mille francs CFA/);
  assert.equal(ok.html.split("Awa Essai").length - 1, 2, "son nom : sa signature et sa zone, pas celle du cabinet");
  assert.match(produire("consultant", forfait, { livrables: "R ; C ; 2027-03-15 ; 1" }).regles.join(), /la fiche 300/);
  const temps = produire(
    "consultant",
    { periode: "jour", remuneration: 50000 },
    { nbJours: "10", livrables: "R ; C ; 2027-03-15" },
  );
  assert.deepEqual([...temps.manque, ...temps.regles], []);
  assert.match(temps.html, /cinq cent mille francs CFA .* au plus/);
});

test("entreprise : le prix vient du bordereau, l'échéancier doit le payer en entier", () => {
  const s = {
    denomination: "Entreprise fictive",
    representantEntreprise: "M. Essai",
    bordereau: "Service ; jour ; 2 ; 100 000 ; 2027-03-01",
    montantTaxes: "10000",
    echeancier: "Unique ; réception ; 210000",
  };
  const ok = produire("prestation", {}, s);
  assert.deepEqual([...ok.manque, ...ok.regles], []);
  assert.match(ok.html, /deux cent mille francs CFA/);
  assert.match(
    produire("prestation", {}, { ...s, echeancier: "Unique ; réception ; 200000" }).regles.join(),
    /échéancier/,
  );
});

test("durée en mois : la fin de mois ne fait pas dépasser", () => {
  assert.equal(depasse("2027-02-01", "2027-07-31", 6), false);
  assert.equal(depasse("2027-02-01", "2027-08-01", 6), true);
  assert.equal(depasse("2027-01-31", "2027-07-30", 6), false);
  assert.equal(depasse("2026-08-31", "2027-02-28", 6), false);
  assert.equal(depasse("", "2027-02-28", 6), false);
});
