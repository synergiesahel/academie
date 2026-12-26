/* Étapes d'un dossier d'achat ou de prestataire : la bonne étape, la bonne fonction, la bonne date, et rien d'inventé. */
import { test } from "node:test";
import assert from "node:assert/strict";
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
globalThis.__fauxClient = clientSimule();
const { D, session, markReady } = await import("../src/core/store.js");
const { init } = await import("../src/core/app.js");
const { S } = await import("../src/core/state.js");
const jeu = jeuFictif("Gérante");
for (const d of jeu.docs) D[d.path] = structuredClone(d.data);
session.ME = { id: jeu.uid, email: jeu.email };
session.ROLE = "Gérante";
init();
markReady();
await new Promise((r) => setTimeout(r, 80));
const { etatAchat, etatMois, suite } = await import("../src/modules/comptabilite/avancement.js");
const { echelle, glissement } = await import("../src/ui/etapes.js");
const { DUREE_POINT } = await import("../src/ui/mouvement.js");

const achat = (id, plus = {}) => ({ ...structuredClone(S.compta.achats.find((a) => a.id === id)), ...plus }),
  mois = (k) => S.compta.prestations.find((p) => p.id.endsWith("_q" + k)),
  vu = (e) => [e.cours, e.texte, e.qui, (e.depuis || "").slice(0, 10)];
/** Joue un contrôle avec d'autres factures, opérations ou biens, puis remet ceux du jeu. */
function avec(plus, faire) {
  const avant = {};
  for (const k of Object.keys(plus)) [avant[k], S.compta[k]] = [S.compta[k], plus[k]];
  try {
    faire();
  } finally {
    Object.assign(S.compta, avant);
  }
}

test("achat : l'étape suit le statut, avec la fonction et la date", () => {
  const LE = "2026-12-01T09:00:00Z",
    J = "2026-12-01",
    C = "la comptabilité",
    a = achat("a3", { saisiLe: LE }),
    autorisee = { statut: "Autorisée", autoriseLe: LE },
    commandee = { ...autorisee, statut: "Commandée", commande: { date: J, livraison: "2026-12-10" } },
    recue = { ...commandee, statut: "Reçue", reception: { date: J } };
  assert.deepEqual(vu(etatAchat(a)), [1, "", "la direction ou la gérante", J]);
  assert.equal(suite(a), "Autorisation par la direction ou la gérante");
  assert.deepEqual(vu(etatAchat({ ...a, montant: 3e5 })), [1, "Demande à compléter", C, J], "trois offres manquent");
  assert.deepEqual(vu(etatAchat({ ...a, ...autorisee })), [2, "Passer la commande", C, J]);
  const conteste = { ...a, ...autorisee, contestations: [{ le: "2026-12-04", de: "X", objet: "Y" }] };
  assert.deepEqual(vu(etatAchat(conteste)), [
    2,
    "Répondre à la contestation",
    "la direction ou la gérante",
    "2026-12-04",
  ]);
  assert.deepEqual(vu(etatAchat({ ...a, ...commandee })), [3, "", "une personne qui n'a ni autorisé ni commandé", J]);
  assert.equal(etatAchat({ ...a, ...commandee }).pour, "2026-12-10");
  assert.equal(suite({ ...a, ...commandee }), "Réception avant le 10/12/2026");
  assert.deepEqual(vu(etatAchat({ ...a, ...recue })), [4, "Enregistrer la facture", C, J]);

  const f = { id: "fx", achat: "a3", type: "fournisseur", ht: a.montant, tva: 0, date: "2026-12-05" },
    bien = [{ id: "ix", achat: "a3" }],
    op = (plus) => [{ id: "ox", facture: "fx", sens: "decaissement", montant: a.montant, date: "2026-12-07", ...plus }];
  avec({ factures: [f], ops: [], biens: [] }, () =>
    assert.deepEqual(vu(etatAchat({ ...a, ...recue })), [4, "Inscrire les biens", C, J]),
  );
  avec({ factures: [f], ops: [], biens: bien }, () =>
    assert.deepEqual(vu(etatAchat({ ...a, ...recue })), [4, "Payer la facture", C, "2026-12-05"]),
  );
  const saisie = op({ statut: "À valider", saisiPar: a.saisiPar, saisiLe: "2026-12-06T08:00:00Z", signatures: [] });
  avec({ factures: [f], ops: saisie, biens: bien }, () =>
    assert.deepEqual(vu(etatAchat({ ...a, ...recue })), [4, "Paiement à signer", "la gérante", "2026-12-06"]),
  );
  avec({ factures: [f], ops: op({ statut: "Refusée" }), biens: bien }, () =>
    assert.equal(suite({ ...a, ...recue }), "Payer la facture", "un paiement refusé est à refaire"),
  );
  avec({ factures: [f], ops: op({ statut: "Validée" }), biens: bien }, () => {
    const e = etatAchat({ ...a, ...recue });
    assert.deepEqual([e.cours, e.texte, e.qui, e.etapes[4].le], [5, "", undefined, "2026-12-07"]);
    assert.equal(suite({ ...a, ...recue }), "Terminé");
  });
});

