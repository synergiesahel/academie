/**
 * Comptabilité · calculs
 * Fonctions pures : écritures en partie double tirées des opérations, des
 * factures et des biens, soldes, prévision, balance, résultat, amortissements.
 * Rien n'est lu dans l'état : tout passe en paramètre (tests/comptabilite.test.js).
 * Montants en FCFA entiers.
 *
 * Donnees : { cfg, ops, factures, manuelles, biens, previsions }, listes d'objets avec « id ».
 */
import { compteAmortissement } from "./plan-comptes.js";

const jour = (s) => Date.UTC(...s.split("-").map((x, i) => Number(x) - (i === 1 ? 1 : 0)));
const isoUtc = (t) => new Date(t).toISOString().slice(0, 10);
export const finDeMois = (m) => {
  const [y, mo] = m.split("-").map(Number);
  return isoUtc(Date.UTC(y, mo, 0));
};
export const moisPlus = (m, n) => {
  const [y, mo] = m.split("-").map(Number);
  return isoUtc(Date.UTC(y, mo - 1 + n, 1)).slice(0, 7);
};
const lendemain = (d) => isoUtc(jour(d) + 864e5);
export const somme = (L, f = (x) => x) => L.reduce((s, x) => s + (Number(f(x)) || 0), 0);
export const validee = (o) => o.statut === "Validée";
export const refusee = (o) => o.statut === "Refusée";
/** Saisie, ni validée ni refusée : elle ne compte pas encore dans les soldes. */
export const enAttente = (o) => !validee(o) && !refusee(o);

/* ---------- Trésorerie ---------- */

/** Effet d'une opération sur un compte de trésorerie. */
export function effet(o, compte) {
  if (o.sens === "virement") return o.vers === compte ? o.montant : o.compte === compte ? -o.montant : 0;
  return o.compte !== compte ? 0 : o.sens === "encaissement" ? o.montant : -o.montant;
}
/** Date du relevé où l'opération a été vue pour ce compte : un virement se pointe une fois sur chaque compte. */
export const champPointe = (o, compte) => (o.sens === "virement" && o.vers === compte ? "pointeVersLe" : "pointeLe");
export const pointeeAu = (o, compte, au) => !!o[champPointe(o, compte)] && o[champPointe(o, compte)] <= au;
/** Opération retrouvée sur tous les relevés où elle figure. */
export const pointee = (o) => !!o.pointeLe && (o.sens !== "virement" || !!o.pointeVersLe);
/** Solde d'un compte à une date, opérations validées seulement ; `pointe` : celles retrouvées sur un relevé à cette date. */
export function solde(c, ops, au, pointe = false) {
  if (c.du > au) return 0;
  return (
    c.solde +
    somme(
      ops.filter((o) => validee(o) && o.date >= c.du && o.date <= au && (!pointe || pointeeAu(o, c.id, au))),
      (o) => effet(o, c.id),
    )
  );
}

/* ---------- Factures ---------- */
export const ttc = (f) => f.ht + (f.tva || 0);
/** Montant réglé, dans le sens de la facture (négatif pour un avoir remboursé). Une annulation compte une fois validée. */
export function regle(f, ops, avecAttente = false) {
  const plus = f.type === "client" ? "encaissement" : "decaissement";
  return somme(
    ops.filter((o) => o.facture === f.id && (validee(o) || (avecAttente && enAttente(o) && !o.annule))),
    (o) => (o.sens === plus ? o.montant : -o.montant),
  );
}
export const reste = (f, ops, avecAttente = false) => ttc(f) - regle(f, ops, avecAttente);

/* ---------- Biens et amortissements ---------- */

/** Jours sur une base de 360 par an, bornes incluses au début, exclues à la fin. */
function jours360(a, b) {
  const [y1, m1, d1] = a.split("-").map(Number),
    [y2, m2, d2] = b.split("-").map(Number);
  return Math.max(0, (y2 - y1) * 360 + (m2 - m1) * 30 + Math.min(d2, 30) - Math.min(d1, 30));
}
/** Amortissement cumulé d'un bien à la fin d'une journée : linéaire, prorata en jours, base 360. */
export function amorti(b, au) {
  const duree = Number(b.duree) || 0,
    fin = b.sortie && b.sortie.date < au ? b.sortie.date : au;
  if (!duree || fin < b.service) return 0;
  return Math.min(b.valeur, Math.round((b.valeur * jours360(b.service, lendemain(fin))) / (duree * 360)));
}
export const valeurNette = (b, au) => (b.sortie && b.sortie.date <= au ? 0 : b.valeur - amorti(b, au));
export const presentAu = (b, au) => (b.repriseLe || b.service) <= au && !(b.sortie && b.sortie.date <= au);

