// Académie Synergie Sahel : prépare la connexion d'une adresse inscrite par la direction.
// Ne crée un compte que pour une adresse présente et active dans le registre des accès (schéma academie).
// La réponse est la même dans tous les cas, pour ne pas révéler qui fait partie du personnel.
import { createClient } from "jsr:@supabase/supabase-js@2";

const ORIGINES = ["https://academie.synergiesahel.org", "http://localhost:8000"];

function entetes(origin: string | null) {
  const o = origin && ORIGINES.includes(origin) ? origin : ORIGINES[0];
  return {
    "Access-Control-Allow-Origin": o,
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json",
    "Vary": "Origin",
  };
}

Deno.serve(async (req) => {
  const h = entetes(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });
  if (req.method !== "POST") return new Response(JSON.stringify({ ok: false }), { status: 405, headers: h });
  let email = "";
  try { email = String((await req.json()).email || "").trim().toLowerCase(); } catch (_) { /* corps illisible */ }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 200) {
    return new Response(JSON.stringify({ ok: true }), { headers: h });
  }
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data, error } = await admin.schema("academie").from("docs").select("data").eq("col", "acces").ilike("data->>email", email).limit(5);
  if (error) console.log("lecture acces", error.message);
  const inscrit = (data || []).some((r: { data: { email?: string; actif?: boolean } }) => String(r.data?.email || "").toLowerCase() === email && r.data?.actif !== false);
  if (inscrit) {
    // Crée le compte s'il n'existe pas encore ; une erreur « déjà inscrit » est attendue et sans effet.
    await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: { source: "academie" } });
  }
  return new Response(JSON.stringify({ ok: true }), { headers: h });
});
