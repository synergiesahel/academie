/**
 * Au quotidien · décision sur une demande de congé
 * Une seule écriture, employée par l'accueil et par la rubrique Congés.
 */
import { patchDoc } from "../../core/data.js";
import { fr, todayIso } from "../../core/format.js";
import { logAct } from "../../core/journal.js";
import { myNom, myRole } from "../../core/permissions.js";
import { S } from "../../core/state.js";

/** status : « Approuvée » ou « Refusée ». */
export async function deciderConge(id, status, { comment = "", justificatif = false } = {}) {
  /* L'auteur et la date sont inscrits par la base ; ils servent ici à l'affichage immédiat. */
  const L = S.leaves.find((x) => x.id === id),
    D = {
      status,
      comment,
      date: todayIso(),
      justificatif,
      par: myNom(),
      role: myRole(),
      cid: L ? L.cid : "",
    };
  if (L && L._self) await patchDoc("avis/" + L._self, { decisions: { [L._lid]: D } }, { uid: L._self });
  else await S.db.doc("leavedecisions/" + id).set(D);
  logAct("conge", `${status} · ${L ? L.type + " du " + fr(L.from) : id}`, L && L.cid);
}
