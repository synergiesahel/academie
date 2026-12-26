/* Banque de cas de problem solving : lecture, enregistrement, droits d'affichage, et aucun corrigé dans le dépôt public. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { register } from "node:module";
import { clientSimule } from "./profils/client-simule.mjs";
import { jeuFictif } from "./profils/donnees-fictives.mjs";

const crochet = `
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const remplace = {
  "/src/core/supabase.js": "export const SB_URL = ''; export const SB_KEY = ''; export const FN_MDP = ''; export const HERE = '/';" +
    "export const sb = () => globalThis.__fauxClient; export const createSupabase = async () => globalThis.__fauxClient;",
  "/src/core/router.js": "export const go = () => {}; export const render = () => {}; export const lireAdresse = () => {}; export const rerender = () => {};",
};
export async function resolve(spec, ctx, suite) {
  const r = await suite(spec, ctx);
  for (const [fin, source] of Object.entries(remplace))
    if (r.url.endsWith(fin)) return { url: "data:text/javascript," + encodeURIComponent(source), shortCircuit: true };
  return r;
}
export async function load(url, ctx, suite) {
  if (url.endsWith(".json"))
    return { format: "module", shortCircuit: true, source: "export default " + readFileSync(fileURLToPath(url), "utf8") };
  if (/\\.(png|webp|svg|css)(\\?|$)/.test(url)) return { format: "module", shortCircuit: true, source: "export default ''" };
  const r = await suite(url, ctx);
  if (url.startsWith("file:") && url.includes("/src/") && r.format === "module")
    return { ...r, source: "import.meta.env = { BASE_URL: '/', MODE: 'test' }; import.meta.glob = () => ({});" + String(r.source) };
  return r;
}`;
register("data:text/javascript," + encodeURIComponent(crochet));
globalThis.location = { pathname: "/", hash: "", search: "", origin: "http://localhost" };
globalThis.history = { replaceState() {} };
const jeu = jeuFictif("Gérante"),
  client = clientSimule(
    Object.fromEntries(
      jeu.docs.map((d) => [d.path, { path: d.path, data: d.data, updated_at: "2025-12-01T00:00:00Z" }]),
    ),
  );
globalThis.__fauxClient = client;
const { recevoir, session, markReady } = await import("../src/core/store.js");
const { init } = await import("../src/core/app.js");
const { S } = await import("../src/core/state.js");
for (const l of Object.values(client.lignes)) recevoir(structuredClone(l));
session.ME = { id: jeu.uid, email: jeu.email };
session.ROLE = "Gérante";
init();
markReady();
const attendre = () => new Promise((r) => setTimeout(r, 80));
await attendre();
const { creerCas, listeCas, modifierCas, optionsCas, pageEnonce, texteCas } =
  await import("../src/modules/talents/cas.js");
const { vRecrutement } = await import("../src/modules/talents/recrutement.js");
const banque = () => vRecrutement().split("Banque de cas de problem solving</h2>")[1];

test("un bloc avec des barres ou des tabulations devient un tableau, et tout texte est échappé", () => {
  const h = texteCas(
    "Un <b>texte</b>\nsur deux lignes\n\nA | B\n1 | <i>2</i>\n\nC\tD\n3\t4\n\nOui | non, sur une ligne",
  );
  assert.match(h, /^<p>Un &lt;b&gt;texte&lt;\/b&gt;<br>sur deux lignes<\/p>/);
  assert.match(h, /<th>A<\/th><th>B<\/th>.*<td>1<\/td><td>&lt;i&gt;2&lt;\/i&gt;<\/td>/);
  assert.match(h, /<th>C<\/th><th>D<\/th>.*<td>3<\/td><td>4<\/td>/);
  assert.match(h, /<p>Oui \| non, sur une ligne<\/p>$/);
  assert.equal(texteCas(""), "");
  /* Une ligne plus courte que l'en-tête garde ses colonnes ; une cellule vide au bord reste vide. */
  assert.match(texteCas("A | B | C\n1 | 2"), /<td>1<\/td><td>2<\/td><td><\/td>/);
});

