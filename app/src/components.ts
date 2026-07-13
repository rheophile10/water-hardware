// The candidate "strip": one reference product's possible matches laid out left→
// right by confidence. Each is approvable. Reused by the product & associations pages.
import { h, badge, scoreBar } from "./ui";
import { one } from "./db";
import { candidatesFor, primaryImage } from "./queries";
import { decideMatch, isAdmin } from "./actions";

// Attribute comparison: the reference product's attributes as ROWS on the left,
// then each candidate joined on the same rows, ordered by decreasing confidence.
const CORE_ROWS: [string, string][] = [
  ["name", "Name"], ["manufacturer_item", "Part #"], ["upc", "UPC"],
  ["erp_number", "ERP #"], ["unit_of_measure", "Unit of measure"],
];

function attrMap(p: any): { order: string[]; map: Record<string, string> } {
  const map: Record<string, string> = {}, order: string[] = [];
  const put = (label: string, val: any) => {
    if (val != null && String(val) !== "") { if (!(label in map)) order.push(label); map[label] = String(val); }
  };
  for (const [k, label] of CORE_ROWS) put(label, p[k]);
  try { for (const [k, vals] of Object.entries(JSON.parse(p.attributes_json || "{}"))) put(k, (vals as any[]).join(", ")); } catch { /* */ }
  return { order, map };
}

export function candidateCompare(refId: string, statuses: string[], onChange?: () => void): HTMLElement {
  const wrap = h("div", { class: "cmp-wrap" });
  function draw() {
    const ref = one("SELECT * FROM product WHERE product_id=?", [refId]);
    const cands = candidatesFor(refId).filter((c) => statuses.includes(c.status));
    wrap.innerHTML = "";
    if (!ref || !cands.length) return;
    const cols = [{ p: ref, cand: null as any },
      ...cands.map((c) => ({ p: one("SELECT * FROM product WHERE product_id=?", [c.right_product_id]), cand: c }))];
    const maps = cols.map((c) => attrMap(c.p));
    const rowLabels: string[] = [...maps[0].order];
    maps.slice(1).forEach((m) => m.order.forEach((l) => { if (!rowLabels.includes(l)) rowLabels.push(l); }));

    const methodBadge = (m: string) => badge(m, m === "deterministic" ? "good" : m === "partno-crossbrand" ? "serious" : m === "llm" ? "blue" : "warn");
    const statusBadge = (s: string) => badge(s, s === "authorized" ? "good" : s === "rejected" ? "crit" : "warn");

    // header row
    const headCells = [h("th", { class: "cmp-corner" }, "Attribute"),
      h("th", { class: "ref-col" }, h("div", { class: "cmp-head" }, badge(ref.source_id, "blue"), h("b", {}, "This product")))];
    cols.slice(1).forEach((c, i) => {
      const cn = c.cand;
      headCells.push(h("th", { class: "cand-col" + (cn.status === "authorized" ? " auth" : cn.status === "rejected" ? " rej" : "") },
        h("div", { class: "cmp-head" },
          h("div", { class: "cand-meta" }, `#${i + 1}`, " ", statusBadge(cn.status), " ", methodBadge(cn.method)),
          scoreBar(cn.composite),
          h("div", { class: "cmp-acts" },
            isAdmin() && cn.status !== "authorized" ? h("button", { class: "btn good sm", onclick: () => { decideMatch(cn.match_id, "authorized"); draw(); onChange?.(); } }, "✓ Approve") : null,
            isAdmin() && cn.status !== "rejected" ? h("button", { class: "btn crit sm", onclick: () => { decideMatch(cn.match_id, "rejected"); draw(); onChange?.(); } }, "✕") : null,
            h("a", { class: "btn ghost sm", href: "#/match/" + encodeURIComponent(cn.match_id) }, "⤢")))));
    });

    // picture row
    const picRow = [h("td", { class: "cmp-corner" }, "Picture")];
    cols.forEach((c, ci) => {
      const img = primaryImage(c.p.product_id);
      picRow.push(h("td", { class: ci === 0 ? "ref-col" : "" },
        img ? h("img", { class: "cmp-img", src: img, loading: "lazy", alt: "" }) : h("span", { class: "mut" }, "—")));
    });

    const body = [h("tr", {}, ...picRow)];
    for (const label of rowLabels) {
      const refVal = maps[0].map[label] || "";
      const cells = [h("td", { class: "cmp-corner" }, label),
        h("td", { class: "ref-col" }, refVal || h("span", { class: "mut" }, "—"))];
      maps.slice(1).forEach((m) => {
        const v = m.map[label] || "";
        const diff = v && refVal && v.toLowerCase() !== refVal.toLowerCase();
        cells.push(h("td", { class: diff ? "diff" : "" }, v || h("span", { class: "mut" }, "—")));
      });
      body.push(h("tr", {}, ...cells));
    }

    // match-test scores, summarized under the attributes (one row per test)
    const TESTS: [string, string][] = [
      ["score_upc", "UPC match"], ["score_partno", "Part # match"], ["score_name_fuzzy", "Name (fuzzy)"],
      ["score_embedding", "Embedding"], ["score_llm", "LLM verdict"], ["composite", "Consolidated score"],
    ];
    body.push(h("tr", { class: "cmp-sep" }, h("td", { class: "cmp-corner" }, "Match tests"),
      ...cols.map((_, i) => h("td", { class: i === 0 ? "ref-col" : "" }, ""))));
    for (const [key, label] of TESTS) {
      const strong = key === "composite" ? " strong" : "";
      const cells = [h("td", { class: "cmp-corner" + strong }, label), h("td", { class: "ref-col" }, h("span", { class: "mut" }, "—"))];
      cols.slice(1).forEach((c) => {
        const v = c.cand[key];
        cells.push(h("td", { class: strong.trim() }, v == null ? h("span", { class: "mut" }, "—") : Number(v).toFixed(2)));
      });
      body.push(h("tr", {}, ...cells));
    }

    wrap.append(h("table", { class: "cmp" }, h("thead", {}, h("tr", {}, ...headCells)), h("tbody", {}, ...body)));
  }
  draw();
  return wrap;
}

