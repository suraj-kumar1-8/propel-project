import React, { useState, useEffect } from 'react';
import { Header } from './components/Header';
import { TicketList } from './components/TicketList';
import { ControlRoomMap } from './components/ControlRoomMap';
import { SimulatorPanel } from './components/SimulatorPanel';
import { Ticket, TicketStatus, PoleStateData, SuppressionEvent } from './types';

export const App: React.FC = () => {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | undefined>(undefined);
  const [polesData, setPolesData] = useState<PoleStateData[]>([]);
  const [totalPoles, setTotalPoles] = useState<number>(2400);
  const [activeOutageAssets, setActiveOutageAssets] = useState<string[]>([]);
  const [isWsConnected, setIsWsConnected] = useState<boolean>(false);
  const [ingestMsgRate, setIngestMsgRate] = useState<number>(39);
  const [suppressedEvents, setSuppressedEvents] = useState<SuppressionEvent[]>([]);

  // Fetch initial data
  const fetchData = async () => {
    try {
      const [ticketsRes, polesRes, summaryRes] = await Promise.all([
        fetch('/api/tickets'),
        fetch('/api/topology/poles'),
        fetch('/api/topology/summary')
      ]);

      if (ticketsRes.ok) {
        const data = await ticketsRes.json();
        setTickets(data);
      }

      if (polesRes.ok) {
        const data = await polesRes.json();
        setPolesData(data);
      }

      if (summaryRes.ok) {
        const summary = await summaryRes.json();
        setTotalPoles(summary.polesCount || 2400);
        setActiveOutageAssets(summary.simulatorSummary?.activeOutageAssets || []);
        setSuppressedEvents(summary.suppressionEvents || []);
      }
    } catch (err) {
      console.error('Error fetching initial data:', err);
    }
  };

  useEffect(() => {
    fetchData();

    // Setup WebSocket stream
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsHost = process.env.NODE_ENV === 'production' ? window.location.host : 'localhost:4000';
    const ws = new WebSocket(`${protocol}//${wsHost}`);

    ws.onopen = () => {
      setIsWsConnected(true);
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);

        if (msg.type === 'INIT_STATE' || msg.type === 'TICKETS_UPDATED') {
          fetchData();
        } else if (msg.type === 'TELEMETRY_INGESTED' || msg.type === 'FAULT_INJECTED' || msg.type === 'FAULT_REPAIRED') {
          fetchData();
        }
      } catch (err) {
        console.error('WS parse error:', err);
      }
    };

    ws.onclose = () => {
      setIsWsConnected(false);
    };

    return () => {
      ws.close();
    };
  }, []);

  const handleUpdateStatus = async (ticketId: string, status: TicketStatus) => {
    try {
      const res = await fetch(`/api/tickets/${ticketId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      const data = await res.json();

      if (!res.ok) {
        return { success: false, error: data.error };
      }

      await fetchData();
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  };

  const handleGenerateAiSummary = async (ticketId: string) => {
    try {
      const res = await fetch(`/api/tickets/${ticketId}/ai-summary`, {
        method: 'POST'
      });
      if (res.ok) {
        await fetchData();
      }
    } catch (err) {
      console.error('AI summary error:', err);
    }
  };

  // Simulator Handlers
  const handleInitNetwork = async () => {
    await fetch('/api/simulator/init', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ polesCount: 2400 }) });
    await fetchData();
  };

  const handleInjectSpanFault = async () => {
    await fetch('/api/simulator/inject-span-fault', { method: 'POST' });
    await fetchData();
  };

  const handleInjectDtFault = async () => {
    await fetch('/api/simulator/inject-dt-fault', { method: 'POST' });
    await fetchData();
  };

  const handleInjectFeederFault = async () => {
    await fetch('/api/simulator/inject-feeder-fault', { method: 'POST' });
    await fetchData();
  };

  const handleInjectSensorFault = async () => {
    await fetch('/api/simulator/inject-sensor-fault', { method: 'POST' });
    await fetchData();
  };

  const handleRepairFault = async (assetId: string) => {
    await fetch('/api/simulator/repair', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ asset_id: assetId })
    });
    await fetchData();
  };

  return (
    <div className="flex flex-col h-screen w-screen bg-gray-950 text-gray-100 overflow-hidden select-none">
      {/* Top Header */}
      <Header
        activeOutagesCount={tickets.length}
        totalPoles={totalPoles}
        ingestMsgRate={ingestMsgRate}
        isWsConnected={isWsConnected}
      />

      {/* Main Workspace Area: Side Panel + Map */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Side Incident List Panel */}
        <TicketList
          tickets={tickets}
          suppressedEvents={suppressedEvents}
          onSelectTicket={setSelectedTicket}
          selectedTicketId={selectedTicket?.id}
          onUpdateStatus={handleUpdateStatus}
          onGenerateAiSummary={handleGenerateAiSummary}
        />

        {/* Right Map Canvas */}
        <div className="flex-1 relative h-full">
          <ControlRoomMap
            polesData={polesData}
            tickets={tickets}
            selectedTicket={selectedTicket}
            onSelectTicket={setSelectedTicket}
          />
        </div>
      </div>

      {/* Bottom Simulator Bar */}
      <SimulatorPanel
        onInitNetwork={handleInitNetwork}
        onInjectSpanFault={handleInjectSpanFault}
        onInjectDtFault={handleInjectDtFault}
        onInjectFeederFault={handleInjectFeederFault}
        onInjectSensorFault={handleInjectSensorFault}
        onRepairFault={handleRepairFault}
        activeOutageAssets={activeOutageAssets}
      />
    </div>
  );
};
