/**
 * Connexion · chargement des documents
 * Lit tous les documents lisibles, par pages. Une page refusée est redemandée ;
 * si elle échoue encore, tout le chargement échoue : l'Académie ne s'ouvre
 * jamais sur des données partielles présentées comme complètes.
 */
const PAGE = 1000;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * @param {(de: number, a: number) => Promise<{data: {path: string, data: object}[] | null, error: object | null}>} lirePage
 * @param {number[]} attentes délai avant chaque nouvel essai d'une page, en millisecondes
 */
export async function lireDocuments(lirePage, attentes = [500, 2000]) {
  const docs = {};
  for (let de = 0; ; de += PAGE) {
    let rep = await lirePage(de, de + PAGE - 1);
    for (const ms of attentes) {
      if (!rep.error) break;
      await pause(ms);
      rep = await lirePage(de, de + PAGE - 1);
    }
    if (rep.error) throw rep.error;
    rep.data.forEach((r) => (docs[r.path] = r.data));
    if (rep.data.length < PAGE) return docs;
  }
}
