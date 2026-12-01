# SentinelAI

SentinelAI is an autonomous cross-signal telemetry correlation and incident intelligence platform built on **Node.js, Express 5, MongoDB (Mongoose 9), Socket.IO 4.8, React 19 (Vite 8, Tailwind CSS 4, Framer Motion, Recharts), `@dagrejs/graphlib`, TinyFish Web Search API, and Gemini 2.5 Flash (`@google/genai`)**.

Instead of forwarding raw alert titles straight to an LLM, SentinelAI runs a deterministic multi-phase pipeline first, then uses AI to synthesize and explain the verified evidence.

---

## Architecture Pipeline

```text
Raw Provider Webhooks (Datadog, Prometheus, CloudWatch, Kubernetes, Traces)
  └─> Immediate HTTP 202 Accepted
        │
        ▼
Phase 1: Telemetry Normalization & Trace Correlation
  - Provider-independent schema (metrics, baselines, trends, logs, events, deployments, dependencies)
  - Canonical traceId / spanId extraction (structured fields, W3C traceparent, regex fallback)
  - O(N) sliding-window log-to-trace join buffer (15s TTL)
        │
        ▼
Phase 2: Deterministic Anomaly Detection
  - Metric-specific evaluators (0–100 bounded score, NORMAL → CRITICAL)
  - Piecewise span latency scoring S(r) with critical-path error weighting
        │
        ▼
Phase 3: Incident Identification Engine
  - 12-category controlled taxonomy with weighted multi-signal signatures
  - Correlated span error-log confidence boost + contradicting evidence penalties
        │
        ▼
Phase 4: Cross-Signal Correlation & Causal Trace DAG
  - Temporal inflexion sequencing, evidence clusters, origin vs. downstream impact
  - @dagrejs/graphlib topological DAG (pinpointedRootNodes vs. suppressedSymptomNodes, criticalPath)
  - Exportable Causal Trace DAG JSON (GET /api/incidents/:id/dag.json)
        │
        ▼
Phase 4.5: TinyFish External Web Intelligence (Selective)
  - Sanitized public search for external dependency / cloud outages
  - Authoritative status page detection attached to bottleneck nodes
        │
        ▼
Phase 5: Gemini 2.5 Flash Evidence-Grounded RCA
  - Prompt-isolated <untrusted_external_evidence> sandboxing
  - Human-in-the-loop action gating (requiresApproval: true for risky commands)
  - SHA-256 evidence fingerprinting + deterministic offline fallback
```

---

## Key Features

- **Multi-Provider & Distributed Trace Ingestion**:
  - `POST /api/webhooks/datadog`
  - `POST /api/webhooks/prometheus`
  - `POST /api/webhooks/cloudwatch`
  - `POST /api/webhooks/kubernetes`
  - `POST /api/webhooks/traces` (OTLP JSON, Datadog APM, Jaeger, AWS X-Ray, flat span payloads)
- **Out-of-Order Log-to-Trace Correlation**: Joins logs and spans arriving across separate webhooks within a 15-second sliding window while preserving standalone logs in `uncorrelatedLogs`.
- **Causal Trace DAG & JSON Export**:
  - Built in pure Node.js with `@dagrejs/graphlib`.
  - Isolates `LEAF_BOTTLENECK` / `TRIGGER_MARKER` root causes (`pinpointedRootNodes`) from `ENTRY_POINT` / `PROPAGATOR` cascading timeouts (`suppressedSymptomNodes`).
  - Downloadable via `GET /api/incidents/:id/dag.json` or from the **Causal trace DAG** panel on the Incident Detail page.
- **External Web Intelligence (TinyFish)**: Selectively checks public status pages when external dependencies or cloud infrastructure are implicated, stripping secrets/IPs/UUIDs from queries.
- **Real-Time Dashboard & Chaos Simulator**:
  - Live `new-incident` and `incident-updated` Socket.IO updates.
  - Built-in **Webhook Simulator** (`/simulator`) with 1-click presets for Datadog, Prometheus, AWS CloudWatch, Kubernetes, and **Distributed Trace + Log Cascade**.

---

## Project Structure

