/* Accueil : échelle de la quinzaine, et mouvement limité à l'arrivée sur une page. */
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { todayIso } from "../src/core/format.js";
import { quinzaine } from "../src/modules/accueil/quinzaine.js";
import { annoncerArrivee, DUREE_POINT, marquerArrivee } from "../src/ui/mouvement.js";
import { ROLES_FICTIFS } from "./profils/donnees-fictives.mjs";

const lire = (f) => readFileSync(new URL("../src/" + f, import.meta.url), "utf8");
const jour = (date, aTraiter, reperes) => ({ date, aTraiter: Array(aTraiter), reperes: Array(reperes) });

test("quatorze jours, du lundi de la semaine au dimanche suivant", () => {
  for (const t of ["2026-12-21", "2026-12-25", "2026-12-27"]) {
    const Q = quinzaine(t, []);
    assert.equal(Q.length, 14);
    assert.equal(Q[0].date, "2026-12-21");
    assert.equal(Q[13].date, "2027-01-03");
    assert.deepEqual(
      Q.filter((j) => j.auj).map((j) => j.date),
      [t],
    );
    assert.equal(Q.filter((j) => j.passe).length, Q.find((j) => j.auj).rang);
  }
});

test("un jour compte ce qui est à traiter et les repères du calendrier", () => {
  const Q = quinzaine("2026-12-25", [jour("2026-12-25", 0, 1), jour("2026-12-31", 2, 1), jour("2027-01-05", 1, 0)]);
  assert.deepEqual(
    Q.filter((j) => j.n).map((j) => [j.date, j.n]),
    [
      ["2026-12-25", 1],
      ["2026-12-31", 3],
    ],
  );
});

for (const role of ROLES_FICTIFS)
  test(`${role} : chaque jour marqué a sa ligne dans l'onglet Échéances`, () => {
    const rendu = JSON.parse(
      execFileSync(process.execPath, [new URL("profils/accueil-rendu.mjs", import.meta.url).pathname, role], {
        encoding: "utf8",
      }),
    );
    const tous = (h, m) => [...h.matchAll(m)].map((x) => x[1]),
      marques = tous(rendu.haut, /data-echeance="([\d-]+)"/g),
      lignes = tous(rendu.echeances, /data-jour="([\d-]+)"/g),
      dernier = quinzaine(todayIso(), [])[13].date;
    assert.deepEqual(
      marques,
      lignes.filter((d) => d <= dernier),
    );
    assert.equal(tous(rendu.haut, /class="compteur[^>]*><p class="k">([^<]+)</g).length, 3);
    assert.equal(
      tous(rendu.priorites, /<li class="([^"]*premiere[^"]*)"/g).length,
      /<li /.test(rendu.priorites) ? 1 : 0,
    );
  });

test("le mouvement part à l'arrivée, continue si une donnée arrive, et ne repart pas", () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  const classes = new Set(),
    style = {},
    main = {
      classList: {
        toggle: (c, oui) => (oui ? classes.add(c) : classes.delete(c)),
        remove: (c) => classes.delete(c),
      },
      style: { setProperty: (k, v) => (style[k] = v) },
    };
  marquerArrivee(main, 1000);
  assert.ok(classes.has("arrivee"), "première ouverture");
  marquerArrivee(main, 1150);
  assert.ok(classes.has("arrivee"));
  assert.equal(style["--ecoule"], "-150ms", "reprend où il en était");
  mock.timers.tick(DUREE_POINT);
  assert.ok(!classes.has("arrivee"), "la classe s'enlève seule");
  marquerArrivee(main, 9000);
  assert.ok(!classes.has("arrivee"), "une nouvelle donnée ne relance rien");
  annoncerArrivee();
  marquerArrivee(main, 9100);
  assert.ok(classes.has("arrivee"), "une navigation le relance");
  mock.timers.reset();
});

test("seuls go() et l'historique annoncent une arrivée", () => {
  const routeur = lire("core/router.js"),
    corps = routeur.slice(routeur.indexOf("export function rerender"));
  assert.equal(routeur.split("annoncerArrivee();").length - 1, 2);
  assert.doesNotMatch(corps, /annoncerArrivee/);
  for (const f of ["core/app.js", "ui/tabs.js", "ui/table.js"]) assert.doesNotMatch(lire(f), /annoncerArrivee/, f);
});

test("la durée du point est la même dans le script et la feuille de style", () => {
  assert.match(lire("styles/tokens.css"), new RegExp(`--duree-point: ${DUREE_POINT}ms;`));
});
