/*
 * Export des documents validés : polices incrustées dans le fichier remis,
 * nom de fichier, et modèle commun à tous les documents édités.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { incrusterPolices, nomFichier, policesCitees } from "../src/modules/documents/export.js";
import { champsManquants } from "../src/core/cabinet.js";
import { dateDoc } from "../src/core/format.js";

const DOC = `<style>@font-face{font-family:"Source Serif 4";src:url("https://academie.synergiesahel.org/polices/source-serif-4-regular.woff2") format("woff2")}
@font-face{font-family:"Source Serif 4";font-weight:600;src:url("http://127.0.0.1:4173/recette/polices/source-serif-4-demi-gras.woff2") format("woff2")}
@font-face{font-family:"Source Serif 4";font-style:italic;src:url('/polices/source-serif-4-italique.woff2') format("woff2")}</style><p>Texte url(/polices/autre.woff2)</p>`;

test("les polices du modèle sont repérées quelle que soit l'origine du document", () => {
  assert.deepEqual(policesCitees(DOC), [
    "source-serif-4-regular.woff2",
    "source-serif-4-demi-gras.woff2",
    "source-serif-4-italique.woff2",
  ]);
  assert.deepEqual(policesCitees(""), []);
});

test("incrustation : chaque police connue devient une adresse data:, les autres restent", () => {
  const h = incrusterPolices(DOC, {
    "source-serif-4-regular.woff2": "data:font/woff2;base64,AAA",
    "source-serif-4-demi-gras.woff2": "data:font/woff2;base64,BBB",
  });
  assert.match(h, /url\("data:font\/woff2;base64,AAA"\)/);
  assert.match(h, /url\("data:font\/woff2;base64,BBB"\)/);
  assert.doesNotMatch(h, /academie\.synergiesahel\.org\/polices/);
  assert.doesNotMatch(h, /127\.0\.0\.1/);
  assert.match(h, /url\('\/polices\/source-serif-4-italique\.woff2'\)/, "police non chargée : adresse gardée");
  assert.match(h, /<p>Texte url\(\/polices\/autre\.woff2\)<\/p>/, "le texte du document n'est pas touché");
});

test("nom de fichier lisible, sans caractère refusé", () => {
  assert.equal(
    nomFichier("Attestation de stage – Mme Achta Démo – SS-RH-2026-001", "pdf"),
    "Attestation_de_stage-Mme_Achta_Démo-SS-RH-2026-001.pdf",
  );
  assert.equal(nomFichier("Bulletin de paie décembre 2026 – C04"), "Bulletin_de_paie_décembre_2026-C04");
  assert.equal(nomFichier('a/b\\c:d*e?"f<g>h|', "html"), "abcdefgh.html");
  assert.equal(nomFichier("", "html"), "Document.html");
  assert.equal(nomFichier("Lettre d'offre – Mme Fatimé Démo", "pdf"), "Lettre_d_offre-Mme_Fatimé_Démo.pdf");
});

test("tous les documents édités suivent le modèle : ni soulignés à remplir, ni styles en ligne, dates en lettres", () => {
  const sources = [
    "../src/modules/documents/generation.js",
    "../src/modules/documents/paie.js",
    "../src/modules/talents/recrutement.js",
  ].map((f) => readFileSync(new URL(f, import.meta.url), "utf8"));
  const corps = sources.map((s) => {
    /* Gabarits des documents seulement : ce qui est passé à docShell, titre ou signBlock. */
    const m = [...s.matchAll(/(?:body|const body) = `[\s\S]*?`;/g)].map((x) => x[0]).join("\n");
    return m;
  });
  for (const c of corps) {
    assert.ok(c.length > 100);
    assert.doesNotMatch(c, /_{4,}/, "ligne à remplir en soulignés");
    assert.doesNotMatch(c, /style="/, "style en ligne dans un document");
    assert.doesNotMatch(c, /\bfr\(/, "date en chiffres dans un document");
    assert.doesNotMatch(c, /toUpperCase\(\)/, "titre forcé en capitales");
  }
});

test("une date vide reste une information manquante qui bloque le document", () => {
  assert.equal(champsManquants(`<p>le ${dateDoc("", "date de fin")}</p>`).length, 1);
  assert.equal(champsManquants(`<p>le ${dateDoc("2026-07-01")}</p>`).length, 0);
});
