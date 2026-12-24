/**
 * Interface · tableaux
 * Pagination des tableaux longs de #main.
 */
import { $ } from "../core/dom.js";
import { S } from "../core/state.js";

export function paginate() {
  const main = $("#main");
  if (!main) return;
  const P = (S.pages = S.pages || {});
  main.querySelectorAll("table").forEach((tb, ti) => {
    const body = tb.tBodies[0];
    if (!body) return;
    const rows = [...body.rows];
    if (rows.length <= 20) return;
    const key = S.view + "|" + ti;
    let shown = P[key] || 15;
    const btn = document.createElement("div");
    btn.className = "row";
    btn.style.margin = "8px 0 0";
    const upd = () => {
      rows.forEach((r, i) => (r.style.display = i < shown ? "" : "none"));
      btn.innerHTML =
        shown < rows.length
          ? `<button type="button" class="btn ghost" title="Afficher ${Math.min(15, rows.length - shown)} lignes de plus">Afficher plus</button><button type="button" class="btn ghost">Tout afficher (${rows.length})</button><span class="small muted">${shown} sur ${rows.length}</span>`
          : `<button type="button" class="btn ghost">Réduire</button><span class="small muted">${rows.length} lignes</span>`;
      const bs = btn.querySelectorAll("button");
      if (shown < rows.length) {
        bs[0].onclick = () => {
          shown += 15;
          P[key] = shown;
          upd();
        };
        bs[1].onclick = () => {
          shown = rows.length;
          P[key] = shown;
          upd();
        };
      } else
        bs[0].onclick = () => {
          shown = 15;
          P[key] = shown;
          upd();
        };
    };
    (tb.closest(".tw") || tb).after(btn);
    upd();
  });
}
