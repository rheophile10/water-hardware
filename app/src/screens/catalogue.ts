// Consolidated catalogue. Rows link to product pages. Two filter columns:
// hierarchy (drill-down tiers) then attributes (multi-value), both cascading and
// both propagating across APPROVED matches. Filters persist in localStorage.
import { all, one } from "../db";
import { h, table, badge } from "../ui";
import { hierarchies, hierarchyTier } from "../queries";

const PAGE = 100;
const LS_KEY = "aquifer.catalogue.filters";

interface AttrFilter { attr: string; values: string[]; }
interface HierFilter { hierarchy: string; tiers: string[][]; }
interface FilterState { search: string; source: string; brand: string; match: string; hier: HierFilter; attrs: AttrFilter[]; }
const emptyState = (): FilterState => ({ search: "", source: "", brand: "", match: "", hier: { hierarchy: "", tiers: [] }, attrs: [] });

function loadState(): FilterState {
  try {
    const s = JSON.parse(localStorage.getItem(LS_KEY) || "");
    return { ...emptyState(), ...s, hier: { hierarchy: "", tiers: [], ...(s.hier || {}) }, attrs: Array.isArray(s.attrs) ? s.attrs : [] };
  } catch { return emptyState(); }
}
const saveState = (s: FilterState) => localStorage.setItem(LS_KEY, JSON.stringify(s));

// A product satisfies a hierarchy/attribute filter if IT or any APPROVED-matched
// product does. `pred(x)` is an EXISTS keyed on the product referenced by expr x.
const OTHER = "CASE WHEN lm.left_product_id=product.product_id THEN lm.right_product_id ELSE lm.left_product_id END";
function propagate(pred: (x: string) => { sql: string; args: any[] }): { sql: string; args: any[] } {
  const d = pred("product.product_id"), v = pred(OTHER);
  return {
    sql: `(${d.sql} OR EXISTS(SELECT 1 FROM link_match lm WHERE lm.status='authorized' AND ` +
         `(lm.left_product_id=product.product_id OR lm.right_product_id=product.product_id) AND ${v.sql}))`,
    args: [...d.args, ...v.args],
  };
}
const hierPred = (hf: HierFilter) => (x: string) => {
  const cond = ["ph.hierarchy_id=?"], args: any[] = [hf.hierarchy];
  hf.tiers.forEach((sel, i) => { if (sel.length) { cond.push(`ph.l${i + 1} IN (${sel.map(() => "?").join(",")})`); args.push(...sel); } });
  return { sql: `EXISTS(SELECT 1 FROM product_hierarchy ph WHERE ph.product_id=${x} AND ${cond.join(" AND ")})`, args };
};
const attrPred = (af: AttrFilter) => (x: string) => ({
  sql: `EXISTS(SELECT 1 FROM product pa, json_each(json_extract(pa.attributes_json,'$.'||json_quote(?))) v WHERE pa.product_id=${x} AND v.value IN (${af.values.map(() => "?").join(",")}))`,
  args: [af.attr, ...af.values],
});

function buildWhere(s: FilterState, excludeAttr = -1): { sql: string; args: any[] } {
  const cond: string[] = [], args: any[] = [];
  if (s.source) { cond.push("source_id=?"); args.push(s.source); }
  if (s.brand) { cond.push("brand=?"); args.push(s.brand); }
  if (s.search.trim()) { cond.push("(name LIKE ?1 OR manufacturer_item LIKE ?1 OR upc LIKE ?1)"); args.push("%" + s.search.trim() + "%"); }
  const link = "SELECT 1 FROM link_match m WHERE (m.left_product_id=product.product_id OR m.right_product_id=product.product_id)";
  if (s.match === "matched") cond.push(`EXISTS(${link})`);
  else if (s.match === "approved") cond.push(`EXISTS(${link} AND m.status='authorized')`);
  else if (s.match === "unmatched") cond.push(`NOT EXISTS(${link})`);
  if (s.hier.hierarchy && s.hier.tiers.some((t) => t.length)) { const p = propagate(hierPred(s.hier)); cond.push(p.sql); args.push(...p.args); }
  s.attrs.forEach((f, i) => { if (i === excludeAttr || !f.attr || !f.values.length) return; const p = propagate(attrPred(f)); cond.push(p.sql); args.push(...p.args); });
  return { sql: cond.length ? "WHERE " + cond.join(" AND ") : "", args };
}

