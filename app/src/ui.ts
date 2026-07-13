// Tiny DOM helpers — no framework, no classes.

export function h(tag: string, attrs: Record<string, any> = {}, ...children: any[]): HTMLElement {
  const e = document.createElement(tag);
  for (const k in attrs) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "html") e.innerHTML = v;
    else if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2).toLowerCase(), v);
    else e.setAttribute(k, v === true ? "" : String(v));
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return e;
}

export const txt = (s: any) => (s == null ? "" : String(s));

export function table(headers: string[], rows: any[][], onRow?: (i: number) => void): HTMLElement {
  const thead = h("thead", {}, h("tr", {}, ...headers.map((x) => h("th", {}, x))));
  const tbody = h(
    "tbody", {},
    ...rows.map((r, i) => {
      const tr = h("tr", {}, ...r.map((c) => h("td", {}, c instanceof Node ? c : txt(c))));
      if (onRow) { tr.style.cursor = "pointer"; tr.onclick = () => onRow(i); }
      return tr;
    })
  );
  return h("table", { class: "grid" }, thead, tbody);
}

export function pct(v: any): string {
  return v == null ? "—" : Math.round(Number(v) * 100) + "%";
}

export function badge(text: string, kind = "muted"): HTMLElement {
  return h("span", { class: `badge ${kind}` }, text);
}

export function scoreBar(v: number | null): HTMLElement {
  const p = v == null ? 0 : Math.max(0, Math.min(1, v));
  const kind = p >= 0.9 ? "good" : p >= 0.6 ? "warn" : p > 0 ? "serious" : "crit";
  return h("div", { class: "sbar" },
    h("div", { class: `sbar-fill ${kind}`, style: `width:${p * 100}%` }),
    h("span", { class: "sbar-label" }, v == null ? "—" : v.toFixed(2)));
}
