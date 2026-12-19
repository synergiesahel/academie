/* Le dépôt est public : aucune clé secrète dans les sources ni dans les fichiers .env. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const racine = new URL("..", import.meta.url).pathname;
const fichiers = [];
(function parcourir(d) {
  for (const n of readdirSync(d)) {
    if (["node_modules", "dist", ".git", "backup", "tests"].includes(n)) continue;
    const p = join(d, n);
    if (statSync(p).isDirectory()) parcourir(p);
    else if (/\.(js|mjs|json|html|css|yml|md)$|^\.env/.test(n)) fichiers.push(p);
  }
})(racine);

test("aucune clé service_role, secrète Supabase ou Brevo", () => {
  const motifs = [/sb_secret_/, /service_role"?\s*[:=]\s*"?eyJ/, /xkeysib-/, /xsmtpsib-/];
  for (const f of fichiers) {
    const t = readFileSync(f, "utf8");
    for (const m of motifs) assert.ok(!m.test(t), `${f} contient ${m}`);
  }
});
