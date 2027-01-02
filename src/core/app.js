/**
 * Noyau · démarrage de l'application
 * Lit la rubrique demandée dans l'adresse, affiche une première fois
 * l'Académie (consultation seule tant que la session n'est pas ouverte),
 * puis s'abonne aux collections une fois connecté. Chaque abonnement met à
 * jour l'état S et déclenche un nouveau rendu.
 */
import { DEFAULTS } from "../config/constants.js";
import { contratAu } from "./contrat.js";
import { announce, remerge } from "./data.js";
import { todayIso } from "./format.js";
import { viderLot } from "./lots.js";
import { meCid, peut } from "./permissions.js";
import { accesDuJour } from "./role-du-jour.js";
import { lireAdresse, render, rerender } from "./router.js";
import { setSigImg } from "./signature.js";
import { S } from "./state.js";
import { D, use } from "./store.js";
import { annoncerAcces } from "../ui/etat-connexion.js";

/* Rôle et sections lus à l'ouverture. S'ils changent ensuite, ou si une mission commence ou finit, les données
   déjà lues ne correspondent plus : la personne est invitée à recharger la page. */
let accesOuvert = null;
function suivreAcces() {
  const a = S.uid && S.annu[S.uid];
  if (!a) return;
  const ici = JSON.stringify([a.role, [...a.sections].sort(), a.actif !== false]);
  if (accesOuvert === null) accesOuvert = ici;
  else if (ici !== accesOuvert) annoncerAcces();
}