export const methodBadge = (m: string) =>
  badge(m, m === "deterministic" ? "good" : m === "partno-crossbrand" ? "serious" : m === "llm" ? "blue" : "warn");

const statusBadge = (s: string) =>
  badge(s, s === "authorized" ? "good" : s === "rejected" ? "crit" : "warn");

export function candidateStrip(refId: string, onChange?: () => void): HTMLElement {
  const wrap = h("div", { class: "candstrip" });
  function draw() {
    const cands = candidatesFor(refId);
    wrap.innerHTML = "";
    if (!cands.length) {
      wrap.append(h("div", { class: "mut", style: "padding:8px" }, "No candidate matches for this product."));
      return;
    }
    cands.forEach((c, i) => {
      const img = primaryImage(c.right_product_id);
      const cls = "cand" + (c.status === "authorized" ? " auth" : c.status === "rejected" ? " rej" : "");
      wrap.append(h("div", { class: cls },
        h("div", { class: "cand-rank" }, `#${i + 1}`, " ", statusBadge(c.status)),
        img ? h("img", { class: "cand-img", src: img, loading: "lazy", alt: "" }) : h("div", { class: "cand-img ph" }),
        h("div", { class: "cand-name" }, c.r_name),
        h("div", { class: "cand-meta" }, badge(c.r_source, "muted"), " ", c.r_part || ""),
        scoreBar(c.composite),
        h("div", { class: "cand-meta" }, methodBadge(c.method)),
        h("div", { class: "cand-acts" },
          isAdmin() && c.status !== "authorized"
            ? h("button", { class: "btn good sm", onclick: () => { decideMatch(c.match_id, "authorized"); draw(); onChange?.(); } }, "✓ Approve") : null,
          isAdmin() && c.status !== "rejected"
            ? h("button", { class: "btn crit sm", onclick: () => { decideMatch(c.match_id, "rejected"); draw(); onChange?.(); } }, "✕") : null,
          h("a", { class: "btn ghost sm", href: "#/match/" + encodeURIComponent(c.match_id) }, "⤢"))));
    });
  }
  draw();
  return wrap;
}
