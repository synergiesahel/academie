// Académie Synergie Sahel : choisir son mot de passe, ou réinitialiser celui d'une autre personne.
// Déployée sans contrôle de jeton par la passerelle : le jeton est vérifié ici auprès de Supabase Auth.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { traiter } from "./regles.js";

const ORIGINES = ["https://academie.synergiesahel.org", "http://localhost:8000"];
const URL_BASE = Deno.env.get("SUPABASE_URL")!;
const sansSession = { auth: { persistSession: false, autoRefreshToken: false } };
const client = () => createClient(URL_BASE, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, sansSession);

function entetes(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin && ORIGINES.includes(origin) ? origin : ORIGINES[0],
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Cache-Control": "no-store",
    "Content-Type": "application/json",
    Vary: "Origin",
  };
}

function relier() {
  const admin = client();
  const sur = <R extends { data: unknown; error: unknown }>(r: R) => {
    if (r.error) throw r.error;
    return r.data as NonNullable<R["data"]>;
  };
  return {
    async compteDuJeton(jeton: string) {
      const { data, error } = await admin.auth.getUser(jeton);
      return error ? null : data.user;
    },
    async fiches() {
      const lignes = sur(await admin.schema("academie").from("docs").select("path,data").eq("col", "acces")) || [];
      return lignes.map((l) => ({ ...l.data, id: l.path }));
    },
    async comptes() {
      const tous = [];
      for (let page = 1; ; page++) {
        const { users } = sur(await admin.auth.admin.listUsers({ page, perPage: 200 }));
        tous.push(...users);
        if (users.length < 200) return tous;
      }
    },
    async communValide(p_mdp: string) {
      return sur(await admin.schema("academie").rpc("premiere_connexion_valide", { p_mdp })) === true;
    },
    async motDePasseBon(email: string, password: unknown) {
      if (typeof password !== "string" || !password) return false;
      // Client à part : la session d'essai ne doit pas remplacer la clé de service.
      const essai = client();
      const { error } = await essai.auth.signInWithPassword({ email, password });
      if (!error) await essai.auth.signOut({ scope: "local" });
      else if (error.code !== "invalid_credentials") throw error;
      return !error;
    },
    // Supabase Auth ferme toutes les sessions du compte quand son mot de passe change ainsi.
    async changer(id: string, password: string, etat: string | null) {
      sur(await admin.auth.admin.updateUserById(id, { password, app_metadata: { academie_mdp: etat } }));
    },
    async creer(email: string, password: string, etat: string | null) {
      sur(
        await admin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: { source: "academie" },
          app_metadata: etat ? { academie_mdp: etat } : {},
        }),
      );
    },
    async noter(evenement: string, moi: { id: string; email?: string } | undefined, email: string, cible: string) {
      sur(
        await admin.schema("academie").from("journal_acces").insert({
          acteur: moi?.id,
          acteur_email: moi?.email,
          evenement,
          cible,
          apres: { email },
        }),
      );
    },
  };
}

Deno.serve(async (req) => {
  const headers = entetes(req.headers.get("origin"));
  const repondre = (corps: unknown, status: number) => new Response(JSON.stringify(corps), { status, headers });
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return repondre({ message: "Méthode refusée." }, 405);
  let demande;
  try {
    demande = await req.json();
  } catch {
    demande = null;
  }
  if (!demande || typeof demande !== "object") return repondre({ message: "Demande illisible." }, 400);
  try {
    const jeton = (req.headers.get("authorization") ?? "").replace(/^Bearer /i, "");
    const r = await traiter(demande, jeton, relier());
    return repondre(r.corps, r.status);
  } catch (e) {
    // Jamais le mot de passe ni la demande dans le journal technique.
    const x = e as { code?: string; message?: string };
    console.error("mot de passe", x.code ?? "", x.message ?? "");
    if (x.code === "weak_password") {
      return repondre({ message: "Ce mot de passe est trop simple ou trop connu. Choisissez-en un autre." }, 400);
    }
    return repondre({ message: "Le service n'a pas répondu. Réessayez dans quelques minutes." }, 500);
  }
});
