"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.topologyService = exports.TopologyService = void 0;
class TopologyService {
    poles = new Map();
    dtMap = new Map();
    graph = new Map();
    dtPolesMap = new Map();
    feederDTsMap = new Map();
    loadNetwork(poles, transformers) {
        this.poles.clear();
        this.dtMap.clear();
        this.graph.clear();
        this.dtPolesMap.clear();
        this.feederDTsMap.clear();
        for (const dt of transformers) {
            this.dtMap.set(dt.dt_id, dt);
            if (!this.feederDTsMap.has(dt.feeder_id)) {
                this.feederDTsMap.set(dt.feeder_id, []);
            }
            this.feederDTsMap.get(dt.feeder_id).push(dt.dt_id);
        }
        for (const pole of poles) {
            this.poles.set(pole.pole_id, pole);
            if (!this.dtPolesMap.has(pole.dt_id)) {
                this.dtPolesMap.set(pole.dt_id, []);
            }
            this.dtPolesMap.get(pole.dt_id).push(pole.pole_id);
        }
        // Build graph for each DT
        for (const [dtId, poleIds] of this.dtPolesMap.entries()) {
            const dtPolesList = poleIds.map(id => this.poles.get(id)).filter(Boolean);
            const dtInfo = this.dtMap.get(dtId);
            this.buildDTGraph(dtId, dtPolesList, dtInfo);
        }
    }
    buildDTGraph(dtId, dtPoles, dtInfo) {
        if (dtPoles.length === 0)
            return;
        // Check if explicit topology exists for this DT (i.e. parent_pole_id present on most poles)
        const explicitCount = dtPoles.filter(p => p.parent_pole_id !== undefined && p.parent_pole_id !== null).length;
        const isExplicit = explicitCount > 0 && (explicitCount / dtPoles.length) >= 0.5;
        if (isExplicit) {
            // Tier 1: Explicit Graph
            for (const pole of dtPoles) {
                this.graph.set(pole.pole_id, {
                    pole,
                    parent_id: pole.parent_pole_id || null,
                    children_ids: [],
                    is_explicit: true
                });
            }
            // Populate children
            for (const pole of dtPoles) {
                if (pole.parent_pole_id && this.graph.has(pole.parent_pole_id)) {
                    this.graph.get(pole.parent_pole_id).children_ids.push(pole.pole_id);
                }
            }
        }
        else {
            // Tier 2: Geometric Minimum Spanning Tree (MST) Inference
            const rootLat = dtInfo ? dtInfo.lat : dtPoles[0].lat;
            const rootLon = dtInfo ? dtInfo.lon : dtPoles[0].lon;
            // Find pole closest to DT root
            let rootPole = dtPoles[0];
            let minDistToDT = Infinity;
            for (const p of dtPoles) {
                const d = this.haversineDistance(rootLat, rootLon, p.lat, p.lon);
                if (d < minDistToDT) {
                    minDistToDT = d;
                    rootPole = p;
                }
            }
            // Prim's algorithm for MST starting at rootPole
            const visited = new Set();
            visited.add(rootPole.pole_id);
            this.graph.set(rootPole.pole_id, {
                pole: rootPole,
                parent_id: null,
                children_ids: [],
                is_explicit: false
            });
            const unvisited = dtPoles.filter(p => p.pole_id !== rootPole.pole_id);
            while (unvisited.length > 0) {
                let bestParentId = null;
                let bestChildIdx = -1;
                let minEdgeDist = Infinity;
                for (const parentId of visited) {
                    const pNode = this.graph.get(parentId);
                    for (let i = 0; i < unvisited.length; i++) {
                        const candidate = unvisited[i];
                        const dist = this.haversineDistance(pNode.pole.lat, pNode.pole.lon, candidate.lat, candidate.lon);
                        if (dist < minEdgeDist) {
                            minEdgeDist = dist;
                            bestParentId = parentId;
                            bestChildIdx = i;
                        }
                    }
                }
                if (bestParentId && bestChildIdx !== -1) {
                    const childPole = unvisited.splice(bestChildIdx, 1)[0];
                    visited.add(childPole.pole_id);
                    this.graph.get(bestParentId).children_ids.push(childPole.pole_id);
                    this.graph.set(childPole.pole_id, {
                        pole: childPole,
                        parent_id: bestParentId,
                        children_ids: [],
                        is_explicit: false
                    });
                }
                else {
                    break; // Safety breakout if disconnected
                }
            }
        }
    }
    haversineDistance(lat1, lon1, lat2, lon2) {
        const R = 6371e3; // meters
        const phi1 = (lat1 * Math.PI) / 180;
        const phi2 = (lat2 * Math.PI) / 180;
        const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
        const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;
        const a = Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
            Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c; // Distance in meters
    }
    getPole(poleId) {
        return this.poles.get(poleId);
    }
    getGraphNode(poleId) {
        return this.graph.get(poleId);
    }
    getDTPoles(dtId) {
        return this.dtPolesMap.get(dtId) || [];
    }
    getFeederDTs(feederId) {
        return this.feederDTsMap.get(feederId) || [];
    }
    getAllPoles() {
        return Array.from(this.poles.values());
    }
    getAllDTs() {
        return Array.from(this.dtMap.values());
    }
    getDT(dtId) {
        return this.dtMap.get(dtId);
    }
    // Find downstream descendant poles for graph traversal
    getDownstreamPoles(rootPoleId) {
        const result = [];
        const queue = [rootPoleId];
        while (queue.length > 0) {
            const curr = queue.shift();
            result.push(curr);
            const node = this.graph.get(curr);
            if (node) {
                queue.push(...node.children_ids);
            }
        }
        return result;
    }
}
exports.TopologyService = TopologyService;
exports.topologyService = new TopologyService();
