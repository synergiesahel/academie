/**
 * Références · règlement intérieur
 * Sommaire et articles du règlement intérieur.
 */
import { esc } from "../../core/format.js";
import { render } from "../../core/router.js";
import { S } from "../../core/state.js";
import { REGLEMENT } from "./data.js";
import { head } from "../../ui/page-header.js";

function riBlocks() {
  const B = [];
  let cur = null,
    art = null;
  for (const b of REGLEMENT) {
    if (b.k === "titre") {
      cur = { titre: b.t, arts: [] };
      B.push(cur);
      art = null;
      continue;
    }
    if (!cur) {
      cur = { titre: null, arts: [] };
      B.push(cur);
    }
    if (b.k === "art") {
      art = { n: b.n, t: b.t, items: [] };
      cur.arts.push(art);
      continue;
    }
    if (!art) {
      art = { n: "", t: "", items: [] };
      cur.arts.push(art);
    }
    art.items.push(b);
  }
  return B;
}
function riItems(items) {
  let h = "",
    list = null,
    lead = false;
  const close = () => {
    if (list) {
      h += `</${list}>`;
      list = null;
    }
  };
  for (const b of items) {
    if (b.k === "li" || b.k === "ol") {
      const t = b.k === "li" ? "ul" : "ol";
      if (list !== t) {
        close();
        h += `<${t}>`;
        list = t;
      }
      h += `<li>${esc(b.t)}</li>`;
      continue;
    }
    close();
    if (b.k === "table")
      h += `${b.title ? `<p class="ri-tt">${esc(b.title)}</p>` : ""}<div class="ri-tw"><table>${b.head ? `<tr>${b.head.map((x) => `<th>${esc(x)}</th>`).join("")}</tr>` : ""}${b.rows.map((r) => `<tr>${r.map((x) => `<td>${esc(x)}</td>`).join("")}</tr>`).join("")}</table></div>`;
    else {
      h += `<p${lead ? "" : ' class="ri-lead"'}>${esc(b.t)}</p>`;
      lead = true;
    }
  }
  close();
  return h;
}
const RI_CSS = `<style>
.ri-toc{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 18px}
.ri-toc button{font:inherit;font-size:12.5px;border:1px solid var(--line);background:transparent;color:var(--ink);padding:6px 10px;cursor:pointer}
.ri-toc button:hover{border-color:var(--ink)}
.ri-toc button[aria-current="true"]{background:var(--ink);color:var(--surface);border-color:var(--ink)}
.ri-block{display:grid;grid-template-columns:minmax(200px,30%) 1fr;gap:40px;padding:44px 40px;margin:0 0 2px;scroll-margin-top:16px}
.ri-block aside{position:sticky;top:20px;align-self:start}
.ri-block .ri-eb{font-size:11.5px;letter-spacing:.06em;color:var(--terra);margin:0 0 10px}
.ri-block h2{font-family:var(--display);font-size:26px;line-height:1.2;font-weight:600;margin:0 0 14px}
.ri-block .ri-cnt{font-size:12.5px;color:var(--muted)}
.ri-block article{padding:0 0 26px;margin:0 0 26px;border-bottom:1px solid color-mix(in srgb,currentColor 14%,transparent)}
.ri-block article:last-child{border-bottom:0;margin:0;padding:0}
.ri-block .ri-n{font-size:12px;color:var(--terra);font-variant-numeric:tabular-nums;margin:0 0 4px}
.ri-block h3{font-size:17px;font-weight:600;margin:0 0 10px}
.ri-block p,.ri-block li{font-size:14.5px;line-height:1.7;margin:0 0 8px;color:color-mix(in srgb,currentColor 78%,transparent)}
.ri-block p.ri-lead{font-size:17px;line-height:1.6;color:inherit;font-weight:500}
.ri-block ul,.ri-block ol{padding-left:20px;margin:0 0 8px}
.ri-block .ri-tt{font-weight:600;color:inherit}
.ri-block .ri-tw{overflow-x:auto;margin:6px 0 10px}
.ri-block table{border-collapse:collapse;width:100%;font-size:13.5px}
.ri-block th,.ri-block td{border-bottom:1px solid color-mix(in srgb,currentColor 18%,transparent);padding:7px 8px;text-align:left;vertical-align:top}
.ri-intro{background:var(--surface);border:1px solid var(--line)}
.ri-t1{background:var(--ink);color:var(--surface)}
.ri-t1 .ri-eb,.ri-t1 .ri-n{color:#E9A46A}
.ri-t1 .ri-cnt{color:color-mix(in srgb,var(--surface) 60%,transparent)}
.ri-t2{background:var(--accent-soft);color:var(--ink)}
.ri-t3{background:var(--sunk);color:var(--ink)}
@media (max-width:860px){.ri-block{grid-template-columns:1fr;gap:18px;padding:28px 22px}.ri-block aside{position:static}}
</style>`;
export function vRI() {
  const B = riBlocks(),
    tones = ["ri-t1", "ri-t2", "ri-t3"];
  let ti = 0;
  let h =
    head(
      "Règlement intérieur",
      "Synergie Sahel · édition 2026, révisée. Il s'applique à tout le personnel, consultants et prestataires compris (art. 2), et est annexé à chaque contrat produit depuis l'Académie.",
    ) + RI_CSS;
  const cur = S.riSel == null ? 1 : S.riSel; /* 1 = premier titre ; -1 = tout le règlement */
  h += `<div class="ri-toc">${B.map((b, i) => `<button type="button" data-ri="${i}" ${cur === i ? 'aria-current="true"' : ""}>${esc(b.titre ? b.titre.replace(/^Titre ([IVXL]+)\.\s*/, "$1 · ") : "Préambule")}</button>`).join("")}<button type="button" data-ri="-1" ${cur === -1 ? 'aria-current="true"' : ""}>Tout le règlement</button></div>`;
  B.forEach((b, i) => {
    if (cur !== -1 && cur !== i) {
      if (b.titre) ti++;
      return;
    }
    const m = b.titre && b.titre.match(/^(Titre [IVXL]+)\.\s*(.*)$/),
      cls = b.titre ? tones[ti++ % 3] : "ri-intro",
      nA = b.arts.filter((a) => a.n).length;
    h += `<section class="ri-block ${cls}" id="ri-${i}"><aside><p class="ri-eb">${esc(m ? m[1] : "Préambule")}</p><h2>${esc(m ? m[2] : (b.arts[0] && b.arts[0].t) || "Préambule")}</h2>${nA ? `<p class="ri-cnt">${nA} article${nA > 1 ? "s" : ""} · art. ${esc(b.arts.find((a) => a.n).n)} à ${esc([...b.arts].reverse().find((a) => a.n).n)}</p>` : ""}</aside><div>${b.arts.map((a) => `<article>${a.n ? `<p class="ri-n">Article ${esc(a.n)}</p>` : ""}${a.t && (a.n || b.titre) ? `<h3>${esc(a.t)}</h3>` : ""}${riItems(a.items)}</article>`).join("")}</div></section>`;
  });
  return h;
}
export function bindRI() {
  document.querySelectorAll("[data-ri]").forEach(
    (x) =>
      (x.onclick = () => {
        S.riSel = Number(x.dataset.ri);
        render();
        const t = document.querySelector(".ri-toc");
        if (t && t.getBoundingClientRect().top < 0) t.scrollIntoView({ block: "start" });
      }),
  );
}
