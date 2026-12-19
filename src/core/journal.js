/**
 * Noyau · journal
 * Écriture des lignes du journal des actions (journal) et des demandes de
 * validation (validations).
 */
import { patchDoc } from "./data.js";
import { nowIso } from "./format.js";
import { myNom, myRole } from "./permissions.js";
import { S } from "./state.js";

export async function logVal(type, objet, cid, detail) {
  if (!S.db || !S.uid) return;
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  try {
    await patchDoc(
      "validations/" + S.uid,
      {
        e: {
          [id]: {
            at: nowIso(),
            type,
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
