import { TopologyService } from '../src/services/topology';
import { FaultLocalizationEngine } from '../src/services/engine';
import { Pole, Transformer } from '../src/types';

describe('FaultLocalizationEngine Unit Tests', () => {
  let topology: TopologyService;
  let engine: FaultLocalizationEngine;

  beforeEach(() => {
    topology = new TopologyService();
    engine = new FaultLocalizationEngine();
  });

  test('Tier 1: Localizes Span Fault on Explicit Topology with HIGH Confidence', () => {
    const dt: Transformer = {
      dt_id: 'DT-001',
      feeder_id: 'F-001',
      lat: 12.97,
      lon: 77.59,
      capacity_kva: 100,
      households_served: 80
    };

    const poles: Pole[] = [
      { pole_id: 'P-1', lat: 12.9701, lon: 77.5901, feeder_id: 'F-001', dt_id: 'DT-001', seq_on_line: 1, parent_pole_id: null, pole_type: 'T', ward: 'W1' },
      { pole_id: 'P-2', lat: 12.9702, lon: 77.5902, feeder_id: 'F-001', dt_id: 'DT-001', seq_on_line: 2, parent_pole_id: 'P-1', pole_type: 'T', ward: 'W1' },
      { pole_id: 'P-3', lat: 12.9703, lon: 77.5903, feeder_id: 'F-001', dt_id: 'DT-001', seq_on_line: 3, parent_pole_id: 'P-2', pole_type: 'T', ward: 'W1' }
    ];

    topology.loadNetwork(poles, [dt]);

    // P-1 is LIVE, P-2 and P-3 are DARK
    engine.updatePoleState({ pole_id: 'P-1', energized: true, last_seen: new Date().toISOString() });
    engine.updatePoleState({ pole_id: 'P-2', energized: false, last_seen: new Date().toISOString() });
    engine.updatePoleState({ pole_id: 'P-3', energized: false, last_seen: new Date().toISOString() });

    const tickets = engine.analyzeNetwork(topology);

    expect(tickets.length).toBe(1);
    expect(tickets[0].type).toBe('SPAN_FAULT');
    expect(tickets[0].target_asset_id).toBe('Span P-1 ➔ P-2');
    expect(tickets[0].confidence_tier).toBe('HIGH');
    expect(tickets[0].affected_poles_count).toBe(2);
  });

  test('Tier 2: Inferred Spatial MST Tree Localizes Fault with MEDIUM Confidence', () => {
    const dt: Transformer = {
      dt_id: 'DT-002',
      feeder_id: 'F-001',
      lat: 12.97,
      lon: 77.59,
      capacity_kva: 100,
      households_served: 80
    };

    // 60% missing topology case: seq_on_line and parent_pole_id are NULL
    const poles: Pole[] = [
      { pole_id: 'P-10', lat: 12.9701, lon: 77.5901, feeder_id: 'F-001', dt_id: 'DT-002', seq_on_line: null, parent_pole_id: null, pole_type: 'T', ward: 'W1' },
      { pole_id: 'P-11', lat: 12.9705, lon: 77.5905, feeder_id: 'F-001', dt_id: 'DT-002', seq_on_line: null, parent_pole_id: null, pole_type: 'T', ward: 'W1' }
    ];

    topology.loadNetwork(poles, [dt]);

    // Root P-10 LIVE, P-11 DARK
    engine.updatePoleState({ pole_id: 'P-10', energized: true, last_seen: new Date().toISOString() });
    engine.updatePoleState({ pole_id: 'P-11', energized: false, last_seen: new Date().toISOString() });

    const tickets = engine.analyzeNetwork(topology);

    expect(tickets.length).toBe(1);
    expect(tickets[0].confidence_tier).toBe('MEDIUM');
    expect(tickets[0].reasoning).toContain('Inferred boundary detected on spatial MST graph');
  });

  test('Noise Suppression: Suppresses Alert on Single Isolated Dark Pole with LIVE Children', () => {
    const dt: Transformer = {
      dt_id: 'DT-003',
      feeder_id: 'F-001',
      lat: 12.97,
      lon: 77.59,
      capacity_kva: 100,
      households_served: 80
    };

    const poles: Pole[] = [
      { pole_id: 'P-20', lat: 12.9701, lon: 77.5901, feeder_id: 'F-001', dt_id: 'DT-003', seq_on_line: 1, parent_pole_id: null, pole_type: 'T', ward: 'W1' },
      { pole_id: 'P-21', lat: 12.9702, lon: 77.5902, feeder_id: 'F-001', dt_id: 'DT-003', seq_on_line: 2, parent_pole_id: 'P-20', pole_type: 'T', ward: 'W1' },
      { pole_id: 'P-22', lat: 12.9703, lon: 77.5903, feeder_id: 'F-001', dt_id: 'DT-003', seq_on_line: 3, parent_pole_id: 'P-21', pole_type: 'T', ward: 'W1' }
    ];

    topology.loadNetwork(poles, [dt]);

    // P-20 is LIVE, P-21 is DARK (Sensor fault!), P-22 is LIVE downstream
    engine.updatePoleState({ pole_id: 'P-20', energized: true, last_seen: new Date().toISOString() });
    engine.updatePoleState({ pole_id: 'P-21', energized: false, last_seen: new Date().toISOString() });
    engine.updatePoleState({ pole_id: 'P-22', energized: true, last_seen: new Date().toISOString() });

    const tickets = engine.analyzeNetwork(topology);
    const suppressionEvents = engine.getSuppressionEvents();

    // No outage ticket should be created!
    expect(tickets.length).toBe(0);
    expect(suppressionEvents.length).toBeGreaterThan(0);
    expect(suppressionEvents[0].reason).toContain('sensor');
  });

  test('Groups >85% Dark Poles under DT into DT_FAULT Ticket', () => {
    const dt4: Transformer = {
      dt_id: 'DT-004',
      feeder_id: 'F-001',
      lat: 12.97,
      lon: 77.59,
      capacity_kva: 100,
      households_served: 80
    };

    const dt5: Transformer = {
      dt_id: 'DT-005',
      feeder_id: 'F-001',
      lat: 12.98,
      lon: 77.60,
      capacity_kva: 100,
      households_served: 80
    };

    const poles: Pole[] = [
      { pole_id: 'P-30', lat: 12.9701, lon: 77.5901, feeder_id: 'F-001', dt_id: 'DT-004', seq_on_line: 1, parent_pole_id: null, pole_type: 'T', ward: 'W1' },
      { pole_id: 'P-31', lat: 12.9702, lon: 77.5902, feeder_id: 'F-001', dt_id: 'DT-004', seq_on_line: 2, parent_pole_id: 'P-30', pole_type: 'T', ward: 'W1' },
      { pole_id: 'P-40', lat: 12.9801, lon: 77.6001, feeder_id: 'F-001', dt_id: 'DT-005', seq_on_line: 1, parent_pole_id: null, pole_type: 'T', ward: 'W1' },
      { pole_id: 'P-41', lat: 12.9802, lon: 77.6002, feeder_id: 'F-001', dt_id: 'DT-005', seq_on_line: 2, parent_pole_id: 'P-40', pole_type: 'T', ward: 'W1' }
    ];

    topology.loadNetwork(poles, [dt4, dt5]);

    // Poles under DT-004 are dark, DT-005 poles are LIVE
    engine.updatePoleState({ pole_id: 'P-30', energized: false, last_seen: new Date().toISOString() });
    engine.updatePoleState({ pole_id: 'P-31', energized: false, last_seen: new Date().toISOString() });
    engine.updatePoleState({ pole_id: 'P-40', energized: true, last_seen: new Date().toISOString() });
    engine.updatePoleState({ pole_id: 'P-41', energized: true, last_seen: new Date().toISOString() });

    const tickets = engine.analyzeNetwork(topology);

    expect(tickets.length).toBe(1);
    expect(tickets[0].type).toBe('DT_FAULT');
    expect(tickets[0].target_asset_id).toContain('Transformer DT-004');
  });
});
