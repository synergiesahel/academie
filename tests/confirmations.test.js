/* Retour après un geste : message juste, au bon moment. Le parcours complet se joue dans un navigateur : tests/profils/confirmations.mjs. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";

const lire = (f) => readFileSync(new URL("../src/" + f, import.meta.url), "utf8");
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

/* Un document réduit à ce que lit src/ui/retour.js : des emplacements retrouvés par leur sélecteur. */
const element = () => ({
  className: "",
  textContent: "",
  enfants: [],
  style: { setProperty() {} },
  classList: { add() {}, remove() {} },
  setAttribute() {},
  append(...x) {
    this.enfants.push(...x.filter((y) => typeof y === "object"));
  },
  querySelectorAll: () => [],
  contains: () => false,
  blur() {},
});
const zones = {},
  corps = element();
globalThis.location = { pathname: "/", hash: "", search: "", origin: "http://localhost" };
globalThis.document = {
  body: corps,
  activeElement: corps,
  createElement: element,
  getElementById: () => null,
  querySelector: (s) => zones[s] || null,
  querySelectorAll: () => [],
  addEventListener() {},
};
const { DUREE_ECLAIR, DUREE_FERME, dire, memeEssai, suivre, texteEchec } = await import("../src/ui/retour.js");
const { S } = await import("../src/core/state.js");
const { runBinders } = await import("../src/core/registry.js");
const { heure } = await import("../src/core/format.js");
const HEURE = /^\d{1,2}\sh\s\d{2}$/;

test("l'heure s'écrit « 9 h 05 »", () => {
  assert.equal(heure(new Date(2026, 11, 25, 9, 5)), "9\u00a0h\u00a005");
  assert.match(heure(), HEURE);
});

test("un échec dit que rien n'est enregistré, et propose de réessayer quand cela peut servir", () => {
  const cas = [
    [{ code: "reseau" }, /^Connexion perdue : l'enregistrement n'est pas confirmé\.$/, true],
    [{ code: "permission_denied" }, /^Rien n'est enregistré : réservé au manager\.$/, true],
    [{ code: "regle", message: "Une demande décidée ne change plus." }, /^Rien n'est enregistré\. Une demande/, false],
    [{ code: "conflict" }, /^Rien n'est enregistré : une autre personne/, false],
  ];
  for (const [e, texte, reprendre] of cas) {
    const r = texteEchec(e, "réservé au manager");
    assert.match(r.texte, texte);
    assert.equal(r.reprendre, reprendre, e.code);
  }
  /* La moitié est écrite : dire « rien n'est enregistré » serait faux. */
  assert.equal(texteEchec({ code: "partiel", message: "La copie est créée." }).texte, "La copie est créée.");
});

test("la réussite ne s'affiche qu'après la réponse de la base, avec l'heure, et survit au rendu", async () => {
  S.view = "presence";
  S.dirty = true;
  zones["#z"] = element();
  let repondre;
  const fin = suivre(() => new Promise((r) => (repondre = r)), { zone: "#z" });
  assert.equal(zones["#z"].textContent, "Enregistrement…");
  repondre();
  assert.equal(await fin, true);
  assert.match(zones["#z"].textContent, /^Enregistré à \d{1,2}\sh\s\d{2}$/);
  assert.equal(S.dirty, false, "la page peut se réafficher avec la donnée enregistrée");
  const message = zones["#z"].textContent;
  zones["#z"] = element();
  runBinders();
  assert.equal(zones["#z"].textContent, message);
  S.view = "conges";
  zones["#z"] = element();
  runBinders();
  assert.equal(zones["#z"].textContent, "", "le message ne suit pas la personne sur une autre page");
});

test("« Réessayer » reprend le même enregistrement", async () => {
  zones["#r"] = element();
  let essais = 0,
    suites = 0;
  const ecrire = async () => {
    if (++essais === 1) throw { code: "reseau" };
  };
  assert.equal(await suivre(ecrire, { zone: "#r", apres: () => suites++ }), false);
  const [bouton] = zones["#r"].enfants;
  assert.equal(bouton.textContent, "Réessayer");
  await bouton.onclick();
  assert.deepEqual([essais, suites], [2, 1]);
  assert.match(zones["#r"].textContent, /^Enregistré à /);
});

test("un envoi non confirmé garde son identifiant, un envoi confirmé en libère un nouveau", async () => {
  zones["#n"] = element();
  let n = 0;
  const contenu = (titre) => memeEssai("#n", titre, () => ({ id: ++n, titre })),
    envoyer = (titre, e) => {
      const c = contenu(titre);
      return suivre(async () => e && Promise.reject(e), { zone: "#n", essai: "#n" }).then(() => c.id);
    };
  assert.equal(await envoyer("Une", { code: "reseau" }), 1);
  assert.equal(await envoyer("Une", { code: "reseau" }), 1, "le bouton de départ reprend le même envoi");
  assert.equal(await envoyer("Une"), 1);
  assert.equal(await envoyer("Une"), 2, "une fois confirmé, un second envoi est voulu");
  /* Après un doute, un conflit ne permet plus d'affirmer que rien n'est enregistré. */
  assert.match(texteEchec({ code: "conflict" }, "", true).texte, /^Une autre personne vient de modifier/);
});

test("une ligne qui quitte la page laisse son message en haut", async () => {
  zones["#l"] = element();
  zones["[data-retour-page]"] = element();
  await suivre(async () => {}, { zone: "#l", secours: (h) => `« Classer » enregistrée à ${h}` });
  delete zones["#l"];
  runBinders();
  assert.match(zones["[data-retour-page]"].textContent, /^« Classer » enregistrée à \d{1,2}\sh\s\d{2}$/);
});

test("un champ à corriger est signalé sans promettre d'enregistrement", () => {
  zones["#c"] = element();
  dire("#c", "Indiquez la date de début.");
  assert.equal(zones["#c"].className, "err");
  assert.equal(zones["#c"].enfants.length, 0);
});

test("les cinq pages passent par le même composant", () => {
  for (const f of [
    "modules/accueil/pilotage.js",
    "modules/quotidien/actions.js",
    "modules/quotidien/recopie.js",
    "modules/performance/fiche.js",
  ]) {
    assert.match(lire(f), /ui\/retour\.js/, f);
    assert.doesNotMatch(lire(f), /textContent = "Enregistré|class="saved"/, f);
  }
  const rh = lire("modules/talents/rh.js");
  for (const f of ["savePresence", "saveLeave", "decideLeave"])
    assert.match(rh.split(`function ${f}(`)[1].split("\nfunction ")[0].split("\nasync function ")[0], /suivre\(/, f);
});

test("les durées sont celles des styles", () => {
  const jetons = lire("styles/tokens.css");
  assert.ok(jetons.includes(`--duree-eclair: ${DUREE_ECLAIR}ms`));
  assert.ok(jetons.includes(`--duree-ferme: ${DUREE_FERME}ms`));
});
