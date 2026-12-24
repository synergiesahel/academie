/* Mots de passe : qui peut choisir, qui peut réinitialiser (supabase/functions/academie-mot-de-passe). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { defaut, provisoire, traiter } from "../supabase/functions/academie-mot-de-passe/regles.js";

/** Base fictive. Le jeton est l'identifiant du compte. */
function monde() {
  const comptes = [
    { id: "g", email: "gerante@exemple.org", app_metadata: { academie_mdp: "choisi" }, mdp: "Ancien12345" },
    { id: "d", email: "direction@exemple.org", app_metadata: { academie_reinitialise: true }, mdp: "x" },
    /* Compte désigné, sans fiche d'accès ; se déclare aussi gérante dans la partie que chacun peut écrire. */
    { id: "s", email: "designe@exemple.org", app_metadata: { academie_reinitialise: true }, mdp: "x" },
    { id: "a", email: "a@exemple.org", app_metadata: {}, user_metadata: { academie_reinitialise: true }, mdp: "x" },
    { id: "c", email: "cvit@exemple.org", app_metadata: {}, mdp: "x" },
    { id: "o", email: "ancien@exemple.org", app_metadata: {}, mdp: "x" },
  ];
  const fiches = [
    { id: "acces/g", uid: "g", email: "gerante@exemple.org", nom: "Gérante", role: "Gérante" },
    { id: "acces/d", uid: "d", email: "direction@exemple.org", nom: "Direction", role: "Direction" },
    { id: "acces/a", uid: "a", email: "a@exemple.org", nom: "Associée", role: "Associate" },
    { id: "acces/n", uid: "", email: "Nouveau@exemple.org", nom: "Nouveau", role: "Associate" },
    { id: "acces/o", uid: "o", email: "ancien@exemple.org", nom: "Ancien", role: "Gérante", actif: false },
  ];
  const journal = [];
  const base = {
    compteDuJeton: async (j) => comptes.find((c) => c.id === j) || null,
    fiches: async () => fiches,
    comptes: async () => comptes,
    motDePasseBon: async (e, m) => comptes.some((c) => c.email === e && c.mdp === m),
    changer: async (id, mdp, etat) => {
      const c = comptes.find((x) => x.id === id);
      c.mdp = mdp;
      c.app_metadata.academie_mdp = etat;
    },
    creer: async (email, mdp, etat) => comptes.push({ id: "neuf", email, mdp, app_metadata: { academie_mdp: etat } }),
    communValide: async (m) => m === "commun-fictif",
    noter: async (evenement, moi, email) => journal.push([evenement, moi?.id, email]),
  };
  const faire = (jeton, demande) => traiter(demande, jeton, base);
  return { comptes, journal, faire, de: (id) => comptes.find((c) => c.id === id) };
}

test("règle du mot de passe, et provisoire toujours conforme", () => {
  assert.ok(defaut("Court1") && defaut("sansmajuscule1") && defaut("SansChiffres") && defaut(undefined));
  assert.ok(defaut("Aa1" + "é".repeat(40)), "plus de 72 octets");
  assert.equal(defaut("Assez-long-1"), "");
  const vus = new Set(Array.from({ length: 200 }, provisoire));
  assert.equal(vus.size, 200);
  for (const m of vus) assert.equal(defaut(m), "");
});

test("sans session, ou sans inscription, rien n'est possible", async () => {
  const w = monde();
  for (const action of ["liste", "choisir", "reinitialiser"]) {
    assert.equal((await w.faire("", { action, mdp: "Nouveau-1234", id: "acces/a" })).status, 401);
    assert.equal((await w.faire("c", { action, mdp: "Nouveau-1234", id: "acces/a" })).status, 403, "compte C-VIT");
    assert.equal((await w.faire("o", { action, mdp: "Nouveau-1234", id: "acces/a" })).status, 403, "désactivé");
  }
  assert.ok(w.comptes.slice(1).every((c) => c.mdp === "x"));
});

