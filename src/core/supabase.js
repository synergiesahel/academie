/**
 * Noyau · client Supabase
 * Adresse du projet et clé publique (publishable) lues dans les variables
 * VITE_SUPABASE_URL et VITE_SUPABASE_PUBLISHABLE_KEY (fichiers .env*).
 * La bibliothèque supabase-js est chargée après l'affichage de l'écran de
 * connexion, comme le faisait l'ancien chargement par CDN.
 * Aucune clé secrète ne doit figurer ici : la page est publique.
 */
export const SB_URL = import.meta.env.VITE_SUPABASE_URL;
export const SB_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
/** Fonction Edge qui crée le compte d'une adresse inscrite à l'Académie. */
export const FN = SB_URL + "/functions/v1/academie-acces";
/** Adresse de retour des liens de connexion : la racine de l'Académie. */
export const HERE = location.origin + import.meta.env.BASE_URL;

let client = null;

/** Charge supabase-js et crée le client (une seule fois). */
export async function createSupabase() {
  if (client) return client;
  const { createClient } = await import("@supabase/supabase-js");
  client = createClient(SB_URL, SB_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: "ssa-academie-auth" },
  });
  return client;
}

/** Client déjà créé (null avant createSupabase). */
export function sb() {
  return client;
}
