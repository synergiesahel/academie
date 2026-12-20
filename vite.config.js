/**
 * Configuration Vite de l'Académie.
 * - base : chemin de publication (VITE_BASE dans .env.<mode>), « / » pour
 *   academie.synergiesahel.org.
 * - 404.html : copie de index.html, pour que GitHub Pages serve l'application
 *   sur une adresse de rubrique ouverte directement (/conges, /administration/acces).
 * - CNAME : gardé pour la production seulement. Dans la construction de recette,
 *   publiée par un autre dépôt, il réclamerait le domaine academie.synergiesahel.org.
 */
import { rmSync } from "node:fs";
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
  const env = loadEnv(mode, process.cwd(), "VITE_");
  return {
    base: env.VITE_BASE || "/",
    plugins: [pageIntrouvable(), domaineProductionSeulement(mode)],
    build: {
      outDir: "dist",
      target: "es2020",
      assetsInlineLimit: 0,
      sourcemap: false,
      manifest: true,
    },
  };
});
