# Krikbuzz Live

A real-time, mobile-first cricket match centre built with **React**, **Node.js (Express + `ws`)**, and **MongoDB (Mongoose)**, featuring an always-live demo match simulator, WebSocket gap-free reconnect replay, over predictions with a live leaderboard, moderated fan chat, and grounded AI commentary & Q&A.

See [ARCHITECTURE.md](./ARCHITECTURE.md) for system diagrams, data models, AI guardrails, and 100k-fan scaling trade-offs.

---

## Setup

### Prerequisites
- **Node.js** 20+ (verified on v22)
- **MongoDB** (optional — if `MONGO_URI` in `.env` is left blank, the server automatically runs an embedded local MongoDB instance via `mongodb-memory-server` persisted to `.data/mongo`)
- **Redis** (optional — set `REDIS_URL` to enable Redis Pub/Sub across multiple server instances; falls back to an in-process `EventEmitter` when unset)

### Local Development
```bash
npm --prefix backend install
npm --prefix frontend install
cp .env.example .env
npm run dev
```
- **Web App (React PWA)**: `http://localhost:5173`
- **API & WebSocket Hub**: `http://localhost:4000` (`ws://localhost:4000/ws?matchId=demo`)

### Production Build (Single-Port Full Stack)
```bash
npm run build
npm start
```
When `frontend/dist` exists, Express serves the built PWA directly on `PORT` (`4000`), ready to open in an incognito window.

### Cloud Deployment (Render Backend + Vercel Frontend)

#### 1. Deploy Backend on Render (`backend/`)
- A ready-to-use Blueprint is provided in [render.yaml](./render.yaml) (or create a **Web Service** in Render):
  - **Root Directory**: `backend`
  - **Build Command**: `npm install`
  - **Start Command**: `npm start`
  - **Health Check Path**: `/api/health`
- Set environment variables on Render (see `backend/.env.example`):
  - `MONGO_URI`: Your MongoDB Atlas connection string
  - `JWT_SECRET`: Strong random secret
  - `CORS_ORIGIN`: Your deployed Vercel URL (e.g. `https://krikbuzz-live.vercel.app`)
  - `GEMINI_API_KEY` *(optional)* / `REDIS_URL` *(optional)*

#### 2. Deploy Frontend on Vercel (`frontend/`)
- Import the repository in Vercel and set:
  - **Root Directory**: `frontend`
  - **Framework Preset**: `Vite` (`frontend/vercel.json` handles SPA rewrites & PWA headers)
  - **Build Command**: `npm run build`
  - **Output Directory**: `dist`
- Set environment variable on Vercel (see `frontend/.env.example`):
  - `VITE_API_URL`: Your Render backend URL (e.g. `https://krikbuzz-backend.onrender.com`) — WebSocket URL (`wss://...`) is derived automatically.

### Docker (2 API/WS Instances + MongoDB + Redis)
```bash
docker compose up --build
```

### Run Tests
```bash
npm test
```
Runs unit tests (`scorecard`, `prediction`, `ai`) and integration/contract tests (`contract.test.js` including 50-client `< 1s` WebSocket fan-out, reconnect replay, and innings summary, plus `pubsub.test.js` for multi-instance fan-out).

---

## Environment Configuration (`.env.example`)

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PORT` | `4000` | HTTP & WebSocket server port |
| `NODE_ENV` | `development` | Environment (`development`, `test`, `production`) |
| `JWT_SECRET` | `krikbuzz-dev-secret-change-in-production` | Secret used to sign/verify JWT Bearer tokens |
| `MONGO_URI` | *(blank)* | MongoDB connection string; blank auto-starts embedded MongoDB |
| `REDIS_URL` | *(blank)* | Redis URL for multi-instance Pub/Sub (G1) |
| `LLM_PROVIDER` | `gemini` | `gemini`, `groq`, `openrouter`, or `openai` |
| `GEMINI_API_KEY` / `GROQ_API_KEY` / `OPENROUTER_API_KEY` / `OPENAI_API_KEY` | *(blank)* | Optional API key for live LLM calls (deterministic grounded fallback runs when blank) |
| `LLM_MODEL` | *(provider default)* | Optional model override |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_NAME` | `admin@krikbuzz.live` / `Admin@123` | Seeded admin account |
| `FAN_EMAIL` / `FAN_PASSWORD` / `FAN_NAME` | `fan@krikbuzz.live` / `Fan@123` | Seeded fan account |
| `SIMULATOR_INTERVAL_MS` | `2500` | Ball simulator cadence in ms (capped `< 3000ms`) |

---

## Test Logins

