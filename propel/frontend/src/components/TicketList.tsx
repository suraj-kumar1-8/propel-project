import React, { useState } from 'react';
import { Ticket, TicketStatus, SuppressionEvent } from '../types';
import { AlertOctagon, CheckCircle2, UserCheck, Wrench, Sparkles, MapPin, ShieldAlert, AlertTriangle, ChevronRight, Radio } from 'lucide-react';

interface TicketListProps {
  tickets: Ticket[];
  suppressedEvents: SuppressionEvent[];
  onSelectTicket: (ticket: Ticket) => void;
  selectedTicketId?: string;
  onUpdateStatus: (ticketId: string, status: TicketStatus) => Promise<{ success: boolean; error?: string }>;
  onGenerateAiSummary: (ticketId: string) => Promise<void>;
}

export const TicketList: React.FC<TicketListProps> = ({
  tickets,
  suppressedEvents,
  onSelectTicket,
  selectedTicketId,
  onUpdateStatus,
  onGenerateAiSummary,
}) => {
  const [loadingAiId, setLoadingAiId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<{ ticketId: string; text: string } | null>(null);

  const handleStatusChange = async (ticketId: string, status: TicketStatus) => {
    setErrorMessage(null);
    const result = await onUpdateStatus(ticketId, status);
    if (!result.success && result.error) {
      setErrorMessage({ ticketId, text: result.error });
    }
  };

  const handleAiClick = async (ticketId: string) => {
    setLoadingAiId(ticketId);
    await onGenerateAiSummary(ticketId);
    setLoadingAiId(null);
  };

  return (
    <div className="flex flex-col h-full bg-gray-900 border-r border-gray-800 w-full max-w-md overflow-hidden">
      {/* Header Panel */}
      <div className="p-4 border-b border-gray-800 bg-gray-950/40 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-gray-100 flex items-center gap-2 uppercase tracking-wider">
              <AlertOctagon className="w-4 h-4 text-red-400" />
              Control Room Incident Stream
            </h2>
            <p className="text-xs text-gray-400">Sorted by localized severity & time</p>
          </div>
          <span className="px-2.5 py-1 text-xs font-mono font-bold bg-red-950 text-red-400 border border-red-800/60 rounded-full">
            {tickets.length} Active
          </span>
        </div>

        <div className="rounded-lg border border-gray-800 bg-gray-950/80 p-3">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2 text-xs font-bold text-gray-200 uppercase tracking-wider">
              <Radio className="w-3.5 h-3.5 text-cyan-400" />
              Suppressed Events
            </div>
            <span className="text-xs font-mono font-bold text-cyan-300">{suppressedEvents.length}</span>
          </div>

          <div className="space-y-2 max-h-36 overflow-y-auto">
            {suppressedEvents.length === 0 ? (
              <div className="text-[11px] text-gray-500">No noise/suppression events logged yet.</div>
            ) : (
              suppressedEvents.slice(0, 6).map(event => (
                <div key={event.id} className="rounded border border-gray-800 bg-gray-900/80 p-2 text-[11px] text-gray-300 leading-relaxed">
                  <div className="text-cyan-300 font-semibold mb-1">{event.reason}</div>
                  <div className="text-gray-500 font-mono">{new Date(event.timestamp).toLocaleTimeString()}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Tickets List Scroll area */}
      <div className="flex-1 overflow-y-auto divide-y divide-gray-800/60 p-3 space-y-3">
        {tickets.length === 0 ? (
          <div className="p-8 text-center text-gray-500 flex flex-col items-center space-y-2">
            <CheckCircle2 className="w-10 h-10 text-emerald-500/40" />
            <p className="text-sm font-medium text-gray-400">Grid Operating Normally</p>
            <p className="text-xs text-gray-600">Zero active faults detected across 31 feeders</p>
          </div>
        ) : (
          tickets.map(ticket => {
            const isSelected = selectedTicketId === ticket.id;

            return (
              <div
                key={ticket.id}
                onClick={() => onSelectTicket(ticket)}
                className={`p-4 rounded-xl border transition-all cursor-pointer relative ${
                  isSelected
                    ? 'bg-gray-800/90 border-cyan-500 shadow-lg shadow-cyan-950/50'
                    : 'bg-gray-950/60 border-gray-800 hover:border-gray-700 hover:bg-gray-850'
                }`}
              >
                {/* Top Row: Type & Confidence Tier */}
                <div className="flex items-center justify-between mb-2">
                  <span className={`text-xs font-bold px-2 py-0.5 rounded font-mono ${
                    ticket.type === 'FEEDER_FAULT' ? 'bg-red-950 text-red-400 border border-red-800' :
                    ticket.type === 'DT_FAULT' ? 'bg-amber-950 text-amber-400 border border-amber-800' :
                    'bg-purple-950 text-purple-300 border border-purple-800'
                  }`}>
                    {ticket.type}
                  </span>

                  {/* Confidence Tier Badge */}
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded border flex items-center gap-1 font-mono ${
                    ticket.confidence_tier === 'HIGH'
                      ? 'bg-emerald-950/80 text-emerald-400 border-emerald-700'
                      : ticket.confidence_tier === 'MEDIUM'
                      ? 'bg-yellow-950/80 text-yellow-400 border-yellow-700'
                      : 'bg-gray-900 text-gray-400 border-gray-700'
                  }`}>
                    <ShieldAlert className="w-3 h-3" />
                    {ticket.confidence_tier} ({ticket.confidence_score}%)
                  </span>
                </div>

                {/* Target Asset Title */}
                <h3 className="text-sm font-bold text-white mb-1 tracking-tight flex items-center justify-between">
                  <span>{ticket.target_asset_id}</span>
                  <ChevronRight className="w-4 h-4 text-gray-500" />
                </h3>

                {/* Impact Info */}
                <div className="text-xs text-gray-400 flex items-center space-x-3 mb-2 font-mono">
                  <span>Poles: <strong className="text-gray-200">{ticket.affected_poles_count}</strong></span>
                  <span>•</span>
                  <span>Est. Homes: <strong className="text-yellow-400">{ticket.affected_households}</strong></span>
                  <span>•</span>
                  <span>PIN: <strong className="text-gray-300">{ticket.pincode}</strong></span>
                </div>

                {/* Reasoning snippet */}
                <p className="text-xs text-gray-300 bg-gray-900/90 p-2 rounded border border-gray-800 mb-3 leading-relaxed">
                  {ticket.reasoning}
                </p>

                {/* AI Dispatch Note Section */}
                {ticket.dispatch_note ? (
                  <div className="mb-3 p-2.5 bg-cyan-950/40 border border-cyan-800/60 rounded-lg text-xs text-cyan-200 leading-relaxed">
                    <div className="flex items-center gap-1.5 font-bold text-cyan-400 mb-1">
                      <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
                      AI Crew Dispatch Note
                    </div>
                    {ticket.dispatch_note}
                  </div>
                ) : (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleAiClick(ticket.id);
                    }}
                    disabled={loadingAiId === ticket.id}
                    className="w-full mb-3 py-1.5 px-3 bg-gradient-to-r from-cyan-950 to-blue-950 hover:from-cyan-900 hover:to-blue-900 border border-cyan-700/60 text-cyan-300 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                  >
                    <Sparkles className={`w-3.5 h-3.5 ${loadingAiId === ticket.id ? 'animate-spin' : ''}`} />
                    {loadingAiId === ticket.id ? 'Generating AI Note...' : 'Generate AI Dispatch Note'}
                  </button>
                )}

                {/* Rejection Error Alert Toast */}
                {errorMessage && errorMessage.ticketId === ticket.id && (
                  <div className="mb-3 p-2.5 bg-red-950/90 border border-red-600 rounded-lg text-xs text-red-200 flex items-start space-x-2 animate-shake">
                    <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
                    <span>{errorMessage.text}</span>
                  </div>
                )}

                {/* Ticket Status Workflow Controls */}
                <div className="flex items-center justify-between pt-2 border-t border-gray-800/80">
                  <span className={`text-xs font-bold uppercase font-mono px-2 py-0.5 rounded ${
                    ticket.status === 'DETECTED' ? 'text-red-400 bg-red-950/60' :
                    ticket.status === 'ACKNOWLEDGED' ? 'text-yellow-400 bg-yellow-950/60' :
                    ticket.status === 'CREW_ASSIGNED' ? 'text-blue-400 bg-blue-950/60' :
                    ticket.status === 'RESOLVED' ? 'text-purple-400 bg-purple-950/60' :
                    'text-emerald-400 bg-emerald-950/60'
                  }`}>
                    {ticket.status}
                  </span>

                  <div className="flex items-center space-x-1.5">
                    {ticket.status === 'DETECTED' && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleStatusChange(ticket.id, 'ACKNOWLEDGED');
                        }}
                        className="px-2.5 py-1 text-xs font-semibold bg-gray-800 hover:bg-gray-700 text-gray-200 rounded border border-gray-700 flex items-center gap-1"
                      >
                        <UserCheck className="w-3 h-3 text-yellow-400" />
                        Ack
                      </button>
                    )}

                    {(ticket.status === 'DETECTED' || ticket.status === 'ACKNOWLEDGED') && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleStatusChange(ticket.id, 'CREW_ASSIGNED');
                        }}
                        className="px-2.5 py-1 text-xs font-semibold bg-blue-900/80 hover:bg-blue-800 text-blue-200 rounded border border-blue-700 flex items-center gap-1"
                      >
                        <Wrench className="w-3 h-3 text-blue-300" />
                        Assign Crew
                      </button>
                    )}

                    {ticket.status !== 'CLOSED' && ticket.status !== 'VERIFIED' && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleStatusChange(ticket.id, 'RESOLVED');
                        }}
                        className="px-2.5 py-1 text-xs font-semibold bg-emerald-900/80 hover:bg-emerald-800 text-emerald-200 rounded border border-emerald-700 flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                        Resolve & Verify
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
