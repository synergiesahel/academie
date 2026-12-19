/**
 * Configuration Vite de l'Académie.
 * - base : chemin de publication (VITE_BASE dans .env.<mode>), « / » pour
 *   academie.synergiesahel.org.
 * - 404.html : copie de index.html, pour que GitHub Pages serve l'application
 *   sur une adresse de rubrique ouverte directement (/conges, /administration/acces).
 */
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

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  return {
    base: env.VITE_BASE || "/",
    plugins: [pageIntrouvable()],
    build: {
      outDir: "dist",
      target: "es2020",
      assetsInlineLimit: 0,
      sourcemap: false,
      manifest: true,
    },
  };
});
