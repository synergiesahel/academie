/* Projets : qui en crée un, bilans par projet, par consultant et croisés, choix du projet d'une action. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { clientSimule } from "./profils/client-simule.mjs";
import { donneesFictives, jeuFictif, ROLES_FICTIFS } from "./profils/donnees-fictives.mjs";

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
const { GRADES_PROJET } = await import("../src/config/constants.js");
const { CAPACITES } = await import("../src/config/roles.js");
const { peut, viewAllowed } = await import("../src/core/permissions.js");
const { bilan, cesures, grouper, ouvertes, parUrgence, sansDoublon, SANS } =
  await import("../src/modules/quotidien/regroupement.js");
const service = await import("../src/modules/quotidien/projets-service.js");
const { vProjets } = await import("../src/modules/quotidien/projets.js");
const { vActions } = await import("../src/modules/quotidien/actions.js");
const lire = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");

const TOUT = donneesFictives();
for (const [p, v] of Object.entries(TOUT)) D[p] = structuredClone(v);
session.ME = { id: jeuFictif("Gérante").uid, email: "" };
init();
markReady();
await new Promise((r) => setTimeout(r, 80));
const EQUIPE = S.team;
/** L'état tel que la base le donne à ce rôle : son compte, les fiches et les actions qu'il lit. */
function comme(role) {
  const jeu = jeuFictif(role),
    lit = (c) =>
      jeu.docs.filter((d) => d.path.startsWith(c + "/")).map((d) => ({ id: d.path.slice(c.length + 1), ...d.data }));
  session.ROLE = role;
  S.uid = jeu.uid;
  S.canWrite = true;
  S.me = S.annu[jeu.uid];
  S.team = EQUIPE.filter((t) => lit("team").some((x) => x.id === t.id));
  S.actions = lit("actions");
  S.projets = lit("projets");
  Object.assign(S, { projSel: "", projTout: false, projEdit: false, projLu: null, afP: "", naP: "", afC: "" });
  return S.me.cid;
}
const T = "2026-12-23",
  A = (id, x) => ({
    id,
    cid: "C01",
    projet: "p1",
    week: "2026-12-21",
    echeance: "2026-12-24",
    statut: "À faire",
    ...x,
  });
const nb = (h, motif) => h.split(motif).length - 1;

test("bilan : une action reportée ne compte pas, sa copie la remplace", () => {
  const b = bilan(
    [
      A("1", { statut: "Terminé" }),
      A("2", { statut: "Reporté" }),
      A("3", { echeance: "2026-12-22" }),
      A("4", { cid: "C02", statut: "Bloqué" }),
    ],
    T,
  );
  assert.deepEqual(
    { ...b, part: Math.round(b.part * 100) },
    { total: 3, faites: 1, ouvertes: 2, enCours: 0, bloquees: 1, retard: 1, part: 33, personnes: ["C01", "C02"] },
  );
  assert.equal(bilan([], T).part, null);
});

test("les retards d'abord, les terminées à la fin ; une action lue deux fois ne compte qu'une fois", () => {
  const L = [
    A("fin", { statut: "Terminé", echeance: "2026-12-01" }),
    A("tôt", { echeance: "2026-12-23" }),
    A("tard", { echeance: "2026-12-18" }),
  ];
  assert.deepEqual(
    [...L].sort(parUrgence(T)).map((a) => a.id),
    ["tard", "tôt", "fin"],
  );
  const U = sansDoublon([A("1", { titre: "à jour" })], [A("1", { titre: "ancienne" }), A("2")]);
  assert.deepEqual(U.map((a) => a.titre || a.id).sort(), ["2", "à jour"]);
  assert.equal(ouvertes(L).length, 2);
  assert.deepEqual([...grouper(L, (a) => a.projet).keys()], ["p1"]);
});

test("qui crée un projet : quatre rôles, trois grades, et la même liste dans la base", () => {
  const attendus = ["Gérante", "Direction", "Responsable de bureau", "Senior Associate"];
  assert.deepEqual(CAPACITES["projets.creer"], attendus);
  for (const r of ROLES_FICTIFS) {
    comme(r);
    assert.equal(peut("projets.creer"), attendus.includes(r), r);
    assert.equal(viewAllowed("projets"), true, r);
  }
  const cid = comme("Associate"),
    moi = S.team.find((t) => t.id === cid),
    avant = moi.grade;
  for (const g of GRADES_PROJET) {
    moi.grade = g;
    assert.equal(peut("projets.creer"), true, g);
  }
  moi.grade = avant;
  const sql = lire("supabase/migrations/20270102090000_projets.sql"),
    regle = sql.slice(
      sql.indexOf("function academie_prive.cree_projet"),
      sql.indexOf("function academie_prive.tient_projet"),
    );
  for (const x of [...attendus, ...GRADES_PROJET]) assert.ok(regle.includes(`'${x}'`), x);
});

