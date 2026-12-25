/**
 * Noyau · journal
 * Écriture des lignes du journal des actions (journal) et du suivi des
 * formations (validations). Les autres décisions (congés, contrats, évaluations,
 * paie, achats, paiements, documents) sont inscrites dans validations par la base,
 * au moment où elles sont prises.
 */
import { patchDoc } from "./data.js";
import { nowIso } from "./format.js";
import { myNom, myRole } from "./permissions.js";
import { S } from "./state.js";

export async function logFormation(objet, cid, detail) {
  if (!S.db || !S.uid) return;
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  try {
    await patchDoc(
      "validations/" + S.uid,
      {
        e: {
          [id]: {
            at: nowIso(),
            type: "formation",
            objet: String(objet || "").slice(0, 200),
            cid: cid || "",
            detail: String(detail || "").slice(0, 300),
            par: myNom(),
            role: myRole(),
          },
        },
      },
      { uid: S.uid },
    );
  } catch (e) {}
}
export async function logAct(type, detail, cid) {
  if (!S.db || !S.uid) return;
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  try {
    await patchDoc(
      "journal/" + S.uid,
      { e: { [id]: { at: nowIso(), type, detail: String(detail || "").slice(0, 300), cid: cid || "" } } },
      { uid: S.uid },
    );
  } catch (e) {}
}
