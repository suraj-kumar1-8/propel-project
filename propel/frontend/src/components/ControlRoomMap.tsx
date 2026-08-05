import React from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup, Polyline, Marker } from 'react-leaflet';
import L from 'leaflet';
import { Ticket, PoleStateData } from '../types';

interface ControlRoomMapProps {
  polesData: PoleStateData[];
  tickets: Ticket[];
  selectedTicket?: Ticket;
  onSelectTicket: (ticket: Ticket) => void;
}

// Fix default Leaflet icon paths
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

// Custom Transformer Icon
const dtIcon = L.divIcon({
  className: 'dt-marker',
  html: `<div style="background-color: #F59E0B; border: 2px solid #000; width: 14px; height: 14px; border-radius: 2px; box-shadow: 0 0 8px rgba(245, 158, 11, 0.8);"></div>`,
  iconSize: [14, 14],
  iconAnchor: [7, 7]
});

export const ControlRoomMap: React.FC<ControlRoomMapProps> = ({
  polesData,
  tickets,
  selectedTicket,
  onSelectTicket,
}) => {
  const defaultCenter: [number, number] = [12.9716, 77.5946];

  // Extract DT locations
  const dtLocations = React.useMemo(() => {
    const map = new Map<string, { lat: number; lon: number; dt_id: string }>();
    for (const item of polesData) {
      if (item.pole.pole_type === 'TRANSFORMER_POLE' && !map.has(item.pole.dt_id)) {
        map.set(item.pole.dt_id, {
          lat: item.pole.lat,
          lon: item.pole.lon,
          dt_id: item.pole.dt_id
        });
      }
    }
    return Array.from(map.values());
  }, [polesData]);

  return (
    <div className="relative w-full h-full bg-gray-950 overflow-hidden">
      <MapContainer
        center={selectedTicket ? [selectedTicket.coordinates.lat, selectedTicket.coordinates.lon] : defaultCenter}
        zoom={14}
        className="w-full h-full"
        zoomControl={false}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {/* DT Transformer Markers */}
        {dtLocations.map(dt => (
          <Marker
            key={dt.dt_id}
            position={[dt.lat, dt.lon]}
            icon={dtIcon}
          >
            <Popup>
              <div className="text-xs font-sans">
                <strong className="text-amber-600 block font-bold">Transformer {dt.dt_id}</strong>
                <span>Substation DT Asset</span>
              </div>
            </Popup>
          </Marker>
        ))}

        {/* Render Poles */}
        {polesData.map(({ pole, state }) => {
          const isEnergized = state ? state.energized : true;
          const hasDevice = !!pole.device_id;

          const color = !hasDevice ? '#6B7280' : isEnergized ? '#10B981' : '#EF4444';
          const radius = !hasDevice ? 3 : isEnergized ? 4 : 7;

          return (
            <CircleMarker
              key={pole.pole_id}
              center={[pole.lat, pole.lon]}
              radius={radius}
              pathOptions={{
                color: color,
                fillColor: color,
                fillOpacity: isEnergized ? 0.7 : 0.95,
                weight: isEnergized ? 1 : 2
              }}
            >
              <Popup>
                <div className="text-xs font-sans p-1">
                  <strong className="block text-gray-900 font-bold">{pole.pole_id}</strong>
                  <div>Status: <span className={isEnergized ? 'text-emerald-600 font-bold' : 'text-red-600 font-bold'}>{isEnergized ? 'LIVE' : 'DARK'}</span></div>
                  <div>DT: {pole.dt_id} | Feeder: {pole.feeder_id}</div>
                  <div>Device: {pole.device_id || 'No Device Fitted'}</div>
                  {pole.parent_pole_id && <div>Parent: {pole.parent_pole_id}</div>}
                </div>
              </Popup>
            </CircleMarker>
          );
        })}

        {/* Highlight Fault Boundaries / Ticket Locations */}
        {tickets.map(tkt => {
          const isSelected = selectedTicket?.id === tkt.id;

          return (
            <CircleMarker
              key={`ticket-boundary-${tkt.id}`}
              center={[tkt.coordinates.lat, tkt.coordinates.lon]}
              radius={isSelected ? 16 : 12}
              pathOptions={{
                color: tkt.confidence_tier === 'HIGH' ? '#06B6D4' : '#F59E0B',
                fillColor: '#EF4444',
                fillOpacity: 0.4,
                weight: 3,
                dashArray: isSelected ? '4,4' : undefined
              }}
              eventHandlers={{
                click: () => onSelectTicket(tkt)
              }}
            >
              <Popup>
                <div className="text-xs font-sans p-1">
                  <div className="font-bold text-red-600 uppercase">{tkt.type}</div>
                  <div className="font-bold text-gray-900">{tkt.target_asset_id}</div>
                  <div className="text-gray-600 mt-1">Tier: <strong>{tkt.confidence_tier}</strong> ({tkt.confidence_score}%)</div>
                  <div className="text-gray-600">Affected: {tkt.affected_poles_count} poles (~{tkt.affected_households} homes)</div>
                  <div className="text-gray-500 font-mono mt-1">{tkt.reasoning}</div>
                </div>
              </Popup>
            </CircleMarker>
          );
        })}
      </MapContainer>

      {/* Map Legend Overlay */}
      <div className="absolute bottom-4 right-4 z-[1000] bg-gray-900/90 border border-gray-800 p-3 rounded-lg text-xs font-mono backdrop-blur space-y-1.5 shadow-xl select-none">
        <div className="font-bold text-gray-200 mb-1 font-sans">GRID MESH LEGEND</div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block"></span>
          <span className="text-gray-300">Live Pole (Energized)</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block"></span>
          <span className="text-gray-300">Dark Pole (Outage)</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 bg-amber-500 rounded-sm inline-block"></span>
          <span className="text-gray-300">DT Transformer</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 rounded-full border-2 border-cyan-400 bg-red-500/40 inline-block"></span>
          <span className="text-gray-300">Localized Boundary Fault</span>
        </div>
      </div>
    </div>
  );
};
