/**
 * Comptabilité · achats
 * Biens, consommables et services : demande, offres, autorisation selon le
 * montant, commande, réception, facture, paiement. Les règles du cabinet et du
 * bailleur s'affichent à chaque étape ; la base les applique. Écrit dans
 * achats, factures, immobilisations et pieces.
 */
import { $ } from "../../core/dom.js";
import { addDays, pluriel } from "../../core/format.js";
import { myNom } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import { pill } from "../../ui/badge.js";
import { ecranTactile, imprimer } from "../documents/export.js";
import { achatsAAutoriser, profil, roleDe } from "./attente.js";
import { reste, somme } from "./calculs.js";
import { aEngage, contestationsOuvertes, delaiContestation, joursOuvrables, semblables } from "./circuits.js";
import { MODELES, affichage, documentsDe, editer } from "./documents-achat.js";
import { TYPES_BIENS } from "./plan-comptes.js";
import {
  ACCORD,
  INFORMATION,
  CABINET,
  MODES,
  NATURES,
  PIECES_INTERNES,
  PV,
  biensDe,
  empreinte,
  exigences,
  lireCode,
  offreRetenue,
  peutAutoriser,
  quiAutorise,
  totalLignes,
} from "./regles-achats.js";
import {
  actions,
  argent,
  bouton,
  champ,
  champLigne,
  choix,
  coche,
  date,
  ecrire,
  esc,
  exiger,
  fcfa,
  flash,
  form,
  fr,
  libelleDe,
  lierLignes,
  lien,
  lire,
  nomDe,
  nu,
  num,
  optionsCategories,
  optionsDe,
  page,
  parId,
  poserLigne,
  projet,
  supprimer,
  table,
  telecharger,
  texte,
  todayIso,
  tuile,
  vide,
} from "./service.js";

const FEU = { Demande: "Orange", Autorisée: "Orange", Commandée: "Orange", Reçue: "Vert", Refusée: "Rouge" };
const regles = () => S.compta.cfg.regles || {};
const bailleurs = () => regles().bailleurs || [];
const facturesDe = (a) => S.compta.factures.filter((f) => f.achat === a.id);
const biensInscrits = (a) => S.compta.biens.filter((b) => b.achat === a.id);
const paye = (a) => {
  const F = facturesDe(a);
  return F.length > 0 && !F.some((f) => reste(f, S.compta.ops)) && somme(F, (f) => f.ht + f.tva) >= a.montant;
};
const estBien = (a) => /^2/.test(a.categorie);
/** Étapes qui restent avant la commande, de la plus longue à la plus courte. Même règle que la base. */
function avantCommande(a) {
  const E = exigences(regles(), a);
  return [
    E.accordManque && "Obtenir l'accord du bailleur",
    E.informationManque && "Informer le bailleur du lien déclaré",
    E.pvManque && "Faire signer et classer le PV comparatif",
    contestationsOuvertes(a).length && "Répondre à la contestation",
  ].filter(Boolean);
}
/** Ce qui reste à faire sur un dossier, en une ligne. */
function suite(a) {
  if (a.statut === "Demande") return `Autorisation par ${quiAutorise(exigences(regles(), a), a, roleDe)}`;
  if (a.statut === "Refusée") return "Refusé : " + (a.motifRefus || "");
  if (a.statut === "Autorisée") return avantCommande(a)[0] || "Passer la commande";
  if (a.statut === "Commandée")
    return `Réception${a.commande.livraison ? " avant le " + fr(a.commande.livraison) : ""}`;
  if (!facturesDe(a).length) return "Enregistrer la facture";
  if (estBien(a) && !biensInscrits(a).length) return "Inscrire les biens";
  return paye(a) ? "Terminé" : "Payer la facture";
}

