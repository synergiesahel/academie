/**
 * Noyau · plan de formation
 * Plan de 62 étapes enrichi des intitulés et volumes horaires (PLAN), index
 * par code (PLANBY) et libellé d'une étape (planLabel).
 */
import { PLAN_INDEX } from "./plan-index.js";

const CAT = Object.fromEntries(PLAN_INDEX.cat.map((c) => [c.n, c]));
export const PLAN = PLAN_INDEX.plan.map((e) => ({
  ...e,
  title: e.type === "Module toolkit" ? PLAN_INDEX.mods[e.code].t : CAT[e.n].t,
  h: e.type === "Module toolkit" ? e.h : CAT[e.n].h,
  u: e.n ? CAT[e.n].u : null,
}));
export const PLANBY = Object.fromEntries(PLAN.map((e) => [e.code, e]));
export function planLabel(code) {
  const p = PLAN.find((e) => e.code === code);
  if (!p) return code;
  if (p.type === "Module toolkit") {
    const m = PLAN_INDEX.mods[code];
    return code + " · " + (m ? m.t : "module");
  }
  const c = PLAN_INDEX.cat.find((x) => x.n === p.n);
  return code + " · " + (c ? c.t : "formation en ligne");
}
