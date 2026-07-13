// Product page — core detail, attributes, and the 1:many candidate matches.
import { one } from "../db";
import { h, badge } from "../ui";
import { primaryImage, matchesInto, candidatesFor } from "../queries";
import { candidateCompare } from "../components";

const FIELDS: [string, string][] = [
  ["manufacturer_item", "Part #"], ["upc", "UPC"], ["model_number", "Model #"],
  ["unspsc", "UNSPSC"], ["sku", "SKU"], ["erp_number", "ERP #"],
  ["unit_of_measure", "Unit of measure"], ["price", "Price"],
];

function attrs(json: string | null): [string, string][] {
  if (!json) return [];
  try {
    return Object.entries(JSON.parse(json)).map(([k, v]) => [k, (v as any[]).join(", ")]);
  } catch { return []; }
}

export function productScreen(outlet: HTMLElement, params: Record<string, string>) {
  const p = one(`SELECT * FROM product WHERE product_id=?`, [params.id]);
  if (!p) { outlet.append(h("h1", {}, "Product not found")); return; }
  const isRef = one("SELECT is_reference FROM source WHERE source_id=?", [p.source_id])?.is_reference === 1;
  const img = primaryImage(p.product_id);
  const cats = (p.category || "").split(">").map((s: string) => s.trim()).filter(Boolean);

  const detailRows = FIELDS.filter(([k]) => p[k] != null && String(p[k]) !== "")
    .map(([k, label]) => h("div", { class: "kv" }, h("span", { class: "k" }, label), h("span", { class: "v" }, String(p[k]))));

  const attrRows = attrs(p.attributes_json).map(([k, v]) =>
    h("div", { class: "kv" }, h("span", { class: "k" }, k), h("span", { class: "v" }, v)));

  // matches — split into Approved / Possible / Rejected; only render non-empty sections
  let matchSection: HTMLElement | null = null;
  if (isRef) {
    const cands = candidatesFor(p.product_id);
    const has = (st: string) => cands.some((c) => c.status === st);
    const rerender = () => productScreen(clear(outlet), params);
    const parts: HTMLElement[] = [];
    if (has("authorized")) parts.push(
      h("h2", {}, "Approved matches"), candidateCompare(p.product_id, ["authorized"], rerender));
    if (has("proposed")) parts.push(
      h("h2", {}, "Possible matches ", h("span", { class: "sub" }, "— best confidence first; approve or reject each")),
      candidateCompare(p.product_id, ["proposed"], rerender));
    if (has("rejected")) parts.push(
      h("h2", { class: "mut" }, "Rejected matches"), candidateCompare(p.product_id, ["rejected"], rerender));
    if (parts.length) matchSection = h("div", {}, ...parts);
  } else {
    const into = matchesInto(p.product_id);
    matchSection = h("div", {},
      h("h2", {}, "Mapped into our catalogue"),
      into.length
        ? h("div", { class: "tablewrap" }, h("table", { class: "grid" },
            h("thead", {}, h("tr", {}, h("th", {}, "Aquifer product"), h("th", {}, "Part #"), h("th", {}, "Score"), h("th", {}, "Status"), h("th", {}, ""))),
            h("tbody", {}, ...into.map((m) => h("tr", {},
              h("td", {}, h("a", { href: "#/product/" + encodeURIComponent(m.l_id) }, m.l_name)),
              h("td", {}, m.l_part || ""),
              h("td", {}, m.composite?.toFixed(2) ?? "—"),
              h("td", {}, badge(m.status, m.status === "authorized" ? "good" : m.status === "rejected" ? "crit" : "warn")),
              h("td", {}, h("a", { href: "#/match/" + encodeURIComponent(m.match_id) }, "⤢")))))))
        : h("div", { class: "mut" }, "Not yet in our catalogue (gap)."));
  }

  outlet.append(...([
    h("div", { class: "row" },
      h("a", { href: "#/catalogue", class: "btn ghost" }, "‹ Catalogue"),
      h("h1", { style: "margin:0" }, p.name)),
    h("div", { class: "row" },
      badge(p.source_id, p.source_id === "aquifer" ? "blue" : "muted"),
      p.brand ? h("a", { href: "#/supplier/" + encodeURIComponent(p.source_id), class: "badge blue" }, p.brand) : null,
      cats.length ? h("span", { class: "mut" }, "🗂 " + cats.join(" › ")) : null),
    h("div", { class: "prodgrid" },
      h("div", { class: "card" },
        img ? h("img", { class: "prod-img", src: img, loading: "lazy", alt: "" }) : h("div", { class: "prod-img ph" }),
        h("h2", {}, "Details"), ...(detailRows.length ? detailRows : [h("div", { class: "mut" }, "—")])),
      h("div", { class: "card" },
        h("h2", {}, "Attributes"),
        ...(attrRows.length ? attrRows : [h("div", { class: "mut" }, "No structured attributes.")]),
        p.specs_json ? h("div", { class: "specs" }, specsText(p.specs_json)) : null)),
    matchSection ? h("div", { class: "card" }, matchSection) : null,
  ].filter(Boolean) as Node[]));
}

function specsText(json: string): string {
  try {
    return (JSON.parse(json) as any[]).map((s) => `${s.name}: ${String(s.value).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()}`).join(" · ");
  } catch { return ""; }
}
function clear(el: HTMLElement) { el.innerHTML = ""; return el; }
