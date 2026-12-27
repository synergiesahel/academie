/**
 * Documents et paie · export des documents validés
 * « Enregistrer en PDF » imprime le document lui-même, avec le moteur du
 * navigateur : le PDF reprend la page A4 de l'aperçu (mêmes marges, même
 * police, même coupure de page), sans service extérieur ni bibliothèque.
 * Le fichier .html téléchargé porte ses polices en lui : il s'ouvre et
 * s'imprime à l'identique sans connexion et loin de l'Académie.
 * Le document validé enregistré en base n'est jamais modifié : l'incrustation
 * ne vaut que pour le fichier remis.
 */

/* Adresse d'une police du modèle dans un document, quelle que soit l'origine où il a été produit (recette, production). */
const POLICE = /url\((["']?)[^"')]*\/polices\/((?:source-serif-4|plus-jakarta-sans)-[a-z-]+\.woff2)\1\)/g;

/** Noms des fichiers de police cités par un document (sans doublon). */
export function policesCitees(html) {
  return [...new Set([...String(html || "").matchAll(POLICE)].map((m) => m[2]))];
}

/**
 * Remplace l'adresse de chaque police citée par son contenu (adresse data:).
 * donnees : { "source-serif-4-regular.woff2": "data:font/woff2;base64,…" }.
 * Une police absente de donnees garde son adresse.
 */
export function incrusterPolices(html, donnees) {
  return String(html || "").replace(POLICE, (tout, _q, f) => (donnees[f] ? `url("${donnees[f]}")` : tout));
}

/** Nom de fichier sans caractères refusés par les systèmes de fichiers, avec son extension. */
export function nomFichier(titre, ext) {
  const base =
    String(titre || "Document")
      .replace(/[\u2013\u2014]/g, "-")
      .replace(/['\u2019]/g, "_")
      .replace(/[^\p{L}\p{N} _.-]/gu, "")
      .replace(/\s+/g, "_")
      .replace(/_?-_?/g, "-")
      .replace(/^[-_.]+|[-_.]+$/g, "")
      .slice(0, 120) || "Document";
  return ext ? `${base}.${ext}` : base;
}

/* ---------- Navigateur ---------- */
const DOSSIER = () =>
  new URL(((import.meta.env && import.meta.env.BASE_URL) || "/") + "polices/", location.origin).href;
const CACHE = {};
async function enDataUrl(f) {
  if (!CACHE[f])
    CACHE[f] = fetch(DOSSIER() + f)
      .then((r) => (r.ok ? r.blob() : Promise.reject(r.status)))
      .then(
        (b) =>
          new Promise((ok, ko) => {
            const l = new FileReader();
            l.onload = () => ok(String(l.result).replace(/^data:[^;,]*/, "data:font/woff2"));
            l.onerror = ko;
            l.readAsDataURL(b);
          }),
      )
      .catch((e) => {
        delete CACHE[f];
        throw e;
      });
  return CACHE[f];
}
/**
 * Document autonome : ses polices incrustées. Si une police ne se charge pas,
 * le document garde son adresse pour celle-ci (rendu identique en ligne).
 */
export async function documentAutonome(html) {
  const donnees = {};
  await Promise.all(
    policesCitees(html).map((f) =>
      enDataUrl(f).then(
        (d) => (donnees[f] = d),
        () => {},
      ),
    ),
  );
  return incrusterPolices(html, donnees);
}

/* Document ouvert dans un onglet séparé : aucun script ne peut s'y exécuter. */
const sansScript = (html) =>
  String(html).replace(
    /<head>/i,
    `<head><meta http-equiv="Content-Security-Policy" content="script-src 'none'; object-src 'none'; base-uri 'none'">`,
  );
/* Téléphones et tablettes : l'impression d'un cadre y imprime souvent toute la page de l'Académie. */
export const ecranTactile = () =>
  typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches && !matchMedia("(pointer: fine)").matches;
const delai = (p, ms) => Promise.race([p, new Promise((_, ko) => setTimeout(() => ko({ code: "impression" }), ms))]);

let cadre = null;
/**
 * Ouvre la fenêtre d'impression du navigateur sur le document seul, une fois
 * ses polices et ses images chargées. Le titre du document devient le nom
 * proposé pour le PDF. Sur téléphone, le document s'ouvre dans un nouvel
 * onglet (onglet préparé par l'appelant au moment du clic, sinon bloqué) :
 * Partager, puis Imprimer. Rend « onglet » ou « impression ».
 */
export async function imprimer(d, onglet = null) {
  const html = await delai(documentAutonome(d.html), 15000);
  if (onglet) {
    const url = URL.createObjectURL(new Blob([sansScript(html)], { type: "text/html;charset=utf-8" }));
    onglet.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return "onglet";
  }
  if (cadre) cadre.remove();
  const f = document.createElement("iframe");
  cadre = f;
  const retirer = () => {
    f.remove();
    if (cadre === f) cadre = null;
  };
  f.title = "Impression du document";
  f.setAttribute("aria-hidden", "true");
  f.tabIndex = -1;
  /* Sans script dans le document ; la fenêtre d'impression demande allow-modals. */
  f.setAttribute("sandbox", "allow-same-origin allow-modals");
  /* Hors de l'écran ; la mise en page de l'impression vient de la règle @page du document. */
  f.style.cssText =
    "position:fixed;left:-10000px;top:0;width:297mm;height:297mm;border:0;opacity:0;pointer-events:none";
  try {
    await delai(
      new Promise((ok, ko) => {
        f.onload = ok;
        f.onerror = ko;
        f.srcdoc = html;
        document.body.append(f);
      }),
      15000,
    );
    const doc = f.contentDocument,
      win = f.contentWindow;
    if (!doc || !win) throw { code: "impression" };
    const nom = nomFichier(d.title),
      titrePage = document.title;
    doc.title = nom;
    await delai(Promise.all([...doc.fonts].map((x) => x.load().catch(() => {}))), 15000);
    await Promise.all([...doc.images].map((i) => (i.decode ? i.decode().catch(() => {}) : null)));
    /* Chrome propose parfois le titre de l'onglet comme nom du PDF : il porte le nom du document le temps de l'impression. */
    const remettre = () => {
      if (document.title === nom) document.title = titrePage;
    };
    win.addEventListener(
      "afterprint",
      () => {
        remettre();
        setTimeout(retirer, 500);
      },
      { once: true },
    );
    setTimeout(remettre, 120000);
    document.title = nom;
    win.focus();
    win.print();
    /* Chrome et Edge attendent la fermeture de la fenêtre d'impression : l'onglet reprend son titre aussitôt. */
    remettre();
    return "impression";
  } catch (e) {
    retirer();
    throw e;
  }
}
