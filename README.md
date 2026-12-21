# Krikbuzz Live

A real-time, mobile-first cricket match centre built with **React**, **Node.js (Express + `ws`)**, and **MongoDB (Mongoose)**, with optional **Redis Pub/Sub** for multi-instance WebSocket scaling and **LLM** integration (Gemini / Groq / OpenRouter / OpenAI) with deterministic grounded guardrails.

---

## Quick Start

### 1. Prerequisites
- **Node.js** 20+ (tested on v22)
- **MongoDB** (optional — if `MONGO_URI` is not set in `.env`, the server automatically starts a local embedded MongoDB instance via `mongodb-memory-server` persisted to `.data/mongo`)
- **Redis** (optional — set `REDIS_URL` to enable Redis Pub/Sub across multiple server instances; falls back to an in-process EventEmitter otherwise)

### 2. Install & Run
```bash
npm --prefix server install
npm --prefix client install
cp .env.example .env
npm run dev
```
- **Client**: `http://localhost:5173`
- **API & WebSocket**: `http://localhost:4000` (`ws://localhost:4000/ws?matchId=demo`)
- **Seeded Admin Login** (configured in `.env`): `admin@krikbuzz.live` / `Admin@123`

### 3. Production Build
```bash
npm run build
npm start
```
When `client/dist` exists, Express serves the built PWA directly on `PORT` (`4000`).

### 4. Run Tests
```bash
npm test
```
Runs unit tests (`scorecard`, `prediction`, `ai`) and integration/contract tests (`contract.test.js` including 50-client `<1s` WebSocket fan-out and reconnect replay, plus `pubsub.test.js` for 2-instance fan-out).

---

## Architecture & Walkthrough Notes

### 1. How a Reconnecting Fan Gets Missed Balls (M3)
- Every ball is assigned an atomic, strictly monotonic integer `seq` via `Match.findOneAndUpdate({ matchId }, { $inc: { lastSeq: 1 } })` and stored in MongoDB (`Ball` unique index `{ matchId: 1, seq: 1 }`).
- Even when the `demo` match completes an innings-2 chase and loops to a new `cycle`, `lastSeq` keeps incrementing monotonically so reconnecting clients never experience backwards `seq` jumps.
- On the client (`client/src/services/wsClient.js`), `lastSeqRef` tracks the highest received `seq`. On reconnect, the client connects to `/ws?matchId=demo&since=<lastSeq>`.
- On the server (`server/src/services/wsHub.js`):
  1. New sockets with `since` start with `ready = false`.
  2. Any live ball published while the MongoDB replay query is in-flight is buffered in `client.pendingQueue`.
  3. Missed balls (`seq > since`, sorted ascending by `seq`) are sent first.
  4. `client.pendingQueue` is drained, deduplicating any ball with `seq <= client.lastSentSeq`, before flipping `client.ready = true`.
  5. Guarantees zero missed balls, zero duplicates, and strict ascending delivery order.

### 2. How We Stop the AI From Inventing Stats (M6)
- **Non-blocking Ball Commentary (M6a)**: Live balls are saved and broadcast over `/ws` *before* commentary generation starts. `generateBallCommentary` passes only that single ball's structured JSON fields (`over`, `bowler`, `batsman`, `runs`, `extras`, `isWicket`, `teamScore`), with a deterministic template fallback if no LLM key is set or the call times out.
- **Grounded "Ask the Match" (M6b)**:
  - `buildMatchFactSheet` computes an exact JSON snapshot (team scores, batting & bowling tables, top scorer, leading wicket-taker, last ball, target) directly from stored `Ball` documents.
  - Out-of-scope topics (weather, salaries, career history, schedules, unrelated trivia) are explicitly refused.
  - When an LLM key is configured, `isGroundedInFactSheet()` parses every numeric token in the LLM's reply and verifies it appears in the Fact Sheet JSON; if the LLM invents any number, its output is discarded in favor of the deterministic Fact Sheet responder/refusal.

### 3. What Breaks First at 100,000 Fans?
1. **Single-Process WebSocket Memory & Event-Loop Serialization**: 100k open sockets on one Node instance consume ~5–10 GB RAM, exhaust default OS file descriptors (`ulimit -n`), and looping `JSON.stringify` per socket stalls the event loop beyond 1 second.
   - *Mitigation*: Run multiple WS gateway instances behind a load balancer using **Redis Pub/Sub** (`server/src/services/pubsub.js`, `G1`), and serialize the JSON payload **once** per match event before iterating sockets (`broadcastToLocalRoom`).
2. **Reconnect Storm ("Thundering Herd") on MongoDB**: If 100k fans drop and reconnect at once (`?since=<seq>`), 100k concurrent `Ball.find({ seq: { $gt } })` queries hit MongoDB simultaneously.
   - *Mitigation*: Cache recent balls per match in a Redis Sorted Set / ring buffer so short-disconnect replays resolve in memory without touching MongoDB.
3. **End-of-Over Prediction Scoring Amplification**: Scoring 100k predictions synchronously on the API thread delays the next ball broadcast.
   - *Mitigation*: Batch `Prediction.bulkWrite` in an async worker queue and maintain live leaderboard rankings in a Redis Sorted Set (`ZINCRBY` / `ZREVRANGE`).

---

## API & WebSocket Contract

| Endpoint | Method | Auth | Description |
| :--- | :--- | :--- | :--- |
| `/api/health` | `GET` | Public | Returns `{ "status": "ok" }` |
| `/api/auth/signup` | `POST` | Public | `{ email, password, name }` → `{ token, user }` (`role: "fan"`) |
| `/api/auth/login` | `POST` | Public | `{ email, password }` → `{ token, user }` |
| `/api/matches` | `GET` | Public | Lists matches with live scorecard summaries |
| `/api/matches/:id/balls?since=` | `GET` | Public | Returns `{ balls }` with `seq > since` |
| `/ws?matchId=<id>&since=<seq>` | `WS` | Public | Replays missed `{ type: "ball", seq }` then streams live events |
| `/api/matches/:id/predictions` | `POST` | Bearer | `{ innings, over, bucket }` (`0-5`, `6-10`, `11+`), locks when over starts |
| `/api/matches/:id/leaderboard` | `GET` | Public | Live ranked prediction standings (`10` exact, `3` adjacent) |
| `/api/matches/:id/chat` | `POST` | Bearer | `{ text }`, rate-limited (5/10s → `429`), AI-moderated (`422` on abuse) |
| `/api/matches/:id/ask` | `POST` | Optional | `{ question }` → `{ answer, grounded, refused }` |
| `/api/matches/:id/simulate` | `POST` | Admin | Admin-only delivery simulator / loop control (`403` for fans) |

---

## Implemented Extras & Bonus Features
- **G1**: Multi-instance WebSocket fan-out via Redis Pub/Sub (`server/src/services/pubsub.js` + `docker-compose.yml`).
- **G2**: AI Innings Summary with 3 highlights emitted when an innings completes.
- **Bonus 1**: Wicket Push Notifications via Browser Notification API + Service Worker.
- **Bonus 2**: Offline-capable PWA (`manifest.webmanifest`, `sw.js`, `offlineStore.js`) displaying cached scorecards offline and auto-replaying missed balls on reconnect.
- **Bonus 3**: Voice "Ask the Match" via Web Speech API microphone input + optional spoken reply toggle.
