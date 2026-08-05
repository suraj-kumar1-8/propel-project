"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.localizationEngine = exports.FaultLocalizationEngine = void 0;
class FaultLocalizationEngine {
    poleStates = new Map();
    scheduledOutages = [];
    suppressionEvents = [];
    maxSuppressionEvents = 12;
    updatePoleState(state) {
        this.poleStates.set(state.pole_id, state);
    }
    setScheduledOutages(outages) {
        this.scheduledOutages = outages;
    }
    getPoleState(poleId) {
        return this.poleStates.get(poleId);
    }
    clearSuppressionEvents() {
        this.suppressionEvents = [];
    }
    getSuppressionEvents() {
        return this.suppressionEvents.slice().reverse();
    }
    recordSuppression(event) {
        this.suppressionEvents.unshift({
            id: `SUP-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            timestamp: new Date().toISOString(),
            ...event
        });
        if (this.suppressionEvents.length > this.maxSuppressionEvents) {
            this.suppressionEvents.length = this.maxSuppressionEvents;
        }
    }
    analyzeNetwork(topology) {
        const tickets = [];
        const allPoles = topology.getAllPoles();
        const allDTs = topology.getAllDTs();
        const processedPoles = new Set();
        const nowIso = new Date().toISOString();
        // Group poles by feeder and DT
        const feederMap = new Map(); // feederId -> dtIds
        for (const dt of allDTs) {
            if (!feederMap.has(dt.feeder_id)) {
                feederMap.set(dt.feeder_id, []);
            }
            feederMap.get(dt.feeder_id).push(dt.dt_id);
        }
        // STEP 1: Check Feeder Faults
        for (const [feederId, dtIds] of feederMap.entries()) {
            let totalFeederPoles = 0;
            let totalFeederDarkPoles = 0;
            for (const dtId of dtIds) {
                const pIds = topology.getDTPoles(dtId);
                totalFeederPoles += pIds.length;
                for (const pId of pIds) {
                    const s = this.poleStates.get(pId);
                    if (s && !s.energized) {
                        totalFeederDarkPoles++;
                    }
                }
            }
            if (totalFeederPoles > 0 && (totalFeederDarkPoles / totalFeederPoles) >= 0.88) {
                // Check if suppressed by scheduled feeder outage
                if (this.isScheduledOutageActive('feeder', feederId)) {
                    this.recordSuppression({
                        scope: 'scheduled_outage',
                        asset_id: feederId,
                        reason: `Suppressed: scheduled outage window active for feeder ${feederId} (maintenance/curtailment, no fresh incident)`
                    });
                    continue;
                }
                // Mark all poles as processed
                for (const dtId of dtIds) {
                    for (const pId of topology.getDTPoles(dtId)) {
                        processedPoles.add(pId);
                    }
                }
                const samplePole = topology.getPole(topology.getDTPoles(dtIds[0])[0]);
                let totalHouseholds = 0;
                for (const dtId of dtIds) {
                    const dt = topology.getDT(dtId);
                    if (dt)
                        totalHouseholds += dt.households_served;
                }
                tickets.push({
                    id: `TKT-FEEDER-${feederId}-${Date.now().toString().slice(-6)}`,
                    type: 'FEEDER_FAULT',
                    status: 'DETECTED',
                    target_asset_id: `Feeder Main Bus (${feederId})`,
                    affected_poles_count: totalFeederDarkPoles,
                    affected_households: totalHouseholds,
                    confidence_tier: 'HIGH',
                    confidence_score: 95,
                    reasoning: `All DTs under Feeder ${feederId} are reporting 88%+ dark poles simultaneously. High-tension Feeder Tripped/Faulted.`,
                    coordinates: samplePole ? { lat: samplePole.lat, lon: samplePole.lon } : { lat: 12.9716, lon: 77.5946 },
                    pincode: samplePole?.pincode || '560001',
                    dt_id: dtIds[0],
                    feeder_id: feederId,
                    created_at: nowIso,
                    updated_at: nowIso
                });
            }
        }
        // STEP 2: Check DT / HT Transformer Fuse Faults
        for (const dt of allDTs) {
            const dtPoles = topology.getDTPoles(dt.dt_id);
            if (dtPoles.length === 0)
                continue;
            let darkCount = 0;
            for (const pId of dtPoles) {
                const s = this.poleStates.get(pId);
                if (s && !s.energized) {
                    darkCount++;
                }
            }
            const darkRatio = darkCount / dtPoles.length;
            if (darkRatio >= 0.85) {
                // Skip if already captured in feeder fault
                if (dtPoles.every(p => processedPoles.has(p)))
                    continue;
                // Check if suppressed by scheduled DT outage
                if (this.isScheduledOutageActive('dt', dt.dt_id)) {
                    this.recordSuppression({
                        scope: 'scheduled_outage',
                        asset_id: dt.dt_id,
                        reason: `Suppressed: scheduled outage window active for DT ${dt.dt_id} (planned maintenance, no live fault ticket)`
                    });
                    continue;
                }
                dtPoles.forEach(p => processedPoles.add(p));
                tickets.push({
                    id: `TKT-DT-${dt.dt_id}-${Date.now().toString().slice(-6)}`,
                    type: 'DT_FAULT',
                    status: 'DETECTED',
                    target_asset_id: `Transformer ${dt.dt_id} (HT Fuse / Jumper)`,
                    affected_poles_count: darkCount,
                    affected_households: dt.households_served,
                    confidence_tier: 'HIGH',
                    confidence_score: Math.min(96, Math.round(darkRatio * 100)),
                    reasoning: `${darkCount}/${dtPoles.length} (${Math.round(darkRatio * 100)}%) poles under DT ${dt.dt_id} dark at once with no live root pole. HT Fuse / DT Jumper blown.`,
                    coordinates: { lat: dt.lat, lon: dt.lon },
                    pincode: topology.getPole(dtPoles[0])?.pincode || '560001',
                    dt_id: dt.dt_id,
                    feeder_id: dt.feeder_id,
                    created_at: nowIso,
                    updated_at: nowIso
                });
            }
        }
        // STEP 3: Boundary Detection & Span Fault Localization
        for (const dt of allDTs) {
            const dtPoles = topology.getDTPoles(dt.dt_id);
            for (const poleId of dtPoles) {
                if (processedPoles.has(poleId))
                    continue;
                const node = topology.getGraphNode(poleId);
                if (!node)
                    continue;
                const parentState = node.parent_id ? this.poleStates.get(node.parent_id) : null;
                const currState = this.poleStates.get(poleId);
                // Check for boundary: Parent is LIVE (or root) AND Current Pole is DARK
                const isParentLive = !node.parent_id || (parentState && parentState.energized);
                const isCurrDark = currState && !currState.energized;
                if (isParentLive && isCurrDark) {
                    // NOISE FILTER CHECK: Check if this is a single isolated dark pole with LIVE children downstream
                    const downstreamPoleIds = topology.getDownstreamPoles(poleId);
                    const childrenStateLive = node.children_ids.some(cId => {
                        const cs = this.poleStates.get(cId);
                        return cs && cs.energized;
                    });
                    if (childrenStateLive) {
                        // SENSOR FAULT / DEAD MODEM - DO NOT ALERT!
                        this.recordSuppression({
                            scope: 'sensor',
                            pole_id: poleId,
                            asset_id: dt.dt_id,
                            reason: `Suppressed: isolated dark pole ${poleId} with live downstream poles (sensor fault / dead modem, no real outage pattern)`
                        });
                        continue;
                    }
                    // Count dark downstream poles
                    let darkDownstream = 0;
                    for (const dId of downstreamPoleIds) {
                        const ds = this.poleStates.get(dId);
                        if (ds && !ds.energized) {
                            darkDownstream++;
                            processedPoles.add(dId);
                        }
                    }
                    const targetSpan = node.parent_id
                        ? `Span ${node.parent_id} ➔ ${poleId}`
                        : `DT Lead Span ➔ ${poleId}`;
                    const confidenceTier = node.is_explicit ? 'HIGH' : 'MEDIUM';
                    const confidenceScore = node.is_explicit ? 92 : 75;
                    const estimatedHouseholds = Math.round((dt.households_served / dtPoles.length) * Math.max(1, darkDownstream));
                    tickets.push({
                        id: `TKT-SPAN-${poleId}-${Date.now().toString().slice(-6)}`,
                        type: 'SPAN_FAULT',
                        status: 'DETECTED',
                        target_asset_id: targetSpan,
                        affected_poles_count: darkDownstream,
                        affected_households: estimatedHouseholds,
                        confidence_tier: confidenceTier,
                        confidence_score: confidenceScore,
                        reasoning: node.is_explicit
                            ? `Crisp boundary detected on explicit topology: Pole ${node.parent_id || 'DT'} is LIVE, Pole ${poleId} is DARK. ${darkDownstream} downstream poles affected.`
                            : `Inferred boundary detected on spatial MST graph: Nearest upstream pole ${node.parent_id || 'DT'} is LIVE, Pole ${poleId} is DARK. ${darkDownstream} downstream poles affected.`,
                        coordinates: { lat: node.pole.lat, lon: node.pole.lon },
                        pincode: node.pole.pincode || '560001',
                        dt_id: dt.dt_id,
                        feeder_id: dt.feeder_id,
                        created_at: nowIso,
                        updated_at: nowIso
                    });
                }
            }
        }
        return tickets;
    }
    isScheduledOutageActive(scope, targetId) {
        const now = new Date();
        for (const outage of this.scheduledOutages) {
            if (outage.scope === scope && outage.target_id === targetId) {
                const start = new Date(outage.start);
                const end = new Date(outage.end);
                // Add 30-minute overrun buffer
                const bufferEnd = new Date(end.getTime() + 30 * 60 * 1000);
                if (now >= start && now <= bufferEnd) {
                    return true;
                }
            }
        }
        return false;
    }
}
exports.FaultLocalizationEngine = FaultLocalizationEngine;
exports.localizationEngine = new FaultLocalizationEngine();
