import { h } from "../ui";
import { login } from "../actions";

export function loginScreen(outlet: HTMLElement, _p: Record<string, string> = {}) {
  const err = h("div", { class: "err" });
  const user = h("input", { type: "text", value: "steward", autocomplete: "username", "data-testid": "login-user" }) as HTMLInputElement;
  const pass = h("input", { type: "password", value: "", autocomplete: "current-password", "data-testid": "login-pass" }) as HTMLInputElement;

  async function submit(e: Event) {
    e.preventDefault();
    err.textContent = "";
    const msg = await login(user.value.trim(), pass.value);
    if (msg) { err.textContent = msg; return; }
    location.hash = "/catalogue";
  }

  outlet.append(
    h("form", { class: "box", onsubmit: submit },
      h("h1", {}, "Sign in"),
      h("div", { class: "sub" }, "Identifies who authorizes matches and edits records."),
      h("div", { class: "field" }, h("label", {}, "Username"), user),
      h("div", { class: "field" }, h("label", {}, "Password"), pass),
      err,
      h("button", { class: "btn primary", type: "submit", style: "width:100%;margin-top:6px", "data-testid": "login-submit" }, "Sign in"),
      h("div", { class: "hint" }, "Demo logins: steward / aquifer  ·  viewer / viewer"))
  );
  setTimeout(() => pass.focus(), 0);
}