test("chacun choisit le sien ; l'actuel est exigé une fois choisi", async () => {
  const w = monde();
  assert.equal((await w.faire("a", { action: "choisir", mdp: "faible" })).status, 400);
  assert.equal((await w.faire("a", { action: "choisir", mdp: "Nouveau-1234" })).status, 200);
  assert.deepEqual([w.de("a").mdp, w.de("a").app_metadata.academie_mdp], ["Nouveau-1234", "choisi"]);
  assert.equal((await w.faire("a", { action: "choisir", mdp: "Encore-1234" })).status, 400);
  assert.equal((await w.faire("a", { action: "choisir", mdp: "Encore-1234", actuel: "faux" })).status, 400);
  assert.equal((await w.faire("a", { action: "choisir", mdp: "Nouveau-1234", actuel: "Nouveau-1234" })).status, 400);
  assert.equal((await w.faire("a", { action: "choisir", mdp: "Encore-1234", actuel: "Nouveau-1234" })).status, 200);
});

test("seuls la gérante et les comptes désignés réinitialisent", async () => {
  for (const qui of ["g", "d", "s"]) {
    const w = monde(),
      r = await w.faire(qui, { action: "reinitialiser", id: "acces/a" });
    assert.equal(r.status, 200, qui);
    assert.deepEqual([w.de("a").mdp, w.de("a").app_metadata.academie_mdp], [r.corps.mdp, "provisoire"]);
    assert.deepEqual(w.journal, [["reinitialisation_mdp", qui, "a@exemple.org"]]);
  }
  const w = monde();
  assert.equal((await w.faire("a", { action: "reinitialiser", id: "acces/d" })).status, 403);
  assert.equal((await w.faire("a", { action: "liste" })).status, 403);
  assert.deepEqual(w.journal, []);
});

test("cible : personnel actif et comptes désignés, jamais un autre compte du C-VIT ni soi-même", async () => {
  const w = monde();
  const { personnes } = (await w.faire("g", { action: "liste" })).corps;
  assert.deepEqual(personnes.map((p) => p.id).sort(), ["acces/a", "acces/d", "acces/n", "s"]);
  assert.ok(!JSON.stringify(personnes).includes("mdp"));
  for (const id of ["c", "o", "acces/o", "acces/g", "g", undefined])
    assert.equal((await w.faire("g", { action: "reinitialiser", id })).status, 404, String(id));
  assert.equal((await w.faire("g", { action: "reinitialiser", id: "acces/n" })).status, 200);
  assert.equal(w.de("neuf").email, "Nouveau@exemple.org");
});

test("première connexion : une fois par personne inscrite, jamais pour la gérante ni un compte du C-VIT", async () => {
  const w = monde(),
    entrer = (email, commun = "commun-fictif") => w.faire("", { action: "premiere", email, commun });
  const r = await entrer("A@exemple.org");
  assert.equal(r.status, 200);
  assert.equal(w.de("a").mdp, r.corps.mdp);
  assert.notEqual(r.corps.mdp, "commun-fictif");
  assert.equal((await entrer("a@exemple.org")).status, 200, "page fermée avant le choix : on peut recommencer");
  assert.equal((await w.faire("a", { action: "choisir", mdp: "Nouveau-1234" })).status, 200);
  assert.equal((await entrer("nouveau@exemple.org")).status, 200, "compte créé");
  assert.deepEqual(w.journal.at(-1), ["premiere_connexion", undefined, "Nouveau@exemple.org"]);
  w.de("g").app_metadata = {};
  w.de("d").app_metadata.academie_mdp = "provisoire";
  const refuses = ["a", "gerante", "direction", "designe", "cvit", "ancien", "inconnu"].map((n) => n + "@exemple.org");
  for (const e of refuses)
    assert.deepEqual(await entrer(e), { status: 400, corps: { message: "Adresse ou mot de passe incorrect." } }, e);
  assert.equal((await entrer("d@exemple.org", "faux")).status, 400);
  assert.equal((await entrer(undefined)).status, 400);
  assert.equal(w.de("a").mdp, "Nouveau-1234");
  assert.equal(w.de("g").mdp, "Ancien12345");
});
