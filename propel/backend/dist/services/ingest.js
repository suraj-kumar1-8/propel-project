"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ingestService = exports.TelemetryIngestService = void 0;
const engine_1 = require("./engine");
const topology_1 = require("./topology");
class TelemetryIngestService {
    deviceSeqMap = new Map();
    processedCount = 0;
    duplicateCount = 0;
    staleCount = 0;
    burstBuffer = [];
    isProcessingBatch = false;
    ingestMessage(payload) {
        // 1. Clock skew check (±10 min tolerance for system time)
        const eventTime = Date.parse(payload.ts);
        if (isNaN(eventTime)) {
            return { status: 'REJECTED', reason: 'Invalid timestamp ISO format' };
        }
        const now = Date.now();
        const diffSeconds = Math.abs(now - eventTime) / 1000;
        if (diffSeconds > 600) { // >10 mins out of bounds
            this.staleCount++;
            return { status: 'STALE', reason: 'Clock skew outside 10 minute window' };
        }
        // 2. Sequence monotonic check per device
        const lastSeq = this.deviceSeqMap.get(payload.device_id);
        if (payload.event === 'boot') {
            // Device rebooted -> reset sequence tracking
            this.deviceSeqMap.set(payload.device_id, payload.seq);
        }
        else if (lastSeq !== undefined) {
            if (payload.seq <= lastSeq) {
                this.duplicateCount++;
                return { status: 'DUPLICATE', reason: `Sequence ${payload.seq} <= last seen ${lastSeq}` };
            }
            this.deviceSeqMap.set(payload.device_id, payload.seq);
        }
        else {
            this.deviceSeqMap.set(payload.device_id, payload.seq);
        }
        // 3. Trust pole_id over device_id for location mapping
        const pole = topology_1.topologyService.getPole(payload.pole_id);
        if (!pole) {
            return { status: 'REJECTED', reason: `Pole ID ${payload.pole_id} not registered in topology` };
        }
        // 4. Update state store
        const state = {
            pole_id: payload.pole_id,
            device_id: payload.device_id,
            energized: payload.energized,
            last_seen: payload.ts,
            battery_mv: payload.battery_mv,
            rssi: payload.rssi,
            fw: payload.fw,
            seq: payload.seq
        };
        engine_1.localizationEngine.updatePoleState(state);
        this.processedCount++;
        return { status: 'ACCEPTED' };
    }
    batchIngest(payloads) {
        let accepted = 0;
        let duplicates = 0;
        let stale = 0;
        let rejected = 0;
        for (const p of payloads) {
            const res = this.ingestMessage(p);
            if (res.status === 'ACCEPTED')
                accepted++;
            else if (res.status === 'DUPLICATE')
                duplicates++;
            else if (res.status === 'STALE')
                stale++;
            else
                rejected++;
        }
        return { accepted, duplicates, stale, rejected };
    }
    getStats() {
        return {
            processedCount: this.processedCount,
            duplicateCount: this.duplicateCount,
            staleCount: this.staleCount,
            trackedDevices: this.deviceSeqMap.size
        };
    }
}
exports.TelemetryIngestService = TelemetryIngestService;
exports.ingestService = new TelemetryIngestService();
