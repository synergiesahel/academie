/* Rôle du jour, rôles que l'on peut demander, contrôle d'une demande. La base refait ces contrôles : supabase/tests/scenarios_roles.sql. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { CAPACITES_SECTIONS, ROLES, SECTIONS_DELEG } from "../src/config/roles.js";
import { accesDuJour, demandesRoleADecider, rolesAuDessus, temporaireDe } from "../src/core/role-du-jour.js";
import { S } from "../src/core/state.js";

const T = "2027-01-10";
const fiche = (x, role = "Associate") => ({ role, sections: ["fiche"], temporaire: x });
const mission = { role: "RH et support", sections: ["comptabilite"], debut: "2027-01-05", fin: T };

test("le rôle temporaire vaut de la date de début à la date de fin comprise", () => {
  const a = accesDuJour(fiche(mission), T);
  assert.equal(a.role, "RH et support");
  assert.deepEqual(a.sections, ["fiche", "comptabilite"]);
  assert.deepEqual(a.habituel, { role: "Associate", sections: ["fiche"] });
  assert.equal(accesDuJour(fiche(mission), "2027-01-11").role, "Associate");
  assert.equal(accesDuJour(fiche(mission), "2027-01-04").role, "Associate");
  assert.equal(temporaireDe(fiche(mission), "2027-01-11"), null);
});

test("un rôle temporaire ne rabaisse pas une personne promue entre-temps", () => {
  assert.equal(accesDuJour(fiche(mission, "Direction"), T).role, "Direction");
});

test("une fiche sans section ni rôle temporaire reste lisible", () => {
  assert.deepEqual(accesDuJour({ role: "Associate" }, T).sections, []);
  assert.equal(accesDuJour(null, T), null);
});

test("on demande un rôle plus élevé, jamais celui de la gérante", () => {
  assert.deepEqual(rolesAuDessus("RH et support"), ["Direction"]);
  assert.deepEqual(rolesAuDessus("Direction"), []);
  assert.deepEqual(rolesAuDessus("Gérante"), []);
  for (const [r] of ROLES) assert.ok(!rolesAuDessus(r).includes("Gérante"), r);
});

test("personne ne reçoit sa propre demande à décider", () => {
  S.uid = "moi";
  S.demandesRoles = {
    a: { uid: "moi", statut: "En attente" },
    b: { uid: "x", statut: "En attente" },
    c: { uid: "y", statut: "Refusée" },
  };
  assert.deepEqual(
    demandesRoleADecider().map((d) => d.id),
    ["b"],
  );
});

test("rôles et sections : mêmes listes, dans le même ordre, que la base", () => {
  const sql = readFileSync(
    new URL("../supabase/migrations/20270101090000_roles_temporaires.sql", import.meta.url),
    "utf8",
  );
  const rang = /function academie_prive\.rang_role[\s\S]*?array\[([\s\S]*?)\]/.exec(sql)[1];
  assert.deepEqual(
    [...rang.matchAll(/'([^']+)'/g)].map((m) => m[1]),
    ROLES.map((r) => r[0]),
  );
  const sections = JSON.parse(/v <@ '(\[[^']*\])'/.exec(sql)[1]);
  assert.deepEqual(sections.sort(), SECTIONS_DELEG.map((s) => s[0]).sort());
  assert.deepEqual(CAPACITES_SECTIONS.acces, ["acces.lire", "acces.gerer"]);
});

test("journal des accès : une migration ne retire aucun événement déjà permis", () => {
  const dossier = new URL("../supabase/migrations/", import.meta.url);
  let avant = [];
  for (const f of readdirSync(dossier).sort()) {
    const m = /journal_acces_evenement_check check \(evenement in \(([\s\S]*?)\)\)/.exec(
      readFileSync(new URL(f, dossier), "utf8"),
    );
    if (!m) continue;
    const permis = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
    assert.deepEqual(
      avant.filter((e) => !permis.includes(e)),
      [],
      f,
    );
    avant = permis;
  }
  assert.ok(avant.includes("premiere_connexion") && avant.includes("role_temporaire"));
});
