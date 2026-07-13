// Screens 5 & 6 — match detail with side-by-side product comparison.
import { one } from "../db";
import { h, badge, scoreBar } from "../ui";
import { decideMatch, isAdmin } from "../actions";

const FIELDS: [string, string][] = [
  ["brand", "Brand"], ["manufacturer_item", "Part #"], ["name", "Name"],
  ["upc", "UPC"], ["model_number", "Model #"], ["unspsc", "UNSPSC"],
  ["unit_of_measure", "UoM"], ["category", "Category"], ["price", "Price"],
];

function attrsText(json: string | null): string {
  if (!json) return "";
  try {
    const a = JSON.parse(json);
    return Object.entries(a).map(([k, v]) => `${k}: ${(v as any[]).join(", ")}`).join(" · ");
  } catch { return ""; }
}

export function matchDetailScreen(outlet: HTMLElement, params: Record<string, string>) {
  const m = one("SELECT * FROM link_match WHERE match_id=?", [params.id]);
  if (!m) { outlet.append(h("h1", {}, "Match not found")); return; }
  const L = one("SELECT * FROM product WHERE product_id=?", [m.left_product_id]);
  const R = one("SELECT * FROM product WHERE product_id=?", [m.right_product_id]);

  const statusBadge = badge(m.status, m.status === "authorized" ? "good" : m.status === "rejected" ? "crit" : "warn");

  // score panel
  const scoreCell = (l: string, v: any) => h("div", { class: "s" },
    h("div", { class: "l" }, l), h("div", { class: "v" }, v == null ? "—" : Number(v).toFixed(2)));
  const scores = h("div", { class: "scores" },
    scoreCell("Composite", m.composite),
    scoreCell("UPC", m.score_upc),
    scoreCell("Part #", m.score_partno),
    scoreCell("Name fuzzy", m.score_name_fuzzy),
    scoreCell("Embedding", m.score_embedding),
    scoreCell("LLM", m.score_llm));

  // side-by-side compare grid
  const grid = h("div", { class: "compare" },
    h("div", { class: "fld hd" }, "Field"),
    h("div", { class: "hd" }, "Aquifer (reference)"),
    h("div", { class: "hd" }, "Supplier"));

  // media row — each picture labelled with the source catalogue it came from
  const limg = one("SELECT url FROM media WHERE product_id=? AND is_primary=1 LIMIT 1", [L.product_id]);
  const rimg = one("SELECT url FROM media WHERE product_id=? AND is_primary=1 LIMIT 1", [R.product_id]);
  const mediaCell = (img: any, src: string) =>
    img ? h("div", {}, h("img", { class: "media-img", src: img.url, loading: "lazy", alt: "" }),
             h("div", { style: "margin-top:4px" }, badge(src, src === "aquifer" ? "blue" : "muted")))
        : h("span", { class: "mut" }, "—");
  grid.append(
    h("div", { class: "fld" }, "Image"),
    mediaCell(limg, L.source_id),
    mediaCell(rimg, R.source_id));

  for (const [key, label] of FIELDS) {
    const lv = L[key] == null ? "" : String(L[key]);
    const rv = R[key] == null ? "" : String(R[key]);
    const diff = lv && rv && lv.toLowerCase() !== rv.toLowerCase();
    grid.append(
      h("div", { class: "fld" }, label),
      h("div", { class: diff ? "diff" : "" }, lv || h("span", { class: "mut" }, "—")),
      h("div", { class: diff ? "diff" : "" }, rv || h("span", { class: "mut" }, "—")));
  }
  grid.append(
    h("div", { class: "fld" }, "Attributes"),
    h("div", {}, attrsText(L.attributes_json) || h("span", { class: "mut" }, "—")),
    h("div", {}, attrsText(R.attributes_json) || h("span", { class: "mut" }, "—")));
  grid.append(
    h("div", { class: "fld" }, "Source"),
    h("div", {}, badge(L.source_id, "blue")),
    h("div", {}, badge(R.source_id, "muted")));

  // actions
  const actionRow = h("div", { class: "row" });
  if (isAdmin() && m.status === "proposed") {
    actionRow.append(
      h("button", { class: "btn good", onclick: () => { decideMatch(m.match_id, "authorized"); reopen(outlet, params); } }, "✓ Authorize match"),
      h("button", { class: "btn crit", onclick: () => { decideMatch(m.match_id, "rejected"); reopen(outlet, params); } }, "✕ Reject"));
  } else if (!isAdmin()) {
    actionRow.append(h("span", { class: "mut" }, "Sign in as an admin to authorize."));
  }

  const llm = m.llm_verdict
    ? h("div", { class: "card" }, h("b", {}, "LLM verdict: "), badge(m.llm_verdict,
        m.llm_verdict === "same" ? "good" : m.llm_verdict === "different" ? "crit" : "warn"),
        h("div", { class: "sub", style: "margin-top:6px" }, m.llm_rationale || ""))
    : h("span", { style: "display:none" });

  outlet.append(
    h("div", { class: "row" }, h("a", { href: "#/matches", class: "btn ghost" }, "‹ Back to queue"),
      h("h1", { style: "margin:0" }, "Match detail"), statusBadge,
      badge(m.method, m.method === "deterministic" ? "good" : m.method === "partno-crossbrand" ? "serious" : "blue")),
    h("div", { class: "row" }, h("div", { style: "flex:1" }, scoreBar(m.composite))),
    scores,
    llm,
    h("h2", {}, "Side-by-side comparison"),
    grid,
    h("div", { style: "height:14px" }),
    actionRow);
}

function clear(el: HTMLElement) { el.innerHTML = ""; return el; }
function reopen(el: HTMLElement, params: Record<string, string>) { matchDetailScreen(clear(el), params); }
