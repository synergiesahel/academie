/**
 * Table academie.docs simulée en mémoire, avec la partie de l'interface de
 * supabase-js que src/core/store.js emploie (insert, update, select, eq).
 */
export function clientSimule(lignes = {}) {
  let horloge = 0;
  const ecrits = [];
  const date = () => new Date(Date.UTC(2026, 0, 1) + ++horloge).toISOString();
  /* La réponse se perd en route : la base a écrit, l'Académie ne reçoit qu'une erreur de réseau. */
  let perdues = 0;
  const repondre = (r) => (perdues > 0 ? (perdues--, { data: null, error: { message: "Failed to fetch" } }) : r);
  const requete = (op, valeur) => {
    const filtres = [];
    const r = {
      select: () => r,
      eq: (c, v) => (filtres.push([c, v]), r),
      then: (ok, ko) => Promise.resolve(repondre(executer())).then(ok, ko),
    };
    const executer = () => {
      if (op === "insert") {
        if (lignes[valeur.path]) return { data: null, error: { code: "23505", message: "existe" } };
        ecrits.push(valeur.path);
        lignes[valeur.path] = { ...structuredClone(valeur), updated_at: date() };
        return { data: [structuredClone(lignes[valeur.path])], error: null };
      }
      const vus = Object.values(lignes).filter((l) => filtres.every(([c, v]) => l[c] === v));
      if (op === "delete")
        for (const l of vus) {
          ecrits.push(l.path);
          delete lignes[l.path];
        }
      if (op === "update")
        for (const l of vus) {
          ecrits.push(l.path);
          l.data = structuredClone(valeur.data);
          l.updated_at = date();
        }
      return { data: structuredClone(vus), error: null };
    };
    return r;
  };
  return {
    ecrits,
    lignes,
    /** Les n prochaines réponses n'arrivent pas. */
    perdre: (n = 1) => (perdues = n),
    /** Écriture faite par une autre personne. */
    ailleurs: (path, data) => (lignes[path] = { path, data, updated_at: date() }),
    schema: () => ({
      from: () => ({
        select: () => requete("select"),
        insert: (v) => requete("insert", v),
        update: (v) => requete("update", v),
        delete: () => requete("delete"),
      }),
    }),
  };
}
