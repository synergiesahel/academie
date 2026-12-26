/* Fiabilité des saisies : identifiants des nouveaux documents, chargement complet, règles de validation de la paie. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { lireDocuments } from "../src/auth/chargement.js";
import { contratAu } from "../src/core/contrat.js";
import { messageErreur } from "../src/core/errors.js";
import { prochainCid } from "../src/core/personnes.js";
import { clientSimule } from "./profils/client-simule.mjs";
import { estModifie, refusValidation, rouvrir } from "../src/modules/documents/regles-paie.js";

/* Faux client Supabase : store.js se charge hors de Vite et les écritures sont notées. */
const crochet = `export async function load(url, ctx, suite) {
  if (url.endsWith("/src/core/supabase.js"))
    return { format: "module", shortCircuit: true, source: "export const sb = () => globalThis.__client;" };
  return suite(url, ctx);
}`;
register("data:text/javascript," + encodeURIComponent(crochet));
const client = clientSimule();
const { ecrits } = client;
globalThis.__client = client;

test("chaque nouveau document reçoit son propre identifiant", async () => {
  const { markReady, use } = await import("../src/core/store.js");
  markReady();
  const db = await use("db");
  const a = db.collection("recrut").doc(),
    b = db.collection("recrut").doc();
  assert.match(a.id, /^[a-z0-9]{8,}$/);
  assert.notEqual(a.id, b.id);
  await a.set({ id: a.id });
  await b.set({ id: b.id });
  assert.deepEqual(ecrits, ["recrut/" + a.id, "recrut/" + b.id]);
  assert.equal(db.collection("recrut").doc("x1").id, "x1");
  assert.equal(db.doc("paie/C05_2026-12").id, "C05_2026-12");
});

test("l'enregistrement des paramètres conserve les réglages saisis ailleurs", () => {
  const src = readFileSync(new URL("../src/modules/administration/parametres.js", import.meta.url), "utf8");
  assert.match(src, /const st = \{[^}]*?\.\.\.S\.settings,/);
});

const page = (de, n) => Array.from({ length: n }, (_, i) => ({ path: `t/${de + i}`, data: { i } }));

test("chargement : toutes les pages, avec reprise d'une page refusée", async () => {
  let appels = 0;
  const docs = await lireDocuments(
    async (de) => {
      appels++;
      if (appels === 2) return { data: null, error: { message: "coupure" } };
      return { data: page(de, de === 0 ? 1000 : 5), error: null };
    },
    [0],
  );
  assert.equal(docs.length, 1005);
  assert.equal(appels, 3);
});

test("chargement : un échec répété n'ouvre pas sur des données partielles", async () => {
  await assert.rejects(
    lireDocuments(
      async (de) => (de ? { data: null, error: { message: "coupure" } } : { data: page(0, 1000), error: null }),
      [0, 0],
    ),
  );
});

const totals = { brut: 100, net: 90, ret: 10, pat: 5 };
const bulletin = { kind: "bulletin", mode: "Mensuel", base: 100, jours: "", gains: [], preparePar: "a", totals };

test("paie : une modification se voit au contenu ou aux totaux", () => {
  assert.equal(estModifie({ ...bulletin, jours: 0 }, totals, bulletin), false);
  assert.equal(estModifie({ ...bulletin, base: 200 }, totals, bulletin), true);
  assert.equal(estModifie(bulletin, { ...totals, net: 80 }, bulletin), true);
  assert.equal(estModifie(bulletin, totals, undefined), true);
});

