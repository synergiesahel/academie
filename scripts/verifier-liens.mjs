/**
 * Vérifie les liens externes cités dans src/ et public/ (formations, outils, modèles).
 * Un lien est cassé si le site répond 404 ou 410, ou si son nom n'existe plus. Un site qui
 * refuse les robots (403, 429) ou ne répond pas est signalé, sans compter comme cassé.
 *
 * Usage : node scripts/verifier-liens.mjs. Code de sortie 1 si un lien est cassé.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/* Adresses construites par le code ou citées dans une licence : rien à ouvrir. */
const IGNORES = [/^http:\/\/www\.w3\.org\//, /\?view=cm/, /\$\{/, /supabase\.co/, /exemple|example|…/];

export function liens(texte) {
  return [...texte.matchAll(/https?:\/\/[^"'`<>)\s\\]+/g)]
    .map((m) => m[0].replace(/[.,;]$/, "").replace(/&amp;/g, "&"))
    .filter((u) => !IGNORES.some((i) => i.test(u)));
}

function parcourir(d, vus = new Map()) {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) parcourir(p, vus);
    else if (/\.(js|json|html)$/.test(n)) for (const u of liens(readFileSync(p, "utf8"))) vus.set(u, p);
  }
  return vus;
}

async function etat(u) {
  let dernier = "";
  for (let essai = 0; essai < 2; essai++)
    try {
      const r = await fetch(u, {
        redirect: "follow",
        signal: AbortSignal.timeout(20000),
        headers: { "user-agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36", "accept-language": "fr,en" },
      });
      await r.body?.cancel();
      if (r.ok) return ["ok", r.status];
      dernier = ["404", "410"].includes(String(r.status)) ? ["cassé", r.status] : ["à voir", r.status];
    } catch (e) {
      const c = e.cause?.code || e.name;
      dernier = [c === "ENOTFOUND" ? "cassé" : "à voir", c];
    }
  return dernier;
}

if (process.argv[1]?.endsWith("verifier-liens.mjs")) {
  const L = [...parcourir("src"), ...parcourir("public")],
    bilan = { ok: 0, cassé: 0, "à voir": 0 };
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      for (let x = L.pop(); x; x = L.pop()) {
        const [e, code] = await etat(x[0]);
        bilan[e]++;
        if (e !== "ok") console.log(`${e} (${code}) ${x[0]}  [${x[1]}]`);
      }
    }),
  );
  console.log(`Liens externes : ${bilan.ok} bons, ${bilan["cassé"]} cassés, ${bilan["à voir"]} à voir à la main.`);
  process.exit(bilan["cassé"] ? 1 : 0);
}
