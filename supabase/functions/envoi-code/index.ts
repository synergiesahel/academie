// Réglages (secrets de la fonction) : SEND_EMAIL_HOOK_SECRET, BREVO_API_KEY, EXPEDITEUR (adresse validée dans Brevo).
// Déployée sans contrôle de jeton : Supabase Auth signe ses demandes, la signature est vérifiée ici.
import { courriels, signatureValide } from "./envoi.js";

const reponse = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { "Content-Type": "application/json" } });
const refus = (status: number, message: string) => reponse({ error: { http_code: status, message } }, status);

Deno.serve(async (req) => {
  if (req.method !== "POST") return refus(405, "Méthode refusée");
  const corps = await req.text();
  if (!(await signatureValide(corps, req.headers, Deno.env.get("SEND_EMAIL_HOOK_SECRET") ?? ""))) {
    return refus(401, "Signature refusée");
  }
  const cle = Deno.env.get("BREVO_API_KEY"),
    expediteur = Deno.env.get("EXPEDITEUR");
  if (!cle || !expediteur) {
    console.error("Réglage manquant : BREVO_API_KEY ou EXPEDITEUR");
    return refus(500, "Envoi non configuré");
  }
  try {
    for (const c of courriels(JSON.parse(corps), Deno.env.get("SUPABASE_URL") ?? "")) {
      const r = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: { "api-key": cle.trim(), "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          sender: { name: c.nom, email: expediteur.trim() },
          to: [{ email: c.a }],
          subject: c.sujet,
          textContent: c.texte,
          htmlContent: c.html,
        }),
        signal: AbortSignal.timeout(4000),
      });
      if (!r.ok) {
        // Le motif de Brevo (clé, expéditeur ou adresse IP non autorisée), sans destinataire ni code.
        console.error("Brevo", r.status, (await r.text()).slice(0, 300));
        return refus(502, "Envoi refusé par le service de courriel");
      }
    }
    return reponse({});
  } catch (e) {
    console.error("Envoi impossible", e instanceof Error ? e.name : "erreur");
    return refus(502, "Service de courriel injoignable");
  }
});
