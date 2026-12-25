/**
 * Comptabilité · factures
 * Factures clients et fournisseurs, règlements, retards, relances. Un avoir
 * est une facture au montant négatif. Écrit dans factures et tresorerie.
 */
import { addDays, pluriel } from "../../core/format.js";
import { S } from "../../core/state.js";
import { pill } from "../../ui/badge.js";
import { refusee, reste, somme, ttc, validee } from "./calculs.js";
import { achatRequis, serviceRequis } from "./plan-comptes.js";
import { MODES } from "./regles-achats.js";
import {
  actions,
  argent,
  bouton,
  choix,
  date,
  ecrire,
  esc,
  exiger,
  fcfa,
  form,
  fr,
  libelleDe,
  lien,
  lire,
  nomCompte,
  nu,
  num,
  optionsCategories,
  optionsComptes,
  optionsDe,
  page,
  parId,
  projet,
  supprimer,
  table,
  telecharger,
  texte,
  todayIso,
  tuile,
  vide,
} from "./service.js";

const etat = (f, t) => {
  const r = reste(f, S.compta.ops);
  if (!r) return pill("Vert", "réglée");
  if (f.type === "fournisseur" && !reste(f, S.compta.ops, true)) return pill("Orange", "paiement à valider");
  if (f.echeance < t) return pill("Rouge", "en retard");
  return r === ttc(f) ? "À régler" : pill("Orange", "en partie");
};
const nature = (f) => (ttc(f) < 0 ? `Avoir ${f.type}` : f.type === "client" ? "Facture client" : "Facture fournisseur");

