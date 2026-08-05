import { TelemetryPayload, PoleState } from '../types';
import { localizationEngine } from './engine';
import { topologyService } from './topology';

export class TelemetryIngestService {
  private deviceSeqMap: Map<string, number> = new Map();
  private processedCount: number = 0;
  private duplicateCount: number = 0;
  private staleCount: number = 0;
  private burstBuffer: TelemetryPayload[] = [];
  private isProcessingBatch: boolean = false;

  public ingestMessage(payload: TelemetryPayload): { status: 'ACCEPTED' | 'DUPLICATE' | 'STALE' | 'REJECTED'; reason?: string } {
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
    } else if (lastSeq !== undefined) {
      if (payload.seq <= lastSeq) {
        this.duplicateCount++;
        return { status: 'DUPLICATE', reason: `Sequence ${payload.seq} <= last seen ${lastSeq}` };
      }
      this.deviceSeqMap.set(payload.device_id, payload.seq);
    } else {
      this.deviceSeqMap.set(payload.device_id, payload.seq);
    }

    // 3. Trust pole_id over device_id for location mapping
    const pole = topologyService.getPole(payload.pole_id);
    if (!pole) {
      return { status: 'REJECTED', reason: `Pole ID ${payload.pole_id} not registered in topology` };
    }

    // 4. Update state store
    const state: PoleState = {
      pole_id: payload.pole_id,
      device_id: payload.device_id,
      energized: payload.energized,
      last_seen: payload.ts,
      battery_mv: payload.battery_mv,
      rssi: payload.rssi,
      fw: payload.fw,
      seq: payload.seq
    };

    localizationEngine.updatePoleState(state);
    this.processedCount++;

    return { status: 'ACCEPTED' };
  }

  public batchIngest(payloads: TelemetryPayload[]): { accepted: number; duplicates: number; stale: number; rejected: number } {
    let accepted = 0;
    let duplicates = 0;
    let stale = 0;
    let rejected = 0;

    for (const p of payloads) {
      const res = this.ingestMessage(p);
      if (res.status === 'ACCEPTED') accepted++;
      else if (res.status === 'DUPLICATE') duplicates++;
      else if (res.status === 'STALE') stale++;
      else rejected++;
    }

    return { accepted, duplicates, stale, rejected };
  }

  public getStats() {
    return {
      processedCount: this.processedCount,
      duplicateCount: this.duplicateCount,
      staleCount: this.staleCount,
      trackedDevices: this.deviceSeqMap.size
    };
  }
}

export const ingestService = new TelemetryIngestService();
