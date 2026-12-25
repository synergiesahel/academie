/**
 * Noyau · notes du manager
 * Un manager qui n'est pas administrateur note les livrables de formation de
 * ses encadrés dans la collection notes, un document par encadré et manager :
 * notes/<encadré>_<manager> { cid, coach, items: { <module>: { n, at } },
 * sous: { <action>: { <sous-action>: { titre, par, at } } } }.
 * « sous » : sous-actions qu'il propose. La réponse s'écrit dans l'action de l'encadré.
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

/**
 * Ajoute aux actions de chaque encadré les sous-actions proposées par son manager actuel. Une
 * proposition dont l'identifiant figure déjà dans l'action, même retirée (null), a reçu sa réponse.
 * « manager » la distingue tant qu'elle n'est rangée que dans les notes. Renvoie une nouvelle liste.
 */
export function fusionnerPropositions(actions, team, sources) {
  const P = {};
  for (const { cid, coach, sous } of sources) {
    const t = team.find((x) => x.id === cid);
    if (!t || !coach || t.coach !== coach) continue;
    for (const [id, L] of Object.entries(sous || {})) P[id] = { cid, L: { ...(P[id] || {}).L, ...L } };
  }
  return actions.map((a) => {
    const p = P[a.id];
    if (!p || p.cid !== a.cid) return a;
    const deja = a.sousActions || {},
      neuves = Object.entries(p.L).filter(([id, x]) => x && x.titre && !(id in deja));
    if (!neuves.length) return a;
    return {
      ...a,
      sousActions: {
        ...deja,
        ...Object.fromEntries(
          neuves.map(([id, { titre, par, at }]) => [
            id,
            { titre, fait: false, etat: "proposée", par: par || "", at: at || "", manager: true },
          ]),
        ),
      },
    };
  });
}
