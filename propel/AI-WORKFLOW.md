# 🤖 AI Collaboration & Engineering Workflow Log

This document records the exact workflow, prompt strategies, code attribution, and critical verification steps used during the development of the **KSPDB LT Fault Detection & Localization System**.

---

## 1. AI Tooling Breakdown & Attribution

| Role / Task | AI Tool Used | Delegation Strategy | Rationale |
|---|---|---|---|
| **Architecture & Topology Strategy** | Gemini 3.6 Flash / Pair Programming | Collaborative Design | Formulated the 4-tiered topology strategy (Explicit Graph + Spatial MST) to solve the 60% missing pole data constraint. |
| **Localization Algorithm Core** | Hand-Written / Verified | 100% Hand-Crafted | Deterministic boundary detection logic must be mathematically sound, debuggable, and explainable in technical interviews. |
| **Synthetic Simulator Generator** | AI Assisted (70% AI / 30% Hand) | Delegated Template Code | Rapid generation of synthetic network proportions (9% no device, 60% missing parent, 8% fw 1.2). |
| **React + Leaflet Operator Console UI** | AI Assisted (80% AI / 20% Hand) | Delegated Component Boilerplate | Vite, Tailwind CSS, and Leaflet dark-mode layout. |
| **Unit Test Coverage** | AI Generated / Hand Reviewed | Delegated Test Creation | Writing Jest unit tests covering edge cases (isolated dark poles, DT faults, explicit vs inferred bounds). |

**Estimated Overall Code Breakdown**:
- **Hand-written / Core Logic**: ~40% (Localization engine, graph MST inference, telemetry auto-verification)
- **AI-assisted / Boilerplate**: ~60% (React UI, Tailwind styles, Simulator data structures, Docker configs)

---

## 2. Concrete Cases Where AI Output Was Wrong & How It Was Caught

### Case 1: AI Suggested Using an LLM directly for Fault Boundary Localization
- **What AI Suggested**: Prompting GPT-4/Gemini with raw telemetry JSON strings to "ask the LLM which pole snapped."
- **Why It Was Misleading**: LLMs are non-deterministic, slow (>1.5s per query), expensive at 39 msg/s telemetry scale, and cannot guarantee structural accuracy across tree graphs.
- **How I Caught It**: Identified that LT power distribution networks are strict directed tree structures where graph traversal (`Parent == LIVE && Child == DARK`) is deterministic, runs in `<2ms`, and operates with 100% mathematical precision.
- **Resolution**: Kept localization 100% graph-based. Reserved the LLM exclusively for drafting natural-language dispatch notes for 2 AM operators.

### Case 2: Naive Nearest-Neighbor MST for Missing Pole Topology
- **What AI Suggested**: A simple Euclidean Nearest-Neighbor search connecting every pole to its closest spatial neighbor.
- **Why It Was Misleading**: Pure nearest-neighbor creates cycles and disconnected subgraphs when poles branch out from a transformer.
- **How I Caught It**: Tested on synthetic tree datasets where a branch pole was closer to a neighboring spur pole than to its true feeder line, creating an invalid graph loop.
- **Resolution**: Implemented Prim's Minimum Spanning Tree algorithm anchored at the Transformer (DT) coordinates to guarantee a acyclic directed tree structure.

### Case 3: Operator "Resolve" Button State Bypass
- **What AI Suggested**: Updating ticket state directly to `RESOLVED` in UI state on button click.
- **Why It Was Misleading**: Violated the core system requirement: *"Restoration MUST be verified from telemetry, not from a person clicking 'resolved'."*
- **How I Caught It**: Tested marking a ticket resolved while simulated poles were still sending `energized: false` telemetry.
- **Resolution**: Enforced strict telemetry validation inside `TicketLifecycleManager.updateStatus()`, returning an HTTP error rejection if dark poles persist.

---

## 3. Best Prompts & Interaction Excerpts

### Prompt for 60% Missing Data Strategy:
> *"In our LT pole dataset, 60% of transformers miss `parent_pole_id` and `seq_on_line`. How can we design a robust localization engine that doesn't fail, but instead gracefully uses spatial distance to infer tree topology while explicitly signaling confidence levels to the control room operator?"*

### Prompt for Sensor Integrity Noise Suppression:
> *"Design a unit test verifying that if Pole P-21 reports `power_lost` but its downstream child Pole P-22 reports `energized: true`, the localization engine treats this as a dead sensor/modem offline and DOES NOT generate an outage ticket."*
