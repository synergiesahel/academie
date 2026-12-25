/**
 * Contrôle de l'apparence (refonte T5) pour les 8 rôles, sur ordinateur
 * (1366 px) et sur téléphone (390 px), avec le jeu de données fictif et la
 * connexion simulée de captures.mjs : rien n'est lu ni écrit dans une vraie base.
 *
 * Pour chaque rubrique du menu de chaque rôle :
 *   - débordement horizontal de la page (défilement de côté) ;
 *   - contraste de chaque texte visible sur son fond réel (WCAG 2.1 AA :
 *     4,5 pour le texte courant, 3 pour le grand texte) ;
 *   - erreurs de la page.
 *
 * Usage (après « npm run build ») :
 *   PLAYWRIGHT_CORE=/chemin/vers/playwright-core CHROMIUM=/chemin/vers/chrome \
 *     node tests/profils/apparence.mjs [fichier de rapport]
 * Code de sortie 1 si un écart est trouvé.
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { jeuFictif, ROLES_FICTIFS } from "./donnees-fictives.mjs";

const { chromium } = await import(process.env.PLAYWRIGHT_CORE || "playwright-core");
const DIST = path.resolve(process.env.DIST || new URL("../../dist", import.meta.url).pathname);
const SORTIE = process.argv[2];
const env = fs.readFileSync(new URL("../../.env", import.meta.url), "utf8");
const SB = (env.match(/^VITE_SUPABASE_URL=(.+)$/m) || [])[1].trim();
/* PROFILS="Gérante,Associate" limite le contrôle à ces profils, pour le répartir en parts parallèles. */
const PROFILS = process.env.PROFILS ? process.env.PROFILS.split(",") : ROLES_FICTIFS;
if (PROFILS.some((r) => !ROLES_FICTIFS.includes(r))) throw new Error(`Profil inconnu : ${PROFILS}`);
const LARGEURS = (process.env.LARGEURS || "1366,390").split(",").map(Number);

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

/* Exécuté dans la page : textes dont le contraste est insuffisant */
function auditer() {
  const rgba = (s) => {
    const k = s.match(/color\(srgb ([^)]+)\)/);
    if (k) {
      const v = k[1].split(/[ /]+/).filter(Boolean).map(Number);
      return [v[0] * 255, v[1] * 255, v[2] * 255, v.length > 3 ? v[3] : 1];
    }
    const m = s.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const v = m[1]
      .split(/[ ,/]+/)
      .filter(Boolean)
      .map(Number);
    return [v[0], v[1], v[2], v.length > 3 ? v[3] : 1];
  };
  const melange = (h, b) => [0, 1, 2].map((i) => h[i] * h[3] + b[i] * (1 - h[3])).concat(1);
  const fond = (el) => {
    const pile = [];
    for (let e = el; e; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.backgroundImage !== "none" && !/gradient/.test(cs.backgroundImage))
        return null; /* image : non mesurable */
      const c = rgba(cs.backgroundColor);
      if (c && c[3] > 0) {
        pile.push(c);
        if (c[3] === 1) break;
      }
    }
    return pile.reverse().reduce((b, c) => melange(c, b), [255, 255, 255, 1]);
  };
  const lum = (c) => {
    const f = (x) => ((x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
  };
  const ratio = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };
  const ecarts = [];
  const vus = new Set();
  for (const el of document.querySelectorAll("body *")) {
    if (el.closest("svg, picture, img, [aria-hidden='true']")) continue;
    const texte = [...el.childNodes]
      .filter((n) => n.nodeType === 3)
      .map((n) => n.textContent.trim())
      .join(" ")
      .trim();
    if (!texte) continue;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    if (!r.width || !r.height || cs.visibility === "hidden" || Number(cs.opacity) < 0.5) continue;
    if (el.matches(":disabled") || el.closest(":disabled")) continue; /* exemptés par la WCAG */
    const b = fond(el);
    if (!b) continue;
    const t = rgba(cs.color);
    if (!t) continue; /* couleur hors sRGB : non mesurée */
    const c = melange(t, b);
    const taille = parseFloat(cs.fontSize),
      gras = Number(cs.fontWeight) >= 700;
    const seuil = taille >= 24 || (gras && taille >= 18.66) ? 3 : 4.5;
    const v = ratio(c, b);
    const cle = `${cs.color}|${b.join()}|${taille}`;
    if (v < seuil && !vus.has(cle)) {
      vus.add(cle);
      ecarts.push({
        texte: texte.slice(0, 40),
        couleur: cs.color,
        fond: `rgb(${b.slice(0, 3).map(Math.round)})`,
        ratio: Math.round(v * 100) / 100,
        seuil,
      });
    }
  }
  const debordement = document.scrollingElement.scrollWidth - window.innerWidth;
  /* Premier élément qui dépasse à droite, pour localiser un débordement */
  let cause = "";
  if (debordement > 1)
    for (const el of document.querySelectorAll("#main *")) {
      if (el.getBoundingClientRect().right > window.innerWidth + 1) {
        cause =
          el.tagName.toLowerCase() +
          (el.id ? "#" + el.id : "") +
          (el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/).join(".") : "");
        break;
      }
    }
  return { debordement, cause, ecarts };
}

