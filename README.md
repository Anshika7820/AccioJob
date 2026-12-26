# Krikbuzz Live — The Green Pavilion

A real-time, mobile-first cricket match centre built with **React**, **Node.js (Express + `ws`)**, and **MongoDB (Mongoose)**, featuring an always-live `demo` ball simulator with distributed leader locking, WebSocket gap-free sequence replay, over predictions with achievement badges & live leaderboard, concurrency-safe moderated fan chat, Match Momentum analytics, grounded MatchMind AI, and a dedicated Admin Dashboard.

See [ARCHITECTURE.md](./ARCHITECTURE.md) for system diagrams, data models, concurrency guarantees, AI failure handling, and 100k-fan scaling trade-offs.

---

## Deployment URLs

| Component | Platform | URL |
| :--- | :--- | :--- |
| **Frontend (React PWA)** | Vercel | `https://<your-vercel-app>.vercel.app` *(set `VITE_API_URL` to your Render backend URL)* |
| **Backend (API + WS Hub)** | Render | `https://<your-render-service>.onrender.com` *(Blueprint: [render.yaml](./render.yaml))* |
| **Local Production Preview** | Node.js | `http://localhost:4000` |

---

## Setup

### Prerequisites
- **Node.js** 20+ (verified on v22.20.0)
- **MongoDB** (Atlas via `MONGO_URI` in production; if `MONGO_URI` is left blank locally, the server auto-starts an embedded local MongoDB instance via `mongodb-memory-server` persisted to `.data/mongo`)
- **Redis** (optional — set `REDIS_URL` to enable Redis Pub/Sub, distributed simulator leader lock, and shared chat rate limiting across instances)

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
When `frontend/dist` exists, Express serves the built PWA directly on `PORT` (`4000`), ready to test in an incognito window.

### Cloud Deployment (Render Backend + Vercel Frontend)
1. **Render (`backend/`)**: Connect the repository using [render.yaml](./render.yaml) (Root Directory `backend`, Build `npm install`, Start `npm start`, Health Check `/api/health`) and configure `MONGO_URI`, `JWT_SECRET`, `CORS_ORIGIN`, `RECRUITER_ADMIN_PASSWORD`, `RECRUITER_FAN_PASSWORD`, and optional `GEMINI_API_KEY` / `REDIS_URL`.
2. **Vercel (`frontend/`)**: Import the repository with Root Directory `frontend` ([frontend/vercel.json](./frontend/vercel.json) handles SPA rewrites and PWA cache headers) and set `VITE_API_URL` to your Render URL.

### Docker (2 API/WS Instances + MongoDB + Redis)
```bash
docker compose up --build
```
Both `api-1` and `api-2` run WebSocket hubs synced via Redis Pub/Sub while a Redis distributed leader lock ensures only one instance drives `demo` deliveries at a time.

---

## Demo Access for Recruiters

Krikbuzz Live provides dedicated demonstration accounts to explore both fan and administrative functionality without exposing personal production credentials.

### Admin Demo
- **Access**: Recruiter Admin (full Admin Dashboard, simulator controls, ball/fan/prediction/chat/AI monitoring, with destructive user/role mutations blocked)
- **Email**: `admin-demo@krikbuzz.live` *(configured via `RECRUITER_ADMIN_EMAIL`)*
- **Password**: Configured via `RECRUITER_ADMIN_PASSWORD` *(for local dev/demo default see `backend/src/config/env.js`; override with a unique secret in production and share privately with recruiters)*

### Fan Demo
- **Access**: Recruiter Fan (Over predictions, Fan Power Rankings, Fan Arena chat, MatchMind AI; blocked with `HTTP 403` from admin/simulate endpoints)
- **Email**: `fan-demo@krikbuzz.live` *(configured via `RECRUITER_FAN_EMAIL`)*
- **Password**: Configured via `RECRUITER_FAN_PASSWORD`

### Admin Dashboard Capabilities
- **Overview & Match Control**: Live match state, start/pause simulator, confirmed new-cycle reset preserving monotonic `seq` history
- **Live Simulator**: Manually bowl deliveries, boundaries, or wickets
- **Ball & Fan Management**: Delivery audit log and safe user/role directory (no hashes or API keys exposed)
- **Predictions & Leaderboard**: Live prediction activity and ranked fan badges
- **Chat Moderation & AI Monitoring**: Review/remove chat messages in real time and inspect AI provider mode/counters

