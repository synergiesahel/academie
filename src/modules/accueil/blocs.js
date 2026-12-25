/**
 * Accueil · blocs
 * Un bloc par sujet de la page d'accueil. Chaque bloc renvoie son titre, une
 * phrase qui donne la situation en chiffres, quelques lignes et la rubrique à
 * ouvrir, ou null s'il ne s'applique pas à la personne connectée. Les blocs
 * affichés pour chaque rôle sont choisis dans config/roles.js (ACCUEIL).
 * Données : celles que la base renvoie à la personne connectée (RLS).
 */
import { JLAB, JOURS } from "../../config/constants.js";
import {
  addDays,
  daysTo,
  ech,
  esc,
  fr,
  monday,
  monthLabel,
  moisLab,
  pct,
  sit,
  todayIso,
  workDays,
} from "../../core/format.js";
import { meCid, peut } from "../../core/permissions.js";
import { PLAN } from "../../core/plan.js";
import { S } from "../../core/state.js";
import { kindOf, payables } from "../documents/service.js";
import { etatEvaluations } from "../performance/evaluation.js";
import { livState, porteursLivraison } from "../performance/livraison.js";
import { allMetrics, applies, coachName, metrics, qc, theme } from "../performance/service.js";
import {
  approvedLeaveOn,
  congesADecider,
  connexionsARelier,
  effEnd,
  leaveStatus,
  rhs,
  todo,
} from "../quotidien/service.js";
import { endFeu } from "../talents/service.js";

