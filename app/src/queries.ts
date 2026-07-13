// Shared SQL fragments / query helpers.
import { all, one } from "./db";

export const primaryImage = (pid: string): string | null => {
  const r = one("SELECT url FROM media WHERE product_id=? AND is_primary=1 LIMIT 1", [pid]);
  return r?.url ?? null;
};

// Candidate matches for a reference (Aquifer) product, best-confidence first.
export function candidatesFor(refId: string): any[] {
  return all(
    `SELECT m.*, r.name r_name, r.brand r_brand, r.source_id r_source,
            r.manufacturer_item r_part, r.product_id r_id
     FROM link_match m JOIN product r ON r.product_id=m.right_product_id
     WHERE m.left_product_id=? ORDER BY m.composite DESC`, [refId]);
}

// For a supplier product, the reference product(s) it maps into.
export function matchesInto(supId: string): any[] {
  return all(
    `SELECT m.*, l.name l_name, l.brand l_brand, l.product_id l_id, l.manufacturer_item l_part
     FROM link_match m JOIN product l ON l.product_id=m.left_product_id
     WHERE m.right_product_id=? ORDER BY m.composite DESC`, [supId]);
}

// Distinct attribute names across the catalogue (for the attribute filter UI).
export function attributeNames(): string[] {
  try {
    return all(
      `SELECT DISTINCT je.key k FROM product, json_each(product.attributes_json) je
       WHERE product.attributes_json IS NOT NULL AND product.attributes_json NOT IN ('','{}')
       ORDER BY k`).map((r) => r.k);
  } catch {
    return []; // json1 unavailable
  }
}

export function attributeValues(attr: string): string[] {
  try {
    return all(
      `SELECT DISTINCT jv.value v FROM product, json_each(json_extract(product.attributes_json, '$.' || json_quote(?))) jv
       WHERE jv.value IS NOT NULL ORDER BY v LIMIT 300`, [attr]).map((r) => String(r.v));
  } catch {
    return [];
  }
}

// ---- hierarchies (category trees) ----
export function hierarchies(): { hierarchy_id: string; name: string }[] {
  return all(`SELECT h.hierarchy_id, h.name FROM hierarchy h
              WHERE EXISTS(SELECT 1 FROM product_hierarchy ph WHERE ph.hierarchy_id=h.hierarchy_id)
              ORDER BY h.name`);
}

// Distinct values at tier `level` (1-based), filtered by the tiers selected above it.
export function hierarchyTier(hid: string, selected: string[][], level: number): string[] {
  const cond = ["hierarchy_id=?", `l${level} IS NOT NULL`, `l${level}!=''`];
  const args: any[] = [hid];
  for (let k = 0; k < level - 1; k++) {
    const sel = selected[k] || [];
    if (sel.length) { cond.push(`l${k + 1} IN (${sel.map(() => "?").join(",")})`); args.push(...sel); }
  }
  return all(`SELECT DISTINCT l${level} v FROM product_hierarchy WHERE ${cond.join(" AND ")} ORDER BY v LIMIT 500`, args)
    .map((r) => String(r.v));
}
