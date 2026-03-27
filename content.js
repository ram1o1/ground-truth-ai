/**
 * GroundTruth AI — Content Script
 *
 * Runs on AI chatbot pages (ChatGPT, Claude, Gemini).
 * Intercepts /docs commands and injects fetched documentation.
 */

(function () {
  "use strict";

  let isProcessing = false;

  // ── Toast Notifications ────────────────────────────────────────────

  function showToast(message, type = "info") {
    const existing = document.getElementById("groundtruth-toast");
    if (existing) existing.remove();

    const toast = document.createElement("div");
    toast.id = "groundtruth-toast";

    const backgrounds = {
      info: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
      success: "linear-gradient(135deg, #11998e 0%, #38ef7d 100%)",
      error: "linear-gradient(135deg, #eb3349 0%, #f45c43 100%)",
      loading: "linear-gradient(135deg, #f093fb 0%, #f5576c 100%)"
    };

    toast.style.cssText = `
      position: fixed; bottom: 24px; right: 24px;
      padding: 14px 24px; background: ${backgrounds[type] || backgrounds.info};
      color: #fff; font-family: 'Inter', 'Segoe UI', system-ui, sans-serif;
      font-size: 14px; font-weight: 500; border-radius: 12px;
      box-shadow: 0 8px 32px rgba(0,0,0,0.3);
      z-index: 999999; display: flex; align-items: center; gap: 10px;
      backdrop-filter: blur(10px); max-width: 420px; line-height: 1.4;
      animation: groundtruth-slide-in 0.3s cubic-bezier(0.16, 1, 0.3, 1);
    `;

    if (!document.getElementById("groundtruth-styles")) {
      const styles = document.createElement("style");
      styles.id = "groundtruth-styles";
      styles.textContent = `
        @keyframes groundtruth-slide-in {
          from { opacity: 0; transform: translateY(16px) scale(0.95); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes groundtruth-slide-out {
          from { opacity: 1; transform: translateY(0) scale(1); }
          to { opacity: 0; transform: translateY(16px) scale(0.95); }
        }
        @keyframes groundtruth-pulse {
          0%, 100% { opacity: 1; } 50% { opacity: 0.5; }
        }
      `;
      document.head.appendChild(styles);
    }

    const icons = { loading: "⏳", success: "✅", error: "❌", info: "📚" };
    const pulseStyle = type === "loading" ? "animation: groundtruth-pulse 1.5s ease-in-out infinite;" : "";
    toast.innerHTML = `<span style="${pulseStyle}">${icons[type]}</span> ${message}`;
    document.body.appendChild(toast);

    if (type !== "loading") {
      setTimeout(() => {
        toast.style.animation = "groundtruth-slide-out 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards";
        setTimeout(() => toast.remove(), 300);
      }, 4000);
    }

    return toast;
  }

  // ── Chat Input Discovery ───────────────────────────────────────────

  function findChatInput() {
    const selectors = [
      "#prompt-textarea",                                        // ChatGPT
      'div[contenteditable="true"].ProseMirror',                 // Claude
      'div[contenteditable="true"][aria-label*="message"]',      // Claude alt
      'div[contenteditable="true"][aria-label*="prompt"]',       // Gemini
      'rich-textarea div[contenteditable="true"]',               // Gemini alt
      'div[contenteditable="true"][role="textbox"]',             // Generic
      'textarea[placeholder*="Message"]',                        // Generic
      'textarea[placeholder*="Ask"]',                            // Generic
      'div[contenteditable="true"]'                              // Fallback
    ];

    for (const selector of selectors) {
      const el = document.querySelector(selector);
      if (el && el.getBoundingClientRect().width > 0) return el;
    }
    return null;
  }

  // ── Input Text Management ──────────────────────────────────────────

  function getInputText(el) {
    if (el.tagName === "TEXTAREA" || el.tagName === "INPUT") return el.value;
    return el.innerText || el.textContent || "";
  }

  function setInputText(el, text) {
    if (el.tagName === "TEXTAREA" || el.tagName === "INPUT") {
      const setter = Object.getOwnPropertyDescriptor(
        window.HTMLTextAreaElement.prototype, "value"
      )?.set || Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype, "value"
      )?.set;
      setter ? setter.call(el, text) : (el.value = text);
    } else {
      el.focus();
      el.innerHTML = "";
      text.split("\n").forEach(line => {
        const p = document.createElement("p");
        p.textContent = line || "\u200B";
        el.appendChild(p);
      });
    }

    // Dispatch synthetic events to sync React's internal state
    el.dispatchEvent(new Event("input", { bubbles: true, cancelable: true }));
    el.dispatchEvent(new InputEvent("input", {
      bubbles: true, cancelable: true, inputType: "insertText", data: null
    }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.focus();

    // Move cursor to end
    requestAnimationFrame(() => {
      const sel = window.getSelection();
      if (sel && el.childNodes.length > 0) {
        const range = document.createRange();
        range.selectNodeContents(el);
        range.collapse(false);
        sel.removeAllRanges();
        sel.addRange(range);
      }
    });
  }

  // ── Command Processing ─────────────────────────────────────────────

  async function processDocsCommand(inputEl, frameworkKey, query) {
    if (isProcessing) return;
    isProcessing = true;

    const loadingToast = showToast(
      `Fetching ${frameworkKey} docs for "<strong>${query}</strong>"...`, "loading"
    );

    try {
      const response = await chrome.runtime.sendMessage({
        action: "FETCH_DOCS",
        frameworkKey,
        query
      });

      if (loadingToast) loadingToast.remove();

      if (response?.success) {
        setInputText(inputEl, response.prompt);
        showToast(`Injected ${response.frameworkName} docs: <strong>${response.title}</strong>`, "success");
      } else {
        showToast(`Error: ${response?.error || "Unknown error"}`, "error");
      }
    } catch (error) {
      if (loadingToast) loadingToast.remove();
      showToast(`Connection error: ${error.message}`, "error");
    } finally {
      isProcessing = false;
    }
  }

  // ── Event Interception ─────────────────────────────────────────────

  function handleKeyDown(event) {
    if (event.key !== "Enter" || event.shiftKey || isProcessing) return;

    const inputEl = findChatInput();
    if (!inputEl) return;

    const text = getInputText(inputEl).trim();
    const match = text.match(COMMAND_REGEX);

    if (match) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      processDocsCommand(inputEl, match[1], match[2]);
    }
  }

  // ── Init ───────────────────────────────────────────────────────────

  document.addEventListener("keydown", handleKeyDown, { capture: true });
  console.log("[GroundTruth] 🚀 Loaded. Usage: /docs react <query>");
})();
