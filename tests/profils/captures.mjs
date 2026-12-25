/**
 * Captures de l'accueil et du menu pour chacun des 8 rôles, avec le jeu de
 * données fictif (donnees-fictives.mjs) et une connexion simulée : les appels
 * à Supabase sont interceptés, rien n'est lu ni écrit dans une vraie base.
 *
 * Usage (après « npm run build ») :
 *   PLAYWRIGHT_CORE=/chemin/vers/playwright-core CHROMIUM=/chemin/vers/chrome \
 *     node tests/profils/captures.mjs [dossier de sortie]
 * Sortie : une image par rôle et rapport.json (rubriques du menu, blocs, compteurs,
 * erreurs de la page, écritures tentées).
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { jeuFictif, ROLES_FICTIFS } from "./donnees-fictives.mjs";

const { chromium } = await import(process.env.PLAYWRIGHT_CORE || "playwright-core");
const DIST = path.resolve(process.env.DIST || new URL("../../dist", import.meta.url).pathname);
const SORTIE = path.resolve(process.argv[2] || new URL("../../docs/captures/profils", import.meta.url).pathname);
const env = fs.readFileSync(new URL("../../.env", import.meta.url), "utf8");
const SB = (env.match(/^VITE_SUPABASE_URL=(.+)$/m) || [])[1].trim();
fs.mkdirSync(SORTIE, { recursive: true });

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".webp": "image/webp",
  ".png": "image/png",
};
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
const rapport = {};
const fichier = (r) =>
  r
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ /g, "-");

for (const role of ROLES_FICTIFS) {
  const ds = jeuFictif(role);
  const largeur = Number(process.env.LARGEUR || 1366);
  const ctx = await navigateur.newContext({
    viewport: { width: largeur, height: 900 },
    locale: "fr-FR",
    timezoneId: "Africa/Ndjamena",
  });
  const exp = Math.floor(Date.now() / 1000) + 86400;
  const jeton =
    b64u({ alg: "HS256", typ: "JWT" }) +
    "." +
    b64u({ sub: ds.uid, email: ds.email, role: "authenticated", aud: "authenticated", exp }) +
    ".sig";
  const session = {
    access_token: jeton,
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
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) =>
    r.fulfill({ status: 200, contentType: "text/css", body: "" }),
  );
  const ecritures = [];
  await ctx.route(SB + "/**", async (r) => {
    const u = new URL(r.request().url()),
      m = r.request().method();
    if (u.pathname.endsWith("/rpc/rattacher"))
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(role) });
    if (u.pathname.endsWith("/rest/v1/docs") && m === "GET") {
      const off = Number(u.searchParams.get("offset") || 0),
        lim = Number(u.searchParams.get("limit") || 1000);
      return r.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(ds.docs.slice(off, off + lim)),
      });
    }
    if (u.pathname.endsWith("/rest/v1/docs")) {
      const { path: chemin, data } = JSON.parse(r.request().postData() || "{}"),
        p = chemin || (u.searchParams.get("path") || "").replace(/^eq\./, "");
      ecritures.push(p || "?");
      return r.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([{ path: p, data, updated_at: new Date().toISOString() }]),
      });
    }
    return r.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });
  const page = await ctx.newPage();
  const erreurs = [];
  page.on("pageerror", (e) => erreurs.push(String(e)));
  page.on("console", (c) => c.type() === "error" && !/WebSocket/.test(c.text()) && erreurs.push(c.text()));
  await page.goto(BASE + "/", { waitUntil: "load" });
  await page.waitForSelector("#ssaOut", { state: "attached", timeout: 30000 });
  await page.waitForFunction(
    () =>
      document.querySelector("#main .accueil-grille, #main .panel.empty") &&
      !document.querySelector("#main").hasAttribute("aria-busy"),
    null,
    { timeout: 30000 },
  );
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(2500); /* fin des transitions d'apparition */
  const info = await page.evaluate(() => ({
    adresse: location.pathname,
    menu: [...document.querySelectorAll("#nav .espace[data-g]")].map((e) => e.textContent.trim()),
    blocs: [...document.querySelectorAll("#main .bloc-accueil")].map((b) => ({
      titre: b.querySelector("h2").textContent,
      constat: b.querySelector(".constat").textContent,
    })),
    bandeaux: [...document.querySelectorAll("#main .banner")].map((b) => b.textContent.trim()),
    titre: (document.querySelector("#main h1") || {}).textContent,
    precision: (document.querySelector("#main .precision") || {}).textContent,
    compteurs: [...document.querySelectorAll("#main .compteur")].map((c) => c.textContent.replace(/\s+/g, " ").trim()),
    priorites: [...document.querySelectorAll("#main .liste-priorites li")].map((l) =>
      l.textContent.replace(/\s+/g, " ").trim(),
    ),
    echeances: [...document.querySelectorAll("#main .liste-echeances li")].map((l) =>
      l.textContent.replace(/\s+/g, " ").trim(),
    ),
    activite: [...document.querySelectorAll("#main .liste-activite li")].map((l) =>
      l.textContent.replace(/\s+/g, " ").trim(),
    ),
    attentes: [...document.querySelectorAll("#main .liste-attentes li")].map((l) =>
      l.textContent.replace(/\s+/g, " ").trim(),
    ),
  }));
  /* Le menu latéral est fixe : la fenêtre prend la hauteur de la page pour qu'il soit capturé en entier. */
  const hauteur = await page.evaluate(() =>
    Math.max(document.documentElement.scrollHeight, document.querySelector("#nav").scrollHeight + 300),
  );
  await page.setViewportSize({ width: largeur, height: hauteur });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SORTIE, `${fichier(role)}.png`) });
  /* Page Accès et rôles : lecture seule pour la Direction, panneau latéral ouvert pour la gérante */
  await page.evaluate(() => {
    history.pushState(null, "", "/administration/acces");
    dispatchEvent(new PopStateEvent("popstate"));
  });
  await page.waitForTimeout(300);
  if (await page.$("#main tr[data-accrow]")) {
    await page.setViewportSize({ width: largeur, height: 900 });
    const modifier = await page.$("#main [data-accedit]");
    if (modifier) {
      await modifier.click();
      await page.waitForSelector("#accPanel");
    }
    await page.waitForTimeout(2500);
    const h2 = await page.evaluate(() => Math.max(document.documentElement.scrollHeight, 900));
    await page.setViewportSize({ width: largeur, height: h2 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(SORTIE, `${fichier(role)}-acces.png`) });
    info.acces = await page.evaluate(() => ({
      listesDeroulantesDansLeTableau: document.querySelectorAll("#main table select").length,
      panneau: !!document.querySelector("#accPanel"),
      demandesATraiter: [...document.querySelectorAll("#main .tile")]
        .map((t) => t.textContent.replace(/\s+/g, " ").trim())
        .find((t) => t.startsWith("Demandes")),
    }));
  }
  rapport[role] = { ...info, documentsLus: ds.docs.length, documentsDuJeu: ds.total, erreurs, ecritures };
  console.log(
    role,
    info.adresse,
    `${info.blocs.length} blocs`,
    `${ds.docs.length}/${ds.total} documents`,
    erreurs.length ? "ERREURS " + erreurs.join(" | ") : "",
  );
  await ctx.close();
}
fs.writeFileSync(path.join(SORTIE, "rapport.json"), JSON.stringify(rapport, null, 2) + "\n");
await navigateur.close();
serveur.close();