function nouvelle() {
  const ty = S.cxFType || "client",
    t = todayIso();
  return (
    form(
      "cxFac",
      [
        choix(
          "Nature",
          "type",
          [
            ["client", "Client (à encaisser)"],
            ["fournisseur", "Fournisseur (à payer)"],
          ],
          ty,
          'data-cx="facType|"',
        ),
        texte(ty === "client" ? "Client" : "Fournisseur", "tiers"),
        texte("Numéro", "numero"),
        date("Date", "date", t),
        date("Échéance", "echeance", addDays(t, 30)),
        argent("Montant hors taxe", "ht"),
        argent("TVA", "tva", 0),
        choix(
          "Catégorie",
          "categorie",
          optionsCategories(ty === "client" ? "encaissement" : "decaissement", (n) =>
            ty === "client" ? /^[78]/.test(n) : /^6/.test(n) && !achatRequis(n) && !serviceRequis(n),
          ),
        ),
        projet(),
        texte("Objet", "libelle", "", { large: true }),
        texte("Pièce", "piece", "", { large: true, plus: 'placeholder="Lien https:// ou référence de classement"' }),
      ],
      bouton("Enregistrer", "facAjouter"),
    ) +
    `<p class="small muted">Montant négatif : avoir. ${ty === "fournisseur" ? "La facture d'un bien, d'un consommable ou d'un service se crée depuis son dossier, dans Achats ; celle d'une personne payée au mois, dans Prestataires." : ""}</p>`
  );
}
function fiche(f, t) {
  const r = reste(f, S.compta.ops, true),
    R = S.compta.ops.filter((o) => o.facture === f.id),
    a = f.achat && parId(S.compta.achats, f.achat),
    recoit = (f.type === "client") === r > 0,
    receveur = !recoit && a && (a.reception || {}).parUid === S.uid;
  let h = `<h2>${nature(f)} : ${esc(f.numero)}</h2><div class="tiles">${tuile(esc(f.tiers), fcfa(ttc(f)), "", `dont TVA ${fcfa(f.tva)}`)}${tuile("Reste à régler", fcfa(reste(f, S.compta.ops)), "", `échéance ${fr(f.echeance)}`)}${tuile("Catégorie", esc(libelleDe(f.categorie)), "", esc(f.projet || "sans projet"))}</div><p>${esc(f.libelle || "")} ${f.piece ? lien(f.piece) : ""}${a ? ` · Achat ${esc(a.numero)}` : ""}</p>`;
  if (r && receveur)
    h += `<h3>Payer</h3><p class="small muted">Vous avez réceptionné cet achat : une autre personne prépare son paiement.</p>`;
  else if (r)
    h += `<h3>${recoit ? "Encaisser" : "Payer"}</h3>${form(
      "cxReg",
      [
        date("Date", "date", t),
        argent("Montant (FCFA)", "montant", Math.abs(r)),
        choix("Compte", "compte", optionsComptes()),
        ...(recoit ? [] : [choix("Mode de paiement", "mode", a ? [a.mode] : MODES)]),
        texte("Justificatif", "piece", "", { plus: 'placeholder="Ordre, reçu, bordereau"' }),
      ],
      bouton("Enregistrer", "facRegler", f.id),
    )}`;
  if (R.length)
    h += `<h3>Règlements</h3>${table(
      ["Date", "Compte", "#Montant", "État"],
      R.map(
        (o) =>
          `<tr><td>${fr(o.date)}</td><td>${esc(nomCompte(o.compte))}</td><td class="num nb">${o.sens === "encaissement" ? "+" : "−"} ${nu(o.montant)}</td><td>${validee(o) ? "Validé" : refusee(o) ? pill("Rouge", "refusé") : pill("Orange", "à valider")}</td></tr>`,
      ),
    )}`;
  const relance = `Bonjour,\n\nSauf erreur de notre part, la facture ${f.numero} du ${fr(f.date)}, d'un montant de ${fcfa(reste(f, S.compta.ops))}, était à régler au ${fr(f.echeance)}.\n\nPouvez-vous nous indiquer la date de votre règlement ?\n\nCordialement,\nSynergie Sahel`;
  h += `<div class="row" style="margin-top:18px">${
    f.type === "client" && f.echeance < t && r > 0
      ? `<a class="btn ghost" href="mailto:?subject=${encodeURIComponent("Facture " + f.numero)}&body=${encodeURIComponent(relance)}">Préparer relance</a>${bouton("Relance faite", "facRelance", f.id, { ghost: true })}`
      : ""
  }${R.some((o) => !refusee(o)) ? "" : bouton("Supprimer", "facSupprimer", f.id, { ghost: true })}${f.relanceLe ? `<span class="small muted">Dernière relance le ${fr(f.relanceLe)}.</span>` : ""}</div>`;
  return h;
}

export function vFactures() {
  return page("Factures", "", () => {
    const C = S.compta,
      t = todayIso(),
      ouvertes = C.factures.filter((f) => reste(f, C.ops)),
      cote = (ty) => ouvertes.filter((f) => f.type === ty),
      total = (L) => fcfa(somme(L, (f) => reste(f, C.ops))),
      retard = cote("client").filter((f) => f.echeance < t),
      ligne = (f) =>
        `<tr><td><b>${esc(f.numero)}</b><div class="small muted">${nature(f)}</div></td><td>${esc(f.tiers)}<div class="small muted">${esc(f.projet || "")}</div></td><td>${fr(f.date)}</td><td>${fr(f.echeance)}</td>${num(ttc(f))}${num(reste(f, C.ops))}<td>${etat(f, t)}</td><td>${bouton("Ouvrir", "facOuvrir", f.id, { ghost: true, titre: "Ouvrir la facture " + f.numero })}</td></tr>`,
      T = ["Facture", "Tiers", "Date", "Échéance", "#Montant", "#Reste", "État", ""];
    let h = `<div class="tiles">${tuile("À encaisser", total(cote("client")), "", `${pluriel(cote("client").length, "facture")}`)}${tuile("En retard", total(retard), retard.length ? "Rouge" : "Vert", `${pluriel(retard.length, "client")} à relancer`)}${tuile("À payer", total(cote("fournisseur")), "", `${pluriel(cote("fournisseur").length, "facture")}`)}</div>`;
    h += `<h2>À régler</h2>${ouvertes.length ? table(T, ouvertes.sort((a, b) => a.echeance.localeCompare(b.echeance)).map(ligne)) : vide("Toutes les factures sont réglées.")}`;
    h += `<h2>Nouvelle</h2>${nouvelle()}`;
    const F = C.factures
      .filter((f) => !S.cxFF || f.type === S.cxFF)
      .sort((a, b) => b.date.localeCompare(a.date) || b.numero.localeCompare(a.numero));
    h += `<h2>Toutes</h2><div class="toolbar"><select data-cx="filtre|cxFF" aria-label="Nature">${optionsDe(
      [
        ["", "Clients et fournisseurs"],
        ["client", "Clients"],
        ["fournisseur", "Fournisseurs"],
      ],
      S.cxFF,
    )}</select>${bouton("Exporter", "facExport", "", { ghost: true })}</div>${F.length ? table(T, F.map(ligne)) : vide("Aucune facture.")}`;
    const f = parId(C.factures, S.facSel);
    return h + (f ? fiche(f, t) : "");
  });
}

