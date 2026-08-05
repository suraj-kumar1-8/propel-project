import React, { useState } from 'react';
import { Play, RefreshCw, Zap, ShieldAlert, CheckCircle, Radio, AlertOctagon } from 'lucide-react';

interface SimulatorPanelProps {
  onInitNetwork: () => Promise<void>;
  onInjectSpanFault: () => Promise<void>;
  onInjectDtFault: () => Promise<void>;
  onInjectFeederFault: () => Promise<void>;
  onInjectSensorFault: () => Promise<void>;
  onRepairFault: (assetId: string) => Promise<void>;
  activeOutageAssets: string[];
}

export const SimulatorPanel: React.FC<SimulatorPanelProps> = ({
  onInitNetwork,
  onInjectSpanFault,
  onInjectDtFault,
  onInjectFeederFault,
  onInjectSensorFault,
  onRepairFault,
  activeOutageAssets,
}) => {
  const [loadingAction, setLoadingAction] = useState<string | null>(null);

  const runAction = async (name: string, fn: () => Promise<void>) => {
    setLoadingAction(name);
    try {
      await fn();
    } finally {
      setLoadingAction(null);
    }
  };

  return (
    <div className="bg-gray-900 border-t border-gray-800 p-3 px-6 flex items-center justify-between shadow-2xl">
      <div className="flex items-center space-x-3">
        <div className="flex items-center space-x-2 text-xs font-bold text-gray-300 uppercase tracking-wider">
          <Play className="w-4 h-4 text-cyan-400 fill-cyan-400" />
          <span>Fault Injection Simulator:</span>
        </div>

        {/* Action Triggers */}
        <div className="flex items-center space-x-2">
          <button
            onClick={() => runAction('span', onInjectSpanFault)}
            disabled={loadingAction !== null}
            className="px-3 py-1.5 bg-purple-950 hover:bg-purple-900 text-purple-200 border border-purple-800 rounded-md text-xs font-semibold flex items-center gap-1.5 transition"
          >
            <Zap className="w-3.5 h-3.5 text-purple-400" />
            Inject Span Fault
          </button>

          <button
            onClick={() => runAction('dt', onInjectDtFault)}
            disabled={loadingAction !== null}
            className="px-3 py-1.5 bg-amber-950 hover:bg-amber-900 text-amber-200 border border-amber-800 rounded-md text-xs font-semibold flex items-center gap-1.5 transition"
          >
            <AlertOctagon className="w-3.5 h-3.5 text-amber-400" />
            Inject DT Fault
          </button>

          <button
            onClick={() => runAction('feeder', onInjectFeederFault)}
            disabled={loadingAction !== null}
            className="px-3 py-1.5 bg-red-950 hover:bg-red-900 text-red-200 border border-red-800 rounded-md text-xs font-semibold flex items-center gap-1.5 transition"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-red-400" />
            Inject Feeder Fault
          </button>

          <button
            onClick={() => runAction('sensor', onInjectSensorFault)}
            disabled={loadingAction !== null}
            className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 border border-gray-700 rounded-md text-xs font-semibold flex items-center gap-1.5 transition"
            title="Generates an isolated dark pole with LIVE children to verify noise suppression"
          >
            <Radio className="w-3.5 h-3.5 text-gray-400" />
            Inject Sensor Noise
          </button>
        </div>
      </div>

      {/* Repair & Reset Controls */}
      <div className="flex items-center space-x-3">
        {activeOutageAssets.length > 0 && (
          <div className="flex items-center space-x-2">
            <span className="text-xs text-gray-400 font-mono">Repair Asset:</span>
            {activeOutageAssets.map(assetId => (
              <button
                key={assetId}
                onClick={() => runAction(`repair-${assetId}`, () => onRepairFault(assetId))}
                className="px-2.5 py-1 bg-emerald-950 hover:bg-emerald-900 text-emerald-300 border border-emerald-800 rounded text-xs font-semibold flex items-center gap-1 transition animate-pulse"
              >
                <CheckCircle className="w-3 h-3 text-emerald-400" />
                Restore {assetId}
              </button>
            ))}
          </div>
        )}

        <button
          onClick={() => runAction('reset', onInitNetwork)}
          disabled={loadingAction !== null}
          className="px-3 py-1.5 bg-gray-950 hover:bg-gray-800 text-gray-400 hover:text-white border border-gray-800 rounded-md text-xs font-medium flex items-center gap-1.5 transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingAction === 'reset' ? 'animate-spin' : ''}`} />
          Reset Grid Mesh
        </button>
      </div>
    </div>
  );
};
