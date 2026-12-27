/**
 * Captures avant et après d'une reprise, sur les données fictives.
 * Tous les appels à Supabase sont interceptés : rien n'est lu ni écrit dans
 * une vraie base. Branche d'outils, jamais fusionnée.
 *
 * node captures/capturer.mjs <lot>   (dossiers dist-avant et dist-apres déjà construits)
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { chromium } from "playwright-core";

const lot = process.argv[2];
const plan = JSON.parse(fs.readFileSync(new URL("./plan.json", import.meta.url), "utf8"))[lot];
const ICI = process.cwd();
const SORTIE = path.join(ICI, "sortie", lot);
fs.mkdirSync(SORTIE, { recursive: true });
const TAILLES = { 1366: 900, 1047: 898, 390: 844 };
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".webp": "image/webp", ".png": "image/png" };
const b64u = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const nav = await chromium.launch({ executablePath: process.env.CHROMIUM || "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox"] });
const axe = fs.readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const rapport = [];

function servir(dist) {
  const s = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    let f = path.join(dist, p.endsWith("/") ? p + "index.html" : p);
    if (!f.startsWith(dist) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dist, "404.html");
    res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" });
    res.end(fs.readFileSync(f));
  });
  return new Promise((r) => s.listen(0, "127.0.0.1", () => r({ s, base: `http://127.0.0.1:${s.address().port}` })));
}

async function ouvrir(base, depot, sc, largeur) {
  const { jeuFictif } = await import(path.join(depot, "tests/profils/donnees-fictives.mjs"));
  const env = fs.readFileSync(path.join(depot, ".env"), "utf8");
  const SB = env.match(/^VITE_SUPABASE_URL=(.+)$/m)[1].trim();
  const ds = jeuFictif(sc.role);
  const docs = Object.fromEntries([...ds.docs, ...(sc.docs || [])].map((d) => [d.path, { ...d, updated_at: "2026-12-01T00:00:00Z" }]));
  const ctx = await nav.newContext({ viewport: { width: largeur, height: sc.hauteur || TAILLES[largeur] || 900 }, locale: "fr-FR", timezoneId: "Africa/Ndjamena", reducedMotion: sc.mouvement ? "no-preference" : "reduce", isMobile: false, hasTouch: largeur < 500 });
  const exp = Math.floor(Date.now() / 1000) + 86400;
  const session = {
    access_token: b64u({ alg: "HS256", typ: "JWT" }) + "." + b64u({ sub: ds.uid, email: ds.email, role: "authenticated", aud: "authenticated", exp }) + ".sig",
    token_type: "bearer", expires_in: 86400, expires_at: exp, refresh_token: "r",
    user: { id: ds.uid, email: ds.email, aud: "authenticated", role: "authenticated", app_metadata: { academie_mdp: "choisi" }, user_metadata: {}, created_at: "2026-12-01T00:00:00Z" },
  };
  await ctx.addInitScript((s) => localStorage.setItem("ssa-academie-auth", s), JSON.stringify(session));
  await ctx.routeWebSocket(/.*/, () => {});
  /* Tout ce qui n'est ni la page locale ni la base simulée est refusé. */
  await ctx.route("**/*", (r) => (r.request().url().startsWith(base) || /^(data|blob):/.test(r.request().url()) ? r.continue() : r.abort()));
  let h = Date.now();
  const json = (r, x) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(x) });
  await ctx.route(SB + "/**", (r) => {
    const u = new URL(r.request().url()), m = r.request().method();
    if (u.pathname.endsWith("/rpc/rattacher")) return json(r, sc.role);
    if (u.pathname.endsWith("/rpc/actions_de_mes_projets")) return json(r, sc.rpc || []);
    if (!u.pathname.endsWith("/rest/v1/docs")) return json(r, {});
    const vise = (u.searchParams.get("path") || "").replace(/^eq\./, "");
    if (m === "GET") {
      if (vise) return json(r, docs[vise] ? [docs[vise]] : []);
      const off = Number(u.searchParams.get("offset") || 0), lim = Number(u.searchParams.get("limit") || 1000);
      return json(r, Object.values(docs).slice(off, off + lim));
    }
    if (sc.refus) return r.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ code: "42501", message: "new row violates row-level security policy" }) });
    const c = JSON.parse(r.request().postData() || "{}"), p = c.path || vise;
    docs[p] = { path: p, data: c.data, updated_at: new Date(++h).toISOString() };
    return json(r, [docs[p]]);
  });
  const page = await ctx.newPage();
  const erreurs = [];
  page.on("pageerror", (e) => erreurs.push(String(e)));
  const pret = () => page.waitForFunction(() => document.querySelector("#ssaOut") && document.querySelector("#main .foot-sig") && !document.querySelector("#main").hasAttribute("aria-busy"), null, { timeout: 30000 });
  await page.goto(base + (sc.url || "/"), { waitUntil: "load" });
  await pret();
  await page.evaluate(() => document.fonts.ready);
  /* L'adresse peut être lue avant l'annuaire : la rubrique est alors redemandée comme par un clic. */
  if (sc.url && (await page.evaluate(() => location.pathname)) !== sc.url.split("?")[0]) {
    await page.evaluate((a) => {
      history.pushState(null, "", a);
      dispatchEvent(new PopStateEvent("popstate"));
    }, sc.url);
    await page.waitForTimeout(250);
    await pret();
  }
  for (const e of sc.etapes || []) {
    if (e.clic) await page.locator(e.clic).first().click();
    if (e.choisir) await page.locator(e.choisir[0]).first().selectOption(e.choisir[1]);
    if (e.ecrire) await page.locator(e.ecrire[0]).first().fill(e.ecrire[1]);
    await page.waitForTimeout(250);
    await pret();
  }
  await page.waitForTimeout(900);
  return { ctx, page, erreurs };
}

