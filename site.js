// Mounts the Open Agentic Web browser runtime inside PantryGuard Desk.
// Enforces:
// 1. Custom human confirmation dialog for the irreversible `seal_safety_dossier` action.
// 2. Active Egress PII Guard before any cross-origin partner Consent Card opens.
import { App } from "./js/app.js";
import { scanOutboundForPii } from "./js/audit-engine.js";

export class AssistantMount {
  static GREETING =
    "I can audit food barcodes and ingredient labels against your private browser-local allergy profile, check live U.S. FDA food recalls, update your pantry watchlist, seal cryptographic safety dossiers, and ask RecallDesk about non-food recalls after you approve.";

  static DIALOGS = {
    seal_safety_dossier: {
      title: "Seal this cryptographic Pantry Safety Dossier?",
      sentence:
        "This signs a tamper-evident ECDSA P-256 + SHA-256 snapshot of your current pantry watchlist in this browser. Private household member names and medical notes are excluded.",
      confirm: "Seal & sign dossier",
      decline: "Don't seal yet",
    },
  };

  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;

      const needsKey =
        !booted.engine.mockLLM &&
        (!booted.engine.byokKey || booted.engine.byokKey === "demo");
      if (status) {
        status.textContent = needsKey
          ? "Zero-key workbench above is live now. To chat with the 2-agent assistant, add an Otari / OpenRouter / LLM key in AI model settings below."
          : "PantryGuard 2-agent assistant connected to this page.";
      }
      if (!needsKey) {
        AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      if (status) {
        status.textContent =
          "The AI assistant could not load. The zero-key food safety workbench above still works normally.";
      }
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = AssistantMount.GREETING;
    }
  }

  static async review(items) {
    let confirmed = false;
    const pageOrigin = new URL(document.URL).origin;
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(AssistantMount.DIALOGS, item.action)) {
          throw new Error(
            `Nothing ran. "${AssistantMount.DIALOGS[item.action].confirm}" needs its own confirmation, so ask the assistant to do that on its own.`
          );
        }
      }
    }
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && Object.hasOwn(AssistantMount.DIALOGS, items[0].action)) {
      const content = AssistantMount.dialogContent(items[0]);
      if (content.refusal) {
        throw new Error(content.refusal);
      }
      confirmed = await new Promise(AssistantMount.openDialog.bind(null, content));
    } else {
      confirmed = await AssistantMount.defaultReview(items);
    }
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  /**
   * Active Egress PII Guard + runtime Consent Card.
   * Refuses outbound cross-origin requests that accidentally contain emails, phone numbers,
   * or private household member names from the local sly_data vault.
   */
  static async consent(info) {
    const outboundText = `${info?.request || ""} ${info?.message || ""}`;
    const piiScan = scanOutboundForPii(outboundText, App.page.getPrivateNames());
    if (!piiScan.allowed) {
      console.warn("PantryGuard Egress PII Firewall blocked outbound peer request:", piiScan.violations);
      return "decline";
    }
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    AssistantMount.keepFocusInChat();
    return decision;
  }

  static focusConsentCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (!title) return;
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) {
      return;
    }
    title.tabIndex = -1;
    title.focus();
  }

  static dialogContent(item) {
    let details = {};
    try {
      details = AssistantMount.reviewDetails(item.action, item.arguments) || {};
    } catch (error) {
      console.error("Could not add details to the confirmation dialog", error);
    }
    return {
      ...AssistantMount.DIALOGS[item.action],
      details,
      refusal: details.refusal,
      exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
    };
  }

  static reviewDetails(action, args) {
    if (action === "seal_safety_dossier") {
      const check = App.page.checkSealDossier(args);
      if (!check.ok) {
        return { refusal: check.reason };
      }
      return {
        "Dossier Title": check.title,
        "Watchlist Items": `${check.itemCount} item(s) (${check.flaggedCount} flagged)`,
        "Active Allergen Filters": check.allergenProfile,
        "Items Snapshot": check.itemsSummary,
        "Watchlist Version": `v${check.version}`,
        "Signature Algorithm": "ECDSA P-256 + SHA-256 Hash Chain (browser-local)",
      };
    }
    return {};
  }

  static openDialog(content, resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    dialog.setAttribute("aria-labelledby", "assistant-review-title");
    const heading = document.createElement("h2");
    heading.id = "assistant-review-title";
    heading.textContent = content.title;
    heading.tabIndex = -1;
    heading.autofocus = true;
    const sentence = document.createElement("p");
    sentence.textContent = content.sentence;
    dialog.append(heading, sentence);

    const entries = Object.entries(content.details);
    if (entries.length) {
      const list = document.createElement("dl");
      for (const [label, value] of entries) {
        const dt = document.createElement("dt");
        dt.textContent = label;
        const dd = document.createElement("dd");
        dd.textContent = String(value);
        list.append(dt, dd);
      }
      dialog.append(list);
    }

    const exact = document.createElement("details");
    const exactLabel = document.createElement("summary");
    exactLabel.textContent = "Technical details";
    const exactText = document.createElement("pre");
    exactText.textContent = content.exact;
    exact.append(exactLabel, exactText);
    dialog.append(exact);

    const buttons = document.createElement("div");
    buttons.className = "assistant-review-buttons";
    const confirmBtn = document.createElement("button");
    confirmBtn.type = "button";
    confirmBtn.className = "primary";
    confirmBtn.textContent = content.confirm;
    const declineBtn = document.createElement("button");
    declineBtn.type = "button";
    declineBtn.textContent = content.decline;
    buttons.append(declineBtn, confirmBtn);
    dialog.append(buttons);

    let done = false;
    const finish = (accepted) => {
      if (done) return;
      done = true;
      dialog.close();
      dialog.remove();
      resolve(accepted);
    };
    confirmBtn.addEventListener("click", () => finish(true));
    declineBtn.addEventListener("click", () => finish(false));
    dialog.addEventListener("cancel", (e) => {
      e.preventDefault();
      finish(false);
    });
    document.body.append(dialog);
    dialog.showModal();
  }

  static keepFocusInChat() {
    const input = document.querySelector("#ns-in");
    if (input) input.focus();
  }
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => AssistantMount.start());
  } else {
    AssistantMount.start();
  }
}