/* ---------- Demande ---------- */
const NB_LIGNES = 5;
function demande(a = {}) {
  const L = a.lignes || [],
    O = a.offres || [],
    rang = (i, plein) => (i < Math.max(plein, 1) + 1 ? "" : " hidden");
  return `<div class="panel" id="cxAch"><div class="champs">${[
    texte("Objet", "objet", a.objet, { plus: 'placeholder="Ce qui est acheté"' }),
    choix(
      "Catégorie",
      "categorie",
      optionsCategories("decaissement", (n) => /^(2|6)/.test(n) && !/^(63[18]|64|65|66|67|614)/.test(n)),
      a.categorie,
    ),
    choix("Nature", "nature", [["", "Selon la catégorie"], ...NATURES], a.nature, 'data-regle="1"'),
    texte("Demandé par", "demandeur", a.demandeur || myNom()),
    date("Souhaité pour le", "pourLe", a.pourLe || ""),
    projet(a.projet),
    champLigne(a.projet, a.ligne),
    choix(
      "Bailleur",
      "bailleur",
      [
        ["", "Fonds propres"],
        ...bailleurs()
          .filter((b) => !b.suspendu || b.id === a.bailleur)
          .map((b) => [b.id, b.nom]),
      ],
      a.bailleur,
      'data-regle="1"',
    ),
    choix("Mode de paiement", "mode", MODES, a.mode || "Virement", 'data-regle="1"'),
    texte("Besoin", "motif", a.motif, { large: true, plus: 'placeholder="Pourquoi cet achat est nécessaire"' }),
  ].join(
    "",
  )}</div><h3>Articles</h3><div class="tw"><table class="saisie"><thead><tr><th>Désignation</th><th class="num">Quantité</th><th class="num">Prix unitaire (FCFA)</th></tr></thead><tbody>${Array.from(
    { length: 12 },
    (_, i) => {
      const l = L[i] || {};
      return `<tr data-rang="l"${rang(i, Math.max(L.length, NB_LIGNES - 3))}><td><input name="l${i}" value="${esc(l.lib || "")}" aria-label="Article ${i + 1}"></td><td class="num"><input name="q${i}" inputmode="decimal" data-regle="1" value="${esc(l.qte ?? "")}" aria-label="Quantité ${i + 1}" style="width:90px"></td><td class="num"><input name="p${i}" inputmode="numeric" data-type="argent" data-regle="1" value="${l.pu == null ? "" : nu(l.pu)}" aria-label="Prix unitaire ${i + 1}" style="width:140px"></td></tr>`;
    },
  ).join(
    "",
  )}</tbody></table></div><div class="row"><button type="button" class="btn ghost" data-plus="l">Ajouter ligne</button><b data-total></b></div><h3>Offres reçues</h3><div class="tw"><table class="saisie"><thead><tr><th>Retenue</th><th>Fournisseur</th><th>Détails</th><th class="num">Prix total TTC</th></tr></thead><tbody>${Array.from(
    { length: 6 },
    (_, i) => {
      const o = O[i] || {};
      return `<tr data-rang="o"${rang(i, Math.max(O.length, 2))}><td><input type="radio" name="retenue" value="${i}" data-regle="1" aria-label="Retenir l'offre ${i + 1}" ${a.retenue === i ? "checked" : ""}></td><td><input name="f${i}" value="${esc(o.fournisseur || "")}" data-regle="1" aria-label="Fournisseur ${i + 1}"></td><td><input name="d${i}" value="${esc(o.details || "")}" aria-label="Détails ${i + 1}"></td><td class="num"><input name="m${i}" inputmode="numeric" data-type="argent" data-regle="1" value="${o.montant == null ? "" : nu(o.montant)}" aria-label="Prix ${i + 1}" style="width:140px"></td></tr>`;
    },
  ).join(
    "",
  )}</tbody></table></div><div class="row"><button type="button" class="btn ghost" data-plus="o">Ajouter offre</button></div><div class="champs" style="margin-top:14px">${[
    texte("Raison du choix, si l'offre retenue n'est pas la moins chère", "justification", a.justification, {
      large: true,
      plus: 'data-regle="1"',
    }),
    texte(
      "Dérogation : pourquoi il manque des offres (accordée par la gérante, ou visée par la direction si la demande est la sienne)",
      "derogation",
      a.derogation,
      {
        large: true,
        plus: 'data-regle="1"',
      },
    ),
    choix("Lien d'intérêt avec le fournisseur", "lien", liens(), a.lien, 'data-regle="1"'),
    texte("Si un lien existe : lequel", "lienDetail", a.lienDetail, { plus: 'data-regle="1"' }),
    coche("Avance au fournisseur avant la livraison", "avance", a.avance),
  ].join(
    "",
  )}</div><div data-exigences aria-live="polite"></div><div class="row" style="margin-top:16px">${bouton("Enregistrer", "achEnregistrer", a.id || "")}${a.id ? bouton("Abandonner", "achEdition", "", { ghost: true }) : ""}<span class="small" data-msg role="status"></span></div></div>`;
}
/** Personne liée au fournisseur, ou le cabinet lui-même. */
const liens = () => [["", "Aucun"], [CABINET, "Le cabinet"], ...S.team.map((m) => [m.id, m.nom])];
/** Saisie du formulaire de demande, dans la forme enregistrée. */
function lireDemande() {
  const r = $("#cxAch"),
    v = lire(r),
    R = r.querySelector('[name="retenue"]:checked'),
    a = { lignes: [], offres: [] };
  for (const k of [
    "objet",
    "categorie",
    "nature",
    "demandeur",
    "pourLe",
    "projet",
    "bailleur",
    "mode",
    "motif",
    "justification",
    "derogation",
    "lien",
    "lienDetail",
    "avance",
    "ligne",
  ])
    if (v[k] !== undefined) a[k] = v[k];
  for (let i = 0; i < 12; i++)
    if (v["l" + i] || v["p" + i] != null)
      a.lignes.push({ lib: v["l" + i], qte: Number(String(v["q" + i] || "1").replace(",", ".")), pu: v["p" + i] ?? 0 });
  for (let i = 0; i < 6; i++)
    if (v["f" + i] || v["m" + i] != null) {
      if (R && Number(R.value) === i) a.retenue = a.offres.length;
      a.offres.push({ fournisseur: v["f" + i], details: v["d" + i], montant: v["m" + i] });
    }
  a.montant = a.retenue == null ? totalLignes(a.lignes) : a.offres[a.retenue].montant || 0;
  return a;
}
function regleHtml(a) {
  const E = exigences(regles(), a);
  return `<div class="banner${E.blocages.length ? "" : " info"}"><b>${a.montant ? fcfa(a.montant) : "Montant à saisir"}</b> Autorisé par ${quiAutorise(E, { saisiPar: S.uid, ...a }, roleDe)} · ${E.offres ? `${E.offres} offres au moins` : "une offre suffit"}${E.procedures.map((p) => ` · ${esc(p)}`).join("")}${E.accord ? " · accord écrit du bailleur avant la commande" : ""} · paiement : ${E.modes.join(", ").toLowerCase()}${E.pieces.length ? ` · pièces : ${E.pieces.map(esc).join(", ")}` : ""}${E.blocages.length ? `<ul>${E.blocages.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>` : ""}</div>`;
}
/** Règles recalculées pendant la saisie, lignes ajoutées à la demande. */
export function lierAchats() {
  const r = $("#cxAch");
  if (!r) return;
  const maj = () => {
    let a;
    try {
      a = lireDemande();
    } catch (e) {
      return;
    }
    r.querySelector("[data-total]").textContent = `Total estimé : ${fcfa(totalLignes(a.lignes))}`;
    r.querySelector("[data-exigences]").innerHTML = a.montant ? regleHtml(a) : "";
  };
  r.oninput = (e) => e.target.dataset.regle && maj();
  r.onchange = maj;
  lierLignes(r);
  maj();
}

/* ---------- Dossier ---------- */
/** Achats de même catégorie dans le trimestre : un même besoin ne se partage pas en plusieurs achats. */
function alerteSemblables(a) {
  const X = semblables(regles(), a, S.compta.achats);
  if (!X.liste.length) return "";
  return `<div class="banner${X.seuil ? "" : " info"}" style="margin-top:14px"><b>${pluriel(X.liste.length, "achat semblable", "achats semblables")} ce trimestre, ${fcfa(X.total)} avec celui-ci.</b> ${X.liste.map((x) => `${esc(x.numero)} · ${esc(x.objet)} · ${fcfa(x.montant)}`).join(" ; ")}.${X.seuil ? ` Réunis, ces achats demandent ${X.seuil} : vérifiez qu'il ne s'agit pas d'un seul besoin.` : ""}</div>`;
}
/** Commande : avis aux soumissionnaires et délai de contestation quand les règles en demandent un. */
function commander(a, t) {
  const n = delaiContestation(regles(), a);
  return `<h3>Commander</h3>${form("cxCom", [...(n ? [date("Avis aux soumissionnaires envoyé le", "avis", "")] : []), date("Date de la commande", "date", t), date("Livraison au plus tard", "livraison", addDays(t, 15)), texte("Lieu de livraison", "lieu", "Bureau de N'Djamena"), texte("Garantie (facultatif)", "garantie", "", { plus: 'placeholder="12 mois"' })], bouton("Commander", "achCommander", a.id))}${n ? `<p class="small muted">Envoyez l'avis aux candidats, édité au dossier, le même jour à tous. La commande se signe après ${pluriel(n, "jour ouvrable complet", "jours ouvrables complets")}, le temps des contestations.</p>` : ""}`;
}
/** Contestations reçues après l'avis : inscrites au dossier, la gérante ou la direction répond. */
function contestations(a, P) {
  const L = a.contestations || [],
    peutInscrire = ["Autorisée", "Commandée"].includes(a.statut) && (a.offres || []).length > 1;
  if (!L.length && !peutInscrire) return "";
  return `<h3>Contestations</h3>${
    L.length
      ? table(
          ["Reçue le", "De", "Objet", "Réponse", ""],
          L.map(
            (x, i) =>
              `<tr><td>${fr(x.le)}</td><td>${esc(x.de)}</td><td>${esc(x.objet)}</td><td>${
                x.reponse
                  ? `${esc(x.reponse)}<div class="small muted">${esc(nomDe(x.reponduPar))}, le ${fr((x.reponduLe || "").slice(0, 10))}</div>`
                  : pill("Orange", "attendue")
              }</td><td>${
                !x.reponse && P.dirigeant && (!a.lien || a.lien !== P.cid)
                  ? bouton("Répondre", "achRepondre", `${a.id}|${i}`, { ghost: true })
                  : ""
              }</td></tr>`,
          ),
        )
      : ""
  }${peutInscrire ? form("cxCont", [date("Reçue le", "le"), texte("De", "de", "", { plus: 'placeholder="Candidat"' }), texte("Objet", "objet", "", { large: true })], bouton("Inscrire", "achContester", a.id, { ghost: true })) : ""}`;
}
/** Réception : réservée à une personne qui n'a ni autorisé ni commandé, sauf dérogation écrite de la gérante. */
function receptionner(a, t, P) {
  const engage = aEngage(a, S.uid);
  if (engage && !P.gerante)
    return `<h3>Réceptionner</h3><p class="small muted">Vous avez autorisé ou commandé cet achat : une autre personne contrôle la livraison.</p>`;
  return `<h3>Réceptionner</h3>${form("cxRec", [date("Reçu le", "date", t), texte("Bon de livraison n°", "bl"), texte("Observations", "observations", "", { large: true }), ...(engage ? [texte("Dérogation : pourquoi vous réceptionnez vous-même", "derogation", "", { large: true })] : []), coche("Quantités, qualité et conformité à la commande vérifiées", "conforme", false)], bouton("Réceptionner", "achRecevoir", a.id))}<p class="small muted">La personne qui réceptionne ne prépare pas le paiement.</p>`;
}
const ETAPES = ["Demande", "Autorisée", "Commandée", "Reçue"];
function dossier(a) {
  if (S.achEdit === a.id && a.statut === "Demande") return `<h2>Modifier : ${esc(a.numero)}</h2>${demande(a)}`;
  const E = exigences(regles(), a),
    o = offreRetenue(a),
    F = facturesDe(a),
    B = biensInscrits(a),
    P = profil(),
    t = todayIso(),
    k = ETAPES.indexOf(a.statut);
  let h = `<h2>Achat : ${esc(a.numero)}</h2><ol class="etapes">${[...ETAPES, "Payée"]
    .map((e, i) => {
      const fait = i < 4 ? i <= k : paye(a);
      return `<li${fait ? ' class="fait"' : ""}>${e}</li>`;
    })
    .join(
      "",
    )}</ol><div class="tiles">${tuile(esc(a.objet), fcfa(a.montant), "", esc(libelleDe(a.categorie)))}${tuile("Bailleur", esc(E.bailleur ? E.bailleur.nom : "Fonds propres"), "", esc(a.projet || "sans projet"))}${tuile("Paiement", esc(a.mode), "", a.avance ? "avance prévue" : "après réception")}${tuile("Suite", esc(suite(a)), FEU[a.statut], a.lien ? `lien déclaré : ${esc([a.lien === CABINET ? "cabinet" : (S.team.find((m) => m.id === a.lien) || {}).nom, a.lienDetail].filter(Boolean).join(", "))}` : a.autorisePar ? `autorisé par ${esc(nomDe(a.autorisePar))}` : `préparé par ${esc(nomDe(a.saisiPar))}`)}</div>`;
  if (a.statut === "Demande") {
    h += regleHtml(a) + alerteSemblables(a);
    const peut = peutAutoriser(E, a, P);
    h += `<div class="panel"><div class="row">${peut ? bouton("Autoriser", "achAutoriser", a.id) + bouton("Refuser", "achRefuser", a.id, { ghost: true }) : ""}${bouton("Modifier", "achEdition", a.id, { ghost: true })}${bouton("Supprimer", "achSupprimer", a.id, { ghost: true })}<span class="small" data-msg role="status"></span></div>${peut ? "" : `<p class="small muted">${a.saisiPar === S.uid ? "Vous avez préparé cette demande : une autre personne l'autorise." : `Cet achat est autorisé par ${quiAutorise(E, a, roleDe)}.`}</p>`}</div>`;
  }
  if (a.statut === "Refusée")
    h += `<div class="banner">Refusé : ${esc(a.motifRefus)}</div><div class="row">${bouton("Reprendre", "achReprendre", a.id, { ghost: true })}${bouton("Supprimer", "achSupprimer", a.id, { ghost: true })}</div>`;
  if (a.statut === "Autorisée" && E.accordManque)
    h += `<div class="banner" style="margin-top:14px">${esc(E.bailleur.nom)} demande son accord écrit (avis de non-objection) pour ce montant. Classez-le dans les pièces du dossier, ligne « ${ACCORD} » : la commande s'ouvre ensuite.</div>`;
  else if (a.statut === "Autorisée") {
    const manque = avantCommande(a);
    h += manque.length
      ? `<div class="banner" style="margin-top:14px">Avant la commande : ${manque.map((x) => esc(x[0].toLowerCase() + x.slice(1))).join(" ; ")}.${E.pvManque ? " Imprimez le PV comparatif du dossier. Les membres de la commission y signent la comparaison et leur déclaration d'indépendance ; indiquez ensuite son classement ci-dessous." : ""}${E.informationManque ? ` Le courrier au bailleur se classe ligne « ${INFORMATION} ».` : ""}</div>`
      : commander(a, t);
  }
  h += contestations(a, P);
  if (a.statut === "Commandée") h += receptionner(a, t, P);
  /* Une avance suit les règles de la commande : elle s'ouvre après elle s'il y a plusieurs offres, un lien ou une contestation. */
  const avance =
    a.avance && k < 3 && (k === 2 || (k === 1 && !E.commission && !a.lien && !contestationsOuvertes(a).length));
  if ((k === 3 || avance) && somme(F, (f) => f.ht + f.tva) < a.montant)
    h += `<h3>${k === 3 ? "Facture du fournisseur" : "Facture d'avance"}</h3>${form("cxFA", [texte("Fournisseur", "tiers", (o || {}).fournisseur || a.fournisseur || ""), texte("Numéro", "numero"), date("Date", "date", t), date("Échéance", "echeance", addDays(t, 30)), argent("Total TTC", "ttc", k === 3 ? a.montant - somme(F, (f) => f.ht + f.tva) : ""), argent("Dont TVA", "tva", 0), texte("Pièce", "piece", "", { large: true, plus: 'placeholder="Lien https:// ou référence de classement"' })], bouton("Enregistrer", "achFacture", a.id))}`;
  if (F.length)
    h += `<h3>Factures</h3>${table(
      ["Numéro", "Date", "#Montant", "#Reste", ""],
      F.map(
        (f) =>
          `<tr><td>${esc(f.numero)}</td><td>${fr(f.date)}</td>${num(f.ht + f.tva)}${num(reste(f, S.compta.ops))}<td><button type="button" class="btn ghost" data-jump="factures|facSel|${esc(f.id)}">${reste(f, S.compta.ops, true) ? "Payer" : "Ouvrir"}</button></td></tr>`,
      ),
    )}`;
  if (k === 3 && estBien(a))
    h += B.length
      ? `<h3>Biens inscrits</h3><p>${B.map((b) => `<button type="button" class="btn ghost" data-jump="immobilisations|immoSel|${esc(b.id)}">${esc(b.numero)}</button>`).join(" ")}</p>`
      : F.length
        ? `<h3>Registre des biens</h3><div class="panel"><p>${pluriel(biensDe(a).length, "bien")} à inscrire, un par unité reçue, avec leur numéro et leur amortissement.</p><div class="row">${bouton("Inscrire", "achBiens", a.id)}<span class="small" data-msg role="status"></span></div></div>`
        : "";
  /* Pièces du dossier */
  const attendues = [...new Set([...E.pieces, ...Object.keys(a.pieces || {})])];
  h += `<h3>Pièces du dossier</h3>${
    attendues.length
      ? table(
          ["Pièce", "État", "Classement", ""],
          attendues.map((p) => {
            const x = (a.pieces || {})[p],
              signer = p === PV && E.commission && x && !x.ref,
              interne = PIECES_INTERNES.includes(p) && !signer;
            return `<tr><td>${esc(p)}</td><td>${signer ? pill("Orange", "à signer") : x ? pill("Vert", "au dossier") : pill("Orange", interne ? "à éditer" : "manquante")}</td><td class="small">${x ? [x.code && `<span class="tag">${esc(x.code)}</span>`, x.ref && lien(x.ref)].filter(Boolean).join(" ") : ""}</td><td>${(!x && !interne) || signer ? `<div class="row"><input name="ref" aria-label="Classement : ${esc(p)}" placeholder="Lien ou référence" style="width:170px">${bouton("Classer", "achPiece", a.id + "|" + p, { ghost: true })}</div>` : ""}</td></tr>`;
          }),
        )
      : `<p class="small muted">Aucune pièce exigée par les règles enregistrées.</p>`
  }`;
  if (a.statut !== "Refusée")
    h += `<h3>Éditer un document</h3><div class="panel"><div class="champs">${champ("Document", `<select name="modele" id="cxModele">${optionsDe(documentsDe(a), S.cxModele)}</select>`)}</div><div class="row" style="margin-top:16px">${bouton("Éditer", "achEditer", a.id)}<span class="small" data-msg role="status"></span></div><p class="small muted">Le document reçoit un code tiré au hasard et la mention « document électronique ». Le texte est gardé sous ce code et ne change plus.</p></div>`;
  if (["Autorisée", "Commandée"].includes(a.statut) && P.dirigeant && !F.length)
    h += `<div class="row" style="margin-top:14px">${bouton("Rouvrir demande", "achReprendre", a.id, { ghost: true })}</div>`;
  const D = S.compta.pieces.filter((p) => p.achat === a.id);
  if (D.length) h += listePieces(D);
  return h;
}

/* ---------- Documents codés ---------- */
export const listePieces = (L) =>
  table(
    ["Code", "Document", "Édité le", "Par", ""],
    [...L]
      .sort((a, b) => b.le.localeCompare(a.le))
      .map(
        (p) =>
          `<tr><td><span class="tag nb">${esc(p.id)}</span></td><td>${esc(p.titre)}</td><td>${fr(p.le.slice(0, 10))}</td><td>${esc(p.parNom)}</td><td>${bouton("Ouvrir", "pieceOuvrir", p.id, { ghost: true, titre: "Ouvrir le document " + p.id })}</td></tr>`,
      ),
  );
/** Aperçu du document ouvert, s'il appartient à la rubrique affichée. */
export function lecture(ici = () => true) {
  const p = parId(S.compta.pieces, S.pieceSel);
  if (!p || !ici(p)) return "";
  const v = S.cxVerif && S.cxVerif.id === p.id ? S.cxVerif : null;
  return `<h2>Document : ${esc(p.id)}</h2><div class="banner ${v && !v.ok ? "" : "info"}">${v ? (v.ok ? "Document authentique : le texte enregistré correspond à son empreinte. " : "Attention : le texte ne correspond pas à son empreinte. ") : ""}${esc(p.titre)}, édité le ${fr(p.le.slice(0, 10))} par ${esc(p.parNom)}.</div><div class="row" style="margin-bottom:12px">${bouton("Imprimer", "pieceImprimer", p.id)}<span class="small" data-msg role="status"></span></div><iframe title="Aperçu du document" sandbox="allow-same-origin" data-piece style="width:100%;max-width:1100px;height:900px;border:1px solid var(--line);background:#fff" srcdoc="${esc(affichage(p).html)}"></iframe>`;
}

export function vAchats() {
  return page("Achats", "", () => {
    const A = [...S.compta.achats].sort((a, b) => String(b.numero).localeCompare(String(a.numero))),
      ouverts = A.filter((a) => suite(a) !== "Terminé" && a.statut !== "Refusée"),
      attente = achatsAAutoriser(),
      engage = somme(
        A.filter((a) => ["Autorisée", "Commandée", "Reçue"].includes(a.statut) && !paye(a)),
        (a) => a.montant,
      ),
      T = ["Dossier", "Objet", "Projet et bailleur", "#Montant", "État", "Suite", ""],
      ligne = (a) =>
        `<tr><td><b>${esc(a.numero)}</b></td><td>${esc(a.objet)}<div class="small muted">${esc(libelleDe(a.categorie))}</div></td><td>${esc(a.projet || "–")}<div class="small muted">${esc((bailleurs().find((b) => b.id === a.bailleur) || { nom: "Fonds propres" }).nom)}</div></td>${num(a.montant)}<td>${pill(FEU[a.statut], a.statut.toLowerCase())}</td><td class="small">${esc(suite(a))}</td><td>${bouton("Ouvrir", "achOuvrir", a.id, { ghost: true, titre: "Ouvrir l'achat " + a.numero })}</td></tr>`;
    let h = `<div class="tiles">${tuile("À autoriser", String(attente.length), attente.length ? "Orange" : "", "par vous")}${tuile("En cours", String(ouverts.length), "", "dossiers ouverts")}${tuile("Engagé, non payé", fcfa(engage), "", "achats autorisés")}</div>`;
    if (!(regles().paliers || []).length)
      h += `<div class="banner">Aucune règle d'achat enregistrée : seule la gérante autorise. Les seuils, les modes de paiement et les bailleurs se fixent dans <a href="#" data-go="comptes">Comptes</a>.</div>`;
    h += `<h2>En cours</h2>${ouverts.length ? table(T, ouverts.map(ligne)) : vide("Aucun achat en cours.")}`;
    h += `<h2>Demander</h2>${S.achEdit ? vide("Une demande est en cours de modification.") : demande(S.achBrouillon)}`;
    h += `<h2>Tous</h2><div class="toolbar">${bouton("Exporter", "achExport", "", { ghost: true })}</div>${A.length ? table(T, A.map(ligne)) : vide("Aucun achat.")}`;
    h += `<h2>Vérifier un document</h2>${form("cxCode", [texte("Code du document", "code", "", { plus: 'placeholder="SS-XXXX-XXXX-XXXX" autocomplete="off"' })], bouton("Vérifier", "pieceVerifier"))}${S.compta.pieces.length ? listePieces(S.compta.pieces) : ""}`;
    const a = parId(S.compta.achats, S.achSel);
    if (a) h += dossier(a);
    return h + lecture();
  });
}

const ouvrir = (id) => {
  S.achSel = id;
  S.pieceSel = null;
  S.subJump = true;
};
const change = async (id, v, message, trace) => {
  const a = parId(S.compta.achats, id);
  await ecrire("achats/" + id, { ...a, ...v }, message, trace && `${trace} · ${a.numero} · ${fcfa(a.montant)}`);
  ouvrir(id);
};
const AVIS = "Avis aux candidats";
/**
 * Documents créés seuls quand une étape est franchie : seulement ceux que les règles demandent.
 * Un échec ne défait pas l'étape : le document reste « à éditer » au dossier.
 */
async function produire(id, modeles) {
  const a = { ...(await S.db.doc("achats/" + id).get()).data(), id },
    demandees = exigences(regles(), a).pieces,
    pieces = { ...(a.pieces || {}) },
    faits = [];
  try {
    for (const m of modeles) {
      if (pieces[m] || !(demandees.includes(m) || (m === AVIS && delaiContestation(regles(), a)))) continue;
      pieces[m] = { le: todayIso(), code: await editer(a, m) };
      faits.push(m);
    }
  } catch (e) {
    console.error(e);
  }
  if (faits.length) await ecrire("achats/" + id, { ...a, pieces });
  return faits.length ? ` Au dossier : ${faits.join(", ")}.` : "";
}
actions({
  achOuvrir: ouvrir,
  achEdition: (id) => {
    S.achEdit = id || null;
    S.subJump = true;
  },
  achEnregistrer: async (id) => {
    const a = lireDemande();
    exiger(a.objet && a.motif && a.categorie, "Indiquez l'objet, la catégorie et le besoin.");
    exiger(
      a.lignes.length && a.lignes.every((l) => l.lib && l.qte > 0),
      "Chaque article demande un nom et une quantité.",
    );
    exiger(a.montant > 0, "Indiquez les prix.");
    exiger(!a.lien || a.lienDetail, "Décrivez le lien avec le fournisseur.");
    poserLigne(a);
    exiger(
      a.offres.every((o) => o.fournisseur && o.montant > 0),
      "Chaque offre demande un fournisseur et un prix.",
    );
    if (id) {
      const v = parId(S.compta.achats, id);
      await ecrire("achats/" + id, { ...a, id, pieces: v.pieces || {} }, "Demande modifiée.");
    } else
      id = await ecrire("achats", { ...a, statut: "Demande" }, "Demande enregistrée : elle attend l'autorisation.");
    S.achEdit = null;
    ouvrir(id);
  },
  achAutoriser: async (id) => {
    await change(id, { statut: "Autorisée" }, null, "Achat autorisé");
    flash("Achat autorisé." + (await produire(id, [PV, AVIS])));
  },
  achRefuser: async (id) => {
    const motif = prompt("Motif du refus :");
    if (!motif || !motif.trim()) return true;
    await change(id, { statut: "Refusée", motifRefus: motif.trim() }, "Achat refusé.", "Achat refusé");
  },
  achReprendre: (id) => change(id, { statut: "Demande" }, "Le dossier est de nouveau une demande.", "Achat rouvert"),
  achSupprimer: async (id) => {
    const a = parId(S.compta.achats, id);
    if (!confirm(`Supprimer la demande ${a.numero} ?`)) return true;
    await supprimer("achats/" + id, "Demande supprimée.", `Demande d'achat supprimée · ${a.numero}`);
    S.achSel = null;
  },
  achCommander: async (id) => {
    const v = lire("cxCom"),
      n = delaiContestation(regles(), parId(S.compta.achats, id));
    exiger(v.date && v.date <= todayIso(), "La commande porte la date du jour ou une date passée.");
    exiger(!n || v.avis, "Indiquez la date de l'avis envoyé aux soumissionnaires.");
    exiger(
      !n || joursOuvrables(v.avis, v.date) > n,
      `Le délai de contestation court encore : ${pluriel(n, "jour ouvrable", "jours ouvrables")} après l'avis.`,
    );
    await change(id, { statut: "Commandée", commande: v });
    flash("Commande enregistrée." + (await produire(id, ["Expression de besoins", "Bon de commande"])));
  },
  achRecevoir: async (id) => {
    const v = lire("cxRec");
    exiger(v.conforme, "Cochez la vérification. Si la livraison n'est pas conforme, attendez le remplacement.");
    exiger(v.derogation !== "", "Écrivez pourquoi vous réceptionnez vous-même cet achat.");
    await change(id, { statut: "Reçue", reception: v });
    flash("Réception enregistrée." + (await produire(id, ["PV de réception"])));
  },
  achContester: async (id) => {
    const a = parId(S.compta.achats, id),
      v = lire("cxCont");
    exiger(v.le && v.de && v.objet, "Indiquez la date, le candidat et l'objet de sa contestation.");
    await change(
      id,
      { contestations: [...(a.contestations || []), v] },
      "Contestation inscrite : la gérante ou la direction répond avant la commande.",
      "Contestation inscrite",
    );
  },
  achRepondre: async (cle) => {
    const [id, i] = cle.split("|"),
      a = parId(S.compta.achats, id),
      reponse = (prompt("Réponse donnée au candidat :") || "").trim();
    if (!reponse) return true;
    await change(
      id,
      { contestations: a.contestations.map((x, k) => (k === Number(i) ? { ...x, reponse } : x)) },
      "Réponse inscrite.",
      "Contestation : réponse",
    );
  },
  achFacture: async (id) => {
    const a = parId(S.compta.achats, id),
      { ttc, tva, ...v } = lire("cxFA");
    exiger(v.tiers && v.numero && ttc > 0, "Indiquez le fournisseur, le numéro et le montant.");
    exiger((tva || 0) < ttc, "La TVA dépasse le total.");
    await ecrire(
      "factures",
      {
        ...v,
        type: "fournisseur",
        ht: ttc - (tva || 0),
        tva: tva || 0,
        categorie: a.categorie,
        projet: a.projet || "",
        libelle: a.objet,
        achat: id,
      },
      "Facture enregistrée au dossier.",
    );
    /* La facture reçue entre au dossier des pièces en même temps. */
    await change(id, { pieces: { ...a.pieces, Facture: { le: todayIso(), ref: v.piece || v.numero } } });
  },
  achBiens: async (id) => {
    const a = parId(S.compta.achats, id),
      ht = somme(facturesDe(a), (f) => f.ht),
      type = TYPES_BIENS.find((x) => x[0] === a.categorie);
    for (const b of biensDe(a, ht))
      await ecrire("immobilisations", {
        ...b,
        compte: a.categorie,
        service: a.reception.date,
        duree: type ? type[2] : 5,
        lieu: a.commande.lieu || "",
        etat: "Neuf",
        achat: id,
        projet: a.projet || "",
        bailleur: a.bailleur || "",
      });
    flash("Biens inscrits au registre. Complétez leur détenteur dans Immobilisations.");
    ouvrir(id);
  },
  achPiece: async (cle, el) => {
    const [id, p] = cle.split("|"),
      r = el.closest("td").querySelector('[name="ref"]').value.trim();
    exiger(r, "Indiquez où la pièce est classée.");
    const a = parId(S.compta.achats, id);
    await change(
      id,
      { pieces: { ...a.pieces, [p]: { ...(a.pieces || {})[p], le: todayIso(), ref: r } } },
      `${p} : pièce au dossier.`,
    );
  },
  achEditer: async (id) => {
    const a = parId(S.compta.achats, id),
      m = $("#cxModele").value;
    exiger(MODELES[m], "Choisissez un document.");
    S.cxModele = m;
    const code = await editer(a, m);
    /* Un PV déjà signé et classé reste celui du dossier. */
    if (PIECES_INTERNES.includes(m) && !((a.pieces || {})[m] || {}).ref)
      await ecrire("achats/" + id, { ...a, pieces: { ...a.pieces, [m]: { le: todayIso(), code } } });
    flash(`${m} édité, code ${code}.`);
    S.achSel = id;
    S.pieceSel = code;
    S.subJump = true;
  },
  achExport: async () => {
    await telecharger(`achats_${todayIso()}.csv`, [
      [
        "Dossier",
        "Objet",
        "Catégorie",
        "Projet",
        "Bailleur",
        "Montant",
        "Mode",
        "État",
        "Suite",
        "Autorisé par",
        "Autorisé le",
      ],
      ...S.compta.achats.map((a) => [
        a.numero,
        a.objet,
        a.categorie,
        a.projet || "",
        (bailleurs().find((b) => b.id === a.bailleur) || { nom: "Fonds propres" }).nom,
        a.montant,
        a.mode,
        a.statut,
        suite(a),
        a.autorisePar ? nomDe(a.autorisePar) : "",
        (a.autoriseLe || "").slice(0, 10),
      ]),
    ]);
    return true;
  },
  pieceOuvrir: (id) => {
    S.pieceSel = id;
    S.cxVerif = null;
    S.subJump = true;
  },
  pieceVerifier: async () => {
    const code = lireCode(lire("cxCode").code);
    exiger(code, "Un code a trois groupes de quatre signes, par exemple SS-7K4Q-M2XR-9ABC.");
    const p = parId(S.compta.pieces, code);
    exiger(p, "Aucun document ne porte ce code : il ne vient pas de l'Académie, ou le code est mal recopié.");
    S.cxVerif = { id: code, ok: (await empreinte(p.html)) === p.empreinte };
    S.pieceSel = code;
    S.subJump = true;
  },
  pieceImprimer: async (id) => {
    const onglet = ecranTactile() ? window.open("", "_blank") : null;
    try {
      await imprimer(affichage(parId(S.compta.pieces, id)), onglet);
    } catch (e) {
      if (onglet) onglet.close();
      throw { code: "regle", message: "Impression impossible dans ce navigateur." };
    }
    return true;
  },
});
