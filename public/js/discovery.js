/**
 * Discovery Journey Form — Multi-step interactive funnel
 * Tracks: industry, challenge, budget, timeline, goals, contact
 */

const STEPS = [
  {
    id: "industry",
    emoji: "🏢",
    title: "What's your industry?",
    subtitle: "This helps us find the most relevant case studies for your sector.",
    type: "options",
    options: [
      { value: "SaaS / Technology", icon: "💻", label: "SaaS / Tech" },
      { value: "E-Commerce / Retail", icon: "🛍️", label: "E-Commerce" },
      { value: "Healthcare", icon: "🏥", label: "Healthcare" },
      { value: "Financial Services / FinTech", icon: "💳", label: "FinTech" },
      { value: "Professional Services", icon: "📊", label: "Consulting" },
      { value: "Education", icon: "🎓", label: "EdTech" },
      { value: "Logistics / Supply Chain", icon: "📦", label: "Logistics" },
      { value: "Non-Profit", icon: "❤️", label: "Non-Profit" },
    ],
  },
  {
    id: "challenge",
    emoji: "🎯",
    title: "What's your main challenge?",
    subtitle: "Tell us what you're trying to solve. Be as specific as you like.",
    type: "textarea",
    placeholder: "E.g. Our mobile conversion rate is too low, and we're losing customers at checkout...",
  },
  {
    id: "budget",
    emoji: "💰",
    title: "What's your project budget?",
    subtitle: "This helps us show case studies with similar scope and investment.",
    type: "options",
    options: [
      { value: "Under $25k", icon: "💵", label: "Under $25k" },
      { value: "$25k–$75k", icon: "💰", label: "$25k–$75k" },
      { value: "$75k–$200k", icon: "💎", label: "$75k–$200k" },
      { value: "$200k+", icon: "🏆", label: "$200k+" },
    ],
  },
  {
    id: "timeline",
    emoji: "📅",
    title: "What's your timeline?",
    subtitle: "When are you hoping to see results?",
    type: "options",
    options: [
      { value: "ASAP (1-3 months)", icon: "⚡", label: "ASAP (1-3mo)" },
      { value: "3-6 months", icon: "🚀", label: "3-6 months" },
      { value: "6-12 months", icon: "📈", label: "6-12 months" },
      { value: "12+ months", icon: "🌱", label: "12+ months" },
    ],
  },
  {
    id: "goals",
    emoji: "🚀",
    title: "What does success look like?",
    subtitle: "Describe your ideal outcome — what metric or milestone would make this a win?",
    type: "textarea",
    placeholder: "E.g. Triple our MRR to $500k, reduce churn below 2%, launch in App Store by Q3...",
  },
  {
    id: "contact",
    emoji: "✨",
    title: "Get your personalized match",
    subtitle: "Enter your details and we'll send you a curated case study report + schedule a discovery call.",
    type: "contact",
  },
];

class DiscoveryForm {
  constructor() {
    this.currentStep = 0;
    this.data = {};
    this.selectedOption = null;
    this.sessionId = sessionStorage.getItem("cs_session_id") || crypto.randomUUID();

    this.els = {
      overlay: document.getElementById("discovery-overlay"),
      modal: document.getElementById("discovery-modal"),
      closeBtn: document.getElementById("discovery-close"),
      progressFill: document.getElementById("discovery-progress-fill"),
      progressLabel: document.getElementById("discovery-progress-label"),
      stepContainer: document.getElementById("discovery-steps"),
      prevBtn: document.getElementById("discovery-prev"),
      nextBtn: document.getElementById("discovery-next"),
      results: document.getElementById("discovery-results"),
    };

    this.init();
  }

  init() {
    this.els.closeBtn?.addEventListener("click", () => this.close());
    this.els.overlay?.addEventListener("click", (e) => {
      if (e.target === this.els.overlay) this.close();
    });
    this.els.prevBtn?.addEventListener("click", () => this.prevStep());
    this.els.nextBtn?.addEventListener("click", () => this.nextStep());

    this.renderStep(0);
  }

  open() {
    this.els.overlay?.classList.add("open");
    document.body.style.overflow = "hidden";
    window.analyticsTracker?.trackEvent("discovery_form_opened");
  }

  close() {
    this.els.overlay?.classList.remove("open");
    document.body.style.overflow = "";
  }

  renderStep(index) {
    const step = STEPS[index];
    if (!step) return;

    const totalSteps = STEPS.length;
    const progress = Math.round(((index) / totalSteps) * 100);
    if (this.els.progressFill) this.els.progressFill.style.width = progress + "%";
    if (this.els.progressLabel)
      this.els.progressLabel.textContent = `Step ${index + 1} of ${totalSteps}`;

    // Update nav buttons
    if (this.els.prevBtn) {
      this.els.prevBtn.style.display = index === 0 ? "none" : "flex";
    }
    if (this.els.nextBtn) {
      this.els.nextBtn.textContent =
        index === STEPS.length - 1 ? "Get My Matches ✨" : "Continue →";
    }

    // Render content
    if (!this.els.stepContainer) return;
    this.els.stepContainer.innerHTML = this.buildStepHTML(step, index);

    // Bind interactions for this step
    this.bindStepEvents(step, index);
    this.selectedOption = this.data[step.id] || null;
    this.syncSelectedOption(step);
  }

