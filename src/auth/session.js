/**
 * Connexion · session
 * Ouvre la session Supabase, relie le compte à sa fiche d'accès (fonction
 * rattacher()), charge tous les documents lisibles, s'abonne au temps réel,
 * puis débloque use("db"). Ajoute les boutons de mot de passe et de déconnexion.
 * Un mot de passe provisoire ou jamais choisi est remplacé avant le chargement des documents.
 */
import { anticiper } from "../core/anticipation.js";
import { lireTout, suivie } from "../core/lots.js";
import { chargerModule } from "../core/registry.js";
import { S } from "../core/state.js";
import { D, fire, markReady, oublier, recevoir, session } from "../core/store.js";
import { HERE, createSupabase, sb } from "../core/supabase.js";
import { etatConnexion } from "../ui/etat-connexion.js";
import { hideGate, showConnecting, showGate } from "./gate.js";
import { choisirMotDePasse, doitChoisir } from "./mots-de-passe.js";

let started = false;

/** Panne du service ou du réseau : ce n'est pas un refus d'accès, et réessayer suffit souvent. */
function panne(e) {
  started = false;
  console.error(e);
  showGate("panne");
}

/* Le canal temps réel peut tomber (veille du téléphone, réseau). On le signale ; à son retour,
   tout est relu, car les changements faits pendant la coupure ne sont pas renvoyés. */
let coupe = false;
async function suivreCanal(etat) {
  if (etat !== "SUBSCRIBED") {
    coupe = true;
    etatConnexion("coupee");
    return;
  }
  if (!coupe) return;
  coupe = false;
  try {
    const lignes = await lireTout(),
      vus = new Set(lignes.map((r) => r.path));
    for (const p of Object.keys(D))
      if (!vus.has(p)) {
        oublier(p);
        fire(p);
      }
    for (const r of lignes) if (recevoir(r)) fire(r.path);
    etatConnexion("retablie");
  } catch (e) {
    coupe = true;
  }
}

/* À la toute première connexion, rattacher() relie le compte à sa fiche : une lecture partie avant
   serait incomplète. On ne la garde que si elle contient déjà la fiche d'accès reliée à ce compte. */
const relie = (lignes) => lignes.some((r) => r.path.startsWith("acces/") && r.data && r.data.uid === session.ME.id);

async function start(s) {
  if (started || !s) return;
  started = true;
  session.ME = s.user;
  /* Sans attendre : les documents et le code de la première rubrique partent en même temps que rattacher(). */
  const avance = doitChoisir(s.user)
    ? null
    : lireTout().then(
        (lignes) => (relie(lignes) ? lignes : null),
        () => null,
      );
  if (avance) chargerModule(S.view).catch(() => {});
  const { data: role, error } = await sb().schema("academie").rpc("rattacher");
  if (error) return panne(error);
  if (!role) {
    started = false;
    showGate("refus", null, session.ME.email);
    return;
  }
  if (doitChoisir(session.ME)) {
    /* started reste vrai : un jeton renouvelé pendant la saisie ne doit pas effacer le formulaire. */
    choisirMotDePasse(session.ME, {
      impose: true,
      apres: (nouvelle) => {
        started = false;
        showConnecting();
        start(nouvelle);
      },
    });
    return;
  }
  session.ROLE = role;
  try {
    ((await avance) || (await lireTout())).forEach(recevoir);
  } catch (e) {
    return panne(e);
  }
  const mine = Object.values(D).find((v) => v && v.uid === session.ME.id && v.email);
  session.NOM = mine ? mine.nom : "";
  sb()
    .channel("academie")
    .on("postgres_changes", { event: "*", schema: "academie", table: "docs" }, (pl) => {
      if (pl.eventType === "DELETE") {
        const p = pl.old && pl.old.path;
        if (p) {
          oublier(p);
          fire(p);
        }
        return;
      }
      const r = pl.new;
      if (r && r.path && suivie(r.path, r.data)) {
        recevoir(r);
        fire(r.path);
      }
    })
    .subscribe(suivreCanal);
  hideGate();
  const out = document.createElement("button");
  out.id = "ssaOut";
  out.type = "button";
  out.textContent = "Déconnexion";
  out.onclick = async () => {
    await sb().auth.signOut({ scope: "local" });
    location.replace(HERE);
  };
  const mdp = document.createElement("button");
  mdp.id = "ssaMdp";
  mdp.type = "button";
  mdp.textContent = "Mot de passe";
  mdp.title = "Changer mon mot de passe";
  mdp.onclick = () => choisirMotDePasse(session.ME, { apres: hideGate });
  (document.querySelector(".rail") || document.body).append(mdp, out);
  markReady();
  anticiper();
}

function boot(client) {
  client.auth.onAuthStateChange((ev, s) => {
    if (s) start(s);
    else if (ev === "SIGNED_OUT") {
      started = false;
    }
  });
  client.auth.getSession().then(({ data }) => {
    if (data.session) start(data.session);
    else showGate("email");
  });
}

/** Affiche « Connexion… », charge supabase-js puis ouvre la session. */
export function startSession() {
  showConnecting();
  createSupabase().then(boot, () =>
    showGate("email", {
      t: "Service de connexion injoignable. Vérifiez la connexion internet puis rechargez la page.",
      err: true,
    }),
  );
}
