/**
 * Documents et paie · service
 * Documents de paie dus, livrables payables et doublons.
 */
import { lastDay, todayIso } from "../../core/format.js";
import { S } from "../../core/state.js";
import { effEnd } from "../quotidien/service.js";
import { enHonoraires } from "../talents/service.js";
import { peut } from "../../core/permissions.js";

export function paieDue() {
  if (!(S.live && peut("rh"))) return 0;
  const st = pset(),
    d = Number(todayIso().slice(8));
  if (d < (Number(st.rappel) || 25)) return 0;
  const m = todayIso().slice(0, 7);
  return payables(m).filter((t) => {
    const x = S.paie[t.id + "_" + m];
    return !(x && x.envoyeLe);
  }).length;
}
export function pset() {
  return { cotisations: [], tauxRetenue: "", versement: "", reclamation: 5, rappel: 25, ...(S.settings.paie || {}) };
}
export function kindOf(k) {
  return k && enHonoraires(k.type) ? "honoraires" : "bulletin";
}
export function payables(m) {
  const a = m + "-01",
    b = lastDay(m);
  return S.team.filter((t) => {
    const k = S.rh[t.id];
    return k && k.start && k.start <= b && (!effEnd(k) || effEnd(k) >= a);
  });
}
export function dupLiv() {
  const seen = {};
  let n = 0;
  for (const p of Object.values(S.paie))
    (p.livs || []).forEach((l) => {
      const k = p.cid + "|" + l.id;
      if (seen[k] && seen[k] !== p.mois) n++;
      else seen[k] = p.mois;
    });
  return n;
}
