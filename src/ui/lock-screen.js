/**
 * Interface · écran de verrouillage
 * Masque l'écran après 10 minutes sans activité.
 */
/* Verrouillage de l'écran après inactivité */
let idleT = null;
const IDLE_MS = 10 * 60 * 1000;
function lockScreen() {
  if (document.getElementById("lockOv")) return;
  const d = document.createElement("div");
  d.id = "lockOv";
  d.style.cssText =
    "position:fixed;inset:0;background:var(--bg);z-index:9999;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:12px;padding:16px;text-align:center";
  const p = document.createElement("p");
  p.textContent = "Écran masqué après 10 minutes d'inactivité.";
  const b = document.createElement("button");
  b.className = "btn";
  b.type = "button";
  b.textContent = "Reprendre";
  b.onclick = () => {
    d.remove();
    armIdle();
  };
  d.append(p, b);
  document.body.append(d);
}
function armIdle() {
  clearTimeout(idleT);
  idleT = setTimeout(lockScreen, IDLE_MS);
}
["mousemove", "keydown", "click", "touchstart", "scroll"].forEach((ev) =>
  document.addEventListener(
    ev,
    () => {
      if (!document.getElementById("lockOv")) armIdle();
    },
    { passive: true },
  ),
);
armIdle();