const rapport = {};
let total = 0;
for (const largeur of LARGEURS) {
  for (const role of PROFILS) {
    const ds = jeuFictif(role);
    const ctx = await navigateur.newContext({
      viewport: { width: largeur, height: 900 },
      locale: "fr-FR",
      timezoneId: "Africa/Ndjamena",
      reducedMotion: "reduce",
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
      return r.fulfill({ status: 200, contentType: "application/json", body: m === "GET" ? "{}" : "[]" });
    });
    const page = await ctx.newPage();
    const erreurs = [];
    page.on("pageerror", (e) => erreurs.push(String(e)));
    await page.goto(BASE + "/", { waitUntil: "load" });
    /* Sur téléphone, « Déconnexion » est dans le menu complet : présente, mais masquée. */
    await page.waitForSelector("#ssaOut", { state: "attached", timeout: 30000 });
    await page.waitForFunction(
      () =>
        document.querySelector("#main .accueil-grille, #main .panel.empty") &&
        !document.querySelector("#main").hasAttribute("aria-busy"),
      null,
      { timeout: 30000 },
    );
    await page.evaluate(() => document.fonts.ready);
    /* Espaces du menu, puis rubriques en onglets sous le titre : on relève leurs adresses. */
    const vues = [];
    for (const g of await page.$$eval("#nav .espace[data-g]", (bs) => bs.map((b) => b.dataset.g))) {
      await page.evaluate((x) => document.querySelector(`#nav .espace[data-g="${x}"]`).click(), g);
      await page.waitForTimeout(150);
      const liens = await page.$$eval("#main .rubriques a", (as) => as.map((a) => a.getAttribute("href")));
      vues.push(...(liens.length ? liens : [await page.evaluate(() => location.pathname + location.search)]));
    }
    const pages = {};
    for (const v of vues) {
      await page.evaluate((a) => {
        history.pushState(null, "", a);
        dispatchEvent(new PopStateEvent("popstate"));
      }, v);
      await page.waitForFunction(() => !document.querySelector("#main").hasAttribute("aria-busy"), null, {
        timeout: 30000,
      });
      await page.waitForTimeout(150);
      const res = await page.evaluate(auditer);
      if (res.debordement > 1 || res.ecarts.length) {
        pages[v] = res;
        total += res.ecarts.length + (res.debordement > 1 ? 1 : 0);
      }
    }
    rapport[`${role} · ${largeur} px`] = { rubriques: vues.length, ecarts: pages, erreurs };
    total += erreurs.length;
    console.log(
      `${role} · ${largeur} px : ${vues.length} rubriques, ${Object.keys(pages).length} avec écart, ${erreurs.length} erreur(s)`,
    );
    await ctx.close();
  }
}
if (SORTIE) fs.writeFileSync(SORTIE, JSON.stringify(rapport, null, 2) + "\n");
await navigateur.close();
serveur.close();
console.log(total ? `${total} écart(s)` : "Aucun écart");
process.exit(total ? 1 : 0);
