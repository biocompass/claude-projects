/**
 * Client-Side Analytics Tracker
 * Tracks: searches, study views, form steps, conversions
 * Sends data to backend; also stores locally for continuity
 */

class AnalyticsTracker {
  constructor() {
    this.sessionId = sessionStorage.getItem("cs_session_id") || crypto.randomUUID();
    this.events = [];
    this.startTime = Date.now();
    this.init();
  }

  init() {
    this.trackEvent("page_view", { path: window.location.pathname });

    // Track scroll depth
    let maxScroll = 0;
    window.addEventListener("scroll", () => {
      const scrollPct = Math.round(
        (window.scrollY / (document.body.scrollHeight - window.innerHeight)) * 100
      );
      if (scrollPct > maxScroll) {
        maxScroll = scrollPct;
        if (maxScroll % 25 === 0) {
          this.trackEvent("scroll_depth", { depth: maxScroll });
        }
      }
    });

    // Track time on page
    window.addEventListener("beforeunload", () => {
      const timeOnPage = Math.round((Date.now() - this.startTime) / 1000);
      this.trackEvent("session_end", { timeOnPageSec: timeOnPage });
    });
  }

  trackEvent(name, data = {}) {
    const event = {
      sessionId: this.sessionId,
      event: name,
      data,
      timestamp: Date.now(),
      url: window.location.pathname,
    };
    this.events.push(event);

    // Fire-and-forget to backend (non-critical)
    this.sendEvent(event).catch(() => {});
  }

  trackSearch(query) {
    this.trackEvent("chat_search", { query: query.slice(0, 200) });
  }

  trackMatch(studyIds) {
    this.trackEvent("case_study_matched", { studyIds, count: studyIds.length });
  }

  trackStudyClick(studyId, source) {
    this.trackEvent("case_study_clicked", { studyId, source });
  }

  trackDiscoveryStep(field, value) {
    this.trackEvent("discovery_step", { field, valueLength: String(value).length });
  }

  async sendEvent(event) {
    // Lightweight — uses sendBeacon when available
    const payload = JSON.stringify(event);
    if (navigator.sendBeacon) {
      navigator.sendBeacon("/api/analytics/event", payload);
    }
    // Non-blocking, non-critical — no await
  }

  getSessionSummary() {
    return {
      sessionId: this.sessionId,
      eventCount: this.events.length,
      timeOnPageSec: Math.round((Date.now() - this.startTime) / 1000),
      events: this.events,
    };
  }
}

// Case Studies Grid Manager — handles highlight, scroll, filtering
class CaseStudiesGrid {
  constructor() {
    this.container = document.getElementById("studies-grid");
    this.allStudies = [];
    this.currentHighlights = [];
    this.init();
  }

  async init() {
    try {
      const res = await fetch(`${window.API_BASE || ""}/api/case-studies`);
      const data = await res.json();
      this.allStudies = data.studies || [];
      this.renderStudies(this.allStudies);
    } catch (e) {
      console.warn("[Grid] Failed to load studies:", e);
      this.renderError();
    }
  }

  renderStudies(studies) {
    if (!this.container) return;
    this.container.innerHTML = studies
      .map((s) => this.buildCard(s))
      .join("");

    // Bind card clicks
    this.container.querySelectorAll(".study-card").forEach((card) => {
      card.addEventListener("click", () => {
        const id = card.dataset.id;
        const url = card.dataset.url;
        if (url && url !== "#") {
          window.open(url, "_blank", "noopener");
        }
        window.analyticsTracker?.trackStudyClick(id, "grid_card");
      });
    });
  }

  buildCard(study) {
    const tagsHtml = (study.tags || [])
      .slice(0, 3)
      .map((t) => `<span class="tag">${this.esc(t)}</span>`)
      .join("");

    return `
      <div class="study-card" data-id="${this.esc(study.id)}" data-url="${this.esc(study.caseStudyUrl || '#')}">
        <img
          class="study-card-thumbnail"
          src="${this.esc(study.thumbnailUrl || `https://placehold.co/600x400/4F46E5/white?text=${encodeURIComponent(study.name)}`)}"
          alt="${this.esc(study.name)}"
          loading="lazy"
          onerror="this.src='https://placehold.co/600x400/1e1e2e/6366f1?text=Case+Study'"
        >
        <div class="study-card-body">
          <div class="study-card-industry">${this.esc(study.industry)}</div>
          <h3 class="study-card-title">${this.esc(study.name)}</h3>
          <p class="study-card-challenge">${this.esc(study.challenge)}</p>
        </div>
        <div class="study-card-footer">
          <div class="study-card-tags">${tagsHtml}</div>
          <span class="study-card-cta">View study →</span>
        </div>
      </div>
    `;
  }

  highlightStudies(ids) {
    if (!ids || ids.length === 0) return;
    this.currentHighlights = ids;

    // Remove previous highlights
    this.container?.querySelectorAll(".study-card").forEach((card) => {
      card.classList.remove("highlighted");
      card.querySelector(".ai-match-banner")?.remove();
    });

    // Add new highlights
    ids.forEach((id, i) => {
      const card = this.container?.querySelector(`[data-id="${id}"]`);
      if (!card) return;
      card.classList.add("highlighted");

      const banner = document.createElement("div");
      banner.className = "ai-match-banner";
      banner.textContent = `#${i + 1} AI Match`;
      card.appendChild(banner);
    });

    // Scroll to first match
    if (ids[0]) {
      setTimeout(() => this.scrollToStudy(ids[0]), 200);
    }

    // Show toast
    this.showToast(`✨ ${ids.length} matching case ${ids.length === 1 ? "study" : "studies"} found`, "info");
  }

  scrollToStudy(id) {
    const card = this.container?.querySelector(`[data-id="${id}"]`);
    if (card) {
      card.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  renderError() {
    if (this.container) {
      this.container.innerHTML = `
        <div style="grid-column:1/-1;text-align:center;padding:60px;color:var(--text-muted);">
          <p>Case studies couldn't be loaded. Please refresh the page.</p>
        </div>
      `;
    }
  }

  showToast(message, type = "info") {
    const container =
      document.getElementById("toast-container") ||
      (() => {
        const el = document.createElement("div");
        el.id = "toast-container";
        el.className = "toast-container";
        document.body.appendChild(el);
        return el;
      })();

    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateX(20px)";
      toast.style.transition = "all 0.3s";
      setTimeout(() => toast.remove(), 300);
    }, 3500);
  }

  esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
}

document.addEventListener("DOMContentLoaded", () => {
  window.analyticsTracker = new AnalyticsTracker();
  window.caseStudiesGrid = new CaseStudiesGrid();
});
