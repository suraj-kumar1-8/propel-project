# ⚡ KSPDB LT Fault Detection & Localization System

> **Karnataka State Power Distribution Board (KSPDB) — Subdivision-07 Take-Home Engineering System**
> Automated edge-level fault boundary localization, telemetry deduplication, noise suppression, and 2 AM operator control console.

---

## 📌 Executive Summary
When a low-tension (LT) power line snaps or a transformer fuse blows, conventional control rooms take ~2 hours to locate the physical failure point by sending linemen to walk lines pole-by-pole. 

The **KSPDB Localization System** cuts this detection and localization time to **under 2 minutes (<120s)** using node-level telemetry (energized/dark status) reported by pole devices across radial transformer networks.

### 🌟 Key Technical Highlights
- **4-Tiered Topology & Confidence Engine**: Handles the **60% missing pole sequence data** problem by combining Tier 1 explicit graph traversal with Tier 2 geometric Minimum Spanning Tree (MST) spatial inference.
- **High-Throughput Telemetry Ingest**: Sustains >500 msg/s and handles 5,000-message burst spikes with sequence tracking (`seq`), deduplication, and ±90s clock skew windowing.
- **Sensor Integrity & Noise Suppression**: Automatically filters out dead modems/dying batteries (isolated dark poles with live children downstream) to prevent false dispatch tickets.
- **Telemetry-Enforced Ticket Restoration**: Refuses manual ticket closure if underlying pole telemetry still reports dark status.
- **AI-Powered Crew Dispatch Summarizer**: Uses LLM integration (Gemini/OpenAI) to draft plain-English dispatch instructions for control room operators at 2 AM.

---

## 🚀 One-Command Quickstart

Run the complete seeded full-stack system with a single command:

```bash
docker compose up
```

- **Operator Console UI**: `http://localhost:3000`
- **Backend API & WebSockets**: `http://localhost:4000`

---

## 🛠️ Tech Stack

- **Backend**: Node.js, TypeScript, Express, WebSockets (`ws`).
- **Frontend**: React 18, Vite, Tailwind CSS, Leaflet (`react-leaflet`).
- **Engine**: Graph traversal, Prim's Spatial Minimum Spanning Tree, Euclidean & Haversine distance functions.
- **AI**: Gemini 1.5 Flash / OpenAI API (with zero-fail deterministic fallback).
- **Containerization**: Multi-service Docker & Docker Compose.

---

## 📚 Documentation Map

1. [`ARCHITECTURE.md`](./ARCHITECTURE.md) — System architecture, topology graph inference, localization algorithm, noise suppression, and storage design.
2. [`DEPLOYMENT.md`](./DEPLOYMENT.md) — Prerequisites, environment variables, step-by-step commands, public deployment guide, and troubleshooting.
3. [`DECISIONS.md`](./DECISIONS.md) — Architectural decision log, trade-offs, assumptions, and future enhancements.
4. [`AI-WORKFLOW.md`](./AI-WORKFLOW.md) — Documentation of AI-assisted tools, prompts, code attribution, and verification cases.

---

## 🎮 Interactive Fault Simulator Features

The operator console includes an interactive simulation panel allowing evaluation of all edge cases:
- **Inject Span Fault**: Triggers a line snap on an LT spur with realistic capacitor dying message drops (30%) and firmware 1.2 silence.
- **Inject DT Fault**: Simulates a transformer HT fuse blow knocking out all downstream poles.
- **Inject Feeder Fault**: Simulates a substation feeder trip.
- **Inject Dead Sensor Noise**: Injects an isolated dark pole signal with live children to prove noise suppression prevents false tickets.
- **Restore Asset**: Emits `boot` and `power_restored` telemetry to test auto-verification and ticket resolution.
