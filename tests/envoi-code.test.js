/* Courriels de connexion : signature de Supabase Auth et contenu des messages (supabase/functions/envoi-code). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { courriels, signatureValide } from "../supabase/functions/envoi-code/envoi.js";

const CLE = Buffer.from("cle fictive pour les tests").toString("base64"),
  SECRET = "v1,whsec_" + CLE,
  T = 1800000000000;
const signer = (corps, quand = T / 1000, cle = CLE) =>
  new Headers({
    "webhook-id": "m1",
    "webhook-timestamp": String(quand),
    "webhook-signature":
      "v1," + createHmac("sha256", Buffer.from(cle, "base64")).update(`m1.${quand}.${corps}`).digest("base64"),
  });

test("seule une demande signée par Supabase Auth et récente est acceptée", async () => {
  assert.equal(await signatureValide("{}", signer("{}"), SECRET, T), true);
  assert.equal(await signatureValide('{"a":1}', signer("{}"), SECRET, T), false, "corps modifié");
  assert.equal(await signatureValide("{}", signer("{}", T / 1000 - 600), SECRET, T), false, "demande ancienne");
  assert.equal(await signatureValide("{}", signer("{}", T / 1000, btoa("autre")), SECRET, T), false, "autre clé");
  assert.equal(await signatureValide("{}", new Headers(), SECRET, T), false, "sans signature");
  assert.equal(await signatureValide("{}", signer("{}"), "", T), false, "secret absent");
});

const demande = (type, redirect_to, plus = {}, user = {}) => ({
  user: { email: "a@exemple.org", ...user },
  email_data: { token: "123456", token_hash: "h&1", redirect_to, email_action_type: type, ...plus },
});

test("l'Académie envoie un code, sans lien", () => {
  const [c, ...reste] = courriels(demande("magiclink", "https://academie.synergiesahel.org/"), "https://base.test");
  assert.equal(reste.length, 0);
  assert.equal(c.a, "a@exemple.org");
  assert.match(c.sujet, /code de connexion · Académie/);
  assert.ok(c.html.includes("123456") && c.texte.includes("123456"));
  assert.ok(!c.html.includes("href"));
});

test("le C-VIT envoie un lien de vérification", () => {
  const [c] = courriels(demande("recovery", "https://www.cvit.synergiesahel.org/relais/"), "https://base.test");
  assert.equal(c.nom, "C-VIT");
  assert.ok(
    c.texte.includes(
      "https://base.test/auth/v1/verify?token=h%261&type=recovery&redirect_to=https%3A%2F%2Fwww.cvit.synergiesahel.org%2Frelais%2F",
    ),
  );
  assert.equal(courriels(demande("magiclink", "https://academie.synergiesahel.org.faux.test/"), "")[0].nom, "C-VIT");
});

test("un changement d'adresse prévient l'ancienne et la nouvelle", () => {
  const L = courriels(
    demande("email_change", "", { token_new: "654321", token_hash_new: "h2" }, { new_email: "b@exemple.org" }),
    "https://base.test",
  );
  assert.deepEqual(
    L.map((c) => [c.a, /token=([^&]+)/.exec(c.texte)[1]]),
    [
      ["a@exemple.org", "h2"],
      ["b@exemple.org", "h%261"],
    ],
  );
});
