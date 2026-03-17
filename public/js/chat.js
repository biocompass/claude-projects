/**
 * AI Chat Widget — Core Logic
 * Handles: SSE streaming, message rendering, case study chips, suggestions
 */

const API_BASE = window.API_BASE || "";

class ChatWidget {
  constructor() {
    this.sessionId = this.getOrCreateSessionId();
    this.history = [];
    this.isStreaming = false;
    this.caseStudies = {}; // id -> study object (populated from API)
    this.isOpen = false;

    this.els = {
      trigger: document.getElementById("chat-trigger"),
      window: document.getElementById("chat-window"),
      messages: document.getElementById("chat-messages"),
      input: document.getElementById("chat-input"),
      sendBtn: document.getElementById("chat-send"),
      closeBtn: document.getElementById("chat-close"),
      suggestions: document.getElementById("chat-suggestions"),
      badge: document.getElementById("chat-badge"),
    };

    this.init();
  }

  getOrCreateSessionId() {
    let id = sessionStorage.getItem("cs_session_id");
    if (!id) {
      id = crypto.randomUUID();
      sessionStorage.setItem("cs_session_id", id);
    }
    return id;
  }

  async init() {
    // Register session with server
    try {
      const res = await fetch(`${API_BASE}/api/chat/session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: this.sessionId }),
      });
      const data = await res.json();
      this.sessionId = data.sessionId;
      sessionStorage.setItem("cs_session_id", this.sessionId);
    } catch (e) {
      console.warn("[Chat] Session init failed:", e);
    }

    // Load case studies for chip display
    try {
      const res = await fetch(`${API_BASE}/api/case-studies`);
      const data = await res.json();
      for (const s of data.studies || []) {
        this.caseStudies[s.id] = s;
      }
    } catch (e) {
      console.warn("[Chat] Could not load case studies:", e);
    }

    this.bindEvents();
    this.showWelcomeMessage();

    // Show badge after 3s to attract attention
    setTimeout(() => {
      if (!this.isOpen && this.els.badge) {
        this.els.badge.classList.remove("hidden");
      }
    }, 3000);
  }

  bindEvents() {
    this.els.trigger?.addEventListener("click", () => this.toggle());
    this.els.closeBtn?.addEventListener("click", () => this.close());

    this.els.sendBtn?.addEventListener("click", () => this.sendMessage());

    this.els.input?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        this.sendMessage();
      }
    });

    this.els.input?.addEventListener("input", () => {
      this.autoResizeInput();
    });

    // Suggestion chips
    this.els.suggestions?.addEventListener("click", (e) => {
      const chip = e.target.closest(".chat-suggestion");
      if (chip) {
        const text = chip.textContent.trim();
        this.els.input.value = text;
        this.sendMessage();
      }
    });
  }

  toggle() {
    this.isOpen ? this.close() : this.open();
  }

  open() {
    this.isOpen = true;
    this.els.trigger?.classList.add("open");
    this.els.window?.classList.add("open");
    this.els.trigger.textContent = "✕";
    if (this.els.badge) this.els.badge.classList.add("hidden");
    setTimeout(() => this.els.input?.focus(), 100);
    this.scrollToBottom();

    // Track open event
    window.analyticsTracker?.trackEvent("chat_opened");
  }

  close() {
    this.isOpen = false;
    this.els.trigger?.classList.remove("open");
    this.els.window?.classList.remove("open");
    this.els.trigger.textContent = "💬";
  }

  showWelcomeMessage() {
    const welcome = `Hi! I'm **Alex**, your AI discovery consultant 👋

I can help you find the most relevant case studies for your needs. Just tell me about your industry, the challenge you're facing, or what kind of results you're looking for.

What brings you here today?`;

    this.appendMessage("assistant", welcome);
    this.showSuggestions([
      "SaaS growth & retention",
      "E-commerce conversion",
      "Healthcare digital",
      "FinTech / mobile app",
      "B2B lead generation",
    ]);
  }

  async sendMessage() {
    const text = this.els.input?.value.trim();
    if (!text || this.isStreaming) return;

    this.els.input.value = "";
    this.autoResizeInput();
    this.hideSuggestions();

    // Add user message
    this.appendMessage("user", text);
    this.history.push({ role: "user", content: text });

    // Show typing indicator
    const typingId = this.showTyping();
    this.isStreaming = true;
    this.els.sendBtn.disabled = true;

    // Track search
    window.analyticsTracker?.trackSearch(text);

    try {
      const response = await fetch(`${API_BASE}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: this.sessionId,
          message: text,
          history: this.history.slice(-10), // Last 10 messages for context
        }),
      });

      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      this.removeTyping(typingId);
      const assistantMsgId = this.appendMessage("assistant", "", true);
      let fullText = "";
      let matchedStudyIds = [];

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const jsonStr = line.slice(6).trim();
          if (!jsonStr) continue;

          try {
            const chunk = JSON.parse(jsonStr);
            if (chunk.type === "text") {
              fullText += chunk.content;
              this.updateStreamingMessage(assistantMsgId, fullText);
            } else if (chunk.type === "case_studies") {
              matchedStudyIds = chunk.studyIds || [];
            } else if (chunk.type === "done") {
              break;
            } else if (chunk.type === "error") {
              throw new Error(chunk.error);
            }
          } catch (parseErr) {
            // Skip malformed JSON chunks
          }
        }
      }

      // Finalize message (remove CASE_STUDIES marker from display)
      const cleanText = fullText.replace(/\[CASE_STUDIES:.*?\]/gs, "").trim();
      this.updateStreamingMessage(assistantMsgId, cleanText, false);

      // Append case study chips if matches found
      if (matchedStudyIds.length > 0) {
        this.appendStudyChips(assistantMsgId, matchedStudyIds);
        window.caseStudiesGrid?.highlightStudies(matchedStudyIds);
        window.analyticsTracker?.trackMatch(matchedStudyIds);
      }

      // Add to history
      this.history.push({ role: "assistant", content: cleanText });

      // Show contextual suggestions after AI response
      this.showContextualSuggestions(cleanText, matchedStudyIds);

      // Trigger discovery form nudge after 3 messages
      if (this.history.filter((m) => m.role === "user").length === 3) {
        setTimeout(() => this.nudgeDiscoveryForm(), 1500);
      }
    } catch (err) {
      this.removeTyping(typingId);
      this.appendMessage(
        "assistant",
        "I'm having a moment — could you try again? 🙏"
      );
      console.error("[Chat] Stream error:", err);
    } finally {
      this.isStreaming = false;
      this.els.sendBtn.disabled = false;
    }
  }

  appendMessage(role, text, isStreaming = false) {
    const id = "msg-" + Date.now() + "-" + Math.random().toString(36).slice(2);
    const el = document.createElement("div");
    el.className = `chat-msg ${role}`;
    el.id = id;

    const bubble = document.createElement("div");
    bubble.className = "chat-bubble";
    bubble.innerHTML = this.renderMarkdown(text);
    if (isStreaming) bubble.setAttribute("data-streaming", "true");

    const time = document.createElement("div");
    time.className = "chat-msg-time";
    time.textContent = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });

    el.appendChild(bubble);
    el.appendChild(time);
    this.els.messages.appendChild(el);
    this.scrollToBottom();

    return id;
  }

  updateStreamingMessage(msgId, text, streaming = true) {
    const el = document.getElementById(msgId);
    if (!el) return;
    const bubble = el.querySelector(".chat-bubble");
    if (!bubble) return;
    bubble.innerHTML =
      this.renderMarkdown(text) + (streaming ? '<span class="cursor">▋</span>' : "");
    this.scrollToBottom();
  }

  appendStudyChips(afterMsgId, studyIds) {
    const studies = studyIds
      .map((id) => this.caseStudies[id])
      .filter(Boolean);
    if (!studies.length) return;

    const msgEl = document.getElementById(afterMsgId);
    if (!msgEl) return;

    const chipsContainer = document.createElement("div");
    chipsContainer.className = "chat-study-cards";

    for (const study of studies) {
      const chip = document.createElement("a");
      chip.className = "chat-study-chip";
      chip.href = study.caseStudyUrl || "#";
      chip.target = study.caseStudyUrl ? "_blank" : "_self";
      chip.rel = "noopener";
      chip.innerHTML = `
        <span class="chat-study-chip-icon">📂</span>
        <div class="chat-study-chip-info">
          <div class="chat-study-chip-name">${this.escapeHtml(study.name)}</div>
          <div class="chat-study-chip-industry">${this.escapeHtml(study.industry)}</div>
        </div>
        <span class="chat-study-chip-arrow">→</span>
      `;
      chip.addEventListener("click", (e) => {
        if (!study.caseStudyUrl || study.caseStudyUrl === "#") {
          e.preventDefault();
          window.caseStudiesGrid?.scrollToStudy(study.id);
        }
        window.analyticsTracker?.trackStudyClick(study.id, "chat_chip");
      });
      chipsContainer.appendChild(chip);
    }

    msgEl.appendChild(chipsContainer);
    this.scrollToBottom();
  }

  showTyping() {
    const id = "typing-" + Date.now();
    const el = document.createElement("div");
    el.className = "chat-msg assistant";
    el.id = id;
    el.innerHTML = `
      <div class="typing-indicator">
        <span class="typing-dot"></span>
        <span class="typing-dot"></span>
        <span class="typing-dot"></span>
      </div>
    `;
    this.els.messages.appendChild(el);
    this.scrollToBottom();
    return id;
  }

  removeTyping(id) {
    document.getElementById(id)?.remove();
  }

  showSuggestions(suggestions) {
    if (!this.els.suggestions) return;
    this.els.suggestions.innerHTML = suggestions
      .map((s) => `<button class="chat-suggestion">${this.escapeHtml(s)}</button>`)
      .join("");
    this.els.suggestions.classList.remove("hidden");
  }

  hideSuggestions() {
    this.els.suggestions?.classList.add("hidden");
  }

  showContextualSuggestions(aiText, matchedIds) {
    const suggestions = [];

    if (matchedIds.length > 0) {
      suggestions.push("Tell me more about the results");
      suggestions.push("What's the budget for these?");
      suggestions.push("How long did these projects take?");
    } else {
      suggestions.push("Show me e-commerce case studies");
      suggestions.push("Any healthcare examples?");
      suggestions.push("I'm in SaaS");
    }

    if (this.history.length > 4) {
      suggestions.push("Start my discovery assessment →");
    }

    this.showSuggestions(suggestions.slice(0, 4));
  }

  nudgeDiscoveryForm() {
    const el = document.createElement("div");
    el.className = "chat-msg assistant";
    el.innerHTML = `
      <div class="chat-bubble" style="background: linear-gradient(135deg, rgba(99,102,241,0.12), rgba(6,182,212,0.08)); border: 1px solid rgba(99,102,241,0.3);">
        <p>💡 Want even more precise matches? Take our <strong>2-minute Discovery Assessment</strong> — I'll use your answers to surface the most relevant case studies for your exact situation.</p>
      </div>
      <button class="btn btn-primary btn-sm" style="margin-top: 8px;" onclick="window.discoveryForm.open()">
        Start Discovery ✨
      </button>
    `;
    this.els.messages.appendChild(el);
    this.scrollToBottom();
  }

  scrollToBottom() {
    if (this.els.messages) {
      this.els.messages.scrollTop = this.els.messages.scrollHeight;
    }
  }

  autoResizeInput() {
    if (!this.els.input) return;
    this.els.input.style.height = "auto";
    this.els.input.style.height =
      Math.min(this.els.input.scrollHeight, 120) + "px";
  }

  renderMarkdown(text) {
    if (!text) return "";
    return text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.*?)\*/g, "<em>$1</em>")
      .replace(/`(.*?)`/g, "<code>$1</code>")
      .replace(/\n\n/g, "</p><p>")
      .replace(/\n/g, "<br>")
      .replace(/^/, "<p>")
      .replace(/$/, "</p>");
  }

  escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
}

// Initialize on DOM ready
document.addEventListener("DOMContentLoaded", () => {
  window.chatWidget = new ChatWidget();
});