const pl = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`;
const etiquette = (texte, couleur) => `<span class="pill ${couleur || ""}">${esc(texte)}</span>`;
const COULEUR_CONGE = { Approuvée: "Vert", Refusée: "Rouge", "En attente": "Orange" };
const COULEUR_ACTION = { "En cours": "Orange", Bloqué: "Rouge", Terminé: "Vert" };

function moi() {
  const me = meCid();
  return me ? S.team.find((t) => t.id === me) || null : null;
}
/** Mois du parcours en cours : le premier dont l'échéance n'est pas passée. */
function moisCourant() {
  for (let m = 1; m <= 12; m++) if (ech(m) >= sit()) return m;
  return 12;
}
function joursOuvres(l) {
  return l.heures ? `${esc(l.heures)} h` : pl(workDays(l.from, l.to), "jour", "jours");
}

export const BLOCS = {
  mesActions() {
    const me = meCid();
    if (!me) return null;
    const t = todayIso(),
      wk = monday(t),
      A = S.actions.filter((a) => a.cid === me && a.week === wk),
      fait = A.filter((a) => a.statut === "Terminé").length,
      retard = A.filter((a) => a.echeance && a.echeance < t && a.statut !== "Terminé" && a.statut !== "Reporté");
    const ordre = [...A].sort((a, b) => (a.statut === "Terminé") - (b.statut === "Terminé"));
    return {
      titre: "Mes actions de la semaine",
      constat: A.length
        ? `${fait} sur ${pl(A.length, "action terminée", "actions terminées")} cette semaine${retard.length ? `, ${pl(retard.length, "en retard", "en retard")}` : ""}.`
        : `Aucune action inscrite pour la semaine du ${fr(wk)}.`,
      lignes: ordre
        .slice(0, 5)
        .map(
          (a) =>
            `${esc(a.titre || "Action sans titre")} ${etiquette(a.statut || "À faire", COULEUR_ACTION[a.statut])}${a.echeance ? ` <span class="small muted">échéance ${fr(a.echeance)}</span>` : ""}`,
        ),
      lien: { vue: "actions", jump: `actions|afC|${me}` },
    };
  },
  mesConges() {
    const me = meCid();
    if (!me) return null;
    const y = todayIso().slice(0, 4),
      L = S.leaves.filter((l) => l.cid === me),
      attente = L.filter((l) => leaveStatus(l) === "En attente").length,
      pris = L.filter(
        (l) => l.type === "Congé annuel" && leaveStatus(l) === "Approuvée" && l.from.slice(0, 4) === y,
      ).reduce((s, l) => s + (l.heures ? 0 : workDays(l.from, l.to)), 0),
      solde = rhs().congeAnnuel - pris;
    return {
      titre: "Mes congés",
      constat: `${pl(solde, "jour", "jours")} de congé annuel restant${solde > 1 ? "s" : ""} en ${y}${attente ? `, ${pl(attente, "demande en attente de décision", "demandes en attente de décision")}` : ""}.`,
      lignes: [...L]
        .sort((a, b) => String(b.from).localeCompare(String(a.from)))
        .slice(0, 4)
        .map((l) => {
          const st = leaveStatus(l);
          return `${esc(l.type)}, du ${fr(l.from)} au ${fr(l.to)} (${joursOuvres(l)}) ${etiquette(st, COULEUR_CONGE[st])}`;
        }),
      vide: "Aucune demande de congé déposée.",
      lien: { vue: "conges" },
    };
  },
  mesLivrables() {
    const c = moi();
    if (!c) return null;
    const m = moisCourant(),
      P = S.prog[c.id] || {},
      items = PLAN.filter((e) => e.m === m && applies(e, c.grade)),
      fait = items.filter((e) => (P[e.code] || {}).s === "Terminé").length,
      retard = metrics(c).lateList;
    const ligne = (e, enRetard) => {
      const s = (P[e.code] || {}).s || "À faire";
      return `<span class="tag">${esc(e.code)}</span> ${esc(e.title)} ${enRetard ? etiquette("en retard", "Rouge") : etiquette(s, COULEUR_ACTION[s])}`;
    };
    return {
      titre: "Mes livrables",
      constat: items.length
        ? `${fait} sur ${pl(items.length, "livrable terminé", "livrables terminés")} pour le mois ${m} (échéance ${fr(ech(m))})${retard.length ? `, ${pl(retard.length, "livrable en retard", "livrables en retard")} des mois précédents` : ""}.`
        : `Aucun livrable prévu au mois ${m} pour le grade ${esc(c.grade)}.`,
      lignes: [
        ...retard.slice(0, 3).map((e) => ligne(e, true)),
        ...items.slice(0, 5 - Math.min(3, retard.length)).map((e) => ligne(e, false)),
      ],
      lien: { vue: "fiche", fiche: c.id },
    };
  },
  monParcours() {
    const c = moi();
    if (!c) return null;
    const x = metrics(c),
      m = moisCourant(),
      th = theme(m, c.grade);
    return {
      titre: "Mon parcours de formation",
      constat: `${pct(x.assigned ? x.done / x.assigned : null)} du parcours terminé : ${x.done} étapes sur ${x.assigned}.`,
      lignes: [
        `Mois ${m}, ${esc(monthLabel(m))}${th ? ` : ${esc(th)}` : ""}`,
        `Échéance du mois : ${fr(ech(m))}`,
        ...(x.note != null
          ? [
              `Note moyenne des livrables notés : ${String(Math.round(x.note * 10) / 10).replace(".", ",")} sur ${S.settings.noteMax}`,
            ]
          : []),
      ],
      lien: { vue: "parcours" },
    };
  },
  presences() {
    const t = todayIso(),
      k = (new Date(t + "T12:00:00").getDay() + 6) % 7,
      jour = k < 5 ? t : addDays(monday(t), 7),
      cle = JOURS[k < 5 ? k : 0],
      wk = monday(jour),
      n = { P: 0, T: 0, M: 0, C: 0, vide: 0 },
      absents = [];
    for (const c of S.team) {
      const lv = approvedLeaveOn(c.id, jour),
        v = lv ? "C" : ((S.presence[`${c.id}_${wk}`] || {}).days || {})[cle] || "";
      if (v === "A") n.C++;
      else if (v in n) n[v]++;
      else n.vide++;
      if (lv)
        absents.push(
          `${esc(c.nom)} ${etiquette(lv.type === "Autorisation d'absence" ? "absence autorisée" : "en congé", "Orange")}`,
        );
      else if (v === "T") absents.push(`${esc(c.nom)} ${etiquette("télétravail")}`);
    }
    const quand = jour === t ? "aujourd'hui" : `${JLAB[cle].toLowerCase()} ${fr(jour)}`;
    return {
      titre: "Présences",
      constat: S.team.length
        ? `${quand.charAt(0).toUpperCase() + quand.slice(1)} : ${n.P} au bureau, ${n.T} en télétravail, ${n.M} en mission, ${n.C} en congé ou absent${n.vide ? `, ${n.vide} sans planning` : ""}.`
        : "Aucune personne dans l'équipe visible.",
      lignes: absents.slice(0, 6),
      lien: { vue: "presence" },
    };
  },
  congesAValider() {
    const L = congesADecider();
    if (!meCid() && !L.length) return null;
    return {
      titre: "Congés à valider",
      constat: L.length
        ? `${pl(L.length, "demande de congé attend", "demandes de congé attendent")} votre décision.`
        : "Aucune demande de congé n'attend votre décision.",
      lignes: L.slice(0, 5).map(
        (l) => `${esc(coachName(l.cid))} : ${esc(l.type)}, du ${fr(l.from)} au ${fr(l.to)} (${joursOuvres(l)})`,
      ),
      lien: { vue: "conges" },
    };
  },
  livraisonEquipe() {
    const seniors = porteursLivraison().map((p) => p.t),
      st = seniors.map((t) => ({ t, L: S.livr[t.id], s: livState(S.livr[t.id]) })),
      sur = st.filter((x) => x.s && x.s.on === true).length,
      hors = st.filter((x) => x.s && x.s.on === false).length,
      sans = st.filter((x) => !x.L || !x.L.priorite).length;
    return {
      titre: "Priorités de livraison de l'équipe",
      constat: seniors.length
        ? `${pl(sur, "priorité sur la trajectoire", "priorités sur la trajectoire")}, ${hors} en retard, ${sans} non définie${sans > 1 ? "s" : ""} sur ${pl(seniors.length, "porteur", "porteurs")} (direction et senior associates).`
        : "Aucun membre de la direction ni senior associate dans l'équipe visible.",
      lignes: st.map(
        ({ t, L, s }) =>
          `${esc(t.nom)} : ${L && L.priorite ? esc(L.priorite) : '<span class="muted">priorité non définie</span>'}${s && s.on != null ? " " + etiquette(s.on ? "sur la trajectoire" : "en retard", s.on ? "Vert" : "Rouge") : ""}`,
      ),
      lien: { vue: "livraison" },
    };
  },
  feux() {
    const R = allMetrics(),
      n = (f) => R.filter((r) => r.feu === f).length;
    return {
      titre: "Feux tricolores",
      constat: R.length
        ? `${n("Vert")} au vert, ${n("Orange")} à l'orange, ${n("Rouge")} au rouge sur ${pl(R.length, "consultant", "consultants")}.`
        : "Aucun consultant enregistré.",
      lignes: R.filter((r) => r.feu === "Rouge" || r.feu === "Orange")
        .sort((a, b) => (a.m.score ?? 0) - (b.m.score ?? 0))
        .slice(0, 5)
        .map((r) => `${esc(r.c.nom)} : score ${r.m.score ?? "–"} sur 100 ${etiquette(r.feu, r.feu)}`),
      lien: { vue: "feux" },
    };
  },
  qualite() {
    const Q = qc().filter((x) => x.n > 0);
    return {
      titre: "Contrôle qualité",
      constat: Q.length
        ? `${pl(Q.length, "contrôle signale", "contrôles signalent")} une anomalie.`
        : "Aucune anomalie au contrôle qualité.",
      lignes: Q.slice(0, 5).map(
        (x) => `${esc(x.lab)} : <b>${x.n}</b> <span class="small muted">${esc(x.where)}</span>`,
      ),
      lien: { vue: "qualite" },
    };
  },
  evaluation() {
    const e = etatEvaluations();
    return {
      titre: "Évaluation de la performance",
      constat: e.total
        ? `${e.clos} sur ${pl(e.total, "évaluation close", "évaluations closes")} pour le cycle ${esc(e.lab)}${e.suivante ? ` ; prochaine étape : ${esc(e.suivante.lab.toLowerCase())} le ${fr(e.suivante.date)}` : ""}.`
        : `Aucune évaluation ouverte pour le cycle ${esc(e.lab)}.`,
      lignes: e.parStatut.filter(([, n]) => n).map(([st, n]) => `${esc(st)} : <b>${n}</b>`),
      lien: { vue: "evaluation" },
    };
  },
  fins() {
    const r = rhs(),
      L = S.team
        .map((t) => ({ t, k: S.rh[t.id] }))
        .filter((x) => x.k && effEnd(x.k) && daysTo(effEnd(x.k)) <= r.alertOrange && !x.k.decision)
        .sort((a, b) => effEnd(a.k).localeCompare(effEnd(b.k)));
    return {
      titre: "Fins de contrat",
      constat: L.length
        ? `${pl(L.length, "contrat arrive", "contrats arrivent")} à terme dans les ${r.alertOrange} jours sans décision.`
        : `Aucun contrat n'arrive à terme sans décision dans les ${r.alertOrange} jours.`,
      lignes: L.slice(0, 5).map(
        ({ t, k }) => `${esc(t.nom)} : fin le ${fr(effEnd(k))} ${etiquette(`${daysTo(effEnd(k))} jours`, endFeu(k))}`,
      ),
      lien: { vue: peut("renouvellements.decider") ? "renouvellement" : "fins" },
    };
  },
  aTraiter() {
    const T = todo(),
      n = T.reduce((s, t) => s + t.n, 0);
    return {
      titre: "À traiter",
      constat: n
        ? `${pl(n, "élément attend", "éléments attendent")} une action de votre part.`
        : "Rien en attente : congés, contrats, fins de contrat, paie et recrutement sont à jour.",
      lignes: T.map(
        (t) =>
          `${esc(t.lab)} : <b>${t.n}</b>${t.hint ? ` <span class="small muted">${esc(t.hint)}</span>` : ""} <a href="#" data-jump="${esc(t.view)}|${esc(t.key || "")}|${esc(t.val || "")}" aria-label="Traiter : ${esc(t.lab)}">Traiter</a>`,
      ),
    };
  },
  acces() {
    const D = connexionsARelier(),
      A = Object.values(S.acces || {}),
      actifs = A.filter((a) => a.uid && a.actif !== false).length,
      jamais = A.filter((a) => !a.uid && a.actif !== false).length;
    return {
      titre: "Accès et rôles",
      constat: `${D.length ? pl(D.length, "connexion à relier", "connexions à relier") + " à une inscription" : "Aucune connexion en attente de rattachement"} ; ${pl(actifs, "accès actif", "accès actifs")}, ${pl(jamais, "personne inscrite", "personnes inscrites")} sans première connexion.`,
      lignes: D.slice(0, 4).map(
        (d) =>
          `${esc(d.name || "nom non transmis")} <span class="small muted">${esc(d.email || "")}, le ${fr((d.at || "").slice(0, 10))}</span>`,
      ),
      lien: { vue: "acces" },
    };
  },
  validations() {
    const E = [],
      m = todayIso().slice(0, 7);
    for (const d of Object.values(S.valids || {})) for (const e of Object.values((d && d.e) || {})) if (e) E.push(e);
    E.sort((a, b) => String(b.at).localeCompare(String(a.at)));
    const ceMois = E.filter((e) => String(e.at).slice(0, 7) === m).length;
    return {
      titre: "Validations",
      constat: `${pl(ceMois, "validation enregistrée", "validations enregistrées")} en ${moisLab(m)}, ${E.length} au total.`,
      lignes: E.slice(0, 4).map(
        (e) => `${esc(fr(String(e.at).slice(0, 10)))} · ${esc(e.par || "–")} : ${esc(e.objet || e.type || "")}`,
      ),
      lien: { vue: "validations" },
    };
  },
  paie() {
    const m = todayIso().slice(0, 7),
      P = payables(m),
      x = (t) => S.paie[t.id + "_" + m] || null,
      aPreparer = P.filter((t) => !x(t)).length,
      aValider = P.filter((t) => (x(t) || {}).statut === "Brouillon").length,
      envoyes = P.filter((t) => (x(t) || {}).envoyeLe).length,
      bulletins = P.filter((t) => kindOf(S.rh[t.id]) === "bulletin").length;
    return {
      titre: "Paie",
      constat: P.length
        ? `${envoyes} sur ${pl(P.length, "document de paie envoyé", "documents de paie envoyés")} pour ${moisLab(m)}.`
        : `Aucun contrat à payer en ${moisLab(m)}.`,
      lignes: P.length
        ? [
            `À préparer : <b>${aPreparer}</b>`,
            `À valider : <b>${aValider}</b>`,
            `Bulletins de salaire : ${bulletins}, notes d'honoraires : ${P.length - bulletins}`,
          ]
        : [],
      lien: { vue: "paie" },
    };
  },
};
