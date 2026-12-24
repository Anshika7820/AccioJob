# Krikbuzz Live — Architecture & Design

## 1. System Architecture Diagram

```mermaid
flowchart TB
    Client["Mobile-First React PWA (Vite + Service Worker + Offline Cache)"]
    LB["Load Balancer / Vite Proxy / Nginx"]

    subgraph ServerCluster["Node.js API & WebSocket Cluster"]
        API1["Instance 1: Express REST + WS Hub (/ws)"]
        API2["Instance 2: Express REST + WS Hub (/ws)"]
        Sim["Always-Live Ball Simulator (<= 2.5s / ball, demo loop)"]
        Engine["Match Engine (Atomic seq + Scorecard + Over Scorer)"]
        AI["AI Service (Gemini / Groq / OpenRouter / Grounded Fallback)"]
    end

    Redis["Redis Pub/Sub (krikbuzz:match:<id>:events)"]
    Mongo[("MongoDB (Users, Matches, Balls, Predictions, Chat)")]

    Client <-->|"HTTP REST + Bearer JWT"| LB
    Client <-->|"WebSocket /ws?matchId=demo&since=<seq>"| LB
    LB --> API1
    LB --> API2

    Sim --> Engine
    API1 --> Engine
    API2 --> Engine
    Engine -->|"1. Persist Ball (unique seq)"| Mongo
    Engine -->|"2. Publish immediately (<1s)"| Redis
    Engine -.->|"3. Async non-blocking commentary & summary"| AI
    AI -.->|"Update Ball / Match + publish"| Redis

    Redis --> API1
    Redis --> API2
    API1 -->|"Pre-serialized fan-out"| Client
    API2 -->|"Pre-serialized fan-out"| Client
```

---

## 2. Reconnect & Replay Guarantee (M3)

```mermaid
sequenceDiagram
    participant Fan as Fan WebSocket Client
    participant Hub as WS Hub (/ws?matchId=demo&since=S)
    participant DB as MongoDB (Balls)
    participant Bus as Redis / Local PubSub

    Fan->>Hub: Connect with since = S
    Note over Hub: client.ready = false, pendingQueue = []
    Hub->>DB: Ball.find({ matchId, seq: { $gt: S } }).sort({ seq: 1 })
    par Concurrent Live Ball
        Bus-->>Hub: Live ball seq = S+3 arrives
        Hub->>Hub: Buffer in client.pendingQueue
    end
    DB-->>Hub: Missed balls [S+1, S+2]
    Hub-->>Fan: Send ball S+1, S+2 in order
    Hub->>Hub: Drain pendingQueue (dedup seq <= lastSentSeq)
    Hub-->>Fan: Send ball S+3
    Note over Hub: client.ready = true
    Bus-->>Hub: Live ball seq = S+4
    Hub-->>Fan: Send ball S+4 directly
```

**Why this prevents gaps and duplicates:**
1. Every delivery increments `Match.lastSeq` atomically (`findOneAndUpdate(..., { $inc: { lastSeq: 1 } })`).
2. Even when the `demo` match finishes an innings-2 chase and resets to a new `cycle`, `lastSeq` continues increasing monotonically so `seq` never resets backwards.
3. Buffering live messages in `pendingQueue` while the async MongoDB query runs guarantees that no ball emitted mid-reconnect is skipped or delivered out of order.

---

## 3. MongoDB Data Model

