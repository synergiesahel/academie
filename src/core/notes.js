/**
 * Noyau · notes du manager
 * Un manager qui n'est pas administrateur note les livrables de formation de
 * ses encadrés dans la collection notes, un document par encadré et manager :
 * notes/<encadré>_<manager> { cid, coach, items: { <module>: { n, at } } }.
 * La base n'ouvre ce document qu'à l'encadré, à son manager actuel, à
 * l'administration et aux sections fiche, feux et tableau (docs/DROITS.md).
 * Module sans dépendance, testé par tests/notes-manager.test.js.
 */

/** Chemin du document de notes d'un encadré pour un manager. */
export const cheminNotes = (cid, coach) => "notes/" + cid + "_" + coach;

/**
 * Ajoute à la progression les notes données par le manager actuel de chaque
 * encadré. sources : liste de { cid, coach, items } (documents notes, et
 * anciennes notes rangées dans le suivi du manager). Une note plus ancienne que
 * celle déjà retenue n'est pas reprise. Modifie et renvoie prog.
 */
export function fusionnerNotes(prog, team, sources) {
  for (const { cid, coach, items } of sources) {
    const t = team.find((x) => x.id === cid);
    if (!t || !coach || t.coach !== coach) continue;
    const P = (prog[cid] = prog[cid] || {});
    for (const [code, x] of Object.entries(items || {})) {
      if (!x || x.n == null) continue;
      const cur = P[code] || {};
      if (!cur.nat || String(x.at) >= String(cur.nat)) P[code] = { ...cur, n: Number(x.n), nat: x.at, par: coach };
    }
  }
  return prog;
}
