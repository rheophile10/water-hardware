import "./styles.css";
import { isEncrypted, loadPlain, meta } from "./db";
import { getUser, logout } from "./actions";
import { h } from "./ui";
import { loginScreen } from "./screens/login";
import { unlockScreen } from "./screens/unlock";
import { catalogueScreen } from "./screens/catalogue";
import { suppliersScreen } from "./screens/suppliers";
import { supplierDetailScreen } from "./screens/supplierDetail";
import { productScreen } from "./screens/product";
import { matchDetailScreen } from "./screens/matchDetail";
import { analyticsScreen } from "./screens/analytics";

type Screen = (outlet: HTMLElement, params: Record<string, string>) => void;
const ROUTES: { pattern: string; fn: Screen }[] = [
  { pattern: "/catalogue", fn: catalogueScreen },
  { pattern: "/suppliers", fn: suppliersScreen },
  { pattern: "/analytics", fn: analyticsScreen },
  { pattern: "/supplier/:id", fn: supplierDetailScreen },
  { pattern: "/product/:id", fn: productScreen },
  { pattern: "/match/:id", fn: matchDetailScreen },
];
const NAV = [
  ["#/catalogue", "Catalogue"],
  ["#/suppliers", "Suppliers"],
  ["#/analytics", "Analytics"],
];

function matchRoute(path: string) {
  for (const r of ROUTES) {
    const pp = r.pattern.split("/"), ap = path.split("/");
    if (pp.length !== ap.length) continue;
    const params: Record<string, string> = {};
    let ok = true;
    for (let i = 0; i < pp.length; i++) {
      if (pp[i].startsWith(":")) params[pp[i].slice(1)] = decodeURIComponent(ap[i]);
      else if (pp[i] !== ap[i]) { ok = false; break; }
    }
    if (ok) return { fn: r.fn, params };
  }
  return null;
}

function nav(path: string): HTMLElement {
  const u = getUser()!;
  return h("header", { class: "topnav" },
    h("div", { class: "brand" }, "Aquifer · Super-Catalogue"),
    h("nav", {},
      ...NAV.map(([href, label]) =>
        h("a", { href, class: path.split("/")[1] === href.slice(2) ? "on" : "" }, label))),
    h("div", { class: "spacer" }),
    h("button", { class: "btn ghost", onclick: () => toggleTheme() }, "◐"),
    h("span", { class: "user" }, u.display_name, h("span", { class: "role" }, u.role)),
    h("button", { class: "btn ghost", onclick: () => signOut() }, "Sign out"));
}

function signOut() {
  logout();
  // encrypted seed: reloading re-locks the data (must re-enter the passphrase)
  if (isEncrypted()) location.reload();
  else location.hash = "/login";
}

function toggleTheme() {
  const r = document.documentElement;
  const cur = r.getAttribute("data-theme") ||
    (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  r.setAttribute("data-theme", cur === "dark" ? "light" : "dark");
}

function render() {
  const app = document.getElementById("app")!;
  const path = location.hash.slice(1) || "/catalogue";
  if (!getUser()) {
    if (path !== "/login") { location.hash = "/login"; return; }
    app.innerHTML = "";
    const outlet = h("main", { class: "auth" });
    app.append(outlet);
    loginScreen(outlet, {});
    return;
  }
  app.innerHTML = "";
  const outlet = h("main", { class: "outlet" });
  app.append(nav(path), outlet);
  const m = matchRoute(path) || matchRoute("/catalogue")!;
  m.fn(outlet, m.params);
}

function afterLoad() {
  const md = meta();
  document.title = `Aquifer Super-Catalogue · ${md.products.toLocaleString()} products`;
  addEventListener("hashchange", render);
  render();
}

async function boot() {
  const app = document.getElementById("app")!;
  if (isEncrypted()) {
    // gate on the passphrase; the DB stays encrypted until it's entered
    const outlet = h("main", { class: "auth" });
    app.innerHTML = "";
    app.append(outlet);
    unlockScreen(outlet, afterLoad);
    return;
  }
  app.textContent = "Loading catalogue…";
  try {
    await loadPlain();
  } catch (e) {
    app.textContent = "Failed to load database: " + (e as Error).message;
    return;
  }
  afterLoad();
}

boot();