| Collection | Key Fields | Indexes & Constraints |
| :--- | :--- | :--- |
| **Users** | `email`, `passwordHash`, `name`, `role` (`fan` \| `admin`) | Unique index on `email`; `role` enforced server-side (`signup` always assigns `fan`). |
| **Matches** | `matchId`, `title`, `venue`, `format`, `oversLimit`, `teams[]`, `status`, `currentInnings`, `lastSeq`, `cycle`, `inningsSummaries[]`, `scorecard` | Unique index on `matchId`. `lastSeq` is monotonically incremented across cycles. |
| **Balls** | `matchId`, `seq`, `cycle`, `innings`, `over`, `ballInOver`, `displayOver`, `batsman`, `nonStriker`, `bowler`, `runs`, `extras`, `totalRuns`, `extraType`, `isLegal`, `isWicket`, `wicketType`, `dismissedPlayer`, `commentary`, `timestamp` | Unique compound index `{ matchId: 1, seq: 1 }`; query index `{ matchId: 1, cycle: 1, seq: 1 }`. |
| **Predictions** | `matchId`, `cycle`, `userId`, `userName`, `innings`, `over`, `bucket` (`0-5` \| `6-10` \| `11+`), `status` (`pending` \| `scored`), `actualRuns`, `actualBucket`, `pointsAwarded` | Unique compound index `{ matchId: 1, cycle: 1, userId: 1, innings: 1, over: 1 }` prevents double predictions at DB level. |
| **ChatMessages** | `matchId`, `userId`, `userName`, `userRole`, `text`, `createdAt` | Compound index `{ matchId: 1, createdAt: -1 }` for fast recent-history loads. |

---

## 4. AI Grounding & Guardrails (M5, M6, G2)

1. **Non-Blocking Ball Commentary (M6a)**:
   - Ball persistence and WebSocket broadcast execute *before* AI commentary is requested, ensuring LLM latency never blocks the `< 1s` live feed.
   - Commentary prompts receive only that single delivery's structured JSON (`over`, `bowler`, `batsman`, `runs`, `extras`, `isWicket`, `teamScore`), with a deterministic template fallback when no LLM key is configured or on timeout.
2. **"Ask the Match" Fact-Sheet Verification (M6b)**:
   - `buildMatchFactSheet` computes exact totals, batting/bowling tables, top scorer, leading wicket-taker, and last ball directly from stored MongoDB `Ball` documents.
   - Out-of-scope questions (weather, salaries, career stats, future schedules, general trivia) are explicitly refused.
   - Any LLM response is checked with `isGroundedInFactSheet()`, which extracts every numeric token in the LLM output and rejects any number absent from the Fact Sheet JSON—falling back to the verified deterministic Fact Sheet responder.
3. **Chat Moderation (M5)**:
   - Sliding-window rate limiter (`5 messages / 10 seconds` → `HTTP 429`) + deterministic abuse/spam filter + optional LLM moderation classifier (`HTTP 422`).
4. **Innings Summary (G2)**:
   - Triggered asynchronously when innings 1 or 2 finishes, generating 1 summary sentence + 3 grounded highlights persisted on `Match.inningsSummaries` and broadcast via `{ type: "innings_summary" }`.

---

## 5. Engineering Trade-offs & Scaling to 100,000 Fans

| Decision | Trade-off | Upgrade Path at 100k Fans |
| :--- | :--- | :--- |
| **Single-Process WebSocket Memory & Event-Loop Serialization** | Lower memory & framing overhead than Socket.IO; assumes sticky/pub-sub routing across pods. | Scale horizontally behind L4/L7 LB with Redis Pub/Sub (`G1`) and raise OS `ulimit -n`. |
| **MongoDB replay (`seq > since`)** | Simple, durable source of truth without extra infra for dev/small scale. | **What breaks first on reconnect storm**: 100k simultaneous `Ball.find` queries hit MongoDB. Add a Redis Sorted Set ring-buffer of the last ~200 balls per match for in-memory replay. |
| **In-memory sliding-window chat rate limiter** | Zero latency and no external Redis dependency for single-node setups. | Move rate-limit counters to Redis (`INCR` + `EXPIRE` / Lua sliding window) so limits apply globally across all API pods. |
| **MongoDB `bulkWrite` end-of-over prediction scoring** | Fast up to thousands of fans per over. | At 100k predictions/over, offload scoring to a background job queue (BullMQ) and maintain live rankings in a Redis Sorted Set (`ZINCRBY` / `ZREVRANGE`). |