const cotes = { avant: path.join(ICI, "avant"), apres: path.join(ICI, "apres") };
const taches = [];
for (const [cote, depot] of Object.entries(cotes)) {
  const { s, base } = await servir(path.join(depot, "dist"));
  s.unref();
  for (const sc of plan.scenarios) {
    if (sc.cote && sc.cote !== cote) continue;
    const S = { ...sc, ...(sc[cote] || {}) };
    for (const largeur of S.largeurs || plan.largeurs || [1366, 1047, 390]) taches.push({ cote, depot, base, S, largeur });
  }
}
async function faire({ cote, depot, base, S, largeur }) {
  const nom = `${S.nom}-${largeur}-${cote}.png`;
  try {
    const { ctx, page, erreurs } = await ouvrir(base, depot, S, largeur);
    const mesures = await page.evaluate((selecteurs) => {
      const vus = {};
      for (const q of selecteurs) {
        const L = [...document.querySelectorAll(q)].filter((e) => e.getClientRects().length);
        vus[q] = {
          nombre: L.length,
          entiersAlEcran: L.filter((e) => { const b = e.getBoundingClientRect(); return b.top >= 0 && b.left >= 0 && b.bottom <= innerHeight && b.right <= innerWidth + 1; }).length,
          premier: L[0] ? (({ top, bottom, left, right }) => ({ top: Math.round(top), bottom: Math.round(bottom), left: Math.round(left), right: Math.round(right) }))(L[0].getBoundingClientRect()) : null,
        };
      }
      const defilent = [...document.querySelectorAll("#main .tw, #main .liste-cartes")].filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 1).map((e) => `${e.className} ${e.scrollWidth}/${e.clientWidth}`);
      return { adresse: location.pathname + location.search, debordementPage: document.scrollingElement.scrollWidth - innerWidth, tableauxQuiDefilent: defilent, vus };
    }, S.mesurer || []);
    let sansIntitule;
    if (S.axe) {
      await page.evaluate(axe);
      sansIntitule = await page.evaluate(async () => {
        const r = await window.axe.run(document, { runOnly: { type: "rule", values: ["label", "select-name", "button-name", "link-name", "input-button-name", "aria-input-field-name"] } });
        return r.violations.flatMap((v) => v.nodes.map((n) => v.id + " " + n.target.join(" ")));
      });
    }
    /* Mouvement : figé à des instants précis après une navigation, puis contrôle qu'un simple rendu ne le relance pas. */
    let mouvement;
    if (S.mouvement) {
      const enCours = () => page.evaluate(() => document.getAnimations().map((a) => a.animationName).filter((n) => n && n.startsWith("echelle")));
      await page.waitForTimeout(600);
      const auRepos = await enCours();
      await page.evaluate(() => {
        dispatchEvent(new PopStateEvent("popstate"));
        document.getAnimations().forEach((a) => a.pause());
      });
      const arrivee = await enCours();
      for (const ms of S.mouvement) {
        await page.evaluate((x) => document.getAnimations().forEach((a) => (a.currentTime = x)), ms);
        await page.screenshot({ path: path.join(SORTIE, `${S.nom}-${largeur}-${ms}ms.png`) });
      }
      /* Un rendu sans changement de page : « Refuser » puis « Annuler » sur un congé réécrit #main par render(). */
      await page.waitForTimeout(700);
      const conge = page.locator("[data-dec='Refusée']").first();
      const vieux = (await conge.count()) > 0;
      if (vieux) {
        await page.evaluate(() => { window.__ancien = document.querySelector(".quinzaine"); });
        await conge.click();
        await page.locator(".decider .btn.ghost").first().click();
      }
      mouvement = { auRepos, arrivee, apresRendu: await enCours(), rendueANouveau: vieux && (await page.evaluate(() => window.__ancien !== document.querySelector(".quinzaine"))) };
    }
    if (!S.sansImage) await page.screenshot({ path: path.join(SORTIE, nom), fullPage: !!S.entiere });
    rapport.push({ nom, role: S.role, ...mesures, ...(sansIntitule ? { sansIntitule } : {}), ...(mouvement ? { mouvement } : {}), erreurs });
    await ctx.close();
  } catch (e) {
    rapport.push({ nom, role: S.role, echec: String(e).slice(0, 600) });
  }
}
const file = [...taches];
await Promise.all(Array.from({ length: 4 }, async () => { while (file.length) await faire(file.shift()); }));
rapport.sort((a, b) => a.nom.localeCompare(b.nom));
fs.writeFileSync(path.join(SORTIE, "rapport.json"), JSON.stringify(rapport, null, 1) + "\n");
await nav.close();
const echecs = rapport.filter((r) => r.echec || r.erreurs.length);
console.log(`${rapport.length} captures, ${echecs.length} en échec`);
for (const e of echecs) console.log(e.nom, e.echec || e.erreurs.join(" | "));
process.exit(echecs.length ? 1 : 0);