### Demo Safety
- Recruiter demo admin accounts (`isDemoAccount: true`) are blocked by `requireFullAdmin` (`HTTP 403`) from deleting user accounts or modifying permanent admin roles.
- Production credentials (`ADMIN_PASSWORD`, `JWT_SECRET`, `GEMINI_API_KEY`) are never hardcoded in frontend code or committed to git.

---

## Feature Status

| ID | Requirement | Status | Implementation |
| :--- | :--- | :--- | :--- |
| **M1** | Auth & server-enforced roles (`fan`, `admin`, `requireFullAdmin`) | Done | `backend/src/routes/auth.js`, `backend/src/middleware/auth.js` |
| **M2** | Sequenced live feed (`seq`), legal-ball overs, runs, wickets, RR | Done | `backend/src/services/scorecard.js`, `backend/src/services/matchEngine.js` |
| **M3** | WebSocket `<1s` fan-out, invalid `since` rejection, bounded replay & client gap healing | Done | `backend/src/services/wsHub.js`, `frontend/src/services/wsClient.js`, `App.jsx` |
| **M4** | Over predictions (`0-5`, `6-10`, `11+`), atomic lock on start, 1/over, 10/3/0 scoring, leaderboard & badges | Done | `backend/src/services/prediction.js`, `backend/src/routes/predictions.js` |
| **M5** | Realtime fan chat, concurrency-safe 5 msgs / 10s rate limit (`429`), AI moderation (`422`) | Done | `backend/src/routes/chat.js`, `backend/src/middleware/rateLimit.js` |
| **M6** | Non-blocking 1-line ball commentary + grounded MatchMind Q&A with refusal guardrails | Done | `backend/src/services/ai.js`, `backend/src/routes/ask.js` |
| **M7** | Green Pavilion 7-screen responsive UI, Match Momentum sparkline, insights, accessibility | Done | `frontend/src/App.jsx`, `frontend/src/index.css` |
| **G1** | Scale WS hub across 2 instances with Redis Pub/Sub & distributed simulator leader lock | Done | `backend/src/services/pubsub.js`, `simulator.js`, `docker-compose.yml` |
| **G2** | AI innings summary with 3 highlights when an innings ends | Done | `backend/src/services/ai.js`, `backend/src/services/matchEngine.js` |
| **Bonus 1** | Push notifications for wickets | Done | `frontend/src/App.jsx`, `frontend/public/sw.js` |
| **Bonus 2** | Offline PWA scorecard cache + auto-resync on reconnect | Done | `frontend/public/manifest.webmanifest`, `frontend/public/sw.js`, `offlineStore.js` |
| **Bonus 3** | Voice "Ask the Match" (Web Speech API mic + optional speech synthesis) | Done | `frontend/src/components/AskMatchPanel.jsx` |

---

## API & WebSocket Examples

### Health Check (`GET /api/health`)
```json
{ "status": "ok" }
```

### Fan Signup (`POST /api/auth/signup`)
Request:
```json
{ "email": "aarav@example.com", "password": "Password@123", "name": "Aarav" }
```
Response (`201 Created`):
```json
{
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "user": { "id": "...", "email": "aarav@example.com", "name": "Aarav", "role": "fan", "isDemoAccount": false }
}
```

### Place Over Prediction (`POST /api/matches/demo/predictions`)
Request (`Authorization: Bearer <token>`):
```json
{ "innings": 1, "over": 2, "bucket": "6-10" }
```
Response (`201 Created`, or `409 Conflict` if over already started or duplicate):
```json
{
  "prediction": {
    "matchId": "demo",
    "innings": 1,
    "over": 2,
    "bucket": "6-10",
    "status": "pending"
  }
}
```

### Moderated Fan Chat (`POST /api/matches/demo/chat`)
Request (`Authorization: Bearer <token>`):
```json
{ "text": "What a strike by Sharma!" }
```
Response (`201 Created`, `422` if abusive, `429` if >5 messages in 10 seconds):
```json
{
  "message": {
    "id": "...",
    "matchId": "demo",
    "userName": "Aarav",
    "text": "What a strike by Sharma!",
    "createdAt": "2026-12-26T14:00:00.000Z"
  }
}
```

### Grounded MatchMind Q&A (`POST /api/matches/demo/ask`)
Request:
```json
{ "question": "Who is the top scorer?" }
```
Response (`200 OK`):
```json
{
  "answer": "The top scorer so far is R. Sharma (India) with 19 runs off 7 balls (2 fours, 1 six, SR 271.4).",
  "grounded": true,
  "refused": false
}
```

