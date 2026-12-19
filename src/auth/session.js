/**
 * Connexion · session
 * Ouvre la session Supabase, relie le compte à sa fiche d'accès (fonction
 * rattacher()), charge tous les documents lisibles, s'abonne au temps réel,
 * puis débloque use("db"). Ajoute le bouton de déconnexion.
 */
import { D, fire, markReady, session } from "../core/store.js";
import { HERE, createSupabase, sb } from "../core/supabase.js";
import { hideGate, showConnecting, showGate } from "./gate.js";

let started = false;

async function start(s) {
  if (started || !s) return;
  started = true;
  session.ME = s.user;
  const { data: role, error } = await sb().schema("academie").rpc("rattacher");
  if (error || !role) {
    started = false;
    showGate("refus", null, session.ME.email);
    return;
  }
  session.ROLE = role;
  let from = 0;
  for (;;) {
    const { data, error: e } = await sb()
      .schema("academie")
      .from("docs")
      .select("path,data")
      .range(from, from + 999);
    if (e) break;
    data.forEach((r) => (D[r.path] = r.data));
    if (data.length < 1000) break;
    from += 1000;
  }
  const mine = Object.values(D).find((v) => v && v.uid === session.ME.id && v.email);
  session.NOM = mine ? mine.nom : "";
  sb()
    .channel("academie")
    .on("postgres_changes", { event: "*", schema: "academie", table: "docs" }, (pl) => {
      if (pl.eventType === "DELETE") {
        const p = pl.old && pl.old.path;
        if (p) {
          delete D[p];
          fire(p);
        }
        return;
      }
      const r = pl.new;
      if (r && r.path) {
        D[r.path] = r.data;
        fire(r.path);
      }
    })
    .subscribe();
  hideGate();
  const out = document.createElement("button");
  out.id = "ssaOut";
  out.type = "button";
  out.textContent = "Se déconnecter";
  out.onclick = async () => {
    await sb().auth.signOut();
    location.replace(HERE);
  };
  document.body.append(out);
  markReady();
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
