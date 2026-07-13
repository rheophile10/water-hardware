// Screen 3 — supplier directory. Rows link to the supplier detail card.
import { all, one } from "../db";
import { h, table, badge } from "../ui";

export function suppliersScreen(outlet: HTMLElement) {
  const sources = all(`SELECT s.*, (SELECT COUNT(*) FROM product p WHERE p.source_id=s.source_id) live
                       FROM source s ORDER BY s.is_reference DESC, live DESC`);
  const rows = sources.map((s) => {
    const matched = one(
      `SELECT COUNT(*) n FROM link_match m JOIN product p ON p.product_id=m.right_product_id
       WHERE p.source_id=? AND m.status IN ('proposed','authorized')`, [s.source_id]).n;
    return [
      h("a", { href: "#/supplier/" + encodeURIComponent(s.source_id) },
        h("b", {}, s.name), " ", s.is_reference ? badge("reference", "blue") : ""),
      s.kind, s.publisher, h("code", {}, s.pull_script || "—"),
      (s.live ?? 0).toLocaleString(),
      matched ? matched.toLocaleString() : h("span", { class: "mut" }, "—"),
      s.pulled_at ? s.pulled_at.slice(0, 10) : "—",
    ];
  });
  outlet.append(
    h("h1", {}, "Supplier directory"),
    h("div", { class: "sub" }, "Click a supplier for its detail card. 'Pipeline' is the script that produced the pull; 'Matched' counts links into the reference catalogue."),
    h("div", { class: "tablewrap" },
      table(["Supplier", "Kind", "Publisher", "Pipeline", "Products", "Matched", "Pulled"], rows,
        (i) => { location.hash = "/supplier/" + encodeURIComponent(sources[i].source_id); })));
}
