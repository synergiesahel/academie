/*
 * Notes du manager sur la progression de ses encadrés (migration
 * supabase/migrations/20261220010000_notes_manager.sql).
 * Pour chacun des 8 rôles : quels documents notes la base lui renvoie (port
 * JavaScript de academie_prive.peut_lire), puis ce que l'interface en retient
 * dans la progression (fusionnerNotes). Les droits de la base eux-mêmes sont
 * testés dans Postgres par supabase/tests/lancer.sh (cibles L25 à L29, E21 à E23).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { cheminNotes, fusionnerNotes } from "../src/core/notes.js";
import { donneesFictives, lecteurFictif } from "./profils/donnees-fictives.mjs";

/* Dans le jeu fictif : C05 encadre C06, C06 encadre C07, C03 encadre C05 et C08 ; C10 a encadré C06. */
const NOTES = {
  "notes/C06_C05": { cid: "C06", coach: "C05", items: { ZT1: { n: 2, at: "2026-12-16T09:00:00Z" } } },
  "notes/C07_C06": { cid: "C07", coach: "C06", items: { ZT1: { n: 3, at: "2026-12-16T09:00:00Z" } } },
  "notes/C05_C03": { cid: "C05", coach: "C03", items: { ZT1: { n: 4, at: "2026-12-16T09:00:00Z" } } },
  "notes/C08_C03": { cid: "C08", coach: "C03", items: { ZT1: { n: 1, at: "2026-12-16T09:00:00Z" } } },
  "notes/C06_C10": { cid: "C06", coach: "C10", items: { ZT1: { n: 4, at: "2026-12-18T09:00:00Z" } } },
};
const TOUTES = Object.keys(NOTES);
/* Documents notes attendus par rôle, et la note que chacun voit sur sa propre progression. */
const ATTENDU = {
  Gérante: { lit: TOUTES, saNote: null },
  Direction: { lit: TOUTES, saNote: null },
  "RH et support": { lit: TOUTES, saNote: null },
  "Responsable de bureau": { lit: TOUTES, saNote: null },
  "Senior Associate": { lit: ["notes/C06_C05", "notes/C05_C03"], saNote: 4 },
  Associate: { lit: ["notes/C06_C05", "notes/C07_C06"], saNote: 2 },
  "Implementation Associate": { lit: ["notes/C07_C06"], saNote: 3 },
  Stagiaire: { lit: ["notes/C08_C03"], saNote: 1 },
};

function pour(role) {
  const D = { ...donneesFictives(), ...NOTES };
  const { peutLire, cid } = lecteurFictif(D, role);
  const lus = Object.keys(D).filter((p) => p.startsWith("notes/") && peutLire(p, D[p]));
  const team = Object.entries(D)
    .filter(([p]) => p.startsWith("team/"))
    .map(([, v]) => v);
  const visibles = team.filter((t) => peutLire("team/" + t.id, t));
  const prog = fusionnerNotes(
    {},
    visibles,
    lus.map((p) => D[p]),
  );
  return { lus, prog, cid, peutLire, D };
}

for (const [role, att] of Object.entries(ATTENDU)) {
  test(`${role} : lit les notes qui le concernent, rien de plus`, () => {
    const { lus, prog, cid } = pour(role);
    assert.deepEqual([...lus].sort(), [...att.lit].sort());
    assert.equal(prog[cid]?.ZT1?.n ?? null, att.saNote);
  });
}

test("l'encadré ne lit pas le suivi personnel de son manager", () => {
  const D = { ...donneesFictives(), "suivi/00000000-0000-4000-8000-000000000005": { uid: "x", cid: "C05" } };
  const { peutLire } = lecteurFictif(D, "Associate");
  assert.equal(
    peutLire("suivi/00000000-0000-4000-8000-000000000005", D["suivi/00000000-0000-4000-8000-000000000005"]),
    false,
  );
});

test("seules les notes du manager actuel entrent dans la progression", () => {
  const { prog } = pour("Gérante");
  assert.equal(prog.C06.ZT1.n, 2);
  assert.equal(prog.C06.ZT1.par, "C05");
});

test("une note plus ancienne ne remplace pas la note retenue", () => {
  const prog = { C06: { ZT1: { s: "Terminé", n: 3, nat: "2026-12-17T09:00:00Z" } } };
  fusionnerNotes(prog, [{ id: "C06", coach: "C05" }], [NOTES["notes/C06_C05"]]);
  assert.equal(prog.C06.ZT1.n, 3);
  assert.equal(prog.C06.ZT1.s, "Terminé");
});

test("chemin du document de notes", () => {
  assert.equal(cheminNotes("C07", "C06"), "notes/C07_C06");
});