test("achat refusé : le dossier s'arrête à l'autorisation, avec le mot écrit", () => {
  const a = achat("a3", { statut: "Refusée", motifRefus: "Budget" }),
    h = echelle("x", etatAchat(a));
  assert.equal(suite(a), "Refusé : Budget");
  assert.match(
    h,
    /<li class="arret"><span class="rond" role="img" aria-label="arrêt"><\/span><span class="nom">Autorisation<\/span><span class="detail"><b class="tard">Refusée<\/b>/,
  );
  assert.doesNotMatch(h, /aria-current|class="cours"/);
  assert.equal(h.match(/class="fait"/g).length, 1);
});

test("mois d'un prestataire : de l'attente du rapport à la décharge", () => {
  const jour = (o) => (o || "").slice(0, 10),
    P = [0, 1, 2, 3, 4].map((k) => etatMois(mois(k)));
  assert.deepEqual(
    P.map((e) => [e.cours, e.texte, e.qui]),
    [
      [0, "Rapport attendu", "le prestataire"],
      [1, "Rapport à valider", "la direction ou la gérante"],
      [2, "Facture à éditer", "la comptabilité"],
      [3, "Paiement à saisir", "la comptabilité"],
      [4, "", undefined],
    ],
  );
  assert.equal(P[0].depuis, undefined, "aucune date n'est inventée pour un rapport attendu");
  assert.equal(P[1].depuis, mois(1).rapport.le);
  assert.equal(P[2].depuis, mois(2).validation.le);
  assert.equal(P[4].etapes.length, 4, "payé par virement, sans décharge demandée");
  const especes = etatMois({ ...mois(4), mode: "Espèces" });
  assert.deepEqual([especes.etapes.length, especes.cours, especes.texte], [5, 4, "Décharge à signer"]);
  const corriger = etatMois({ ...mois(0), renvoi: { motif: "x", le: "2026-12-03T10:00:00Z" } });
  assert.deepEqual([corriger.texte, jour(corriger.depuis)], ["Rapport à corriger", "2026-12-03"]);
});

test("l'échelle écrit la limite, son dépassement, et rien quand la donnée manque", () => {
  const e = { etapes: [{ nom: "A", le: "2026-12-01T09:00:00Z" }, { nom: "B" }, { nom: "C" }], cours: 1 },
    h = (plus) => echelle("d", { ...e, ...plus });
  assert.match(h(), /<span class="le">01\/12\/2026<\/span>/);
  assert.equal(h().match(/aria-current="step"/g).length, 1);
  assert.doesNotMatch(h(), /detail|undefined|null|–/);
  assert.match(
    h({ qui: "la gérante", depuis: "2026-12-02" }),
    /<span>La gérante<\/span><span>depuis le 02\/12\/2026<\/span>/,
  );
  assert.match(h({ pour: "2000-01-31" }), /class="tard">Échéance passée le 31\/01\/2000/);
  assert.match(h({ pour: "2999-01-31" }), /<span>À faire avant le 31\/01\/2999/);
  assert.match(h({ texte: "<b>" }), /&lt;b&gt;/);
  assert.match(h({ cours: 3, texte: "Reste" }), /data-cours="2"/);
});

test("le point glisse une fois quand le dossier avance, jamais à l'ouverture", () => {
  assert.equal(glissement("g", 1, 0), null);
  assert.equal(glissement("g", 1, 5000), null, "un rendu sans changement ne bouge rien");
  assert.deepEqual(glissement("g", 2, 6000), { de: 1, ecoule: 0 });
  assert.deepEqual(glissement("g", 2, 6100), { de: 1, ecoule: 100 }, "un second rendu reprend le mouvement");
  assert.equal(glissement("g", 2, 6000 + DUREE_POINT), null);
  assert.equal(glissement("autre", 3, 6000), null);
});
