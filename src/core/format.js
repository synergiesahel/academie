/**
 * Noyau · formats
 * Échappement HTML, nombres, pourcentages, dates (ISO et françaises), mois
 * du parcours, jours ouvrés, montants en FCFA.
 */
import { MOIS } from "../config/constants.js";
import { S } from "./state.js";

export const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
export const pct = (x) => (x == null || isNaN(x) ? "–" : Math.round(x * 100) + " %");
export const n1 = (x) => (x == null || isNaN(x) ? "–" : x.toFixed(1).replace(".", ","));
/** Nombre sans arrondi visible, au plus deux décimales, avec la virgule : 164,58. */
export const nombre = (x) => (x == null || isNaN(x) ? "–" : String(Math.round(x * 100) / 100).replace(".", ","));
/** « 1 jour », « 10 jours » ; `plusieurs` quand le pluriel ne se fait pas en « s ». */
export const pluriel = (n, un, plusieurs = un + "s") => `${nombre(n)} ${Math.abs(n) >= 2 ? plusieurs : un}`;
export const n0 = (x) => (x == null || isNaN(x) ? "–" : String(Math.round(x)));
export const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const fr = (s) => {
  if (!s) return "–";
  const [y, m, d] = s.split("-");
  return `${d}/${m}/${y}`;
};
export const todayIso = () => iso(new Date());
/** Heure locale : « 14 h 32 », en espaces insécables pour ne pas se couper en fin de ligne. */
export const heure = (d = new Date()) => `${d.getHours()}\u00a0h\u00a0${String(d.getMinutes()).padStart(2, "0")}`;
export function sit() {
  return S.settings.situation || todayIso();
}
function monthStart(m) {
  const [y, mo] = S.settings.start.split("-").map(Number);
  return new Date(y, mo - 1 + m - 1, 1);
}
export function ech(m) {
  const [y, mo] = S.settings.start.split("-").map(Number);
  return iso(new Date(y, mo - 1 + m, 0));
}
export function monthLabel(m) {
  const d = monthStart(m);
  return `${MOIS[d.getMonth()]} ${d.getFullYear()}`;
}
export function cap() {
  return S.settings.daysPerMonth * S.settings.hoursPerDay;
}
export const avg = (a) => {
  const v = a.filter((x) => x != null && !isNaN(x));
  return v.length ? v.reduce((p, q) => p + q, 0) / v.length : null;
};
export function monday(isoStr) {
  const [y, m, d] = isoStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  const k = (dt.getDay() + 6) % 7;
  dt.setDate(dt.getDate() - k);
  return iso(dt);
}
export function addDays(isoStr, n) {
  const [y, m, d] = isoStr.split("-").map(Number);
  return iso(new Date(y, m - 1, d + n));
}
export function workDays(a, b) {
  if (!a || !b || b < a) return 0;
  let n = 0,
    x = a;
  while (x <= b) {
    const [y, m, d] = x.split("-").map(Number);
    const w = new Date(y, m - 1, d).getDay();
    if (w !== 0) n++;
    x = addDays(x, 1);
  }
  return n;
} /* jours ouvrables : du lundi au samedi (RI, art. 16 et 17) */
/** Jours travaillés (lundi au vendredi ; RI, art. 9) écoulés après a, jusqu'à b compris : délais de réponse, jamais les droits à congé. */
export function joursTravailles(a, b) {
  let n = 0;
  for (let t = Date.parse(a + "T00:00:00Z") + 864e5; t <= Date.parse(b + "T00:00:00Z"); t += 864e5)
    if (new Date(t).getUTCDay() % 6) n++;
  return n;
}
export function daysTo(isoStr) {
  const [y, m, d] = isoStr.split("-").map(Number);
  const [a, b, c] = todayIso().split("-").map(Number);
  return Math.round((new Date(y, m - 1, d) - new Date(a, b - 1, c)) / 864e5);
}
/** Date en toutes lettres (« 1er juillet 2026 »), pour un texte brut comme un courriel. */
export function longDate(s, libelle = "date") {
  if (!s) return `[À compléter : ${libelle}]`;
  const [y, m, d] = s.split("-").map(Number);
  return `${d === 1 ? "1er" : d} ${MOIS[m - 1]} ${y}`;
}
/** Date en toutes lettres pour un document HTML, avec l'ordinal en exposant (« 1<sup>er</sup> juillet 2026 »). */
export function dateDoc(s, libelle = "date") {
  return longDate(s, libelle).replace(/^1er /, "1<sup>er</sup> ");
}
export const nowIso = () => new Date().toISOString();
export const slug = (e) =>
  String(e || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 180);
export function addMonths(d, n) {
  const [y, m] = String(d).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n + 1, 0)).toISOString().slice(0, 10);
}
/* ---------- Registre des documents ---------- */
export const fcfa = (n) => {
  const v = Math.round(Number(n) || 0);
  return (v < 0 ? "-" : "") + String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0") + "\u00a0FCFA";
};
/* ---------- Paie ---------- */
export const deM = (m) => (/^[aeiouéèâ]/i.test(moisLab(m)) ? "d’" + moisLab(m) : "de " + moisLab(m));
export const moisLab = (m) => {
  const [y, mo] = m.split("-").map(Number);
  return `${MOIS[mo - 1]} ${y}`;
};
export const lastDay = (m) => {
  const [y, mo] = m.split("-").map(Number);
  return iso(new Date(y, mo, 0));
};
export const shiftM = (m, n) => {
  const [y, mo] = m.split("-").map(Number);
  return iso(new Date(y, mo - 1 + n, 1)).slice(0, 7);
};
export const prevMonth = (m) => shiftM(m, -1);

/** « 21 au 27 déc. » : semaine qui commence le lundi donné. */
export function semaine(lundi) {
  const j = (s, o) => new Date(s + "T12:00:00").toLocaleDateString("fr-FR", o),
    fin = addDays(lundi, 6),
    court = { day: "numeric", month: "short" };
  return `${j(lundi, lundi.slice(0, 7) === fin.slice(0, 7) ? { day: "numeric" } : court)} au ${j(fin, court)}`;
}
/** « 22/12/2026 à 08:05 » : date et heure locales d'une ligne de journal. */
export function dateHeure(iso) {
  const d = new Date(iso);
  return isNaN(d)
    ? String(iso || "")
    : `${d.toLocaleDateString("fr-FR")} à ${d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`;
}
