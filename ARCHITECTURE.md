# Krikbuzz Live — Architecture & Design

## 1. System Architecture Diagram

```mermaid
flowchart TB
    Client["Mobile-First React PWA (The Green Pavilion + Service Worker + Offline Cache)"]
    LB["Load Balancer / Vercel Edge / Nginx"]

    subgraph ServerCluster["Node.js API & WebSocket Cluster"]
        API1["Instance 1: Express REST + WS Hub (/ws)"]
        API2["Instance 2: Express REST + WS Hub (/ws)"]
        Sim["Leader-Elected Ball Simulator (Redis / Mongo Lease, <= 2.5s / ball)"]
        Engine["Match Engine (withMatchLock + Atomic Ball/Seq Persistence)"]
        AI["AI Service (Gemini / Groq / OpenRouter + Retry + Grounded Fallback)"]
    end

    Redis["Redis (Pub/Sub + Simulator Leader Lock + Shared Chat Rate Limit)"]
    Mongo[("MongoDB (Users, Matches, Balls, Predictions, Chats, DistributedLocks)")]

    Client <-->|"HTTP REST + Bearer JWT"| LB
    Client <-->|"WebSocket /ws?matchId=demo&since=<seq>"| LB
    LB --> API1
    LB --> API2

    Sim --> Engine
    API1 --> Engine
    API2 --> Engine
    Engine -->|"1. Atomic Ball + conditional Match.lastSeq"| Mongo
    Engine -->|"2. Publish immediately (<1s)"| Redis
    Engine -.->|"3. Async non-blocking commentary & innings summary"| AI
    AI -.->|"Update Ball / Match + publish"| Redis

    Redis --> API1
    Redis --> API2
    API1 -->|"Pre-serialized fan-out (1 MB backpressure cap)"| Client
    API2 -->|"Pre-serialized fan-out (1 MB backpressure cap)"| Client
```

---

## 2. Reconnect, Sequence Validation & Replay Guarantee (M3)

```mermaid
sequenceDiagram
    participant Fan as Fan WebSocket Client
    participant Hub as WS Hub (/ws?matchId=demo&since=S)
    participant DB as MongoDB (Balls)
    participant Bus as Redis / Local PubSub

    Fan->>Hub: Connect with since = S
    Note over Hub: Validate /^\d+$/ (else close 1008). ready = false, pendingQueue = []
    Hub->>DB: Paginated Ball.find({ matchId, seq: { $gt: S } }).limit(500)
    par Concurrent Live Ball
        Bus-->>Hub: Live ball seq = S+3 arrives
        Hub->>Hub: Buffer in bounded client.pendingQueue (max 500)
    end
    DB-->>Hub: Missed balls [S+1, S+2]
    Hub-->>Fan: Send ball S+1, S+2 in ascending order
    Hub->>Hub: Drain pendingQueue (dedup seq <= lastSentSeq)
    Hub-->>Fan: Send ball S+3
    Note over Hub: client.ready = true
    Bus-->>Hub: Live ball seq = S+4
    Hub-->>Fan: Send ball S+4 directly
    Note over Fan: Client verifies contiguous seq; if gap detected, buffers & calls /balls?since=lastContiguousSeq
```

**Why this prevents gaps, sequence holes, and duplicates:**
1. Inside `withMatchLock(matchId)`, `MatchEngine.recordBall` inserts the `Ball` document (`seq: currentSeq + 1`) first, then atomically advances `Match.lastSeq` with filter `{ matchId, lastSeq: currentSeq }` (rolling back the `Ball` if the match update fails) before publishing to Pub/Sub.
2. Even when the `demo` match finishes innings 2 and resets to a new `cycle`, `lastSeq` keeps increasing monotonically.
3. On the server (`wsHub.js`), invalid `since` parameters close immediately with `1008`, MongoDB replay streams in batches of 500, and slow consumers exceeding `MAX_PENDING_QUEUE = 500` or `1 MB` `bufferedAmount` are disconnected cleanly.
4. On the client (`App.jsx`), `lastSeqRef` never advances past a missing sequence number; any out-of-order delivery triggers `healSequenceGap()` via `/api/matches/:id/balls?since=<lastContiguousSeq>`.

---

## 3. MongoDB Data Model

