// SQLite in the browser via sql.js. The data is seeded from window globals set
// by seed.js — either plaintext (__SEED_DB__) for dev, or encrypted (__SEED_ENC__)
// which requires a passphrase to decrypt (AES-256-GCM + PBKDF2, native Web Crypto).
// No fetch, so it works from file:// and github.io alike.
import initSqlJs, { Database } from "sql.js";
import { gunzipSync } from "fflate";

type EncSeed = { salt: string; iv: string; ct: string; iterations: number };
declare global {
  interface Window {
    __SEED_DB__?: string;
    __SEED_ENC__?: EncSeed;
    __SQL_WASM__: string;
  }
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}

let db: Database;
let sqlPromise: Promise<{ Database: new (data?: Uint8Array) => Database }> | null = null;

function getSQL() {
  if (!sqlPromise) sqlPromise = initSqlJs({ wasmBinary: b64ToBytes(window.__SQL_WASM__) });
  return sqlPromise;
}

async function openDb(bytes: Uint8Array) {
  const SQL = await getSQL();
  db = new SQL.Database(bytes);
}

export const isEncrypted = () => !!window.__SEED_ENC__;

/** Plaintext dev seed: load immediately, no password. */
export async function loadPlain() {
  await openDb(gunzipSync(b64ToBytes(window.__SEED_DB__!)));
}

/** Encrypted seed: derive the key from `pass` and decrypt. Returns false on a
 *  wrong passphrase (AES-GCM auth-tag failure), true on success. */
export async function unlock(pass: string): Promise<boolean> {
  const e = window.__SEED_ENC__!;
  const buf = (b64: string) => b64ToBytes(b64) as unknown as BufferSource;
  const baseKey = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(pass) as unknown as BufferSource, "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: buf(e.salt), iterations: e.iterations, hash: "SHA-256" },
    baseKey, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  let plain: ArrayBuffer;
  try {
    plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: buf(e.iv) }, key, buf(e.ct));
  } catch {
    return false; // wrong passphrase
  }
  await openDb(gunzipSync(new Uint8Array(plain)));
  return true;
}

export function all(sql: string, params: any[] = []): any[] {
  const s = db.prepare(sql);
  s.bind(params);
  const rows: any[] = [];
  while (s.step()) rows.push(s.getAsObject());
  s.free();
  return rows;
}

export function one(sql: string, params: any[] = []): any {
  return all(sql, params)[0] ?? null;
}

export function run(sql: string, params: any[] = []): void {
  db.run(sql, params);
}

export function exportBytes(): Uint8Array {
  return db.export();
}

/** Derived after the DB is open — no counts ship in cleartext. */
export function meta() {
  return one(`SELECT (SELECT COUNT(*) FROM product) products,
                     (SELECT COUNT(*) FROM link_match) matches,
                     (SELECT COUNT(*) FROM source) sources`);
}
