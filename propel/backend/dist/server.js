"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const http_1 = __importDefault(require("http"));
const ws_1 = require("ws");
const cors_1 = __importDefault(require("cors"));
const dotenv_1 = __importDefault(require("dotenv"));
const topology_1 = require("./services/topology");
const engine_1 = require("./services/engine");
const ingest_1 = require("./services/ingest");
const lifecycle_1 = require("./services/lifecycle");
const simulator_1 = require("./services/simulator");
const ai_1 = require("./services/ai");
dotenv_1.default.config();
const app = (0, express_1.default)();
const server = http_1.default.createServer(app);
const wss = new ws_1.WebSocketServer({ server });
app.use((0, cors_1.default)());
app.use(express_1.default.json({ limit: '10mb' }));
// Initial mock scheduled outages feed
let mockScheduledOutages = [
    {
        id: 'SCH-091',
        scope: 'dt',
        target_id: 'D0005',
        start: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
        end: new Date(Date.now() + 90 * 60 * 1000).toISOString(),
        reason: 'Tree trimming along LT spur'
    }
];
engine_1.localizationEngine.setScheduledOutages(mockScheduledOutages);
// Initialize Simulator network on startup
simulator_1.simulator.initializeNetwork(2400);
// Helper to broadcast WS messages
function broadcast(type, data) {
    const payload = JSON.stringify({ type, data, timestamp: new Date().toISOString() });
    wss.clients.forEach(client => {
        if (client.readyState === ws_1.WebSocket.OPEN) {
            client.send(payload);
        }
    });
}
// Perform engine analysis and broadcast tickets periodically or after telemetry updates
function runAnalysisCycle() {
    const rawTickets = engine_1.localizationEngine.analyzeNetwork(topology_1.topologyService);
    const newlyCreated = lifecycle_1.ticketManager.addTickets(rawTickets);
    const autoVerified = lifecycle_1.ticketManager.autoVerifyRestorations(topology_1.topologyService, engine_1.localizationEngine);
    const currentTickets = lifecycle_1.ticketManager.getTickets();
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
    const result = ingest_1.ingestService.ingestMessage(req.body);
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
    const result = ingest_1.ingestService.batchIngest(payloads);
    runAnalysisCycle();
    broadcast('TELEMETRY_BATCH_INGESTED', { count: payloads.length, summary: result });
    return res.status(200).json(result);
});
// List Incident Tickets
app.get('/api/tickets', (req, res) => {
    runAnalysisCycle();
    res.json(lifecycle_1.ticketManager.getTickets());
});
// Update Ticket Status (enforcing telemetry verification)
app.patch('/api/tickets/:id/status', (req, res) => {
    const { id } = req.params;
    const { status, assigned_crew } = req.body;
    const result = lifecycle_1.ticketManager.updateStatus(id, status, topology_1.topologyService, engine_1.localizationEngine, assigned_crew);
    if (!result.success) {
        return res.status(400).json({ error: result.error, ticket: result.ticket });
    }
    broadcast('TICKETS_UPDATED', lifecycle_1.ticketManager.getTickets());
    res.json({ success: true, ticket: result.ticket });
});
// Trigger AI Dispatch Note Summary
app.post('/api/tickets/:id/ai-summary', async (req, res) => {
    const { id } = req.params;
    const ticket = lifecycle_1.ticketManager.getTicket(id);
    if (!ticket) {
        return res.status(404).json({ error: 'Ticket not found' });
    }
    const dispatchNote = await ai_1.aiService.generateDispatchSummary(ticket);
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
    engine_1.localizationEngine.clearSuppressionEvents();
    const summary = simulator_1.simulator.initializeNetwork(polesCount || 2400);
    runAnalysisCycle();
    broadcast('NETWORK_RESET', summary);
    res.json({ success: true, summary });
});
app.post('/api/simulator/inject-span-fault', (req, res) => {
    const { pole_id } = req.body;
    const targetPole = pole_id || topology_1.topologyService.getAllPoles()[15]?.pole_id;
    const result = simulator_1.simulator.injectSpanFault(targetPole);
    runAnalysisCycle();
    broadcast('FAULT_INJECTED', { type: 'SPAN_FAULT', ...result });
    res.json(result);
});
app.post('/api/simulator/inject-dt-fault', (req, res) => {
    const { dt_id } = req.body;
    const targetDT = dt_id || topology_1.topologyService.getAllDTs()[5]?.dt_id;
    const result = simulator_1.simulator.injectDTFault(targetDT);
    runAnalysisCycle();
    broadcast('FAULT_INJECTED', { type: 'DT_FAULT', ...result });
    res.json(result);
});
app.post('/api/simulator/inject-feeder-fault', (req, res) => {
    const { feeder_id } = req.body;
    const targetFeeder = feeder_id || 'F-001';
    const result = simulator_1.simulator.injectFeederFault(targetFeeder);
    runAnalysisCycle();
    broadcast('FAULT_INJECTED', { type: 'FEEDER_FAULT', ...result });
    res.json(result);
});
app.post('/api/simulator/inject-sensor-fault', (req, res) => {
    const { pole_id } = req.body;
    const targetPole = pole_id || topology_1.topologyService.getAllPoles()[22]?.pole_id;
    const result = simulator_1.simulator.injectSensorFault(targetPole);
    runAnalysisCycle();
    res.json(result);
});
app.post('/api/simulator/repair', (req, res) => {
    const { asset_id } = req.body;
    const result = simulator_1.simulator.repairAsset(asset_id);
    runAnalysisCycle();
    broadcast('FAULT_REPAIRED', result);
    res.json(result);
});
// Network topology data for map rendering
app.get('/api/topology/poles', (req, res) => {
    const poles = topology_1.topologyService.getAllPoles();
    const states = poles.map(p => ({
        pole: p,
        state: engine_1.localizationEngine.getPoleState(p.pole_id)
    }));
    res.json(states);
});
app.get('/api/topology/summary', (req, res) => {
    res.json({
        polesCount: topology_1.topologyService.getAllPoles().length,
        dtsCount: topology_1.topologyService.getAllDTs().length,
        ingestStats: ingest_1.ingestService.getStats(),
        simulatorSummary: simulator_1.simulator.getSyntheticNetworkSummary(),
        suppressionEvents: engine_1.localizationEngine.getSuppressionEvents()
    });
});
// WebSocket Connection Handling
wss.on('connection', ws => {
    ws.send(JSON.stringify({
        type: 'INIT_STATE',
        data: {
            tickets: lifecycle_1.ticketManager.getTickets(),
            stats: ingest_1.ingestService.getStats()
        }
    }));
});
const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {
    console.log(`⚡ KSPDB Backend Server running on port ${PORT}`);
});