| Collection | Key Fields | Indexes & Constraints |
| :--- | :--- | :--- |
| **Users** | `email`, `passwordHash`, `name`, `role` (`fan` \| `admin`), `isDemoAccount` | Unique index on `email`; public signup enforces `role: "fan"`. |
| **Matches** | `matchId`, `title`, `venue`, `format`, `oversLimit`, `teams[]`, `status`, `isDemoFixture`, `scheduledTime`, `currentInnings`, `lastSeq`, `cycle`, `inningsSummaries[]`, `scorecard` | Unique index on `matchId`. `scorecard` snapshot serves `GET /api/matches` in $O(\text{matches})$ without scanning historical balls. |
| **Balls** | `matchId`, `seq`, `cycle`, `innings`, `over`, `ballInOver`, `displayOver`, `batsman`, `nonStriker`, `bowler`, `runs`, `extras`, `totalRuns`, `extraType`, `isLegal`, `isWicket`, `wicketType`, `dismissedPlayer`, `commentary`, `timestamp` | Unique compound index `{ matchId: 1, seq: 1 }`; query index `{ matchId: 1, cycle: 1, seq: 1 }`. |
| **Predictions** | `matchId`, `cycle`, `userId`, `userName`, `innings`, `over`, `bucket` (`0-5` \| `6-10` \| `11+`), `status` (`pending` \| `scored`), `actualRuns`, `actualBucket`, `pointsAwarded` | Unique compound index `{ matchId: 1, cycle: 1, userId: 1, innings: 1, over: 1 }`. Locked inside `withMatchLock`. |
| **ChatMessages** | `matchId`, `userId`, `userName`, `userRole`, `text`, `createdAt` | Compound index `{ matchId: 1, createdAt: -1 }`. |
| **DistributedLocks** | `_id` (lock key), `owner` (instance UUID), `expiresAt` | MongoDB atomic lease fallback when Redis is absent. |

---

## 4. Concurrency, Rate Limiting & AI Safeguards

- **Distributed Simulator Leader Lock (`simulator.js` + `pubsub.js`)**: Every instance attempts `acquireLock('simulator:leader:demo', instanceId, ttlMs)` using Redis `SET PX NX` + Lua renew/release (or MongoDB `DistributedLock` lease fallback). Only the leader emits deliveries while all instances run `/ws` hubs.
- **Atomic Prediction Locking (`prediction.js`)**: `placePrediction` shares `withMatchLock(matchId)` with `recordBall`, preventing a concurrent prediction from slipping in as an over starts.
- **Concurrency-Safe Chat Rate Limit (`rateLimit.js`)**: Reserves a sliding-window slot (`5 messages / 10s`) synchronously/via Redis Lua *before* `await moderateChatText(text)`, releasing the slot only if rejected (`400`/`422`).
- **AI Grounding & Failure Handling (`ai.js`)**: Non-blocking commentary runs post-broadcast with retry (`2` attempts, `5.5s` timeout) and deterministic template fallback; MatchMind Q&A verifies all LLM numbers against `MatchFactSheet` JSON and refuses out-of-scope queries.

---

## 5. Technical Trade-offs & Scaling to 100,000 Fans

| Decision | Trade-off | Upgrade Path at 100k Fans |
| :--- | :--- | :--- |
| **Single JSON serialization per match event in `wsHub`** | Lower CPU/memory overhead than Socket.IO; requires sticky/Pub/Sub routing across pods. | Scale horizontally behind L4/L7 LB with Redis Pub/Sub (`G1`) and raise OS `ulimit -n`. |
| **Paginated MongoDB replay (`seq > since`)** | Simple durable source of truth without extra infra at small scale. | **What breaks first on reconnect storm**: 100k simultaneous `Ball.find` queries hit MongoDB. Add a Redis Sorted Set ring buffer of the last 200 balls per match for in-memory replay. |
| **Redis Lua / in-memory chat rate limiter** | Zero external dependency locally; multi-instance global limit when `REDIS_URL` is configured. | Always attach `REDIS_URL` in production clusters so the 5/10s cap spans all API pods. |
| **Cached `Match.scorecard` on `GET /api/matches`** | Eliminates $O(\text{balls})$ scans on lobby loads. | Cache match summaries in Redis with short TTL for 100k concurrent lobby page views. |
| **`bulkWrite` over prediction settlement** | Fast up to thousands of fans per over. | At 100k predictions/over, enqueue settlement to BullMQ and maintain leaderboard rankings in Redis `ZSET`. |