test("la banque liste les cas de la base ; le corrigé reste replié", () => {
  assert.deepEqual(
    listeCas().map((k) => k.code),
    ["PS1", "PS2", "PS3"],
  );
  S.casSel = "PS1";
  const h = banque();
  assert.match(h, /retiré/);
  assert.match(h, /<details data-garder="cas-PS1"><summary>Corrigé/);
  const avant = h.slice(0, h.indexOf("<details"));
  assert.doesNotMatch(avant, /prévient l'atelier/);
  S.casSel = "";
});

test("l'énoncé à imprimer ne contient ni corrigé, ni repère, ni objection", () => {
  const { html } = pageEnonce(S.cas.PS1);
  assert.match(html, /camionnette est libre/);
  assert.doesNotMatch(html, /compte les trajets|porte vingt caisses|appelé le premier|Chiffre, choisit/);
});

test("le dossier propose les cas en service par grade, et garde un cas retiré ou inconnu déjà choisi", () => {
  const h = optionsCas("");
  assert.match(h, /<optgroup label="Associate"><option value="PS1"/);
  assert.doesNotMatch(h, /PS3/);
  assert.match(optionsCas("PS3"), /<option value="PS3" selected>/);
  assert.match(optionsCas("PS40"), /<option value="PS40" selected>PS40<\/option>/);
});

test("un nouveau cas prend le premier code libre, même si une autre personne vient de le prendre", async () => {
  client.ailleurs("cas/PS4", { titre: "Pris entre-temps", maj: "x", parUid: "autre" });
  const c = { titre: "Nouveau", enonce: "Texte", maj: "2026-12-26T08:00:00.000Z", parUid: "u1" };
  assert.equal(await creerCas(c), "PS5");
  assert.equal(client.lignes["cas/PS4"].data.titre, "Pris entre-temps");
  await attendre();
  /* La réponse se perd : un second essai retrouve le cas déjà créé. */
  const d = { ...c, titre: "Autre", maj: "2026-12-26T08:05:00.000Z" };
  client.perdre();
  await assert.rejects(creerCas(d), { code: "reseau" });
  assert.equal(await creerCas(d), "PS6");
  assert.equal(client.lignes["cas/PS7"], undefined);
});

test("une modification faite ailleurs pendant la saisie n'est pas écrasée", async () => {
  const base = S.cas.PS1.maj,
    mien = { titre: "Mon titre", maj: "2026-12-26T09:00:00.000Z" };
  client.ailleurs("cas/PS1", { ...S.cas.PS1, titre: "Titre d'une autre personne", maj: "2026-12-26T08:59:00.000Z" });
  recevoir(structuredClone(client.lignes["cas/PS1"]));
  await assert.rejects(modifierCas("PS1", base, mien), { code: "regle" });
  assert.equal(client.lignes["cas/PS1"].data.titre, "Titre d'une autre personne");
  await modifierCas("PS1", "2026-12-26T08:59:00.000Z", mien);
  const d = client.lignes["cas/PS1"].data;
  assert.equal(d.titre, "Mon titre");
  assert.ok(d.corrige, "les champs non envoyés sont gardés");
});

test("une liste vide n'est pas une saisie en cours", async () => {
  const { saisieEnCours } = await import("../src/ui/retour.js"),
    liste = (options, selectedIndex) => ({ tagName: "SELECT", type: "select-one", options, selectedIndex });
  const page = (L) => (globalThis.document = { querySelectorAll: () => L });
  page([liste([], -1), liste([{}, {}], 0)]);
  assert.equal(saisieEnCours(), false);
  page([liste([{}, {}], 1)]);
  assert.equal(saisieEnCours(), true);
  delete globalThis.document;
});

test("la section Recrutement n'ouvre pas les cas", async () => {
  const { peut } = await import("../src/core/permissions.js");
  const { CAPACITES, CAPACITES_SECTIONS } = await import("../src/config/roles.js");
  assert.deepEqual(CAPACITES.cas, ["Gérante", "Direction", "RH et support"]);
  assert.ok(!Object.values(CAPACITES_SECTIONS).flat().includes("cas"));
  assert.ok(peut("cas"));
});

test("aucun énoncé ni corrigé dans les sources publiées", () => {
  const racine = new URL("../src/", import.meta.url);
  (function parcourir(d) {
    for (const e of readdirSync(new URL(d, racine), { withFileTypes: true }))
      if (e.isDirectory()) parcourir(d + e.name + "/");
      else if (/\.(js|json)$/.test(e.name))
        assert.doesNotMatch(
          readFileSync(new URL(d + e.name, racine), "utf8"),
          /\battendus:|\benonce:\s*["'`]|"PS\d+"/,
          d + e.name,
        );
  })("");
});