export function init() {
  lireAdresse();
  render();
  use("user").then(async (u) => {
    if (!u) return;
    S.user = u;
    try {
      S.canAdmin = await u.canEdit();
      S.isOwner = await u.isOwner();
      const w = await u.can("data.write");
      S.canWrite = w;
      const me = await u.me();
      S.uid = (me && me.id) || "";
      S.myEmail = (me && me.email) || "";
      S.me = S.uid ? S.annu[S.uid] || null : null;
      suivreAcces();
      if (!peut("equipe.ecrire") && meCid() && !(S.view === "fiche" && S.sel)) S.sel = meCid();
    } catch (e) {}
    remerge();
    rerender();
    announce();
  });
  use("db").then((db) => {
    if (!db) return;
    S.db = db;
    S.live = true;
    const rm = () => {
      remerge();
      rerender();
    };
    db.collection("livraison").onSnapshot(
      (s) => {
        const p = {};
        s.docs.forEach((d) => (p[d.id] = d.data()));
        S.raw.livr = p;
        rm();
      },
      () => {},
    );
    db.collection("progress").onSnapshot(
      (s) => {
        const p = {};
        s.docs.forEach((d) => (p[d.id] = d.data().items || {}));
        S.raw.prog = p;
        rm();
      },
      () => {},
    );
    db.collection("presence").onSnapshot(
      (s) => {
        const p = {};
        s.docs.forEach((d) => (p[d.id] = d.data()));
        S.raw.presence = p;
        rm();
      },
      () => {},
    );
    db.collection("leaves").onSnapshot(
      (s) => {
        S.raw.leaves = s.docs.map((d) => ({ id: d.id, ...d.data() }));
        rm();
      },
      () => {},
    );
    db.collection("leavedecisions").onSnapshot(
      (s) => {
        const p = {};
        s.docs.forEach((d) => (p[d.id] = d.data()));
        S.raw.decisions = p;
        rm();
      },
      () => {},
    );
    db.collection("actions").onSnapshot(
      (s) => {
        S.raw.actions = s.docs.map((d) => ({ id: d.id, ...d.data() }));
        rm();
      },
      () => {},
    );
    db.collection("projets").onSnapshot(
      (s) => {
        S.projets = s.docs.map((d) => ({ ...d.data(), id: d.id }));
        rerender();
      },
      () => {},
    );
    db.collection("notes").onSnapshot(
      (s) => {
        const p = {};
        s.docs.forEach((d) => (p[d.id] = d.data()));
        S.raw.notes = p;
        rm();
      },
      () => {},
    );
    db.collection("suivi").onSnapshot(
      (s) => {
        const p = {};
        s.docs.forEach((d) => (p[d.id] = d.data()));
        S.sv = p;
        rm();
      },
      () => {},
    );
    db.collection("perso").onSnapshot(
      (s) => {
        const p = {};
        s.docs.forEach((d) => (p[d.id] = d.data()));
        S.ps = p;
        rm();
      },
      () => {},
    );
    db.collection("avis").onSnapshot(
      (s) => {
        const p = {};
        s.docs.forEach((d) => (p[d.id] = d.data()));
        S.av = p;
        rm();
      },
      () => {},
    );
    db.doc("annuaire/main").onSnapshot(
      (s) => {
        const M = s.exists ? s.data().map || {} : {};
        S.annu = Object.fromEntries(Object.entries(M).map(([u, a]) => [u, accesDuJour(a)]));
        S.annuLu = true;
        S.me = S.uid ? S.annu[S.uid] || null : null;
        suivreAcces();
        rm();
        announce();
      },
      () => {},
    );
    db.collection("acces").onSnapshot(
      (s) => {
        const p = {};
        s.docs.forEach((d) => (p[d.id] = d.data()));
        S.acces = p;
        rerender();
      },
      () => {},
    );
    db.collection("demandes").onSnapshot(
      (s) => {
        const p = {};
        s.docs.forEach((d) => (p[d.id] = d.data()));
        S.demandes = p;
        rerender();
      },
      () => {},
    );
    db.collection("demandesroles").onSnapshot(
      (s) => {
        S.demandesRoles = Object.fromEntries(s.docs.map((d) => [d.id, d.data()]));
        rerender();
      },
      () => {},
    );
    db.collection("evaluations").onSnapshot(
      (s) => {
        const p = {};
        s.docs.forEach((d) => (p[d.id] = d.data()));
        S.evals = p;
        if (S.view === "evaluation" && !S.dirty) rerender();
      },
      () => {},
    );
    db.collection("unaun").onSnapshot(
      (s) => {
        const p = {};
        s.docs.forEach((d) => (p[d.id] = d.data()));
        S.unaun = p;
        if (S.view === "evaluation" && !S.dirty) rerender();
      },
      () => {},
    );
    db.collection("validations").onSnapshot(
      (s) => {
        const p = {};
        s.docs.forEach((d) => (p[d.id] = d.data()));
        S.valids = p;
        if (S.view === "validations") rerender();
      },
      () => {},
    );
    db.collection("journal").onSnapshot(
      (s) => {
        const p = {};
        s.docs.forEach((d) => (p[d.id] = d.data()));
        S.journal = p;
        if (S.view === "journal") rerender();
      },
      () => {},
    );
    db.doc("secure/signature").onSnapshot(
      (s) => {
        setSigImg((s.exists && s.data().img) || null);
        rerender();
      },
      () => {},
    );
    db.collection("delegation").onSnapshot(
      (s) => {
        const p = {};
        s.docs.forEach((d) => (p[d.id] = d.data()));
        S.delegations = p;
        /* Fin de délégation : la personne ne garde en mémoire ni l'image ni les documents qu'elle ne lit plus. */
        if (!peut("documents.valider")) {
          setSigImg(null);
          delete D["secure/signature"];
          if (!peut("rh")) ["edites", "modeles"].forEach(viderLot);
          if (!peut("rh")) S.edites = {};
        }
        rerender();
      },
      () => {},
    );
    db.collection("edites").onSnapshot(
      (s) => {
        const p = {};
        s.docs.forEach((d) => (p[d.id] = d.data()));
        S.edites = p;
        rerender();
      },
      () => {},
    );
    db.collection("paie").onSnapshot(
      (s) => {
        const p = {};
        s.docs.forEach((d) => (p[d.id] = d.data()));
        S.paie = p;
        rerender();
      },
      () => {},
    );
    db.collection("registre").onSnapshot(
      (s) => {
        S.registre = s.docs.map((d) => d.data());
        rerender();
      },
      () => {},
    );
    db.collection("team").onSnapshot(
      (s) => {
        S.team = s.docs.map((d) => d.data()).sort((a, b) => String(a.id).localeCompare(String(b.id)));
        remerge();
        rerender();
      },
      () => {},
    );
    db.collection("recrut").onSnapshot(
      (s) => {
        const p = {};
        s.docs.forEach((d) => (p[d.id] = { id: d.id, ...d.data() }));
        S.cands = p;
        rerender();
      },
      () => {},
    );
    db.collection("cas").onSnapshot(
      (s) => {
        S.cas = Object.fromEntries(s.docs.map((d) => [d.id, { ...d.data(), code: d.id }]));
        rerender();
      },
      () => {},
    );
    db.collection("postes").onSnapshot(
      (s) => {
        S.postes = s.docs.map((d) => ({ id: d.id, ...d.data() }));
        rerender();
      },
      () => {},
    );
    db.collection("rh").onSnapshot(
      (s) => {
        const p = {};
        s.docs.forEach((d) => (p[d.id] = contratAu(d.data(), todayIso())));
        S.rh = p;
        rerender();
      },
      () => {},
    );
    db.doc("compta/main").onSnapshot(
      (s) => {
        S.compta.cfg = s.exists ? s.data() : {};
        rerender();
      },
      () => {},
    );
    for (const [col, cle] of [
      ["tresorerie", "ops"],
      ["factures", "factures"],
      ["ecritures", "manuelles"],
      ["immobilisations", "biens"],
      ["previsions", "previsions"],
      ["achats", "achats"],
      ["pieces", "pieces"],
      ["prestataires", "prestataires"],
      ["prestations", "prestations"],
    ])
      db.collection(col).onSnapshot(
        (s) => {
          S.compta[cle] = s.docs.map((d) => ({ id: d.id, ...d.data() }));
          rerender();
        },
        () => {},
      );
    db.doc("settings/main").onSnapshot(
      (s) => {
        if (s.exists) S.settings = { ...DEFAULTS, ...s.data(), thr: { ...DEFAULTS.thr, ...(s.data().thr || {}) } };
        rerender();
      },
      () => {},
    );
    rerender();
  });
}