### WebSocket Replay Example (`WS /ws?matchId=demo&since=10`)
1. Client reconnects with `?matchId=demo&since=10`.
2. Server validates `since` (`1008` if negative/non-integer), buffers incoming live events in `client.pendingQueue`, streams missed deliveries `11`, `12` in ascending `seq` order, flushes buffered live balls deduplicated by `seq > lastSentSeq`, and continues streaming live balls:
```json
{
  "type": "ball",
  "seq": 11,
  "matchId": "demo",
  "innings": 1,
  "over": 2,
  "ballInOver": 5,
  "displayOver": "1.5",
  "batsman": "R. Sharma",
  "bowler": "M. Starc",
  "runs": 4,
  "extras": 0,
  "totalRuns": 4,
  "extraType": "none",
  "isLegal": true,
  "isWicket": false
}
```

---

## Security Decisions & AI Failure-Handling Strategy

- **Security**: Passwords hashed with `bcryptjs` (10 rounds); JWT verified against MongoDB `User` record on each authenticated request so role changes/revocations take effect immediately; public `/api/auth/signup` ignores client-supplied `role`; `requireFullAdmin` blocks `Recruiter Demo Admin` from deleting users or altering permanent roles; secrets never returned in `/api/admin/overview` or frontend bundles.
- **AI Failure Handling**:
  - Live ball delivery is persisted and broadcast over `/ws` *before* commentary generation starts.
  - LLM calls use `callLLMWithRetry` (2 attempts, `5.5s` abort timeout each). On API error, timeout, or ungrounded numeric output, `ai.js` falls back to the deterministic cricket engine (`buildDeterministicBallCommentary` / `answerFromFactSheetDeterministically`).
  - MatchMind Q&A verifies all numeric tokens in any LLM reply against the `MatchFactSheet` JSON computed from MongoDB `Ball` records.

---

## Performance Testing Methodology & Real Local Test Results

- **Methodology**: `contract.test.js` boots the full Express + `ws` server against MongoDB, connects **50 concurrent WebSocket clients** to `/ws?matchId=demo`, triggers a delivery via `POST /api/matches/demo/simulate`, and asserts the worst-case delivery latency across all 50 sockets is `< 1000ms`. A second multi-instance suite (`pubsub.test.js`) boots two HTTP/WS servers on separate ports synced via Pub/Sub.
- **Actual Local Execution (`npm test`, run Dec 26, 2026)**:
  - **20 / 20 tests passed** (`0` failed, `0` skipped, duration `42.48s`):
    - Integration (`contract.test.js`, `pubsub.test.js`): 9 / 9 passed (Health, Auth & roles, Predictions locking & leaderboard, Chat `422` & `429`, MatchMind grounding & refusal, 50-client `< 1s` WS fan-out + reconnect replay, G2 3-highlight innings summary, WS invalid-`since` `1008` + concurrent 7-request chat burst `5` ok / `2` `429` + Recruiter Demo Admin restrictions, G1 2-instance Pub/Sub).
    - Unit (`scorecard.test.js`, `prediction.test.js`, `ai.test.js`, `security.test.js`): 11 / 11 passed (including Match Momentum rolling weights, prediction streaks & deduplicated badges, boundary & previous-over MatchMind Q&A, and production `JWT_SECRET`/`ADMIN_PASSWORD` startup guards).
- **Frontend Production Build (`npm run build`, run Dec 26, 2026)**:
  - Vite built `frontend/dist` cleanly (`index.html` 0.82 kB, CSS 14.96 kB, JS 230.75 kB).

---

## Known Limitations

- **Single-Node In-Memory Rate Limit / Lock Fallback**: When `REDIS_URL` is omitted, chat rate limiting uses process memory and simulator leadership uses a MongoDB lease; configure `REDIS_URL` in multi-instance production deployments for sub-millisecond shared state.
- **Match Replay Window**: `GET /api/matches/:id/balls?since=` and `/ws` paginate MongoDB in batches of 500; for 100k concurrent reconnect storms, front MongoDB with a Redis Sorted Set ring buffer.
- **Voice Ask the Match**: Uses the browser's Web Speech API (`SpeechRecognition`), which is available in Chromium-based browsers and falls back gracefully with an informational message elsewhere.

---

## AI Usage Log

- **In-App AI**: Ball commentary (`M6a`), MatchMind Q&A (`M6b`), Chat moderation (`M5`), and Innings 3-highlight summaries (`G2`) in [backend/src/services/ai.js](./backend/src/services/ai.js).
- **Development Workflow**: AI assistance was used to scaffold components, implement WebSocket replay/locking logic, write unit and 50-client contract tests, and draft documentation. Every route, scoring rule, concurrency guard, and test assertion was verified locally via `npm test` and `npm run build`.