function ecrituresBien(b, au) {
  const L = [],
    ca = compteAmortissement(b.compte),
    ref = b.numero || b.id,
    debut = b.repriseLe || b.service;
  if (debut > au) return L;
  let deja = 0;
  if (b.repriseLe) {
    /* Bien acquis avant la tenue des comptes ici : valeur et amortissements repris, écart au compte d'attente. */
    deja = amorti(b, b.repriseLe);
    L.push({
      id: "reprise-" + b.id,
      date: b.repriseLe,
      journal: "AN",
      piece: ref,
      libelle: "Reprise : " + b.nom,
      lignes: [ligne(b.compte, b.valeur, 0), ligne(ca, 0, deja), ligne("471", 0, b.valeur - deja)],
    });
  }
  const dernier = b.sortie && b.sortie.date <= au ? b.sortie.date : au;
  for (let m = debut.slice(0, 7); m <= dernier.slice(0, 7); m = moisPlus(m, 1)) {
    const f = finDeMois(m),
      d = b.sortie && b.sortie.date < f ? b.sortie.date : f;
    if (d > au) break;
    const total = amorti(b, d);
    if (total > deja)
      L.push({
        id: `dotation-${b.id}-${m}`,
        date: d,
        journal: "IM",
        piece: ref,
        libelle: "Dotation : " + b.nom,
        lignes: [ligne("681", total - deja, 0), ligne(ca, 0, total - deja)],
      });
    deja = Math.max(deja, total);
    if (deja >= b.valeur) break;
  }
  if (b.sortie && b.sortie.date <= au)
    L.push({
      id: "sortie-" + b.id,
      date: b.sortie.date,
      journal: "IM",
      piece: ref,
      libelle: `Sortie (${b.sortie.motif}) : ${b.nom}`,
      lignes: [ligne(ca, deja, 0), ligne("81", b.valeur - deja, 0), ligne(b.compte, 0, b.valeur)],
    });
  return L;
}

/* ---------- Écritures ---------- */
const ligne = (compte, debit, credit) => ({ compte, debit, credit });
/** Un montant négatif passe de l'autre côté : un avoir se comptabilise à l'envers d'une facture. */
const signee = (compte, debit, credit) =>
  debit < 0 || credit < 0 ? ligne(compte, Math.max(0, -credit), Math.max(0, -debit)) : ligne(compte, debit, credit);
export const JOURNAUX = {
  TR: "Trésorerie",
  VE: "Ventes",
  AC: "Achats",
  PA: "Paie",
  IM: "Immobilisations",
  OD: "Opérations diverses",
  AN: "À nouveau",
};
const compteTiers = (f) => (f.type === "client" ? "411" : "401");

