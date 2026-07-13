// Supplier detail card — picture, website, phone, address + coverage stats.
import { all, one } from "../db";
import { h, badge } from "../ui";

export function supplierDetailScreen(outlet: HTMLElement, params: Record<string, string>) {
  const s = one("SELECT * FROM supplier WHERE supplier_id=?", [params.id]);
  const src = one("SELECT * FROM source WHERE source_id=?", [params.id]);
  if (!s || !src) { outlet.append(h("h1", {}, "Supplier not found")); return; }

  const nProducts = one("SELECT COUNT(*) n FROM product WHERE source_id=?", [params.id]).n;
  const matched = one(
    `SELECT COUNT(*) n FROM link_match m JOIN product p ON p.product_id=m.right_product_id
     WHERE p.source_id=? AND m.status='authorized'`, [params.id]).n;
  const topBrands = all(
    "SELECT brand, COUNT(*) n FROM product WHERE source_id=? AND brand!='' GROUP BY brand ORDER BY n DESC LIMIT 8", [params.id]);

  const kv = (k: string, v: any) => v ? h("div", { class: "kv" }, h("span", { class: "k" }, k), h("span", { class: "v" }, v)) : null;
  const stat = (v: any, l: string) => h("div", { class: "tile" }, h("div", { class: "v" }, v), h("div", { class: "l" }, l));

  outlet.append(
    h("div", { class: "row" },
      h("a", { href: "#/suppliers", class: "btn ghost" }, "‹ Suppliers"),
      h("h1", { style: "margin:0" }, s.name)),
    h("div", { class: "suppcard card" },
      h("div", { class: "supp-logo" + (s.logo_url ? "" : " ph") },
        s.logo_url
          ? h("img", { src: s.logo_url, alt: s.name, loading: "lazy",
              onerror: (e: Event) => {
                const box = (e.target as HTMLElement).parentElement!;
                box.classList.add("ph");
                box.textContent = s.name?.[0] ?? "?";
              } })
          : (s.name?.[0] ?? "?")),
      h("div", { class: "supp-body" },
        src.is_reference ? badge("reference catalogue", "blue") : badge("supplier", "muted"),
        s.description ? h("p", { class: "supp-desc" }, s.description) : null,
        kv("Website", s.website ? h("a", { href: s.website, target: "_blank", rel: "noopener" }, s.website) : null),
        kv("Phone", s.phone),
        kv("Address", s.address),
        kv("Publisher", src.publisher),
        kv("Data pipeline", h("code", {}, src.pull_script)),
        kv("Last pulled", src.pulled_at ? src.pulled_at.slice(0, 16).replace("T", " ") : null))),
    h("div", { class: "tiles" },
      stat(nProducts.toLocaleString(), "Products in catalogue"),
      stat(matched.toLocaleString(), "Authorized into Aquifer"),
      stat(topBrands.length, "Distinct brands (top shown)")),
    h("div", { class: "card" },
      h("h2", {}, "Top brands"),
      h("div", { class: "row" }, ...topBrands.map((b) =>
        h("a", { href: `#/catalogue`, class: "badge muted", onclick: () => { location.hash = "/catalogue"; } }, `${b.brand} (${b.n})`)))));
}