```text
sentinel-ai/
├── package.json                          # Root workspace scripts (concurrently)
├── backend/
│   ├── package.json
│   └── src/
│       ├── server.js                     # Express HTTP + Socket.IO server (port 5000)
│       ├── app.js                        # Express middleware & /api routes
│       ├── config/db.js                  # MongoDB connection
│       ├── models/
│       │   ├── Incident.js               # Incident schema (+ Phase 1–5 & causalDagJson fields)
│       │   ├── TimelineEvent.js          # Incident timeline events
│       │   └── User.js                   # Engineer accounts
│       ├── controllers/
│       │   ├── WebhookController.js      # Async webhook & trace pipeline orchestration
│       │   ├── IncidentController.js     # CRUD + GET /api/incidents/:id/dag.json
│       │   ├── AnalyticsController.js    # Summary analytics endpoints
│       │   └── UserController.js         # Auth endpoints
│       ├── routes/
│       │   ├── webhookRoutes.js          # /api/webhooks/{datadog,prometheus,cloudwatch,kubernetes,traces}
│       │   └── incidentRoutes.js         # /api/incidents & /api/incidents/:id/dag.json
│       └── services/
│           ├── telemetryNormalizer.js    # Phase 1 provider & trace normalization
│           ├── traceCorrelator.js        # Canonical trace extraction & O(N) sliding buffer
│           ├── anomalyDetector.js        # Phase 2 metric & span anomaly scoring
│           ├── incidentIdentifier.js     # Phase 3 12-class taxonomy classifier
│           ├── evidenceCorrelator.js     # Phase 4 cross-signal correlation & evidence chain
│           ├── traceDagBuilder.js        # Phase 4 @dagrejs/graphlib Causal Trace DAG builder
│           ├── tinyFishService.js        # Phase 4.5 TinyFish external web search enrichment
│           └── ai/
│               ├── geminiReasoningService.js  # Phase 5 grounded RCA, safety gating & fallback
│               └── geminiService.js           # Compatibility wrapper
└── frontend/
    ├── package.json
    └── src/
        ├── context/IncidentContext.jsx   # REST hydration + Socket.IO real-time state
        ├── pages/
        │   ├── Dashboard.jsx             # Live incident overview & charts
        │   ├── IncidentsList.jsx         # Searchable/filterable incident table & grid
        │   ├── IncidentDetail.jsx        # Evidence chain, Causal Trace DAG, AI RCA & actions
        │   ├── WebhookSimulator.jsx      # 5-preset webhook & trace cascade simulator
        │   ├── ReportIncident.jsx        # Manual / voice-simulated incident submission
        │   ├── Analytics.jsx             # Measured incident analytics
        │   ├── Settings.jsx              # Platform configuration UI
        │   └── Login.jsx                 # Engineer sign-in & onboarding split view
        └── components/                   # Reusable UI components & Timeline
```

---

## Getting Started

### Prerequisites
- Node.js 20+
- MongoDB running locally (or MongoDB Atlas URI)

### 1. Install Dependencies
From the `sentinel-ai` root directory:
```bash
npm run install:all
```

### 2. Configure Backend Environment
Create `backend/.env`:
```env
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/sentinel-ai
JWT_SECRET=your_jwt_secret
FRONTEND_URL=http://localhost:5173
GEMINI_API_KEY=your_gemini_api_key

# Optional TinyFish External Web Search Enrichment
TINYFISH_API_KEY=your_tinyfish_api_key
TINYFISH_ENABLED=true
TINYFISH_TIMEOUT_MS=7000
```

### 3. Run Development Servers
From the `sentinel-ai` root directory:
```bash
npm run dev
```
- Backend runs on `http://localhost:5000`
- Frontend runs on `http://localhost:5173`

---

## Testing & Verification

Run the deterministic backend test suites from `backend/`:
```bash
node src/test-telemetry.js
node src/test-anomaly-detector.js
node src/test-incident-identifier.js
node src/test-evidence-correlator.js
node src/test-ai-reasoning.js
node src/test-trace-correlation.js
node src/test-trace-dag-builder.js
node src/test-tinyfish-service.js
node src/test-webhook-e2e.js
```

Build the frontend production bundle from `frontend/`:
```bash
npm run build
```

---

## Viewing the Causal Trace DAG

1. Open **Simulator** (`/simulator`) in the web app and click **Trigger Distributed Trace + Log Cascade alert**.
2. Open the newly created `[TRACES]` incident from **Dashboard** (`/dashboard`) or **Incidents** (`/incidents`).
3. Scroll to the **Causal trace DAG** panel to inspect the critical path, `pinpointedRootNodes`, `suppressedSymptomNodes`, and per-node correlated logs, or click **Download DAG JSON** (`GET /api/incidents/:id/dag.json`).
