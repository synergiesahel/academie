/**
 * Retour après un geste (src/ui/retour.js), dans un vrai navigateur et sur les
 * données fictives : base simulée comme dans captures.mjs, rien n'est lu ni
 * écrit dans une vraie base.
 *
 * Sur l'Accueil, les Congés, les Actions, la Présence et la fiche : un
 * enregistrement refusé, puis une réponse perdue alors que la base a écrit,
 * puis un second essai qui réussit sans rien créer en double. À chaque fois, le
 * message doit être juste, n'apparaître qu'après la réponse de la base et
 * survivre au nouveau rendu de la page. Un dossier d'achat, lui, n'avance d'une
 * étape qu'après cette réponse.
 *
 * Usage (après « npm run build ») :
 *   PLAYWRIGHT_CORE=/chemin/vers/playwright-core CHROMIUM=/chemin/vers/chrome \
 *     node tests/profils/confirmations.mjs [dossier de captures]
 * Code de sortie 1 si un contrôle échoue.
 */
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { jeuFictif } from "./donnees-fictives.mjs";

const { chromium } = await import(process.env.PLAYWRIGHT_CORE || "playwright-core");
const DIST = path.resolve(process.env.DIST || new URL("../../dist", import.meta.url).pathname);
const SORTIE = process.argv[2];
if (SORTIE) fs.mkdirSync(SORTIE, { recursive: true });
const env = fs.readFileSync(new URL("../../.env", import.meta.url), "utf8");
const SB = (env.match(/^VITE_SUPABASE_URL=(.+)$/m) || [])[1].trim();
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css" };
const serveur = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let f = path.join(DIST, p.endsWith("/") ? p + "index.html" : p);
  if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DIST, "404.html");
  res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" });
  res.end(fs.readFileSync(f));
});
await new Promise((r) => serveur.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${serveur.address().port}`;
const b64u = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const navigateur = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  headless: true,
  args: ["--no-sandbox"],
});
const HEURE = "\\d{1,2}\\sh\\s\\d{2}",
  DELAI = 250;

/** Ouvre une page. `base.mode` décide du sort des écritures : ok, refus ou perdue (la base écrit, la réponse n'arrive pas). */
async function ouvrir(role, adresse, largeur) {
  const ds = jeuFictif(role),
    docs = Object.fromEntries(ds.docs.map((d) => [d.path, { ...d, updated_at: "2026-12-01T00:00:00Z" }])),
    base = { mode: "ok", ecrits: [], docs },
    ctx = await navigateur.newContext({
      viewport: { width: largeur, height: 900 },
      locale: "fr-FR",
      timezoneId: "Africa/Ndjamena",
    }),
    exp = Math.floor(Date.now() / 1000) + 86400,
    compte = { sub: ds.uid, email: ds.email, role: "authenticated", aud: "authenticated", exp },
    session = {
      access_token: `${b64u({ alg: "HS256", typ: "JWT" })}.${b64u(compte)}.sig`,
      token_type: "bearer",
      expires_in: 86400,
      expires_at: exp,
      refresh_token: "r",
      user: {
        id: ds.uid,
        email: ds.email,
        aud: "authenticated",
        role: "authenticated",
        app_metadata: { academie_mdp: "choisi" },
        user_metadata: {},
        created_at: "2026-12-01T00:00:00Z",
      },
    };
  await ctx.addInitScript((s) => localStorage.setItem("ssa-academie-auth", s), JSON.stringify(session));
  await ctx.routeWebSocket(/.*/, () => {});
  let horloge = Date.now();
  await ctx.route(SB + "/**", async (r) => {
    const u = new URL(r.request().url()),
      m = r.request().method(),
      json = (x, status = 200) =>
        r.fulfill({ status, contentType: "application/json", body: JSON.stringify(x) }).catch(() => {});
    if (u.pathname.endsWith("/rpc/rattacher")) return json(role);
    if (!u.pathname.endsWith("/rest/v1/docs")) return json({});
    const vise = (u.searchParams.get("path") || "").replace(/^eq\./, "");
    if (m === "GET") {
      if (vise) return json(docs[vise] ? [docs[vise]] : []);
      const off = Number(u.searchParams.get("offset") || 0),
        lim = Number(u.searchParams.get("limit") || 1000);
      return json(Object.values(docs).slice(off, off + lim));
    }
    await new Promise((f) => setTimeout(f, DELAI));
    if (base.mode === "refus")
      return json({ code: "42501", message: "new row violates row-level security policy" }, 403);
    const c = JSON.parse(r.request().postData() || "{}"),
      p = c.path || vise;
    /* Comme la base : pas deux fois le même chemin, et pas d'écriture sur une version dépassée. */
    if (m === "POST" && docs[p]) return json({ code: "23505", message: "duplicate key value" }, 409);
    const version = (u.searchParams.get("updated_at") || "").replace(/^eq\./, "");
    if (m === "PATCH" && (!docs[p] || (version && version !== docs[p].updated_at))) return json([]);
    docs[p] = { path: p, data: c.data, updated_at: new Date(++horloge).toISOString() };
    base.ecrits.push(p);
    if (base.mode === "perdue") return r.abort().catch(() => {});
    return json([docs[p]]);
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  base.erreurs = [];
  page.on("pageerror", (e) => base.erreurs.push(String(e)));
  await page.goto(BASE + "/", { waitUntil: "load" });
  await page.waitForFunction(
    () => document.querySelector("#ssaOut") && document.querySelector("#main .accueil-grille, #main .panel.empty"),
  );
  await page.evaluate((a) => {
    history.pushState(null, "", a);
    dispatchEvent(new PopStateEvent("popstate"));
  }, adresse);
  await page.waitForTimeout(400);
  await page.waitForFunction(() => !document.querySelector("#main").hasAttribute("aria-busy"));
  return { ctx, page, base };
}

const attendre = (page, selecteur, motif) =>
  page.waitForFunction(
    ([s, m]) => [...document.querySelectorAll(s)].some((e) => new RegExp(m).test(e.textContent)),
    [selecteur, motif],
  );
const texte = (page, s) => page.locator(s).first().textContent();

/** Refus, réponse perdue, puis réussite par « Réessayer » ou par `reprendre`. `zone` : où se lisent les échecs ; `final` : la réussite. */
async function parcourir({ page, base, nom }, { cliquer, zone, final, message, reprendre }) {
  base.ecrits.length = 0; // la connexion elle-même inscrit la date de visite
  base.mode = "refus";
  await cliquer();
  assert.equal(await texte(page, zone), "Enregistrement…", "rien n'est annoncé avant la réponse de la base");
  await attendre(page, zone, "^Rien n'est enregistré : .+ Réessayer$");
  assert.doesNotMatch(await texte(page, zone), new RegExp(HEURE));
  if (SORTIE) await page.screenshot({ path: path.join(SORTIE, `${nom}-refus.png`) });
  base.mode = "perdue";
  await page.locator(`${zone} .reessayer`).click();
  await attendre(page, zone, "^Connexion perdue : l'enregistrement n'est pas confirmé\\. Réessayer$");
  assert.equal(base.ecrits.length, 1, "la base a écrit, la réponse est perdue");
  base.mode = "ok";
  if (reprendre) await reprendre();
  else await page.locator(`${zone} .reessayer`).click();
  await attendre(page, final, message);
  if (SORTIE) await page.screenshot({ path: path.join(SORTIE, `${nom}-reussi.png`) });
  assert.ok(base.ecrits.length > 0);
  await page.waitForTimeout(500);
  const aLEcran = await page.evaluate((s) => {
    const y = document.querySelector(s).getBoundingClientRect().top;
    return (y > 0 && y < innerHeight) || !!document.querySelector("#annonce.visible");
  }, final);
  assert.ok(aLEcran, "le message se voit sans faire défiler la page");
  assert.match(await texte(page, final), new RegExp(message), "le message survit au nouveau rendu");
  await attendre(page, "#annonce", HEURE);
  assert.equal(await page.locator("#staleChip").count(), 0, "son propre enregistrement ne demande pas d'actualiser");
}
/** Nombre de fois où la base contient ce champ avec cette valeur. */
const compter = (base, valeur, champ) => JSON.stringify(base.docs).split(`"${champ}":${valeur}`).length - 1;
const eclaires = (page) => page.locator("#main .eclaire").count();

const PAGES = {
  accueil: [
    "Gérante",
    "/accueil",
    async (o) => {
      const { page } = o,
        lignes = page.locator(".priorites > .liste-priorites > li:not(.referme)"),
        a = page.locator(".priorites > .liste-priorites .decider").first(),
        id = await a.getAttribute("data-conge"),
        li = `.priorites li:has(> .decider[data-conge="${id}"])`,
        compteur = Number(await texte(page, ".compteur .v"));
      await parcourir(o, {
        cliquer: () => page.locator(`${li} [data-dec="Approuvée"]`).click(),
        zone: `${li} [data-decmsg]`,
        final: "[data-retour-page]",
        message: `^Demande de .+ approuvée à ${HEURE}$`,
      });
      assert.equal(await page.locator(li).count(), 0, "la ligne traitée quitte la liste");
      assert.equal(Number(await texte(page, ".compteur .v")), compteur - 1, "le compteur change");
      assert.ok(await lignes.count());
      assert.equal(await page.evaluate(() => document.activeElement.tagName), "LI", "la ligne suivante a le focus");
    },
  ],
  conges: [
    "Gérante",
    "/conges",
    async (o) => {
      const { page } = o,
        id = await page.locator(".a-decider li").first().getAttribute("data-leave"),
        li = `.a-decider li[data-leave="${id}"]`,
        total = await page.locator(".a-decider li").count();
      await parcourir(o, {
        cliquer: () => page.locator(`${li} [data-ldec="Approuvée"]`).click(),
        zone: `${li} [data-lmsg]`,
        final: "[data-retour-page]",
        message: `^Demande de .+ approuvée à ${HEURE}$`,
      });
      assert.equal(await page.locator(".a-decider li:not(.referme)").count(), total - 1);
      assert.match(await texte(page, `tr[data-leave="${id}"]`), /Approuvée/);
    },
  ],
  actions: [
    "Associate",
    "/actions",
    async (o) => {
      const { page } = o,
        id = await page.locator("tr[data-act]:has([data-asave])").first().getAttribute("data-act"),
        tr = `tr[data-act="${id}"]`;
      await page.locator(`${tr} [data-anote]`).fill("Pièces relues");
      await parcourir(o, {
        cliquer: () => page.locator(`${tr} [data-asave]`).click(),
        zone: `${tr} [data-amsg]`,
        final: `${tr} [data-amsg]`,
        message: `^Enregistré à ${HEURE}$`,
      });
      assert.equal(await page.locator(`${tr} [data-anote]`).inputValue(), "Pièces relues");
      assert.equal(await eclaires(page), 1, "la ligne s'éclaire");
      await page.waitForTimeout(1700);
      assert.equal(await eclaires(page), 0, "une seule fois");
      await page.locator(`${tr} [data-anote]`).fill("Encore un mot");
      assert.equal(await texte(page, `${tr} [data-amsg]`), "", "une nouvelle saisie efface le message");
    },
  ],
  presence: [
    "Associate",
    "/presence",
    async (o) => {
      const { page } = o,
        tr = "tr.moi",
        s = page.locator(`${tr} [data-pd]`).first(),
        v = (await s.inputValue()) === "M" ? "P" : "M";
      await s.selectOption(v);
      await parcourir(o, {
        cliquer: () => page.locator(`${tr} [data-psave]`).click(),
        zone: `${tr} [data-pmsg]`,
        final: `${tr} [data-pmsg]`,
        message: `^Enregistré à ${HEURE}$`,
      });
      assert.equal(await s.inputValue(), v);
      await page.locator('[data-wk="7"]').click();
      assert.equal(await texte(page, `${tr} [data-pmsg]`), "", "le message ne passe pas à la semaine suivante");
    },
  ],
  fiche: [
    "Associate",
    "/performance/fiche?de=C06",
    async (o) => {
      const { page } = o;
      await page.locator("[role=tab]", { hasText: "Formation" }).click();
      const volet = 'details[data-garder="mois-6"]',
        tr = `${volet} tr[data-row="C06|A06"]`;
      if (!(await page.locator(volet).evaluate((d) => d.open))) await page.locator(`${volet} > summary`).click();
      await page.locator(`${tr} [data-f="c"]`).fill("Plan envoyé");
      await parcourir(o, {
        cliquer: () => page.locator(`${tr} [data-save]`).click(),
        zone: `${tr} [data-msg]`,
        final: `${tr} [data-msg]`,
        message: `^Enregistré à ${HEURE}$`,
      });
      assert.ok(await page.locator(volet).evaluate((d) => d.open), "le mois reste ouvert");
      assert.ok(await page.locator(tr).isVisible());
      assert.equal(await page.locator(`${tr} [data-f="c"]`).inputValue(), "Plan envoyé");
    },
  ],
  /* Étapes d'un dossier (src/ui/etapes.js) : le point n'avance qu'après la réponse de la base, et glisse une fois. */
  "dossier-achat": [
    "Gérante",
    "/comptabilite/achats",
    async ({ page, base, nom }) => {
      const E = "#main .etapes",
        etape = () => page.locator(E).getAttribute("data-cours"),
        glisse = () => page.evaluate(() => window.__glisse),
        enVue = () =>
          page.evaluate(() => {
            const y = document.querySelector("#main .etapes [aria-current]").getBoundingClientRect().top;
            return y > 40 && y < innerHeight - 100;
          });
      await page.evaluate(() => {
        window.__glisse = 0;
        addEventListener("animationstart", (e) => e.animationName === "glisse" && window.__glisse++);
      });
      await page.locator('[data-cx="achOuvrir|a3"]').first().click();
      await page.waitForSelector(E);
      assert.equal(await etape(), "1");
      assert.ok(await enVue(), "le dossier s'ouvre sur ses étapes");
      base.mode = "refus";
      await page.locator('[data-cx="achAutoriser|a3"]').click();
      await attendre(page, "#main .err", "refusé");
      assert.deepEqual([await etape(), await glisse()], ["1", 0], "un refus ne déplace rien");
      if (SORTIE) await page.screenshot({ path: path.join(SORTIE, `${nom}-refus.png`) });
      base.mode = "ok";
      await page.locator('[data-cx="achAutoriser|a3"]').click();
      await page.waitForTimeout(DELAI / 2);
      assert.equal(await etape(), "1", "rien ne bouge avant la réponse de la base");
      await page.waitForFunction((s) => document.querySelector(s).dataset.cours === "2", E);
      await page.waitForTimeout(700);
      assert.ok((await glisse()) >= 1, "le point glisse");
      assert.ok(await enVue(), "l'étape suivante est à l'écran");
      const fait = await glisse();
      await page.locator("[role=tab]", { hasText: "En cours" }).click();
      await page.locator('[data-cx="achOuvrir|a3"]').first().click();
      await page.waitForTimeout(500);
      assert.equal(await glisse(), fait, "rouvrir le dossier ne le rejoue pas");
      if (SORTIE) await page.screenshot({ path: path.join(SORTIE, `${nom}-reussi.png`) });
    },
  ],
  "nouvelle-demande": [
    "Associate",
    "/conges",
    async (o) => {
      const { page } = o,
        onglet = page.locator("[role=tab]", { hasText: "Nouvelle demande" });
      if (await onglet.count()) await onglet.click();
      await page.locator("#lSave").click();
      assert.equal(await texte(page, "#lMsg"), "Indiquez la date de début.");
      await page.locator("#lT").selectOption("Récupération");
      await page.locator("#lF").fill("2027-03-08");
      await parcourir(o, {
        cliquer: () => page.locator("#lSave").click(),
        zone: "#lMsg",
        final: "#lMsg",
        message: `^Demande envoyée à ${HEURE}$`,
        /* La personne appuie de nouveau sur « Envoyer », et non sur « Réessayer ». */
        reprendre: () => page.locator("#lSave").click(),
      });
      assert.equal(compter(o.base, '"2027-03-08"', "from"), 1, "une seule demande");
      assert.equal(await page.locator("#lF").inputValue(), "", "le formulaire est vidé");
      assert.equal(new Set(o.base.ecrits).size, 1);
    },
  ],
  "nouvelle-action": [
    "Associate",
    "/actions",
    async (o) => {
      const { page } = o,
        onglet = page.locator("[role=tab]", { hasText: "Nouvelle action" });
      if (await onglet.count()) await onglet.click();
      await page.locator("#naT").fill("Action sans doublon");
      await parcourir(o, {
        cliquer: () => page.locator("#naAdd").click(),
        zone: "#naMsg",
        final: "#naMsg",
        message: `^Action ajoutée à ${HEURE}$`,
        reprendre: () => page.locator("#naAdd").click(),
      });
      assert.equal(compter(o.base, '"Action sans doublon"', "titre"), 1, "une seule action");
    },
  ],
  "sous-action": [
    "Associate",
    "/actions",
    async (o) => {
      const { page } = o,
        id = await page.locator("tr[data-act]:has([data-asave])").first().getAttribute("data-act"),
        tr = `tr[data-act="${id}"]`,
        volet = page.locator(`${tr} details:has([data-sadd])`);
      if (!(await volet.evaluate((d) => d.open))) await volet.locator("summary").click();
      await page.locator(`${tr} [data-stitre]`).fill("Étape sans doublon");
      await parcourir(o, {
        cliquer: () => page.locator(`${tr} [data-sadd]`).click(),
        zone: `${tr} [data-smsg]`,
        final: `${tr} [data-smsg]`,
        message: `^Enregistré à ${HEURE}$`,
        reprendre: () => page.locator(`${tr} [data-sadd]`).click(),
      });
      assert.equal(compter(o.base, '"Étape sans doublon"', "titre"), 1, "une seule sous-action");
    },
  ],
};

let echecs = 0;
for (const largeur of [1366, 390])
  await Promise.all(
    Object.entries(PAGES).map(async ([cle, [role, adresse, controle]]) => {
      const nom = `${cle}-${largeur}`,
        o = await ouvrir(role, adresse, largeur);
      try {
        await controle({ ...o, nom });
        assert.deepEqual(o.base.erreurs, []);
        console.log(`${nom} : juste`);
      } catch (e) {
        echecs++;
        console.log(`${nom} : ${String(e.message || e).slice(0, 700)}`);
        if (SORTIE) await o.page.screenshot({ path: path.join(SORTIE, `${nom}-echec.png`) }).catch(() => {});
      }
      await o.ctx.close();
    }),
  );
await navigateur.close();
serveur.close();
console.log(echecs ? `${echecs} contrôle(s) en échec` : "Tous les messages sont justes");
process.exit(echecs ? 1 : 0);
