/* Sous-actions d'une action de la semaine : ajout, proposition, réponse, report, écriture dans l'espace personnel. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import {
  aEnregistrer,
  avancement,
  creer,
  DECLINEE,
  pourReport,
  PROPOSEE,
  proposees,
  retenues,
  sousActions,
} from "../src/modules/quotidien/sous-actions.js";
import { fusionnerPropositions } from "../src/core/notes.js";
import { clientSimule } from "./profils/client-simule.mjs";

const lire = (f) => readFileSync(new URL("../src/" + f, import.meta.url), "utf8");
const AT = "2026-12-21T08:00:00.000Z";
const action = (x) => ({ id: "a1", cid: "C05", statut: "En cours", titre: "Rapport", ...x });
const exemple = () =>
  action({
    sousActions: {
      s3: { titre: "Envoyer", fait: false, etat: PROPOSEE, par: "Mme Démo", at: "2026-12-22T08:00:00Z" },
      s1: { titre: "Collecter", fait: true, etat: "", at: "2026-12-20T08:00:00Z" },
      s2: { titre: "Rédiger", fait: false, etat: "", at: "2026-12-21T08:00:00Z" },
      s4: { titre: "Traduire", fait: false, etat: DECLINEE, par: "Mme Démo", at: "2026-12-23T08:00:00Z" },
      s5: null,
    },
  });

test("une action sans sous-action, comme toutes celles déjà en base, reste lisible", () => {
  assert.deepEqual(sousActions(action()), []);
  assert.deepEqual(avancement(action()), { fait: 0, total: 0 });
  assert.deepEqual(proposees(action()), []);
  assert.deepEqual(pourReport(action()), {});
});

test("ordre d'ajout, sous-actions retirées ignorées, seules les retenues comptent", () => {
  const a = exemple();
  assert.deepEqual(
    sousActions(a).map((x) => x.id),
    ["s1", "s2", "s3", "s4"],
  );
  assert.deepEqual(
    retenues(a).map((x) => x.id),
    ["s1", "s2"],
  );
  assert.deepEqual(avancement(a), { fait: 1, total: 2 });
});

test("une ligne par sous-action ; un nom de proposant en fait une proposition", () => {
  const L = sousActions({ sousActions: creer(["Un ", "", "  ", "Deux"], { at: AT }) });
  assert.deepEqual(
    L.map((x) => [x.titre, x.etat, x.fait]),
    [
      ["Un", "", false],
      ["Deux", "", false],
    ],
  );
  const [p] = sousActions({ sousActions: creer(["Trois"], { par: "Mme Démo", at: AT }) });
  assert.equal(p.etat, PROPOSEE);
  assert.equal(p.par, "Mme Démo");
});

test("une action terminée ou reportée n'attend plus de réponse", () => {
  assert.equal(proposees(exemple()).length, 1);
  for (const statut of ["Terminé", "Reporté"]) assert.equal(proposees({ ...exemple(), statut }).length, 0);
});

test("le report reprend les sous-actions, sauf déclinées et retirées", () => {
  assert.deepEqual(Object.keys(pourReport(exemple())), ["s1", "s2", "s3"]);
  assert.match(lire("modules/quotidien/actions.js"), /sousActions: pourReport\(x\)/);
});

test("deux saisies simultanées sur la même action se gardent toutes les deux", async () => {
  const crochet = `export async function load(url, ctx, suite) {
    if (url.endsWith("/src/core/supabase.js"))
      return { format: "module", shortCircuit: true, source: "export const sb = () => globalThis.__client;" };
    return suite(url, ctx);
  }`;
  register("data:text/javascript," + encodeURIComponent(crochet));
  const client = (globalThis.__client = clientSimule());
  const { markReady, use } = await import("../src/core/store.js");
  markReady();
  const db = await use("db"),
    ref = db.doc("suivi/u5"),
    deja = { s1: { titre: "Collecter", fait: false } };
  await ref.set({ uid: "u5", cid: "C05", actions: { a1: { titre: "Rapport", sousActions: deja } } });
  /* La direction propose une sous-action pendant que la personne coche la sienne. */
  client.ailleurs("suivi/u5", {
    uid: "u5",
    cid: "C05",
    actions: { a1: { titre: "Rapport", sousActions: { ...deja, s2: { titre: "Rédiger", etat: PROPOSEE } } } },
  });
  await ref.update({ actions: { a1: { titre: "Rapport", sousActions: { s1: { titre: "Collecter", fait: true } } } } });
  const { sousActions: fin } = client.lignes["suivi/u5"].data.actions.a1;
  assert.equal(fin.s1.fait, true);
  assert.equal(fin.s2.etat, PROPOSEE);
  /* Retirer : null traverse la fusion et la sous-action disparaît de la liste. */
  await ref.update({ actions: { a1: { sousActions: { s1: null } } } });
  assert.deepEqual(
    sousActions(client.lignes["suivi/u5"].data.actions.a1).map((x) => x.id),
    ["s2"],
  );
});

