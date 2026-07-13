// Action-types as plain functions over the DB. Each state change appends to
// edit_log (why login exists). No ORM.
import { all, one, run, exportBytes } from "./db";

type User = { user_id: string; username: string; display_name: string; role: string };
let current: User | null = null;

export const getUser = () => current;
export const isAdmin = () => current?.role === "admin";

async function sha256(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

export async function login(username: string, password: string): Promise<string | null> {
  const u = one("SELECT * FROM app_user WHERE username=?", [username]);
  if (!u) return "Unknown user";
  if ((await sha256(username + ":" + password)) !== u.pw_hash) return "Incorrect password";
  current = { user_id: u.user_id, username: u.username, display_name: u.display_name, role: u.role };
  logEdit("login", "app_user", u.user_id, null, null, null);
  return null;
}

export function logout() { current = null; }

/** Used after passphrase unlock: attribute edits to the given name (upserting an
 *  app_user so the edit_log FK holds). The passphrase was the access gate. */
export function enterAs(displayName: string) {
  const name = displayName.trim() || "Steward";
  const uid = "u_" + name.toLowerCase().replace(/[^a-z0-9]+/g, "_");
  run("INSERT OR IGNORE INTO app_user (user_id, username, display_name, role) VALUES (?,?,?, 'admin')",
    [uid, name, name]);
  current = { user_id: uid, username: name, display_name: name, role: "admin" };
  logEdit("login", "app_user", uid, null, null, null);
}

export function logEdit(action: string, tbl: string, id: string | null,
                        field: string | null, oldv: any, newv: any) {
  run(`INSERT INTO edit_log (ts,user_id,action,entity_table,entity_id,field,old_value,new_value)
       VALUES (?,?,?,?,?,?,?,?)`,
    [new Date().toISOString(), current?.user_id ?? null, action, tbl, id, field,
     oldv == null ? null : String(oldv), newv == null ? null : String(newv)]);
}

export function decideMatch(matchId: string, status: "authorized" | "rejected") {
  const m = one("SELECT status FROM link_match WHERE match_id=?", [matchId]);
  run("UPDATE link_match SET status=?, decided_by=?, decided_at=? WHERE match_id=?",
    [status, current?.user_id ?? null, new Date().toISOString(), matchId]);
  logEdit(status === "authorized" ? "authorize_match" : "reject_match", "link_match", matchId,
    "status", m?.status, status);
}

const EDITABLE = new Set(["name", "brand", "manufacturer_item", "upc", "unspsc",
                          "unit_of_measure", "category", "model_number"]);

export function editProduct(pid: string, field: string, value: string) {
  if (!EDITABLE.has(field)) throw new Error("field not editable: " + field);
  const cur = one(`SELECT ${field} AS v FROM product WHERE product_id=?`, [pid]);
  run(`UPDATE product SET ${field}=? WHERE product_id=?`, [value, pid]);
  logEdit("edit_product", "product", pid, field, cur?.v, value);
}

export function recentEdits(n = 50): any[] {
  return all("SELECT * FROM edit_log ORDER BY edit_id DESC LIMIT ?", [n]);
}

export function exportDb() {
  const blob = new Blob([exportBytes() as unknown as BlobPart], { type: "application/octet-stream" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "catalogue_edited.sqlite";
  a.click();
  URL.revokeObjectURL(a.href);
}
