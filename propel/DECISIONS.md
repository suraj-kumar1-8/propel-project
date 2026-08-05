# 📝 Architectural Decision Log (KSPDB System)

This document tracks major design choices, trade-offs, documented assumptions, and honest evaluations of system capabilities.

---

## Decision 1: Node.js + In-Memory Graph with SQLite Persistence vs Graph Database (Neo4j)
- **Status**: Accepted
- **Context**: KSPDB subdivision network scale is 38,400 poles (~2,400 poles per simulated subdivision).
- **Decision**: Represent tree graph in memory using TypeScript `Map<string, NetworkGraphNode>` backed by fast spatial indexing rather than deploying Neo4j or PostGIS containers.
- **Rationale**: Graph operations (parent-child lookups and downstream tree traversal) run in `<1ms` in memory. This eliminates container startup dependencies, ensuring single-command `docker compose up` reliability.
- **Alternatives Rejected**: Neo4j (too heavy for docker demo, >1GB RAM idle usage).

---

## Decision 2: 4-Tiered Topology Strategy for Missing Data (60% No-Parent Problem)
- **Status**: Accepted
- **Context**: 60% of DTs in the registry export lack `seq_on_line` and `parent_pole_id`.
- **Decision**: Implement Tier 1 (Explicit Graph) for 40% with data, Tier 2 (Directional Minimum Spanning Tree from lat/lon) for 60% without data, and Tier 3 (DT Transformer Fuse Fallback) for coarse clusters.
- **Rationale**: Rather than failing or demanding complete data, the system gracefully degrades and communicates confidence honest to control room operators via UI badges (`HIGH` vs `MEDIUM`).

---

## Decision 3: Telemetry-Enforced Status Machine (No Manual Fake Resolve)
- **Status**: Accepted
- **Context**: Operators routinely resolve tickets on button clicks without verifying physical line repairs.
- **Decision**: The `TicketLifecycleManager` checks actual pole telemetry state when a user attempts to transition a ticket to `RESOLVED` or `CLOSED`. If dark poles remain, the API rejects the transition with an HTTP error.
- **Rationale**: Enforces operational truth. Restoration MUST be verified from telemetry.

---

## Decision 4: Deterministic Graph Engine vs LLM for Localization
- **Status**: Accepted
- **Context**: AI evaluation requirement.
- **Decision**: Keep fault localization 100% deterministic (graph traversal). Limit LLM usage to drafting plain-English dispatch notes for 2 AM operators.
- **Rationale**: An LLM used for localization would be non-deterministic, slow (>1s latency vs 2ms graph traversal), costly, and impossible to defend in safety-critical power grid operations.

---

## 📌 Documented Assumptions
1. **Clock Skew Window**: Skew between pole clocks and server time is assumed to be within ±10 minutes.
2. **Radial Network Constraint**: Every LT line operates as a tree/radial structure fed from one DT transformer (no loop feeds).
3. **Scheduled Outage Overrun**: Scheduled shutdowns routinely overrun by up to 30 minutes; telemetry overrides scheduled outage suppression if live power returns early.

---

## 🔮 What I'd Do With Two More Weeks
1. **Dynamic Topology Learning from Historical Telemetry**: Implement a co-occurrence correlation algorithm that learns missing parent-child links over time by recording which poles consistently trip together during past weather events.
2. **PostGIS Spatial Database Integration**: Add native PostGIS GIS layers for exact GIS shapefile rendering of power line conductors.
3. **Substation Breaker Integration**: Integrate SCADA feeder trip protocol ingest.

---

## ⚠️ Currently Fragile Areas
1. **Dense Urban Mesh MST Inaccuracy**: In high-density urban areas with closely parallel lines, distance-based MST inference (Tier 2) can occasionally link adjacent poles across different spurs.
2. **In-Memory Volatility**: Simulator grid state is currently maintained in memory for maximum throughput; adding persistent SQLite WAL table storage ensures state persistence across container restarts.