test("un projet est tenu par son responsable, son auteur ou la direction générale", () => {
  comme("Direction");
  assert.ok(service.tient(service.projetDe("beta")));
  comme("Associate"); /* C06, responsable de Beta */
  assert.ok(service.tient(service.projetDe("beta")));
  assert.ok(!service.tient(service.projetDe("alpha")));
});

test("la page a ses trois vues pour qui voit plusieurs personnes, et le formulaire pour qui peut créer", () => {
  comme("Gérante");
  const h = vProjets();
  for (const x of ["Par projet", "Par consultant", "Vue croisée", "Nouveau projet"])
    assert.ok(h.includes(`<h2>${x}</h2>`), x);
  assert.match(h, /Projets clos \(1\)/);
  assert.match(h, /data-projet="sans"/);
  comme("Stagiaire");
  const s = vProjets();
  assert.ok(s.includes("<h2>Par projet</h2>"));
  for (const x of ["Par consultant", "Vue croisée", "Nouveau projet"]) assert.ok(!s.includes(x), x);
});

test("la vue croisée compte chaque action ouverte une fois", () => {
  comme("Gérante");
  const h = vProjets(),
    x = h.slice(h.indexOf("<h2>Vue croisée"), h.indexOf("<h2>Nouveau projet"));
  const pied = [...x.slice(x.indexOf("<tfoot>")).matchAll(/>(\d+)<\/td>/g)].map((m) => Number(m[1]));
  assert.equal(pied.pop(), ouvertes(S.actions).length);
  assert.equal(
    pied.reduce((a, b) => a + b, 0),
    ouvertes(S.actions).length,
  );
});

test("un projet ouvert montre toutes ses actions, par consultant", () => {
  comme("Gérante");
  S.projSel = "alpha";
  S.projTout = true;
  const L = S.actions.filter((a) => a.projet === "alpha"),
    h = vProjets();
  assert.equal(nb(h, "data-pact="), L.length);
  assert.equal(nb(h, 'class="qui"'), new Set(L.map((a) => a.cid)).size);
  S.projSel = "C06";
  assert.equal(nb(vProjets(), "data-pact="), S.actions.filter((a) => a.cid === "C06").length);
});

test("un associate responsable d'un projet voit les actions lues par la base, et pas celles des autres projets", () => {
  comme("Associate");
  S.projSel = "beta";
  S.projTout = true;
  const avant = nb(vProjets(), "data-pact=");
  S.projLu = {
    at: Date.now(),
    actions: [
      A("z1", { cid: "C11", nom: "Achta Démo", projet: "beta", titre: "Note" }),
      A("z2", { cid: "C11", projet: "alpha", titre: "Ailleurs" }),
    ],
  };
  const h = vProjets();
  assert.equal(nb(h, "data-pact="), avant + 1);
  assert.match(h, /Achta Démo/);
  assert.doesNotMatch(h, /Ailleurs/);
});

test("nouvelle action : le projet se choisit ; sans projet créé, la page reste comme avant", () => {
  comme("Associate");
  let h = vActions();
  assert.match(h, /id="naPr"><option value="">Choisir<\/option>/);
  assert.match(h, /id="afP"/);
  assert.doesNotMatch(h, /Projet Gamma/, "un projet clos n'est plus proposé");
  S.projets = [];
  h = vActions();
  assert.doesNotMatch(h, /naPr|afP|data-aproj/);
  const src = lire("src/modules/quotidien/actions.js");
  assert.match(src, /if \(\$\("#naPr"\) && !projet\) return dire/);
  assert.match(src, /Choisissez d'abord le projet/);
});

test("une action rattachée ne redevient pas « sans projet » ; une ancienne reste modifiable", () => {
  comme("Gérante");
  S.projets = [{ id: "p1", nom: "Un", statut: "Ouvert", responsable: "C01" }];
  const semaine = S.actions[0].week;
  S.aweek = semaine;
  S.actions = [
    A("a", { week: semaine, echeance: "2099-01-01" }),
    A("b", { week: semaine, echeance: "2099-01-01", projet: "" }),
  ];
  const h = vActions(),
    ligne = (id) => h.slice(h.indexOf(`<tr data-act="${id}"`)).split("</tr>")[0];
  assert.doesNotMatch(ligne("a"), /À choisir/);
  assert.match(ligne("b"), /À choisir/);
  assert.match(ligne("b"), /data-asave/);
  S.afP = SANS;
  const f = vActions();
  assert.ok(f.includes('data-act="b"') && !f.includes('data-act="a"'));
});

test("les longs mots d'un nom de projet se coupent en fin de syllabe", () => {
  const vu = (x) => cesures(x).replaceAll("\u00AD", "-");
  assert.equal(vu("Fonctionnement interne"), "Fonction-ne-ment interne");
  assert.equal(vu("Évaluation du programme"), "Éva-lua-tion du pro-gram-me");
  assert.equal(vu("entrepreneurs maraîchères"), "entre-pre-neurs maraî-chè-res");
  assert.equal(cesures("Projet Alpha"), "Projet Alpha");
  assert.equal(cesures("Étude des filières maraîchères").replaceAll("\u00AD", ""), "Étude des filières maraîchères");
});
