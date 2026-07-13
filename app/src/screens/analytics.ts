// Analytics — live data-quality dashboards computed from the in-browser DB.
import { all, one } from "../db";
import { h, badge } from "../ui";

function bar(label: string, pct: number, color?: string): HTMLElement {
  return h("div", { class: "hbar" },
    h("div", { class: "hbar-label" }, label),
    h("div", { class: "hbar-track" }, h("div", { class: "hbar-fill", style: `width:${pct}%;background:${color || "var(--blue)"}` })),
    h("div", { class: "hbar-val" }, pct + "%"));
}
const c = (pct: number) => pct >= 85 ? "var(--good)" : pct >= 50 ? "var(--warning)" : "var(--serious)";

export function analyticsScreen(outlet: HTMLElement) {
  const total = one("SELECT COUNT(*) n FROM product").n;
  const refTotal = one("SELECT COUNT(*) n FROM product p JOIN source s ON s.source_id=p.source_id WHERE s.is_reference=1").n;
  const brands = one("SELECT COUNT(DISTINCT brand) n FROM product WHERE brand!=''").n;

  const filled = (col: string) => one(`SELECT COUNT(*) n FROM product WHERE ${col} IS NOT NULL AND ${col}!=''`).n;
  const attrN = one("SELECT COUNT(*) n FROM product WHERE attributes_json IS NOT NULL AND attributes_json NOT IN ('','[]','{}')").n;
  const fields: [string, number][] = [
    ["Name", filled("name")], ["Part #", filled("manufacturer_item")], ["Image", filled("image")],
    ["Category", filled("category")], ["UPC", filled("upc")], ["Model #", filled("model_number")],
    ["UNSPSC", filled("unspsc")], ["Attributes", attrN],
  ];

  // match coverage
  const withApproved = one("SELECT COUNT(DISTINCT left_product_id) n FROM link_match WHERE status='authorized'").n;
  const withProposed = one("SELECT COUNT(DISTINCT left_product_id) n FROM link_match WHERE status='proposed'").n;
  const withRejected = one("SELECT COUNT(DISTINCT left_product_id) n FROM link_match WHERE status='rejected'").n;

  const sources = all("SELECT source_id, COUNT(*) n FROM product GROUP BY source_id ORDER BY n DESC");
  const topBrands = all("SELECT brand, COUNT(*) n FROM product WHERE brand!='' GROUP BY brand ORDER BY n DESC LIMIT 12");
  const maxBrand = topBrands[0]?.n || 1;

  const tile = (v: any, l: string, tag?: [string, string]) => h("div", { class: "tile" },
    h("div", { class: "v" }, v), h("div", { class: "l" }, l),
    tag ? h("span", { class: `badge ${tag[1]}`, style: "margin-top:6px" }, tag[0]) : null);
  const pct = (n: number, d: number) => d ? Math.round(100 * n / d) : 0;

  outlet.append(
    h("h1", {}, "Analytics"),
    h("div", { class: "sub" }, "Live data-quality metrics computed from the loaded catalogue."),

    h("div", { class: "tiles" },
      tile(total.toLocaleString(), "Products"),
      tile(brands.toLocaleString(), "Distinct brands"),
      tile(pct(filled("category"), total) + "%", "Have a category"),
      tile(pct(filled("upc"), total) + "%", "Have a UPC", pct(filled("upc"), total) < 70 ? ["gap", "serious"] : undefined),
      tile(pct(filled("unspsc"), total) + "%", "UNSPSC classified", ["critical gap", "crit"]),
      tile(withApproved.toLocaleString(), "Products with approved match")),

    h("div", { class: "cards" },
      h("div", { class: "card" },
        h("h2", {}, "Field completeness"),
        h("div", { class: "cap" }, "Share of all products with each field populated."),
        ...fields.map(([lab, n]) => { const p = pct(n, total); return bar(lab, p, c(p)); })),

      h("div", { class: "card" },
        h("h2", {}, "Match coverage"),
        h("div", { class: "cap" }, "Aquifer reference products by match status."),
        bar("Approved match", pct(withApproved, refTotal), "var(--good)"),
        bar("Proposed (unreviewed)", pct(withProposed, refTotal), "var(--warning)"),
        bar("Rejected only", pct(withRejected, refTotal), "var(--serious)"),
        h("div", { class: "cap", style: "margin-top:10px" },
          `${refTotal.toLocaleString()} reference products · `,
          badge(`${withApproved} approved`, "good"), " ",
          badge(`${withProposed} proposed`, "warn"))),

      h("div", { class: "card wide" },
        h("h2", {}, "Top brands by SKU count"),
        ...topBrands.map((b) => bar(b.brand.length > 22 ? b.brand.slice(0, 21) + "…" : b.brand,
          Math.round(100 * b.n / maxBrand), "var(--blue)"))),

      h("div", { class: "card wide" },
        h("h2", {}, "Products by source"),
        ...sources.map((s) => bar(s.source_id, pct(s.n, total), s.source_id === "aquifer" ? "var(--blue)" : "var(--muted)")))));
}