test("l'accueil et la page Actions lisent les propositions avec la même fonction", () => {
  assert.match(lire("modules/accueil/pilotage.js"), /const props = mesPropositions\(\)/);
  assert.match(lire("modules/quotidien/actions.js"), /mesPropositions\(\)/);
});

const equipe = [{ id: "C05", coach: "C02" }];
const note = (x) => ({
  cid: "C05",
  coach: "C02",
  sous: { a1: { m1: { titre: "Synthèse", par: "M. Démo", at: AT } } },
  ...x,
});

test("manager : sa proposition s'ajoute à l'action de la personne, sans la modifier", () => {
  const a = exemple(),
    [b] = fusionnerPropositions([a], equipe, [note()]);
  assert.equal("m1" in a.sousActions, false);
  assert.deepEqual(b.sousActions.m1, {
    titre: "Synthèse",
    fait: false,
    etat: PROPOSEE,
    par: "M. Démo",
    at: AT,
    manager: true,
  });
  assert.equal(proposees(b).length, 2);
  assert.deepEqual(avancement(b), { fait: 1, total: 2 });
});

test("manager : ni l'ancien manager, ni l'action d'une autre personne, ni une proposition retirée", () => {
  const sans = (sources, a = action()) => proposees(fusionnerPropositions([a], equipe, sources)[0]).length;
  assert.equal(sans([note()]), 1);
  assert.equal(sans([note({ coach: "C09" })]), 0);
  assert.equal(sans([note()], action({ cid: "C06" })), 0);
  assert.equal(sans([note({ sous: { a1: { m1: null } } })]), 0);
  assert.equal(sans([{ cid: "C05", coach: "C02", items: {} }]), 0);
});

test("manager : une réponse, même suivie d'un retrait, ferme la proposition", () => {
  for (const x of [{ titre: "Synthèse", etat: "", fait: true }, { titre: "Synthèse", etat: DECLINEE }, null]) {
    const [b] = fusionnerPropositions([action({ sousActions: { m1: x } })], equipe, [note()]);
    assert.deepEqual(b.sousActions, { m1: x });
  }
});

test("manager : sans réponse, la proposition reste dans ses notes ; acceptée ou reportée, elle entre dans l'action", () => {
  const [b] = fusionnerPropositions([exemple()], equipe, [note()]);
  assert.equal("m1" in aEnregistrer(b).sousActions, false);
  assert.equal(aEnregistrer(b).sousActions.s5, null);
  b.sousActions.m1.etat = "";
  assert.deepEqual(aEnregistrer(b).sousActions.m1, {
    titre: "Synthèse",
    fait: false,
    etat: "",
    par: "M. Démo",
    at: AT,
  });
  const [c] = fusionnerPropositions([exemple()], equipe, [note()]);
  assert.deepEqual(pourReport(c).m1, { titre: "Synthèse", fait: false, etat: PROPOSEE, par: "M. Démo", at: AT });
});
