/*
 * Données des documents édités (attestations, contrats, avenants, lettres,
 * bulletins) : identité du cabinet reprise de l'Académie, signataire par défaut,
 * département, durée en mois, ordinal du premier jour et blocage des champs manquants.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cssTexte,
  CABINET,
  champsManquants,
  departementDe,
  identiteCabinet,
  manque,
  moisEntiers,
  signataireParDefaut,
} from "../src/core/cabinet.js";
import { dateDoc, longDate } from "../src/core/format.js";

const TEAM = [
  { id: "C01", civ: "Mme", nom: "Kadidja Kadi KRIGA", bureau: "Bureau de la Gérante" },
  { id: "C02", civ: "M.", nom: "Ibrahim Kabo Gari", bureau: "Responsable stratégie et partenariats" },
];
const ANNU = { u1: { cid: "C01", role: "Gérante", actif: true }, u2: { cid: "C02", role: "Direction", actif: true } };

test("identité vide : cabinet, ville et signataire repris de l'Académie", () => {
  const o = identiteCabinet(undefined, { annu: ANNU, acces: {}, team: TEAM });
  assert.equal(o.nom, CABINET.nom);
  assert.equal(o.ville, CABINET.ville);
  assert.equal(o.representant, "Mme Kadidja Kadi KRIGA");
  assert.equal(o.qualite, "Gérante");
  assert.deepEqual(champsManquants([o.nom, o.ville, o.representant, o.qualite].join(" ")), []);
  /* Forme et adresse ne se devinent pas : elles restent à saisir. */
  assert.deepEqual(champsManquants([o.forme, o.adresse].join(" ")), [
    "forme et immatriculation du cabinet",
    "adresse du cabinet",
  ]);
});

test("l'identité enregistrée prime, et un signataire saisi n'est jamais mélangé avec celui de l'Académie", () => {
  const o = identiteCabinet(
    { nom: "Synergie Sahel SARL", ville: "Abéché", representant: "M. Paul X" },
    { annu: ANNU, team: TEAM },
  );
  assert.equal(o.nom, "Synergie Sahel SARL");
  assert.equal(o.ville, "Abéché");
  assert.equal(o.representant, "M. Paul X");
  assert.deepEqual(champsManquants(o.qualite), ["fonction du signataire"]);
});

test("signataire : gérante active de l'annuaire ou des accès, sinon aucun", () => {
  assert.equal(
    signataireParDefaut({ acces: { a: { cid: "C01", role: "Gérante", actif: "true" } }, team: TEAM }).cid,
    "C01",
  );
  assert.equal(signataireParDefaut({ annu: { u1: { cid: "C01", role: "Gérante", actif: false } }, team: TEAM }), null);
  assert.equal(signataireParDefaut({ annu: { u2: ANNU.u2 }, team: TEAM }), null);
  const o = identiteCabinet({}, { annu: {}, team: TEAM });
  assert.deepEqual(champsManquants(`${o.representant} ${o.qualite}`), ["nom du signataire", "fonction du signataire"]);
});

test("département : le domaine du bureau, pas l'intitulé du poste du responsable", () => {
  assert.equal(departementDe("Responsable stratégie et partenariats"), "Stratégie et partenariats");
  assert.equal(departementDe("Responsable des programmes"), "Programmes");
  assert.equal(departementDe("Responsable des programmes numériques"), "Programmes numériques");
  assert.equal(departementDe("Responsable support"), "Support");
  assert.equal(departementDe("Bureau de la Gérante"), "Gérance");
  assert.equal(departementDe("Responsable de l'administration"), "Administration");
  assert.equal(departementDe("Autre bureau"), "Autre bureau");
  assert.equal(departementDe(""), "");
});

test("durée : mois entiers quand les dates tombent juste", () => {
  assert.equal(moisEntiers("2026-07-01", "2026-12-31"), 6);
  assert.equal(moisEntiers("2026-07-15", "2026-10-14"), 3);
  assert.equal(moisEntiers("2026-01-01", "2026-01-31"), 1);
  assert.equal(moisEntiers("2026-07-01", "2026-12-30"), null);
  assert.equal(moisEntiers("2026-01-31", "2026-02-28"), null);
  assert.equal(moisEntiers("2026-12-31", "2026-07-01"), null);
});

test("premier du mois : « 1er » en texte, en exposant dans un document", () => {
  assert.equal(longDate("2026-07-01"), "1er juillet 2026");
  assert.equal(dateDoc("2026-07-01"), "1<sup>er</sup> juillet 2026");
  assert.equal(dateDoc("2026-12-31"), "31 décembre 2026");
  assert.deepEqual(champsManquants(dateDoc("", "date de fin")), ["date de fin"]);
});

test("champs manquants : libellés sans doublon, apostrophe échappée relue", () => {
  const html = `${manque("ville de signature")} et ${manque("ville de signature")}, date d&#39;arrivée : [À compléter : date d&#39;arrivée]`;
  assert.deepEqual(champsManquants(html), ["ville de signature", "date d'arrivée"]);
  assert.deepEqual(champsManquants("[À compléter]"), ["champ sans libellé"]);
  assert.deepEqual(champsManquants("Rien ne manque."), []);
});

test("pied de page imprimé : une valeur saisie ne sort pas de la chaîne CSS", () => {
  const t = cssTexte("N'Djamena </style><script>x</script> \\ \" · é 3");
  assert.doesNotMatch(t, /[<>"']/);
  assert.equal(
    t.replace(/\\([0-9a-f]+) /g, (_, h) => String.fromCodePoint(parseInt(h, 16))),
    "N'Djamena </style><script>x</script> \\ \" · é 3",
  );
  assert.equal(cssTexte("Synergie Sahel"), "Synergie Sahel");
  assert.equal(cssTexte(null), "");
});
