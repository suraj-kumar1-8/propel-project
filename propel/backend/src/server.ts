import express from 'express';
import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import cors from 'cors';
import dotenv from 'dotenv';

import { topologyService } from './services/topology';
import { localizationEngine } from './services/engine';
import { ingestService } from './services/ingest';
import { ticketManager } from './services/lifecycle';
import { simulator } from './services/simulator';
import { aiService } from './services/ai';
import { ScheduledOutage } from './types';

dotenv.config();

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Initial mock scheduled outages feed
let mockScheduledOutages: ScheduledOutage[] = [
  {
    id: 'SCH-091',
    scope: 'dt',
    target_id: 'D0005',
    start: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
    end: new Date(Date.now() + 90 * 60 * 1000).toISOString(),
    reason: 'Tree trimming along LT spur'
  }
];

localizationEngine.setScheduledOutages(mockScheduledOutages);

// Initialize Simulator network on startup
simulator.initializeNetwork(2400);

// Helper to broadcast WS messages
function broadcast(type: string, data: any) {
  const payload = JSON.stringify({ type, data, timestamp: new Date().toISOString() });
  wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  });
}

// Perform engine analysis and broadcast tickets periodically or after telemetry updates
function runAnalysisCycle() {
  const rawTickets = localizationEngine.analyzeNetwork(topologyService);
  const newlyCreated = ticketManager.addTickets(rawTickets);
  const autoVerified = ticketManager.autoVerifyRestorations(topologyService, localizationEngine);

  const currentTickets = ticketManager.getTickets();
  if (newlyCreated.length > 0 || autoVerified.length > 0) {
    broadcast('TICKETS_UPDATED', currentTickets);
  }
}

// Run periodic analysis & auto-verification loop (every 3s)
setInterval(() => {
  runAnalysisCycle();
}, 3000);

// --- REST API ENDPOINTS ---

// Ingest single telemetry message
app.post('/api/telemetry', (req, res) => {
  const result = ingestService.ingestMessage(req.body);
  if (result.status === 'ACCEPTED') {
    runAnalysisCycle();
    broadcast('TELEMETRY_INGESTED', req.body);
    return res.status(200).json(result);
  }
  return res.status(400).json(result);
});

// Batch Ingest telemetry (high-throughput burst endpoint)
app.post('/api/telemetry/batch', (req, res) => {
  const payloads = req.body;
  if (!Array.isArray(payloads)) {
    return res.status(400).json({ error: 'Payload must be an array of telemetry messages' });
  }

  const result = ingestService.batchIngest(payloads);
  runAnalysisCycle();
  broadcast('TELEMETRY_BATCH_INGESTED', { count: payloads.length, summary: result });
  return res.status(200).json(result);
});

// List Incident Tickets
app.get('/api/tickets', (req, res) => {
  runAnalysisCycle();
  res.json(ticketManager.getTickets());
});

// Update Ticket Status (enforcing telemetry verification)
app.patch('/api/tickets/:id/status', (req, res) => {
  const { id } = req.params;
  const { status, assigned_crew } = req.body;

  const result = ticketManager.updateStatus(id, status, topologyService, localizationEngine, assigned_crew);
  if (!result.success) {
    return res.status(400).json({ error: result.error, ticket: result.ticket });
  }

  broadcast('TICKETS_UPDATED', ticketManager.getTickets());
  res.json({ success: true, ticket: result.ticket });
});

// Trigger AI Dispatch Note Summary
app.post('/api/tickets/:id/ai-summary', async (req, res) => {
  const { id } = req.params;
  const ticket = ticketManager.getTicket(id);
  if (!ticket) {
    return res.status(404).json({ error: 'Ticket not found' });
  }

  const dispatchNote = await aiService.generateDispatchSummary(ticket);
  ticket.dispatch_note = dispatchNote;
  res.json({ success: true, ticket, dispatch_note: dispatchNote });
});

// Scheduled Outages feed
app.get('/api/scheduled-outages', (req, res) => {
  res.json(mockScheduledOutages);
});

// Simulator endpoints
app.post('/api/simulator/init', (req, res) => {
  const { polesCount } = req.body;
  localizationEngine.clearSuppressionEvents();
  const summary = simulator.initializeNetwork(polesCount || 2400);
  runAnalysisCycle();
  broadcast('NETWORK_RESET', summary);
  res.json({ success: true, summary });
});

app.post('/api/simulator/inject-span-fault', (req, res) => {
  const { pole_id } = req.body;
  const targetPole = pole_id || topologyService.getAllPoles()[15]?.pole_id;
  const result = simulator.injectSpanFault(targetPole);
  runAnalysisCycle();
  broadcast('FAULT_INJECTED', { type: 'SPAN_FAULT', ...result });
  res.json(result);
});

app.post('/api/simulator/inject-dt-fault', (req, res) => {
  const { dt_id } = req.body;
  const targetDT = dt_id || topologyService.getAllDTs()[5]?.dt_id;
  const result = simulator.injectDTFault(targetDT);
  runAnalysisCycle();
  broadcast('FAULT_INJECTED', { type: 'DT_FAULT', ...result });
  res.json(result);
});

app.post('/api/simulator/inject-feeder-fault', (req, res) => {
  const { feeder_id } = req.body;
  const targetFeeder = feeder_id || 'F-001';
  const result = simulator.injectFeederFault(targetFeeder);
  runAnalysisCycle();
  broadcast('FAULT_INJECTED', { type: 'FEEDER_FAULT', ...result });
  res.json(result);
});

app.post('/api/simulator/inject-sensor-fault', (req, res) => {
  const { pole_id } = req.body;
  const targetPole = pole_id || topologyService.getAllPoles()[22]?.pole_id;
  const result = simulator.injectSensorFault(targetPole);
  runAnalysisCycle();
  res.json(result);
});

app.post('/api/simulator/repair', (req, res) => {
  const { asset_id } = req.body;
  const result = simulator.repairAsset(asset_id);
  runAnalysisCycle();
  broadcast('FAULT_REPAIRED', result);
  res.json(result);
});

// Network topology data for map rendering
app.get('/api/topology/poles', (req, res) => {
  const poles = topologyService.getAllPoles();
  const states = poles.map(p => ({
    pole: p,
    state: localizationEngine.getPoleState(p.pole_id)
  }));
  res.json(states);
});

app.get('/api/topology/summary', (req, res) => {
  res.json({
    polesCount: topologyService.getAllPoles().length,
    dtsCount: topologyService.getAllDTs().length,
    ingestStats: ingestService.getStats(),
    simulatorSummary: simulator.getSyntheticNetworkSummary(),
    suppressionEvents: localizationEngine.getSuppressionEvents()
  });
});

// WebSocket Connection Handling
wss.on('connection', ws => {
  ws.send(JSON.stringify({
    type: 'INIT_STATE',
    data: {
      tickets: ticketManager.getTickets(),
      stats: ingestService.getStats()
    }
  }));
});

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {
  console.log(`⚡ KSPDB Backend Server running on port ${PORT}`);
});