test("paie : personne ne valide seul ce qu'il a préparé ou modifié, sauf la gérante", () => {
  const cas = { modifie: false, preparePar: "a", uid: "b", signataire: false };
  assert.equal(refusValidation(cas), "");
  assert.match(refusValidation({ ...cas, uid: "a" }), /Double validation/);
  assert.match(refusValidation({ ...cas, modifie: true }), /Enregistrez d'abord/);
  assert.match(refusValidation({ ...cas, preparePar: "" }), /Préparateur inconnu/);
  assert.equal(refusValidation({ ...cas, uid: "a", modifie: true, signataire: true }), "");
});

test("paie : un bulletin numéroté corrigé redevient un brouillon sans référence", () => {
  const x = rouvrir({ ...bulletin, statut: "Envoyé", ref: "R1", envoyeLe: "2026-12-20", validePar: "b" });
  assert.deepEqual([x.statut, x.ref, x.envoyeLe, x.validePar, x.refsRemplacees], ["Brouillon", "", "", "", ["R1"]]);
});

async function base() {
  const { D, fire, markReady, recevoir, use } = await import("../src/core/store.js");
  markReady();
  return { D, fire, recevoir, db: await use("db") };
}

test("écriture : la saisie d'une autre personne n'est pas effacée", async () => {
  const { D, recevoir, db } = await base();
  recevoir(client.ailleurs("rh/C01", { poste: "A" }));
  client.ailleurs("rh/C01", { poste: "B", lieu: "Moundou" });
  await assert.rejects(db.doc("rh/C01").set({ poste: "C" }), { code: "conflict" });
  assert.deepEqual(client.lignes["rh/C01"].data, { poste: "B", lieu: "Moundou" });
  assert.deepEqual(D["rh/C01"], { poste: "B", lieu: "Moundou" }, "la version récente est affichée");
  await db.doc("rh/C01").set({ poste: "C" });
  assert.deepEqual(client.lignes["rh/C01"].data, { poste: "C" });
});

test("écriture partielle : les champs des deux personnes sont gardés", async () => {
  const { recevoir, db } = await base();
  recevoir(client.ailleurs("suivi/u1", { actions: { a: { t: 1 } } }));
  client.ailleurs("suivi/u1", { actions: { a: { t: 1 }, b: { t: 2 } } });
  await db.doc("suivi/u1").update({ actions: { c: { t: 3 } } });
  assert.deepEqual(Object.keys(client.lignes["suivi/u1"].data.actions), ["a", "b", "c"]);
});

test("réponse perdue après l'envoi : le second essai ne voit ni conflit ni doublon", async () => {
  const { patchDoc } = await import("../src/core/data.js");
  const { S } = await import("../src/core/state.js");
  const { recevoir, db } = await base();
  S.db = db;
  /* Document nouveau, puis document déjà connu ; la base inscrit elle-même la date de dépôt. */
  const conge = db.doc("leaves/n1"),
    L = { cid: "C01", from: "2027-01-04", createdAt: "a" };
  client.perdre();
  await assert.rejects(conge.set(L), { code: "reseau" });
  client.lignes["leaves/n1"].data.createdAt = "b";
  await conge.set(L);
  recevoir(client.ailleurs("presence/n1", { days: { Lundi: "P" } }));
  client.perdre();
  await assert.rejects(db.doc("presence/n1").set({ days: { Lundi: "M" } }), { code: "reseau" });
  await db.doc("presence/n1").set({ days: { Lundi: "M" } });
  /* Champs ajoutés à un document créé par le premier essai. */
  const ajouter = () => patchDoc("suivi/n1", { actions: { a1: { titre: "Une" } } }, { uid: "n1" });
  client.perdre();
  await assert.rejects(ajouter(), { code: "reseau" });
  await ajouter();
  assert.deepEqual(client.lignes["suivi/n1"].data, { uid: "n1", actions: { a1: { titre: "Une" } } });
});

test("réponse perdue : la décision d'une autre personne reste un conflit", async () => {
  const { db } = await base();
  client.perdre();
  await assert.rejects(db.doc("leavedecisions/n2").set({ status: "Approuvée" }), { code: "reseau" });
  client.ailleurs("leavedecisions/n2", { status: "Refusée" });
  await assert.rejects(db.doc("leavedecisions/n2").set({ status: "Approuvée" }), { code: "conflict" });
  assert.equal(client.lignes["leavedecisions/n2"].data.status, "Refusée");
});

test("numérotation : une création ne remplace jamais un document existant", async () => {
  const { D, db } = await base();
  client.ailleurs("registre/SS-RH-2026-001", { ref: "SS/RH/2026/001", nom: "Autre" });
  await assert.rejects(db.doc("registre/SS-RH-2026-001").create({ nom: "Moi" }), { code: "exists" });
  assert.equal(client.lignes["registre/SS-RH-2026-001"].data.nom, "Autre");
  assert.equal(D["registre/SS-RH-2026-001"].nom, "Autre", "le numéro pris est connu, le suivant sera essayé");
});

test("réception : une ligne plus ancienne n'écrase pas la plus récente", async () => {
  const { D, recevoir } = await base();
  recevoir({ path: "t/x", data: { v: 2 }, updated_at: "2026-12-24T06:44:36.12+00:00" });
  assert.equal(recevoir({ path: "t/x", data: { v: 1 }, updated_at: "2026-12-24T06:44:36+00:00" }), false);
  assert.equal(D["t/x"].v, 2);
});

test("message d'erreur selon la cause", () => {
  assert.match(messageErreur({ code: "reseau" }, "Refusé"), /Connexion perdue/);
  assert.match(messageErreur({ code: "conflict" }, "Refusé"), /autre personne/);
  assert.equal(messageErreur({ code: "regle", message: "Règle X" }, "Refusé"), "Règle X");
  assert.equal(messageErreur({ code: "permission_denied" }, "Refusé"), "Refusé");
});

const cdd = "Contrat à durée déterminée";
const fiche = {
  type: cdd,
  start: "2026-01-01",
  end: "2026-06-30",
  decision: "Renouveler",
  renewForme: "Prestation",
  renewType: "Contrat de prestation de services",
  renewedTo: "2026-12-31",
  notifiedAt: "2026-06-01",
};

test("contrat : le renouvellement prend effet le lendemain de la fin", () => {
  assert.equal(contratAu(fiche, "2026-06-30"), fiche);
  const k = contratAu(fiche, "2026-07-01");
  assert.deepEqual(
    [k.type, k.start, k.debutPeriode, k.end, k.decision, k.notifiedAt],
    ["Contrat de prestation de services", "2026-01-01", "2026-07-01", "2026-12-31", undefined, undefined],
  );
  assert.equal(k.historique.length, 1);
  assert.equal(contratAu(k, "2026-05-31").type, cdd, "un mois passé garde le contrat de l'époque");
  const k2 = contratAu({ ...k, decision: "Renouveler", renewForme: "CDI" }, "2027-01-01");
  assert.deepEqual([k2.type, k2.end, k2.historique.length], ["Contrat à durée indéterminée", "", 2]);
  assert.equal(contratAu(k2, "2026-08-31").type, "Contrat de prestation de services");
});

test("contrat : sans décision ou sans nouvelle date, la fiche ne change pas", () => {
  const a = { ...fiche, decision: "" },
    b = { ...fiche, renewedTo: "" };
  assert.equal(contratAu(a, "2027-01-01"), a);
  assert.equal(contratAu(b, "2027-01-01"), b);
});

test("identifiant : celui d'une personne partie ne ressert pas", () => {
  assert.equal(prochainCid(["C01", "C02"], ["C07"], [undefined, ""]), "C08");
  assert.equal(prochainCid([]), "C01");
});
