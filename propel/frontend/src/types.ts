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
  target_asset_id: string;
  affected_poles_count: number;
  affected_households: number;
  confidence_tier: ConfidenceTier;
  confidence_score: number;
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

export interface PoleData {
  pole_id: string;
  lat: number;
  lon: number;
  feeder_id: string;
  dt_id: string;
  seq_on_line?: number | null;
  parent_pole_id?: string | null;
  device_id?: string | null;
}

export interface PoleStateData {
  pole: PoleData;
  state?: {
    energized: boolean;
    last_seen: string;
    battery_mv?: number;
    rssi?: number;
  };
}

export interface SuppressionEvent {
  id: string;
  scope: 'sensor' | 'scheduled_outage';
  asset_id?: string;
  pole_id?: string;
  reason: string;
  timestamp: string;
}