| Role | Email | Password | Capabilities |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin@krikbuzz.live` | `Admin@123` | All fan features + `POST /api/matches/:id/simulate` & Admin Match Controls |
| **Fan** | `fan@krikbuzz.live` | `Fan@123` | Over predictions, leaderboard, moderated fan chat, Ask the Match |

You can also register new fan accounts at any time via **Sign In → Create Fan Account** (`POST /api/auth/signup`); public signup always enforces `role: "fan"` on the server.

---

## Feature Status

| ID | Requirement | Status | Implementation |
| :--- | :--- | :--- | :--- |
| **M1** | Auth & server-enforced roles (`fan`, `admin`) | Done | `backend/src/routes/auth.js`, `backend/src/middleware/auth.js` |
| **M2** | Sequenced live feed (`seq`), legal-ball overs, runs, wickets, RR | Done | `backend/src/services/scorecard.js`, `backend/src/services/matchEngine.js` |
| **M3** | WebSocket `<1s` fan-out & gap-free `since=<seq>` reconnect replay | Done | `backend/src/services/wsHub.js`, `frontend/src/services/wsClient.js` |
| **M4** | Over predictions (`0-5`, `6-10`, `11+`), lock on start, 1/over, 10/3/0 scoring, leaderboard | Done | `backend/src/services/prediction.js`, `backend/src/routes/predictions.js` |
| **M5** | Realtime fan chat, 5 msgs / 10s rate limit (`429`), AI moderation (`422`) | Done | `backend/src/routes/chat.js`, `backend/src/middleware/rateLimit.js` |
| **M6** | Non-blocking 1-line ball commentary + grounded "Ask the Match" with refusal guardrails | Done | `backend/src/services/ai.js`, `backend/src/routes/ask.js` |
| **M7** | Responsive mobile-first UI, loading/empty/error states, keyboard & ARIA | Done | `frontend/src/App.jsx`, `frontend/src/index.css` |
| **G1** | Scale WebSocket hub across 2 instances with Redis Pub/Sub | Done | `backend/src/services/pubsub.js`, `docker-compose.yml`, `pubsub.test.js` |
| **G2** | AI innings summary with 3 highlights when an innings ends | Done | `backend/src/services/ai.js`, `backend/src/services/matchEngine.js` |
| **Bonus 1** | Push notifications for wickets | Done | `frontend/src/App.jsx`, `frontend/public/sw.js` |
| **Bonus 2** | Offline PWA scorecard cache + auto-resync on reconnect | Done | `frontend/public/manifest.webmanifest`, `frontend/public/sw.js`, `offlineStore.js` |
| **Bonus 3** | Voice "Ask the Match" (Web Speech API mic + optional speech synthesis) | Done | `frontend/src/components/AskMatchPanel.jsx` |

---

## Required Contract

| Endpoint | Method | Auth | Response / Notes |
| :--- | :--- | :--- | :--- |
| `/api/health` | `GET` | Public | `{ "status": "ok" }` |
| `/api/auth/signup` | `POST` | Public | `{ email, password, name }` → `{ token, user }` |
| `/api/auth/login` | `POST` | Public | `{ email, password }` → `{ token, user }` |
| `/api/matches` | `GET` | Public | `{ matches: [...] }` |
| `/api/matches/:id/balls?since=<seq>` | `GET` | Public | `{ balls: [...] }` (all balls with `seq > since`) |
| `/ws?matchId=<id>&since=<seq>` | `WS` | Public | JSON messages `{ "type": "ball", "seq": <int>, ... }` |
| `/api/matches/:id/predictions` | `POST` | Bearer | `{ innings, over, bucket }` (`0-5`, `6-10`, `11+`) |
| `/api/matches/:id/leaderboard` | `GET` | Public | `{ leaderboard: [...] }` |
| `/api/matches/:id/chat` | `POST` | Bearer | `{ text }` (`429` over 5/10s, `422` abusive) |
| `/api/matches/:id/ask` | `POST` | Optional | `{ question }` → `{ answer, grounded, refused }` |
| `/api/matches/:id/simulate` | `POST` | Admin | Admin-only simulation (`401`/`403` for non-admins) |

---

## AI Usage Log

### 1. In-Application AI Features & Guardrails (`backend/src/services/ai.js`)
- **Provider Support**: Configurable via `.env` for Gemini (`gemini-2.0-flash`), Groq (`llama-3.1-8b-instant`), OpenRouter, or OpenAI (`gpt-4o-mini`) with a `5.5s` timeout and deterministic grounded fallbacks when no API key is configured.
- **Ball Commentary (`M6a`)**: Executed asynchronously after the live WebSocket broadcast (`matchEngine.js`) so LLM response time never delays the `< 1s` score update. Prompts contain only the single ball's structured fields.
- **Ask the Match (`M6b`)**: Grounded against `buildMatchFactSheet(match, cycleBalls)` computed directly from stored MongoDB `Ball` documents. Out-of-scope queries (weather, salaries, career history, schedules) are refused, and LLM replies undergo numeric verification (`isGroundedInFactSheet`) to reject any number not present in the stored match data.
- **Chat Moderation (`M5`)**: Combines deterministic profanity/slur/threat/link filtering with optional LLM moderation classification, returning `HTTP 422` on violations.
- **Innings Summary (`G2`)**: Generates a 1-sentence summary + 3 verified highlights at the end of innings 1 and 2.

### 2. Development AI Usage
- AI coding assistance was used to scaffold the Express/Mongoose/React PWA architecture, implement the replay-before-live WebSocket buffering queue, author unit and 50-client contract tests, and draft documentation. All endpoints, cricket scoring rules, security checks, and tests were verified locally via `npm test` and `npm run build`.
