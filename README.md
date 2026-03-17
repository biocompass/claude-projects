# AI Case Study Agent

An AI-powered conversational agent that matches visitors with the most relevant project case studies from your Webflow CMS. Built with Claude claude-opus-4-6 (adaptive thinking + streaming).

## What it does

- **Conversational AI search** — Chat with "Alex AI" to describe your challenge; the AI finds matching case studies in real time
- **Webflow CMS integration** — Fetches your case studies from the Webflow Data API with 10-minute caching
- **Discovery journey funnel** — 6-step interactive form (industry → challenge → budget → timeline → goals → contact) that feeds the AI for precise matching
- **Session journey tracking** — SQLite database logs every search, match, and discovery step per session
- **Analytics dashboard** — See search terms, stage breakdowns, and conversion metrics at `/api/analytics/dashboard`
- **Webflow-embeddable** — Drop-in embed snippets at `/embed.html`

## Tech Stack

| Layer | Technology |
|---|---|
| AI | Claude claude-opus-4-6 — adaptive thinking + SSE streaming |
| Backend | Node.js + Express + TypeScript |
| CMS | Webflow Data API v2 |
| Database | SQLite (better-sqlite3) |
| Frontend | Vanilla HTML/CSS/JS — Webflow-embeddable |

## Quick Start

```bash
cp .env.example .env   # Add your ANTHROPIC_API_KEY + Webflow credentials
npm install
npm run dev            # http://localhost:3000
```

## Environment Variables

```
ANTHROPIC_API_KEY=sk-ant-...          # Required
WEBFLOW_API_TOKEN=...                  # Optional (uses mock data if missing)
WEBFLOW_SITE_ID=...
WEBFLOW_COLLECTION_ID=...
PORT=3000
FRONTEND_ORIGIN=http://localhost:3000
DB_PATH=./data/agent.db
```

## Webflow CMS Setup

1. **Get API token**: Webflow Dashboard → Project Settings → Integrations → API Access
2. **Map fields**: Edit `FIELD_MAP` in `src/services/webflow.ts` to match your collection's field slugs
3. **Embed**: Visit `/embed.html` for copy-paste snippets → paste into Webflow Site Settings → Custom Code → Footer

## API Endpoints

| Endpoint | Method | Description |
|---|---|---|
| `/api/chat` | POST | Stream AI chat (SSE) |
| `/api/chat/session` | POST | Create/get session |
| `/api/case-studies` | GET | All case studies |
| `/api/case-studies/match` | POST | AI match for session |
| `/api/discovery/step` | POST | Submit form step |
| `/api/analytics/dashboard` | GET | Aggregate stats |
| `/api/analytics/session/:id` | GET | Session journey |
| `/api/health` | GET | Health check |

## Architecture

```
src/
├── server.ts              Express + static files
├── routes/                chat, case-studies, discovery, analytics
└── services/
    ├── claude.ts          Claude API (streaming + AI matching)
    ├── webflow.ts         Webflow CMS API + mock fallback
    └── db.ts              SQLite session/event store

public/
├── index.html             Main demo page
├── embed.html             Webflow embed snippets
├── css/main.css           Dark glassmorphism styles
└── js/                    chat.js, discovery.js, analytics.js
```