actions({
  facType: (_, el) => void (S.cxFType = el.value),
  facOuvrir: (id) => {
    S.facSel = id;
    S.subJump = true;
  },
  facAjouter: async () => {
    const v = lire("cxFac");
    exiger(v.tiers && v.numero && v.ht && v.categorie, "Indiquez le tiers, le numéro, le montant et la catégorie.");
    exiger(
      !S.compta.factures.some((f) => f.type === v.type && f.numero === v.numero && f.tiers === v.tiers),
      "Cette facture est déjà enregistrée.",
    );
    S.facSel = await ecrire("factures", { ...v, tva: v.tva || 0 }, "Facture enregistrée.");
    S.subJump = true;
  },
  facRegler: async (id) => {
    const f = parId(S.compta.factures, id),
      v = lire("cxReg"),
      r = reste(f, S.compta.ops, true);
    exiger(v.montant > 0 && v.montant <= Math.abs(r), `Le montant va de 1 à ${fcfa(Math.abs(r))}.`);
    const recoit = (f.type === "client") === r > 0;
    await ecrire(
      "tresorerie",
      {
        ...v,
        sens: recoit ? "encaissement" : "decaissement",
        facture: id,
        projet: f.projet || "",
        libelle: `${f.tiers} · ${f.numero}`,
      },
      recoit ? "Encaissement enregistré." : "Paiement enregistré : il attend une signature.",
    );
    S.subJump = true;
  },
  facRelance: async (id) => {
    await ecrire("factures/" + id, { ...parId(S.compta.factures, id), relanceLe: todayIso() }, "Relance notée.");
    S.subJump = true;
  },
  facSupprimer: async (id) => {
    const f = parId(S.compta.factures, id);
    if (!confirm(`Supprimer la facture ${f.numero} ?`)) return true;
    await supprimer("factures/" + id, "Facture supprimée.", `Facture supprimée · ${f.numero} · ${fcfa(ttc(f))}`);
    S.facSel = null;
  },
  facExport: async () => {
    await telecharger(`factures_${todayIso()}.csv`, [
      ["Nature", "Numéro", "Tiers", "Projet", "Date", "Échéance", "HT", "TVA", "TTC", "Reste", "Catégorie", "Pièce"],
      ...S.compta.factures
        .filter((f) => !S.cxFF || f.type === S.cxFF)
        .map((f) => [
          nature(f),
          f.numero,
          f.tiers,
          f.projet || "",
          f.date,
          f.echeance,
          f.ht,
          f.tva,
          ttc(f),
          reste(f, S.compta.ops),
          f.categorie,
          f.piece || "",
        ]),
    ]);
    return true;
  },
});
