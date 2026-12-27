/*
 * Polices des documents édités : les documents validés gardent l'adresse de
 * leurs polices (public/polices). Chaque fichier cité par le modèle doit exister,
 * sous le même nom, avec sa licence.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";

const modele = readFileSync(new URL("../src/modules/documents/generation.js", import.meta.url), "utf8");
const dossier = new URL("../public/polices/", import.meta.url);

test("chaque police citée par le modèle de document est publiée", () => {
  const faces = [...modele.matchAll(/\["([a-z-]+)", "(normal|italic)", (?:ETENDU|"")\]/g)].map((m) => m[1]);
  assert.deepEqual(faces, ["romain-ext", "romain", "italique-ext", "italique"]);
  /* Source Serif 4 reste publiée : les documents validés avant janvier 2027 la citent. */
  const anciennes = ["regular", "italique", "demi-gras", "demi-gras-italique"].map((f) => `source-serif-4-${f}`);
  for (const f of [...faces.map((x) => `plus-jakarta-sans-${x}`), ...anciennes]) {
    const u = new URL(`${f}.woff2`, dossier);
    assert.ok(existsSync(u), `police absente : ${f}`);
    assert.equal(readFileSync(u).subarray(0, 4).toString("latin1"), "wOF2", `${f} n'est pas un fichier WOFF2`);
    assert.ok(statSync(u).size < 120_000, `${f} trop lourde`);
  }
});

test("la licence SIL Open Font License accompagne les polices", () => {
  for (const f of ["OFL-source-serif-4.txt", "OFL-plus-jakarta-sans.txt"])
    assert.match(readFileSync(new URL(f, dossier), "utf8"), /SIL Open Font License, Version 1\.1/i);
});

test("une seule famille dans le modèle : plus d'Arial ni de majuscules forcées sur le nom", () => {
  const shell = modele.slice(modele.indexOf("export function docShell"), modele.indexOf("export const titre"));
  assert.doesNotMatch(shell, /Arial|Helvetica/);
  assert.doesNotMatch(modele, /a\.nom\.toUpperCase\(\)/);
});