function facetKeys(s: FilterState, exclude = -1): string[] {
  const w = buildWhere(s, exclude), clause = w.sql ? w.sql + " AND" : "WHERE";
  try { return all(`SELECT DISTINCT je.key k FROM product, json_each(product.attributes_json) je ${clause} product.attributes_json NOT IN ('','{}') ORDER BY k`, w.args).map((r) => r.k); }
  catch { return []; }
}
function facetValues(s: FilterState, attr: string, exclude: number): string[] {
  const w = buildWhere(s, exclude), clause = w.sql ? w.sql + " AND" : "WHERE";
  try { return all(`SELECT DISTINCT jv.value v FROM product, json_each(json_extract(product.attributes_json,'$.'||json_quote(?))) jv ${clause} jv.value IS NOT NULL ORDER BY v LIMIT 500`, [attr, ...w.args]).map((r) => String(r.v)); }
  catch { return []; }
}

export function catalogueScreen(outlet: HTMLElement) {
  const state = loadState();
  let offset = 0;
  const sources = all("SELECT source_id, name FROM source ORDER BY name");
  const brands = all("SELECT brand, COUNT(*) n FROM product WHERE brand!='' GROUP BY brand ORDER BY n DESC LIMIT 400");
  const hiers = hierarchies();

  const search = h("input", { type: "search", placeholder: "name, part #, UPC…", value: state.search, style: "min-width:210px" }) as HTMLInputElement;
  const srcSel = h("select", {}, h("option", { value: "" }, "All sources"),
    ...sources.map((s) => h("option", { value: s.source_id, selected: s.source_id === state.source }, s.name))) as HTMLSelectElement;
  const brandSel = h("select", {}, h("option", { value: "" }, "All brands"),
    ...brands.map((b) => h("option", { value: b.brand, selected: b.brand === state.brand }, `${b.brand} (${b.n})`))) as HTMLSelectElement;
  const matchSel = h("select", { "data-testid": "match-filter" },
    ...[["", "Any match status"], ["matched", "Matched"], ["approved", "Approved"], ["unmatched", "Unmatched"]]
      .map(([v, l]) => h("option", { value: v, selected: v === state.match }, l))) as HTMLSelectElement;

  const count = h("span", { class: "mut" });
  const hierBox = h("div", { class: "fcol" });
  const attrBox = h("div", { class: "fcol" });
  const body = h("div");

  function commit(resetOffset = true) { if (resetOffset) offset = 0; saveState(state); renderHier(); renderAttrRows(); draw(); }

  function renderHier() {
    hierBox.innerHTML = "";
    hierBox.append(h("h3", {}, "Hierarchy"));
    const hSel = h("select", {}, h("option", { value: "" }, "choose a hierarchy…"),
      ...hiers.map((x) => h("option", { value: x.hierarchy_id, selected: x.hierarchy_id === state.hier.hierarchy }, x.name))) as HTMLSelectElement;
    hSel.onchange = () => { state.hier = { hierarchy: hSel.value, tiers: [] }; commit(); };
    hierBox.append(hSel);
    if (!state.hier.hierarchy) return;
    for (let level = 1; level <= 5; level++) {
      const opts = hierarchyTier(state.hier.hierarchy, state.hier.tiers, level);
      if (!opts.length) break;
      const sel = state.hier.tiers[level - 1] || [];
      const tier = h("div", { class: "tier" }, h("span", { class: "tier-l" }, "L" + level));
      opts.forEach((v) => {
        const on = sel.includes(v);
        tier.append(h("button", { class: "vchip" + (on ? " on" : ""), onclick: () => {
          const cur = state.hier.tiers[level - 1] || [];
          state.hier.tiers[level - 1] = on ? cur.filter((x) => x !== v) : [...cur, v];
          state.hier.tiers = state.hier.tiers.slice(0, level); // reset deeper tiers
          commit();
        } }, v));
      });
      hierBox.append(tier);
      if (!sel.length) break; // reveal the next tier only after a pick here
    }
  }

  function renderAttrRows() {
    attrBox.innerHTML = "";
    attrBox.append(h("h3", {}, "Attributes"));
    state.attrs.forEach((f, i) => {
      const keys = facetKeys(state, i);
      const opts = f.attr && !keys.includes(f.attr) ? [f.attr, ...keys] : keys;
      const aSel = h("select", {}, h("option", { value: "" }, "attribute…"),
        ...opts.map((k) => h("option", { value: k, selected: k === f.attr }, k))) as HTMLSelectElement;
      aSel.onchange = () => { f.attr = aSel.value; f.values = []; commit(); };
      const chips = h("div", { class: "vchips" });
      if (f.attr) {
        const show = [...new Set([...f.values, ...facetValues(state, f.attr, i)])];
        show.forEach((v) => {
          const on = f.values.includes(v);
          chips.append(h("button", { class: "vchip" + (on ? " on" : ""), onclick: () => { f.values = on ? f.values.filter((x) => x !== v) : [...f.values, v]; commit(); } }, v));
        });
        if (!show.length) chips.append(h("span", { class: "mut" }, "no values in current selection"));
      }
      attrBox.append(h("div", { class: "attrrow" }, aSel, h("span", { class: "eq" }, "="), chips,
        h("button", { class: "btn ghost sm", title: "remove", onclick: () => { state.attrs.splice(i, 1); commit(); } }, "✕")));
    });
    attrBox.append(h("button", { class: "btn addattr", onclick: () => { state.attrs.push({ attr: "", values: [] }); commit(false); } }, "+ Add attribute filter"));
  }

  function draw() {
    const { sql, args } = buildWhere(state);
    const total = one(`SELECT COUNT(*) n FROM product ${sql}`, args).n;
    const rows = all(
      `SELECT product_id, source_id, brand, manufacturer_item, name,
        (SELECT url FROM media md WHERE md.product_id=product.product_id AND md.is_primary=1 LIMIT 1) img,
        (SELECT MAX(CASE status WHEN 'authorized' THEN 3 WHEN 'proposed' THEN 2 ELSE 1 END)
           FROM link_match m WHERE m.left_product_id=product.product_id OR m.right_product_id=product.product_id) mstate,
        (SELECT COUNT(*) FROM link_match m WHERE (m.left_product_id=product.product_id OR m.right_product_id=product.product_id) AND m.status='proposed') mcount
       FROM product ${sql} ORDER BY brand, name LIMIT ${PAGE} OFFSET ${offset}`, args);
    count.textContent = `${total.toLocaleString()} products` + (total > PAGE ? ` · ${offset + 1}–${Math.min(offset + PAGE, total)}` : "");

    const matchBadge = (st: number | null, n: number) =>
      st === 3 ? badge("approved", "good") : st === 2 ? badge(`${n} proposed`, "warn") : h("span", { class: "mut" }, "—");

    body.innerHTML = "";
    body.append(h("div", { class: "tablewrap" },
      table(["", "Source", "Brand", "Part #", "Name", "Match"],
        rows.map((r) => [
          r.img ? h("img", { class: "thumb", src: r.img, loading: "lazy", alt: "" }) : h("span", { class: "thumb ph" }),
          badge(r.source_id, r.source_id === "aquifer" ? "blue" : "muted"),
          r.brand, r.manufacturer_item,
          h("a", { href: "#/product/" + encodeURIComponent(r.product_id) }, r.name),
          matchBadge(r.mstate, r.mcount)]),
        (i) => { location.hash = "/product/" + encodeURIComponent(rows[i].product_id); })),
      h("div", { class: "pager" },
        h("button", { class: "btn", disabled: offset === 0, onclick: () => { offset = Math.max(0, offset - PAGE); draw(); } }, "‹ Prev"),
        h("button", { class: "btn", disabled: offset + PAGE >= total, onclick: () => { offset += PAGE; draw(); } }, "Next ›")));
  }

  search.oninput = () => { state.search = search.value; commit(); };
  srcSel.onchange = () => { state.source = srcSel.value; commit(); };
  brandSel.onchange = () => { state.brand = brandSel.value; commit(); };
  matchSel.onchange = () => { state.match = matchSel.value; commit(); };
  const clearBtn = h("button", { class: "btn", "data-testid": "clear-filters", onclick: () => {
    Object.assign(state, emptyState());
    localStorage.removeItem(LS_KEY);
    search.value = ""; srcSel.value = ""; brandSel.value = ""; matchSel.value = "";
    commit();
  } }, "Clear filters");

  outlet.append(
    h("h1", {}, "Consolidated catalogue"),
    h("div", { class: "sub" }, "Every product across all sources. Hierarchy & attribute filters cascade and propagate across approved matches. Filters persist."),
    h("div", { class: "row" }, search, srcSel, brandSel, matchSel, clearBtn, count),
    h("div", { class: "filtercols" }, hierBox, attrBox),
    body);
  renderHier();
  renderAttrRows();
  draw();
}
