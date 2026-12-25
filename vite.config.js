/**
 * Configuration Vite de l'Académie.
 * - base : chemin de publication (VITE_BASE dans .env.<mode>), « / » pour
 *   academie.synergiesahel.org.
 * - 404.html : copie de index.html, pour que GitHub Pages serve l'application
 *   sur une adresse de rubrique ouverte directement (/conges, /administration/acces).
 * - supabase-js : annoncé dans l'en-tête de la page, pour partir en même temps que le reste.
 * - sw.js : garde les fichiers sur le disque de l'appareil (scripts/sw-modele.js).
 * - CNAME : gardé pour la production seulement. Dans la construction de recette,
 *   publiée par un autre dépôt, il réclamerait le domaine academie.synergiesahel.org.
 */
import { createHash } from "node:crypto";
import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { defineConfig, loadEnv } from "vite";

function pageIntrouvable() {
  return {
    name: "academie-404",
    apply: "build",
    enforce: "post",
    generateBundle(_, bundle) {
      const page = bundle["index.html"];
      if (page) this.emitFile({ type: "asset", fileName: "404.html", source: page.source });
    },
  };
}

function avanceSupabase(base) {
  return {
    name: "academie-avance",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(_, { bundle }) {
        const f = Object.values(bundle || {}).find(
          (x) => x.type === "chunk" && (x.facadeModuleId || "").includes("@supabase/supabase-js"),
        );
        if (!f) throw new Error("supabase-js introuvable dans la construction");
        return [
          {
            tag: "link",
            attrs: { rel: "modulepreload", crossorigin: true, href: base + f.fileName },
            injectTo: "head",
          },
        ];
      },
    },
  };
}

function fichiersSurDisque(base) {
  return {
    name: "academie-sw",
    apply: "build",
    enforce: "post",
    generateBundle(_, bundle) {
      const noms = Object.keys(bundle)
          .filter((f) => /^assets\/.*\.(js|css|woff2)$/.test(f))
          .sort(),
        page = String(bundle["index.html"].source),
        modele = readFileSync(new URL("scripts/sw-modele.js", import.meta.url), "utf8"),
        version = createHash("sha256")
          .update(noms.join() + page + modele)
          .digest("hex")
          .slice(0, 12);
      this.emitFile({
        type: "asset",
        fileName: "sw.js",
        source: modele
          .replace("__VERSION__", version)
          .replace("__BASE__", base)
          .replace("__FICHIERS__", JSON.stringify(noms.map((f) => base + f))),
      });
    },
  };
}

function domaineProductionSeulement(mode) {
  return {
    name: "academie-cname",
    apply: "build",
    writeBundle(options) {
      if (mode !== "production") rmSync(join(options.dir, "CNAME"), { force: true });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_"),
    base = env.VITE_BASE || "/";
  return {
    base,
    plugins: [avanceSupabase(base), pageIntrouvable(), fichiersSurDisque(base), domaineProductionSeulement(mode)],
    build: {
      outDir: "dist",
      target: "es2020",
      assetsInlineLimit: 0,
      sourcemap: false,
      manifest: true,
    },
  };
});
