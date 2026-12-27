/*
 * Texte des attestations et certificats (src/modules/documents/textes.js) : formule courte,
 * poste cité une seule fois, durée en mois en toutes lettres, aucune marque hors des champs manquants.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { champsManquants, dureeEnMois, enLettres } from "../src/core/cabinet.js";
import { texteAttestation, texteRecommandation } from "../src/modules/documents/textes.js";

const texte = (a) =>
  texteAttestation(a, "Synergie Sahel")
    .paragraphes.join(" ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ");
const compte = (t, mot) => t.split(mot).length - 1;

test("nombres en toutes lettres", () => {
  assert.deepEqual([1, 6, 17, 21, 31, 61, 71, 80, 81, 99, 100].map(enLettres), [
    "un",
    "six",
    "dix-sept",
    "vingt et un",
    "trente et un",
    "soixante et un",
    "soixante et onze",
    "quatre-vingts",
    "quatre-vingt-un",
    "quatre-vingt-dix-neuf",
    "100",
  ]);
});

test("durée en mois, avec les jours restants", () => {
  assert.equal(dureeEnMois("2026-07-01", "2026-12-31"), "six mois");
  assert.equal(dureeEnMois("2026-07-15", "2026-10-14"), "trois mois");
  assert.equal(dureeEnMois("2026-07-01", "2026-12-15"), "cinq mois et quinze jours");
  assert.equal(dureeEnMois("2025-03-01", "2026-08-31"), "dix-huit mois");
  assert.equal(dureeEnMois("2026-03-01", "2026-03-20"), "vingt jours");
  assert.equal(dureeEnMois("2026-03-05", "2026-03-05"), "un jour");
  assert.equal(dureeEnMois("2026-12-31", "2026-07-01"), "");
  assert.equal(dureeEnMois("", "2026-07-01"), "");
  assert.equal(dureeEnMois("2026-03-31", "2026-04-30"), "un mois");
  assert.equal(dureeEnMois("2025-08-31", "2026-02-28"), "six mois");
  assert.equal(dureeEnMois("2019-03-01", "2027-07-31"), "huit ans et cinq mois");
  assert.equal(dureeEnMois("2024-01-01", "2026-01-03"), "deux ans et trois jours");
  assert.equal(dureeEnMois("2024-01-01", "2026-02-03"), "deux ans, un mois et trois jours");
});

test("stage : une phrase, durée en mois, poste une seule fois, année une seule fois", () => {
  const t = texte({
    type: "stage",
    civ: "Mme",
    nom: "Achta Démo",
    fonction: "Chargée d'appui",
    dept: "Programmes",
    start: "2026-07-01",
    end: "2026-12-31",
  });
  assert.match(
    t,
    /^Synergie Sahel atteste que Mme Achta Démo a effectué un stage de six mois en qualité de Chargée d&#39;appui au département Programmes, du 1er juillet au 31 décembre 2026\./,
  );
  assert.equal(compte(t, "Chargée"), 1);
  assert.equal(compte(t, "2026"), 1);
  assert.doesNotMatch(t, /\(0|\[|—/);
});

test("stage : « Stagiaire » seul n'est pas répété, une durée saisie prime", () => {
  const t = texte({
    type: "stage",
    civ: "M.",
    nom: "X",
    fonction: "Stagiaire",
    start: "2025-11-01",
    end: "2026-03-31",
    duree: "cinq mois",
  });
  assert.match(t, /a effectué un stage de cinq mois, du 1er novembre 2025 au 31 mars 2026\./);
  assert.doesNotMatch(t, /qualité/);
});

test("travail, certificat et formation : poste cité une seule fois", () => {
  const base = {
    civ: "Mme",
    nom: "Y",
    fonction: "Senior Associate",
    dept: "Études",
    start: "2025-03-01",
    end: "2026-08-31",
    contrat: "Contrat de consultant",
  };
  const tr = texte({ ...base, type: "travail" });
  assert.match(
    tr,
    /est employée depuis le 1er mars 2025 en qualité de Senior Associate au département Études, dans le cadre d'un contrat de consultant qui court jusqu'au 31 août 2026\./,
  );
  const ce = texte({ ...base, type: "certificat" });
  assert.match(
    ce,
    /^Synergie Sahel certifie que Mme Y a été employée en qualité de Senior Associate du 1er mars 2025 au 31 août 2026, soit dix-huit mois, et quitte le cabinet libre de tout engagement\. Ce certificat/,
  );
  const fo = texte({
    ...base,
    type: "formation",
    parcours: "Associate",
    start: "2026-01-01",
    end: "2026-06-30",
    bilan: "Bilan.",
  });
  assert.match(
    fo,
    /a suivi le parcours de formation interne Associate de l'Académie Synergie Sahel, du 1er janvier au 30 juin 2026, soit six mois, à raison de deux jours par mois\. Bilan\./,
  );
  for (const t of [tr, ce, fo]) assert.equal(compte(t, "Senior Associate"), t === fo ? 0 : 1);
});

test("une donnée manquante reste une marque qui bloque la production", () => {
  const { paragraphes } = texteAttestation(
    { type: "stage", civ: "M.", nom: "Z", start: "2026-01-01" },
    "Synergie Sahel",
  );
  assert.deepEqual(champsManquants(paragraphes.join(" ")), ["durée du stage", "date de fin"]);
});

test("élisions, intitulé de stage, sigle de contrat, période d'un jour", () => {
  const t1 = texte({
    type: "stage",
    civ: "M.",
    nom: "A",
    fonction: "Stagiaire – Analyste",
    start: "2026-01-01",
    end: "2026-02-15",
  });
  assert.match(t1, /un stage d'un mois et quinze jours en qualité d'Analyste, du/);
  const t2 = texte({ type: "stage", civ: "M.", nom: "A", start: "2025-01-01", end: "2025-11-30" });
  assert.match(t2, /un stage de onze mois, du/);
  const t3 = texte({
    type: "travail",
    civ: "M.",
    nom: "A",
    fonction: "Associate",
    start: "2025-01-01",
    contrat: "CDD",
    end: "2026-06-30",
  });
  assert.match(t3, /en qualité d'Associate, dans le cadre d'un CDD qui court jusqu'au 30 juin 2026\./);
  const t4 = texte({ type: "travail", civ: "M.", nom: "A", start: "2025-01-01", end: "2026-06-30" });
  assert.match(t4, /depuis le 1er janvier 2025, et ce jusqu'au 30 juin 2026\./);
  const t5 = texte({
    type: "formation",
    civ: "M.",
    nom: "A",
    parcours: "Associate",
    start: "2026-01-05",
    end: "2026-01-05",
  });
  assert.match(t5, /Synergie Sahel, le 5 janvier 2026, soit un jour,/);
});

test("recommandation : faits saisis, période ouverte ou close, appréciation obligatoire", () => {
  const base = { civ: "M.", nom: "Démo Fictif", fonction: "Associate", start: "2026-01-01" };
  const net = (r) =>
    [r.objet, ...r.paragraphes]
      .join(" ")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/g, " ");
  const t = net(
    texteRecommandation(
      { ...base, end: "2026-06-30", cadre: "du projet Fictif", motif: "le Prix Démo", appreciation: "Un.\nDeux." },
      "Synergie Sahel",
    ),
  );
  assert.match(t, /^Objet : recommandation de M\. Démo Fictif pour le Prix Démo Madame, Monsieur,/);
  assert.match(
    t,
    /a travaillé avec Synergie Sahel en qualité d'Associate, dans le cadre du projet Fictif, du 1er janvier au 30 juin 2026\. Un\. Deux\. Nous/,
  );
  assert.match(
    net(texteRecommandation({ ...base, appreciation: "Un." }, "SS")),
    /travaille avec SS .* depuis le 1er janvier 2026/,
  );
  assert.deepEqual(champsManquants(net(texteRecommandation(base, "SS"))), ["faits constatés (appréciation)"]);
});
