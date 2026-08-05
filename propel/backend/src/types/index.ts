export type EventType = 'heartbeat' | 'power_lost' | 'power_restored' | 'boot';

export interface TelemetryPayload {
  device_id: string;
  pole_id: string;
  event: EventType;
  energized: boolean;
  ts: string; // ISO format
  seq: number;
  battery_mv: number;
  rssi: number;
  fw: string;
}

export interface Pole {
  pole_id: string;
  lat: number;
  lon: number;
  feeder_id: string;
  dt_id: string;
  seq_on_line?: number | null;
  parent_pole_id?: string | null;
  pole_type: string;
  ward: string;
  pincode?: string | null;
  device_id?: string | null;
}

export interface Transformer {
  dt_id: string;
  feeder_id: string;
  lat: number;
  lon: number;
  capacity_kva: number;
  households_served: number;
}

export interface ScheduledOutage {
  id: string;
  scope: 'feeder' | 'dt';
  target_id: string;
  start: string;
  end: string;
  reason: string;
}

export type TicketStatus = 'DETECTED' | 'ACKNOWLEDGED' | 'CREW_ASSIGNED' | 'RESOLVED' | 'VERIFIED' | 'CLOSED';
export type FaultType = 'SPAN_FAULT' | 'DT_FAULT' | 'FEEDER_FAULT';
export type ConfidenceTier = 'HIGH' | 'MEDIUM' | 'DT_FALLBACK';

export interface Coordinates {
  lat: number;
  lon: number;
}

export interface Ticket {
  id: string;
  type: FaultType;
  status: TicketStatus;
  target_asset_id: string; // e.g. "Span P-010 -> P-011" or "DT D0112"
  affected_poles_count: number;
  affected_households: number;
  confidence_tier: ConfidenceTier;
  confidence_score: number; // 0 - 100
  reasoning: string;
  coordinates: Coordinates;
  pincode: string;
  dt_id: string;
  feeder_id: string;
  created_at: string;
  updated_at: string;
  dispatch_note?: string;
  assigned_crew?: string;
  rejection_reason?: string;
}

export interface PoleState {
  pole_id: string;
  device_id?: string;
  energized: boolean;
  last_seen: string;
  battery_mv?: number;
  rssi?: number;
  fw?: string;
  seq?: number;
  is_silence_timeout?: boolean;
  is_sensor_fault?: boolean;
}

export interface SuppressionEvent {
  id: string;
  scope: 'sensor' | 'scheduled_outage';
  asset_id?: string;
  pole_id?: string;
  reason: string;
  timestamp: string;
}
