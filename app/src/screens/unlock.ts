import { h } from "../ui";
import { unlock } from "../db";
import { enterAs } from "../actions";

// Shown only when the seed is encrypted. One passphrase unlocks the data; the
// name is for edit attribution. On success it hands control back via onDone().
export function unlockScreen(container: HTMLElement, onDone: () => void) {
  const err = h("div", { class: "err" });
  const pass = h("input", { type: "password", autocomplete: "current-password", "data-testid": "unlock-pass" }) as HTMLInputElement;
  const name = h("input", { type: "text", value: "Steward", "data-testid": "unlock-name" }) as HTMLInputElement;
  const btn = h("button", { class: "btn primary", type: "submit", style: "width:100%;margin-top:6px", "data-testid": "unlock-submit" }, "Unlock") as HTMLButtonElement;

  async function submit(e: Event) {
    e.preventDefault();
    err.textContent = "";
    btn.disabled = true;
    btn.textContent = "Decrypting…";
    const ok = await unlock(pass.value);
    if (!ok) {
      err.textContent = "Incorrect passphrase.";
      btn.disabled = false;
      btn.textContent = "Unlock";
      return;
    }
    enterAs(name.value);
    onDone();
  }

  container.innerHTML = "";
  container.append(
    h("form", { class: "box", onsubmit: submit },
      h("h1", {}, "🔒 Locked catalogue"),
      h("div", { class: "sub" }, "This dataset is encrypted at rest. Enter the passphrase to decrypt it in your browser."),
      h("div", { class: "field" }, h("label", {}, "Passphrase"), pass),
      h("div", { class: "field" }, h("label", {}, "Your name (for edit attribution)"), name),
      err, btn,
      h("div", { class: "hint" }, "Decryption happens locally — the passphrase is never sent anywhere."))
  );
  setTimeout(() => pass.focus(), 0);
}
