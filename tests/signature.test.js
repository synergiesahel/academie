/*
 * Signature de la gérante (migration supabase/migrations/20261220160000_signature_validation.sql) :
 * blocs signature des documents, remplacement à la validation, délégation en cours, documents en
 * attente. Les droits de la base sont testés dans Postgres par supabase/tests/lancer.sh
 * (cibles L21, L30 à L33, E12, E24 à E38, scénarios P01 à P27).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { todayIso } from "../src/core/format.js";
import {
  aUnBloc,
  apposer,
  blocSignature,
  delegationActive,
  documentsEnAttente,
  maDelegation,
  maValidation,
  setSigImg,
} from "../src/core/signature.js";
import { S } from "../src/core/state.js";

const o = { nom: "Synergie Sahel", representant: "Mme Gérante Fictive", qualite: "Gérante", ville: "N'Djamena" };
const IMG = "data:image/png;base64,iVBORw0KGgoFAUX";
const doc = `<p>Attestation</p><div class="signer">${blocSignature(o)}</div><table><tr><td>${blocSignature(o, "contrat")}</td></tr></table><p>${blocSignature(o, "lettre")}</p>`;
const jour = (n) => {
  const d = new Date(todayIso() + "T12:00:00");
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

test("un document en attente porte le nom de la gérante, sans image ni mention", () => {
  assert.ok(aUnBloc(doc));
  assert.match(doc, /Mme Gérante Fictive/);
  assert.doesNotMatch(doc, /<img|par délégation/);
});

test("validée par la gérante : chaque bloc reçoit l'image, rien d'autre ne change", () => {
  const h = apposer(doc, o, { delegation: false, image: IMG });
  assert.equal(h.split(IMG).length - 1, 3);
  assert.doesNotMatch(h, /par délégation/);
  assert.equal(
    h.replace(/<!--sig:\w+-->[\s\S]*?<!--\/sig-->/g, ""),
    doc.replace(/<!--sig:\w+-->[\s\S]*?<!--\/sig-->/g, ""),
  );
});

test("validée par délégation : mention, nom et fonction de la personne déléguée, sans image si non permise", () => {
  const h = apposer(doc, o, { delegation: true, nom: "Personne <Déléguée>", fonction: "Directrice", image: null });
  assert.equal(h.split("Pour la gérante et par délégation").length - 1, 3);
  assert.match(h, /Personne &lt;Déléguée&gt;/);
  assert.doesNotMatch(h, /<img|Mme Gérante Fictive/);
});

test("délégation en cours, prévue, terminée ou révoquée", () => {
  S.uid = "u-delegue";
  S.delegations = {
    a: { uid: "u-delegue", nom: "D", fonction: "F", debut: jour(-1), fin: jour(5), image: true, creeLe: "2" },
  };
  assert.equal(maDelegation().id, "a");
  setSigImg(IMG);
  assert.deepEqual(maValidation(false), { delegation: true, nom: "D", fonction: "F", image: IMG });
  S.delegations.a.image = false;
  assert.equal(maValidation(false).image, null);
  S.delegations = { b: { uid: "u-delegue", debut: jour(2), fin: jour(9), creeLe: "3" } };
  assert.equal(maDelegation(), null, "prévue, pas encore en cours");
  assert.equal(delegationActive().id, "b");
  S.delegations = { c: { uid: "u-delegue", debut: jour(-9), fin: jour(-1), creeLe: "1" } };
  assert.equal(maDelegation(), null, "terminée");
  assert.equal(delegationActive(), null);
  S.delegations = {
    d: { uid: "u-delegue", debut: jour(-1), fin: jour(5), revoqueLe: "2026-12-20T10:00:00Z", creeLe: "4" },
  };
  assert.equal(maDelegation(), null, "révoquée");
  S.delegations = { e: { uid: "autre", debut: jour(-1), fin: jour(5), creeLe: "5" } };
  assert.equal(maDelegation(), null, "délégation d'une autre personne");
  assert.equal(maValidation(false), null);
  assert.equal(maValidation(true).delegation, false, "la gérante valide toujours");
});

test("documents en attente, du plus ancien au plus récent", () => {
  S.edites = {
    x: { ref: "SS/RH/2026/002", statut: "attente", prepare: { at: "2026-12-20T10:00:00Z" } },
    y: { ref: "SS/RH/2026/001", statut: "attente", prepare: { at: "2026-12-19T10:00:00Z" } },
    z: { ref: "SS/RH/2026/003", statut: "valide", prepare: { at: "2026-12-18T10:00:00Z" } },
  };
  assert.deepEqual(
    documentsEnAttente().map((e) => e.ref),
    ["SS/RH/2026/001", "SS/RH/2026/002"],
  );
});

/* Règle de academie_prive.controler_blocs, relue dans la migration : hors image permise, un bloc soumis ou
   validé par la gérante ne contient que ces balises. */
const sql = readFileSync(
  new URL("../supabase/migrations/20261220160000_signature_validation.sql", import.meta.url),
  "utf8",
);

test("la base accepte chaque bloc soumis, puis validé par la gérante", () => {
  const permises = new RegExp(sql.match(/regexp_replace\(t, '(<\/\?\(b\|[^']+)'/)[1], "g");
  for (const style of ["attestation", "contrat", "lettre"])
    for (const v of [null, { delegation: false, image: IMG }, { delegation: false, image: null }]) {
      const bloc = blocSignature(o, style, v)
        .replace(/<!--.*?-->/g, "")
        .replace(`<img class="sg" src="${IMG}" alt="Signature">`, "")
        .replace(permises, "");
      assert.doesNotMatch(bloc, /<|data:/, `${style}, ${v ? "validé" : "soumis"}`);
    }
});

test("par délégation, le bloc est celui que la base recompose", () => {
  const corps = sql.slice(sql.indexOf("academie_prive.bloc_delegation(p_style text"));
  const attendu = (style, image) => {
    const branche = style === "attestation" ? "else" : `when '${style}' then`,
      debut = corps.indexOf(branche) + branche.length,
      texte = corps.slice(debut, corps.slice(debut).search(/\n {4}(when|else)|\n {2}end/) + debut);
    return texte
      .replace(/coalesce\('(.*?)' \|\| p_img \|\| '(.*?)', '(.*?)'\)/, (_, a, b, vide) =>
        image ? `'${a}${image}${b}'` : `'${vide}'`,
      )
      .replace("academie_prive.echapper(p_nom)", "'Déléguée'")
      .replace("academie_prive.echapper(p_fonction)", "'Directrice'")
      .match(/'([^']*)'/g)
      .map((x) => x.slice(1, -1))
      .join("");
  };
  for (const style of ["attestation", "contrat", "lettre"])
    for (const image of [null, IMG])
      assert.equal(
        blocSignature(o, style, { delegation: true, nom: "Déléguée", fonction: "Directrice", image }),
        `<!--sig:${style}-->${attendu(style, image)}<!--/sig-->`,
      );
});
