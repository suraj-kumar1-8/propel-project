"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.simulator = exports.FaultSimulator = void 0;
const topology_1 = require("./topology");
const ingest_1 = require("./ingest");
class FaultSimulator {
    syntheticPoles = [];
    syntheticDTs = [];
    activeOutages = new Map(); // assetId -> darkPoleIds
    initializeNetwork(poleCount = 2400) {
        this.syntheticDTs = [];
        this.syntheticPoles = [];
        const numSubstations = 4;
        const numFeeders = 31;
        const numDTs = 120; // 120 DTs for responsive high-performance mock
        const baseLat = 12.9716;
        const baseLon = 77.5946;
        // Generate DTs
        for (let i = 1; i <= numDTs; i++) {
            const dtId = `D${i.toString().padStart(4, '0')}`;
            const feederId = `F-${(Math.floor((i - 1) / 4) + 1).toString().padStart(3, '0')}`;
            const latOffset = (Math.random() - 0.5) * 0.15;
            const lonOffset = (Math.random() - 0.5) * 0.15;
            this.syntheticDTs.push({
                dt_id: dtId,
                feeder_id: feederId,
                lat: baseLat + latOffset,
                lon: baseLon + lonOffset,
                capacity_kva: [63, 100, 250, 500][Math.floor(Math.random() * 4)],
                households_served: Math.floor(Math.random() * 150) + 40
            });
        }
        // Generate Poles (Poles per DT: ~20)
        let globalPoleIndex = 1;
        for (const dt of this.syntheticDTs) {
            const polesInDT = Math.floor(Math.random() * 12) + 12; // 12 to 24 poles
            const hasExplicitTopology = Math.random() >= 0.60; // 40% explicit, 60% missing topology
            let lastPoleId = null;
            for (let j = 1; j <= polesInDT; j++) {
                const poleId = `P-${globalPoleIndex.toString().padStart(6, '0')}`;
                const latOffset = dt.lat + (j * 0.0003) + (Math.random() - 0.5) * 0.0001;
                const lonOffset = dt.lon + (j * 0.0003) + (Math.random() - 0.5) * 0.0001;
                const isDeviceFitted = Math.random() >= 0.09; // 91% devices fitted, 9% no device
                const deviceId = isDeviceFitted ? `KSPDB-SD${dt.feeder_id.slice(-2)}-${dt.dt_id}-${globalPoleIndex}` : null;
                const pole = {
                    pole_id: poleId,
                    lat: latOffset,
                    lon: lonOffset,
                    feeder_id: dt.feeder_id,
                    dt_id: dt.dt_id,
                    seq_on_line: hasExplicitTopology ? j : null,
                    parent_pole_id: hasExplicitTopology ? lastPoleId : null,
                    pole_type: j === 1 ? 'TRANSFORMER_POLE' : 'LT_TANGENT',
                    ward: `Ward-${Math.floor(Math.random() * 20) + 1}`,
                    pincode: Math.random() >= 0.03 ? `5600${Math.floor(Math.random() * 90) + 10}` : null,
                    device_id: deviceId
                };
                this.syntheticPoles.push(pole);
                lastPoleId = poleId;
                globalPoleIndex++;
            }
        }
        // Load into Topology Service
        topology_1.topologyService.loadNetwork(this.syntheticPoles, this.syntheticDTs);
        // Initialize all poles as LIVE
        this.sendBaselineTelemetry();
        return {
            polesCount: this.syntheticPoles.length,
            dtsCount: this.syntheticDTs.length,
            feedersCount: numFeeders
        };
    }
    sendBaselineTelemetry() {
        const allPoles = topology_1.topologyService.getAllPoles();
        const nowIso = new Date().toISOString();
        for (const pole of allPoles) {
            if (!pole.device_id)
                continue;
            ingest_1.ingestService.ingestMessage({
                device_id: pole.device_id,
                pole_id: pole.pole_id,
                event: 'heartbeat',
                energized: true,
                ts: nowIso,
                seq: 1,
                battery_mv: 3700,
                rssi: -75,
                fw: Math.random() < 0.08 ? '1.2.4' : '1.4.2'
            });
        }
    }
    injectSpanFault(targetPoleId) {
        const downstreamPoleIds = topology_1.topologyService.getDownstreamPoles(targetPoleId);
        this.activeOutages.set(targetPoleId, downstreamPoleIds);
        this.dispatchPowerLossTelemetry(downstreamPoleIds);
        return { targetPoleId, affectedPoles: downstreamPoleIds.length };
    }
    injectDTFault(dtId) {
        const dtPoles = topology_1.topologyService.getDTPoles(dtId);
        this.activeOutages.set(dtId, dtPoles);
        this.dispatchPowerLossTelemetry(dtPoles);
        return { dtId, affectedPoles: dtPoles.length };
    }
    injectFeederFault(feederId) {
        const dtIds = topology_1.topologyService.getFeederDTs(feederId);
        const feederPoles = [];
        for (const dtId of dtIds) {
            feederPoles.push(...topology_1.topologyService.getDTPoles(dtId));
        }
        this.activeOutages.set(feederId, feederPoles);
        this.dispatchPowerLossTelemetry(feederPoles);
        return { feederId, affectedPoles: feederPoles.length };
    }
    injectSensorFault(poleId) {
        const pole = topology_1.topologyService.getPole(poleId);
        if (!pole || !pole.device_id)
            return { error: 'Pole has no device' };
        ingest_1.ingestService.ingestMessage({
            device_id: pole.device_id,
            pole_id: pole.pole_id,
            event: 'power_lost',
            energized: false,
            ts: new Date().toISOString(),
            seq: 99,
            battery_mv: 2900, // Dying battery false signal
            rssi: -105,
            fw: '1.4.2'
        });
        return { poleId, status: 'Sensor fault injected (isolated dark pole)' };
    }
    repairAsset(assetId) {
        const darkPoles = this.activeOutages.get(assetId) || [];
        this.activeOutages.delete(assetId);
        const now = Date.now();
        for (const pId of darkPoles) {
            const pole = topology_1.topologyService.getPole(pId);
            if (!pole || !pole.device_id)
                continue;
            // Send boot event
            ingest_1.ingestService.ingestMessage({
                device_id: pole.device_id,
                pole_id: pole.pole_id,
                event: 'boot',
                energized: true,
                ts: new Date(now).toISOString(),
                seq: 0,
                battery_mv: 3750,
                rssi: -72,
                fw: '1.4.2'
            });
            // Send power_restored event
            ingest_1.ingestService.ingestMessage({
                device_id: pole.device_id,
                pole_id: pole.pole_id,
                event: 'power_restored',
                energized: true,
                ts: new Date(now + 2000).toISOString(),
                seq: 1,
                battery_mv: 3750,
                rssi: -72,
                fw: '1.4.2'
            });
        }
        return { assetId, restoredPoles: darkPoles.length };
    }
    dispatchPowerLossTelemetry(poleIds) {
        const now = Date.now();
        for (const pId of poleIds) {
            const pole = topology_1.topologyService.getPole(pId);
            if (!pole || !pole.device_id)
                continue;
            const fw = Math.random() < 0.08 ? '1.2.4' : '1.4.2'; // 8% fw 1.2
            const isFw12 = fw.startsWith('1.2');
            if (isFw12) {
                // FW 1.2 never sends power_lost - goes silent!
                continue;
            }
            // 30% of dying messages lost during power loss
            if (Math.random() < 0.30) {
                continue; // Message lost in capacitor drain
            }
            // Add clock skew (±45s)
            const skewMs = (Math.random() - 0.5) * 90000;
            const eventTs = new Date(now + skewMs).toISOString();
            ingest_1.ingestService.ingestMessage({
                device_id: pole.device_id,
                pole_id: pole.pole_id,
                event: 'power_lost',
                energized: false,
                ts: eventTs,
                seq: 42,
                battery_mv: 3400,
                rssi: -88,
                fw
            });
        }
    }
    getSyntheticNetworkSummary() {
        return {
            totalPoles: this.syntheticPoles.length,
            totalDTs: this.syntheticDTs.length,
            activeOutageAssets: Array.from(this.activeOutages.keys())
        };
    }
}
exports.FaultSimulator = FaultSimulator;
exports.simulator = new FaultSimulator();