/** Toutes les écritures jusqu'à une date, dans l'ordre. Chacune est équilibrée par construction. */
export function ecritures(D, au) {
  const E = [],
    num = Object.fromEntries((D.cfg.comptes || []).map((c) => [c.id, c.num])),
    fact = Object.fromEntries(D.factures.map((f) => [f.id, f]));
  for (const c of D.cfg.comptes || [])
    if (c.solde)
      E.push({
        id: "ouverture-" + c.id,
        date: c.du,
        journal: "AN",
        piece: "",
        libelle: "Solde de départ : " + c.nom,
        lignes: [signee(c.num, c.solde, 0), signee("471", 0, c.solde)],
      });
  for (const f of D.factures) {
    const v = f.type === "client",
      tva = f.tva || 0;
    E.push({
      id: "facture-" + f.id,
      date: f.date,
      journal: v ? "VE" : "AC",
      piece: f.numero,
      libelle: `${f.tiers}${f.libelle ? " · " + f.libelle : ""}`,
      projet: f.projet || "",
      lignes: v
        ? [signee("411", ttc(f), 0), signee(f.categorie, 0, f.ht), signee("443", 0, tva)]
        : [signee(f.categorie, f.ht, 0), signee("445", tva, 0), signee("401", 0, ttc(f))],
    });
  }
  for (const o of D.ops.filter(validee)) {
    const f = fact[o.facture],
      autre = f ? compteTiers(f) : o.categorie,
      recu = o.sens === "encaissement";
    E.push({
      id: "operation-" + o.id,
      date: o.date,
      journal: "TR",
      piece: f ? f.numero : "",
      libelle: o.libelle || (f ? `Règlement ${f.tiers}` : "Virement interne"),
      projet: o.projet || (f && f.projet) || "",
      lignes:
        o.sens === "virement"
          ? [ligne(num[o.vers], o.montant, 0), ligne(num[o.compte], 0, o.montant)]
          : recu
            ? [ligne(num[o.compte], o.montant, 0), ligne(autre, 0, o.montant)]
            : [ligne(autre, o.montant, 0), ligne(num[o.compte], 0, o.montant)],
    });
  }
  for (const e of D.manuelles) E.push({ ...e, journal: e.journal || "OD", piece: e.piece || "", manuelle: true });
  for (const b of D.biens) E.push(...ecrituresBien(b, au));
  return E.filter((e) => e.date <= au)
    .map((e) => ({ ...e, lignes: e.lignes.filter((l) => l.debit || l.credit) }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

const deResultat = (n) => /^[678]/.test(n);
/**
 * Balance d'une période : par compte, report d'avant la période, mouvements, solde.
 * Au 1er janvier, les charges et les produits repartent de zéro ; leur solde passe au report à nouveau (12).
 */
export function balance(E, du, au) {
  const B = {},
    an = au.slice(0, 4) + "-01-01",
    de = (n) => (B[n] = B[n] || { compte: n, report: 0, debit: 0, credit: 0, solde: 0 });
  for (const e of E) {
    if (e.date > au) continue;
    for (const l of e.lignes) {
      const s = l.debit - l.credit;
      if (e.date >= du) {
        const c = de(l.compte);
        c.debit += l.debit;
        c.credit += l.credit;
      } else de(deResultat(l.compte) && e.date < an ? "12" : l.compte).report += s;
    }
  }
  return Object.values(B)
    .map((c) => ({ ...c, solde: c.report + c.debit - c.credit }))
    .filter((c) => c.report || c.debit || c.credit)
    .sort((a, b) => a.compte.localeCompare(b.compte));
}
/** Produits et charges d'une période, par compte et par mois. */
export function resultat(E, du, au) {
  const P = {},
    C = {},
    mois = {};
  for (const e of E) {
    if (e.date < du || e.date > au) continue;
    for (const l of e.lignes) {
      if (!deResultat(l.compte)) continue;
      const produit = /^(7|82|84|86|88)/.test(l.compte),
        v = produit ? l.credit - l.debit : l.debit - l.credit,
        T = produit ? P : C,
        m = (mois[e.date.slice(0, 7)] = mois[e.date.slice(0, 7)] || { produits: 0, charges: 0 });
      T[l.compte] = (T[l.compte] || 0) + v;
      m[produit ? "produits" : "charges"] += v;
    }
  }
  const produits = somme(Object.values(P)),
    charges = somme(Object.values(C));
  return { parProduit: P, parCharge: C, produits, charges, net: produits - charges, mois };
}
/** Produits, charges et marge de chaque projet. */
export function parProjet(E, du, au) {
  const R = {};
  for (const e of E) {
    if (e.date < du || e.date > au) continue;
    const r = resultat([e], du, au);
    if (!r.produits && !r.charges) continue;
    const k = e.projet || "",
      x = (R[k] = R[k] || { projet: k, produits: 0, charges: 0 });
    x.produits += r.produits;
    x.charges += r.charges;
  }
  return Object.values(R)
    .map((x) => ({ ...x, marge: x.produits - x.charges }))
    .sort((a, b) => !a.projet - !b.projet || b.marge - a.marge);
}

/* ---------- Prévision ---------- */
const PAS = { "Une fois": 0, "Chaque mois": 1, "Chaque trimestre": 3, "Chaque année": 12 };
export const PERIODES = Object.keys(PAS);
/** Dates d'une prévision entre deux bornes. Le 31 devient le dernier jour des mois plus courts. */
export function echeances(p, du, au) {
  const pas = PAS[p.periode] || 0,
    L = [];
  for (let i = 0; i < 600; i++) {
    const m = moisPlus(p.du.slice(0, 7), i * pas),
      f = finDeMois(m),
      d = m + "-" + p.du.slice(8) > f ? f : m + "-" + p.du.slice(8);
    if (d > au || (p.au && d > p.au)) break;
    if (d >= du) L.push(d);
    if (!pas) break;
  }
  return L;
}
/**
 * Trésorerie des prochains mois, à partir du solde d'aujourd'hui : factures à encaisser et à payer
 * (une échéance passée compte pour aujourd'hui), opérations datées après aujourd'hui, décaissements
 * à valider, et prévisions. Un paiement déjà saisi pour une facture n'est pas compté deux fois.
 */
export function prevision(D, t, nbMois = 6) {
  const premier = t.slice(0, 7),
    au = finDeMois(moisPlus(premier, nbMois - 1)),
    M = Array.from({ length: nbMois }, (_, i) => ({ mois: moisPlus(premier, i), entrees: 0, sorties: 0, detail: [] }));
  const poser = (date, montant, libelle) => {
    const d = date < t ? t : date;
    if (d > au || !montant) return;
    const m = M.find((x) => x.mois === d.slice(0, 7));
    m[montant > 0 ? "entrees" : "sorties"] += Math.abs(montant);
    m.detail.push({ date: d, montant, libelle });
  };
  for (const o of D.ops)
    if (o.sens !== "virement" && !refusee(o) && (!validee(o) || o.date > t))
      poser(o.date, o.sens === "encaissement" ? o.montant : -o.montant, o.libelle || "Règlement");
  for (const f of D.factures) {
    const r = reste(f, D.ops, true);
    poser(f.echeance, f.type === "client" ? r : -r, `${f.tiers} · ${f.numero}`);
  }
  for (const p of D.previsions)
    for (const d of echeances(p, t, au)) poser(d, p.sens === "encaissement" ? p.montant : -p.montant, p.libelle);
  const depart = somme(D.cfg.comptes || [], (c) => solde(c, D.ops, t));
  let s = depart;
  for (const m of M) {
    m.debut = s;
    /* Solde le plus bas du mois : une fin de mois positive peut cacher un creux. */
    m.bas = s;
    m.detail.sort((a, b) => a.date.localeCompare(b.date) || a.montant - b.montant);
    for (const x of m.detail) {
      s += x.montant;
      m.bas = Math.min(m.bas, s);
    }
    m.fin = s;
  }
  return { depart, mois: M };
}

/* ---------- Paie ---------- */
/** Écriture d'un mois de paie, à partir des bulletins dont les montants sont validés. Aucun nom n'y figure. */
export function ecriturePaie(bulletins, mois) {
  const T = {},
    plus = (n, d, c) => {
      const l = (T[n] = T[n] || { d: 0, c: 0 });
      l.d += d;
      l.c += c;
    },
    L = bulletins.filter((p) => p.mois === mois && p.totals && ["Validé", "Produit", "Envoyé"].includes(p.statut));
  for (const p of L) {
    const x = p.totals,
      avance = Number(p.avance) || 0,
      divers = somme(p.retenues || [], (r) => r.montant),
      bul = p.kind === "bulletin",
      irpp = bul ? Number(p.irpp) || 0 : 0,
      autre = x.ret - avance - divers - irpp;
    plus(bul ? "661" : "632", x.brut, 0);
    plus("421", 0, avance);
    plus("423", 0, divers);
    if (bul) {
      plus("664", x.pat || 0, 0);
      plus("431", 0, autre + (x.pat || 0));
      plus("447", 0, irpp);
      plus("422", 0, x.net);
    } else {
      plus("447", 0, autre);
      plus("40111", 0, x.net);
    }
  }
  const lignes = Object.entries(T).flatMap(([n, l]) =>
    [ligne(n, l.d, 0), ligne(n, 0, l.c)].filter((y) => y.debit || y.credit),
  );
  return { nb: L.length, lignes: lignes.sort((a, b) => !a.debit - !b.debit || a.compte.localeCompare(b.compte)) };
}
export const memesLignes = (a, b) => {
  const cle = (L) =>
    (L || [])
      .map((l) => `${l.compte}|${l.debit}|${l.credit}`)
      .sort()
      .join(";");
  return cle(a) === cle(b);
};
export const totauxLignes = (L) => ({ debit: somme(L, (l) => l.debit), credit: somme(L, (l) => l.credit) });

/* ---------- Export ---------- */
/** Fichier CSV pour tableur : point-virgule, UTF-8. Un texte qui commence par = + - @ n'est jamais lu comme une formule. */
export function csv(lignes) {
  const cel = (v) => {
    if (typeof v === "number") return String(v);
    let s = String(v ?? "").replace(/\r?\n/g, " ");
    if (/^[=+\-@\t]/.test(s)) s = "'" + s;
    return /[";]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "\ufeff" + lignes.map((l) => l.map(cel).join(";")).join("\r\n") + "\r\n";
}