  buildStepHTML(step, index) {
    let inputHTML = "";

    if (step.type === "options") {
      const cols = step.options.length > 4 ? 4 : 2;
      inputHTML = `
        <div class="discovery-options" style="grid-template-columns: repeat(${Math.min(cols, step.options.length > 4 ? 4 : 2)}, 1fr)">
          ${step.options
            .map(
              (opt) => `
            <div class="discovery-option" data-value="${this.escapeAttr(opt.value)}">
              <div class="discovery-option-icon">${opt.icon}</div>
              <div class="discovery-option-label">${this.escapeHtml(opt.label)}</div>
            </div>
          `
            )
            .join("")}
        </div>
      `;
    } else if (step.type === "textarea") {
      inputHTML = `
        <div class="form-group">
          <textarea
            class="form-textarea"
            id="step-textarea-${index}"
            placeholder="${this.escapeAttr(step.placeholder || "")}"
            rows="4"
          >${this.escapeHtml(this.data[step.id] || "")}</textarea>
        </div>
      `;
    } else if (step.type === "contact") {
      inputHTML = `
        <div class="form-group">
          <label class="form-label" for="contact-name">Your name</label>
          <input type="text" class="form-input" id="contact-name" placeholder="Jane Smith" value="${this.escapeAttr(this.data.name || "")}">
        </div>
        <div class="form-group">
          <label class="form-label" for="contact-email">Work email *</label>
          <input type="email" class="form-input" id="contact-email" placeholder="jane@company.com" value="${this.escapeAttr(this.data.email || "")}" required>
        </div>
        <div class="form-group">
          <label class="form-label" for="contact-company">Company</label>
          <input type="text" class="form-input" id="contact-company" placeholder="Acme Inc." value="${this.escapeAttr(this.data.company || "")}">
        </div>
      `;
    }

    return `
      <div class="discovery-step active" data-step="${index}">
        <span class="discovery-step-emoji">${step.emoji}</span>
        <h3 class="discovery-step-title">${this.escapeHtml(step.title)}</h3>
        <p class="discovery-step-subtitle">${this.escapeHtml(step.subtitle)}</p>
        ${inputHTML}
      </div>
    `;
  }

  bindStepEvents(step, index) {
    if (step.type === "options") {
      const options = this.els.stepContainer?.querySelectorAll(".discovery-option");
      options?.forEach((opt) => {
        opt.addEventListener("click", () => {
          options.forEach((o) => o.classList.remove("selected"));
          opt.classList.add("selected");
          this.selectedOption = opt.dataset.value;
          this.data[step.id] = this.selectedOption;
          // Auto-advance for option selections
          setTimeout(() => this.nextStep(), 300);
        });
      });
    }
  }

  syncSelectedOption(step) {
    if (step.type !== "options" || !this.data[step.id]) return;
    const options = this.els.stepContainer?.querySelectorAll(".discovery-option");
    options?.forEach((opt) => {
      if (opt.dataset.value === this.data[step.id]) {
        opt.classList.add("selected");
      }
    });
  }

  getCurrentValue() {
    const step = STEPS[this.currentStep];
    if (!step) return null;

    if (step.type === "options") {
      return this.selectedOption || this.data[step.id] || null;
    } else if (step.type === "textarea") {
      const ta = document.getElementById(`step-textarea-${this.currentStep}`);
      return ta?.value.trim() || null;
    } else if (step.type === "contact") {
      const name = document.getElementById("contact-name")?.value.trim();
      const email = document.getElementById("contact-email")?.value.trim();
      const company = document.getElementById("contact-company")?.value.trim();
      if (!email) return null;
      this.data.name = name;
      this.data.email = email;
      this.data.company = company;
      return email; // Use email as the "value"
    }
    return null;
  }

  async nextStep() {
    const step = STEPS[this.currentStep];
    const value = this.getCurrentValue();

    if (!value && step.type !== "options") {
      this.showError("Please fill in this field to continue.");
      return;
    }

    // Save value
    if (value && step.type !== "contact") {
      this.data[step.id] = value;
    }

    // Send to server
    if (step.id !== "contact") {
      this.saveStep(step.id, value || "");
    } else {
      this.saveContact();
    }

    if (this.currentStep < STEPS.length - 1) {
      this.currentStep++;
      this.renderStep(this.currentStep);
    } else {
      // All steps done — show results
      await this.showResults();
    }
  }

  prevStep() {
    if (this.currentStep > 0) {
      this.currentStep--;
      this.renderStep(this.currentStep);
    }
  }

