/**
 * Garde les fichiers de l'Académie sur le disque de l'appareil.
 * Produit à la construction (vite.config.js), avec la liste des fichiers.
 * - assets/ : le nom contient l'empreinte du contenu, donc la copie du disque suffit ;
 * - page : toujours demandée au réseau ; la copie sert si rien n'arrive en 1,5 s,
 *   et n'existe que si tous les fichiers de sa version sont sur le disque ;
 * - pages simples (confidentialite.html) : laissées au navigateur ;
 * - base de données et connexion : jamais interceptées, aucune donnée n'est gardée.
 * Les fichiers de la version précédente restent, pour les pages encore ouvertes.
 */
const VERSION = "__VERSION__",
  BASE = "__BASE__",
  FICHIERS = __FICHIERS__,
  /* Une adresse, un jeu de copies : la recette et la production ne se mélangent pas. */
  PREFIXE = `academie|${BASE}|`,
  ATTENTE = 1500;

const ouvrir = () => caches.open(PREFIXE + VERSION);
const garderPage = async (c) => {
  const r = await fetch(BASE, { cache: "no-cache" });
  if (!r.ok) return;
  const cites = (await r.clone().text()).match(/[^"']*\/assets\/[^"']+\.(?:js|css)/g) || [];
  /* Pendant une publication, la page peut déjà être celle de la version suivante. */
  if (cites.length && cites.every((f) => FICHIERS.includes(f))) await c.put(BASE, r);
};

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      const autres = (await caches.keys()).filter((k) => k.startsWith(PREFIXE) && k !== PREFIXE + VERSION);
      await Promise.all(autres.slice(0, -1).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("message", (e) => {
  if (e.data !== "precharger") return;
  e.waitUntil(
    (async () => {
      const c = await ouvrir();
      for (const f of FICHIERS) {
        if (await c.match(f)) continue;
        const r = (await caches.match(f)) || (await fetch(f));
        if (!r.ok) return;
        await c.put(f, r);
      }
      if (!(await c.match(BASE))) await garderPage(c);
    })().catch(() => {}),
  );
});

const fichier = async (req) => {
  const vu = await caches.match(req);
  if (vu) return vu;
  const r = await fetch(req);
  if (r.ok) {
    const copie = r.clone();
    ouvrir()
      .then((c) => c.put(req, copie))
      .catch(() => {});
  }
  return r;
};
const page = async (req) => {
  const reseau = fetch(req),
    copie = await (await ouvrir()).match(BASE);
  if (!copie) return reseau;
  const secours = new Promise((ok) => setTimeout(() => ok(copie), ATTENTE));
  return Promise.race([reseau.catch(() => copie), secours]);
};
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== self.location.origin) return;
  if (u.pathname.startsWith(BASE + "assets/")) e.respondWith(fichier(e.request));
  else if (e.request.mode === "navigate" && !u.pathname.endsWith(".html")) e.respondWith(page(e.request));
});
