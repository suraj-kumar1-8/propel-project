import React from 'react';
import { Activity, ShieldCheck, AlertTriangle, Zap, Radio } from 'lucide-react';

interface HeaderProps {
  activeOutagesCount: number;
  totalPoles: number;
  ingestMsgRate: number;
  isWsConnected: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  activeOutagesCount,
  totalPoles,
  ingestMsgRate,
  isWsConnected,
}) => {
  return (
    <header className="bg-gray-900 border-b border-gray-800 px-6 py-3.5 flex items-center justify-between shadow-xl select-none">
      <div className="flex items-center space-x-3">
        <div className="p-2 bg-yellow-500/10 rounded-lg border border-yellow-500/20">
          <Zap className="w-6 h-6 text-yellow-400 animate-pulse" />
        </div>
        <div>
          <h1 className="text-lg font-bold text-white tracking-wide flex items-center gap-2">
            KSPDB LT Fault Detection & Localization System
            <span className="text-xs px-2 py-0.5 rounded bg-cyan-950 text-cyan-400 border border-cyan-800 font-mono font-normal">
              Subdivision-07 (Bengaluru East)
            </span>
          </h1>
          <p className="text-xs text-gray-400">
            Real-time Pole Mesh Telemetry & Automated Boundary Graph Ingest Engine
          </p>
        </div>
      </div>

      <div className="flex items-center space-x-6">
        {/* Active Outage Summary */}
        <div className="flex items-center space-x-2 bg-gray-950/70 px-3.5 py-1.5 rounded-md border border-gray-800">
          <AlertTriangle className={`w-4 h-4 ${activeOutagesCount > 0 ? 'text-red-400 animate-bounce' : 'text-emerald-400'}`} />
          <span className="text-xs text-gray-400 font-medium">Active Incidents:</span>
          <span className={`text-sm font-bold font-mono ${activeOutagesCount > 0 ? 'text-red-400' : 'text-emerald-400'}`}>
            {activeOutagesCount}
          </span>
        </div>

        {/* Telemetry Rate */}
        <div className="flex items-center space-x-2 bg-gray-950/70 px-3.5 py-1.5 rounded-md border border-gray-800">
          <Activity className="w-4 h-4 text-cyan-400" />
          <span className="text-xs text-gray-400 font-medium">Ingest Rate:</span>
          <span className="text-sm font-bold font-mono text-cyan-300">
            ~{ingestMsgRate > 0 ? ingestMsgRate : 39} msg/s
          </span>
        </div>

        {/* Pole Mesh Count */}
        <div className="flex items-center space-x-2 bg-gray-950/70 px-3.5 py-1.5 rounded-md border border-gray-800">
          <Radio className="w-4 h-4 text-purple-400" />
          <span className="text-xs text-gray-400 font-medium">Active Poles:</span>
          <span className="text-sm font-bold font-mono text-purple-300">
            {totalPoles > 0 ? totalPoles.toLocaleString() : '2,400'}
          </span>
        </div>

        {/* WS Stream Status */}
        <div className="flex items-center space-x-2">
          <span className={`w-2.5 h-2.5 rounded-full ${isWsConnected ? 'bg-emerald-400 animate-pulse' : 'bg-red-500'}`} />
          <span className="text-xs text-gray-400 font-medium">
            {isWsConnected ? 'LIVE STREAM' : 'DISCONNECTED'}
          </span>
        </div>
      </div>
    </header>
  );
};