  async saveStep(field, value) {
    try {
      await fetch(`${window.API_BASE || ""}/api/discovery/step`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: this.sessionId, field, value }),
      });

      // Sync with chat widget session
      window.analyticsTracker?.trackDiscoveryStep(field, value);
    } catch (e) {
      console.warn("[Discovery] Step save failed:", e);
    }
  }

  async saveContact() {
    try {
      await fetch(`${window.API_BASE || ""}/api/discovery/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: this.sessionId,
          data: {
            name: this.data.name,
            email: this.data.email,
            company: this.data.company,
          },
        }),
      });
    } catch (e) {
      console.warn("[Discovery] Contact save failed:", e);
    }
  }

  async showResults() {
    // Update progress to 100%
    if (this.els.progressFill) this.els.progressFill.style.width = "100%";
    if (this.els.progressLabel) this.els.progressLabel.textContent = "Complete! ✨";

    if (this.els.stepContainer) {
      this.els.stepContainer.innerHTML = `
        <div class="discovery-step active">
          <span class="discovery-step-emoji">🎯</span>
          <h3 class="discovery-step-title">Finding your perfect matches...</h3>
          <p class="discovery-step-subtitle">Our AI is analyzing your profile against all case studies.</p>
          <div class="skeleton" style="height: 80px; margin-top: 20px;"></div>
          <div class="skeleton" style="height: 80px; margin-top: 10px;"></div>
          <div class="skeleton" style="height: 80px; margin-top: 10px;"></div>
        </div>
      `;
    }

    if (this.els.nextBtn) this.els.nextBtn.style.display = "none";
    if (this.els.prevBtn) this.els.prevBtn.style.display = "none";

    try {
      const res = await fetch(`${window.API_BASE || ""}/api/case-studies/match`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: this.sessionId }),
      });

      const data = await res.json();
      const matches = data.studies || [];
      const explanations = data.explanations || {};

      if (this.els.stepContainer) {
        this.els.stepContainer.innerHTML = `
          <div class="discovery-step active">
            <span class="discovery-step-emoji">🎉</span>
            <h3 class="discovery-step-title">Your top matches</h3>
            <p class="discovery-step-subtitle">Based on your profile, here are the most relevant case studies for you:</p>
            <div id="discovery-match-list"></div>
          </div>
        `;

        const list = document.getElementById("discovery-match-list");
        matches.forEach((study, i) => {
          const item = document.createElement("a");
          item.className = "result-study-item";
          item.href = study.caseStudyUrl || "#";
          item.target = study.caseStudyUrl ? "_blank" : "_self";
          item.rel = "noopener";
          item.innerHTML = `
            <div class="result-study-rank">${i + 1}</div>
            <div class="result-study-info">
              <div class="result-study-name">${this.escapeHtml(study.name)}</div>
              <div class="result-study-industry">${this.escapeHtml(study.industry)}</div>
              ${explanations[study.id] ? `<div style="font-size:12px;color:var(--text-muted);margin-top:3px;">${this.escapeHtml(explanations[study.id])}</div>` : ""}
            </div>
            <span style="color:var(--accent-primary)">→</span>
          `;
          item.addEventListener("click", () => {
            window.caseStudiesGrid?.scrollToStudy(study.id);
            window.analyticsTracker?.trackStudyClick(study.id, "discovery_result");
          });
          list?.appendChild(item);
        });

        // Send summary message to chat
        if (matches.length > 0 && window.chatWidget) {
          const summaryMsg = `I've just run a full analysis of your profile! 🎯\n\nYour top matches are:\n${matches.map((s, i) => `${i + 1}. **${s.name}** — ${s.industry}`).join("\n")}\n\nScroll down to explore them, or click any card to read the full case study.`;
          window.chatWidget.appendMessage("assistant", summaryMsg);
          window.chatWidget.appendStudyChips(
            Array.from(window.chatWidget.els.messages.children).slice(-1)[0]?.id,
            matches.map((s) => s.id)
          );
          window.caseStudiesGrid?.highlightStudies(matches.map((s) => s.id));
          if (!window.chatWidget.isOpen) window.chatWidget.open();
        }

        window.analyticsTracker?.trackEvent("discovery_completed", {
          matchCount: matches.length,
        });
      }
    } catch (err) {
      console.error("[Discovery] Match fetch failed:", err);
      if (this.els.stepContainer) {
        this.els.stepContainer.innerHTML = `
          <div class="discovery-step active">
            <span class="discovery-step-emoji">😅</span>
            <h3 class="discovery-step-title">Something went wrong</h3>
            <p class="discovery-step-subtitle">We couldn't load your matches right now. Please try refreshing.</p>
          </div>
        `;
      }
    }
  }

  showError(message) {
    const existing = document.querySelector(".discovery-error");
    existing?.remove();

    const el = document.createElement("p");
    el.className = "discovery-error";
    el.style.cssText = "color: #fca5a5; font-size: 13px; margin-top: -12px; margin-bottom: 12px;";
    el.textContent = message;
    this.els.stepContainer?.querySelector(".discovery-step")?.appendChild(el);
    setTimeout(() => el.remove(), 3000);
  }

  escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  escapeAttr(str) {
    return String(str || "").replace(/"/g, "&quot;");
  }
}

document.addEventListener("DOMContentLoaded", () => {
  window.discoveryForm = new DiscoveryForm();
});
