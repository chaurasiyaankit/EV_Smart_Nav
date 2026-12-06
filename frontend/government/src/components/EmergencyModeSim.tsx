import { useState, useEffect, useCallback } from 'react';
import { ShieldAlert, Play, CheckCircle, Radio } from 'lucide-react';
import { fetchOverpassElements, type OsmElement } from '../utils/overpass';

interface OutageEntry {
  id: number;
  stationName: string;
  portId: string;
  status: 'Active' | 'Outage';
  loadKw: number;
  maxLoadKw: number;
}

interface EvacRoute {
  from: string;
  to: string;
  status: string;
}

export function EmergencyModeSim() {
  const [isActive, setIsActive] = useState(false);
  const [emergencyType, setEmergencyType] = useState<'GRID_OVERLOAD' | 'SEVERE_WEATHER'>('GRID_OVERLOAD');
  const [evacCorridors, setEvacCorridors] = useState<EvacRoute[]>([]);
  const [gridLimit, setGridLimit] = useState(100);
  const [loading, setLoading] = useState(false);

  const fetchRealStationsAndInit = useCallback(async (lat: number, lng: number) => {
    setLoading(true);
    try {
      const radius = 25000; // 25 km
      const overpassQuery = `[out:json][timeout:15];
(
  node["amenity"="charging_station"](around:${radius},${lat},${lng});
  way["amenity"="charging_station"](around:${radius},${lat},${lng});
);
out center;`;

      const { elements } = await fetchOverpassElements(overpassQuery);

      if (elements.length > 0) {
          const fetchedOutages: OutageEntry[] = [];
          let portIdx = 1;

          elements.slice(0, 4).forEach((el: OsmElement) => {
            const name = el.tags?.name || el.tags?.operator || el.tags?.brand || `EV Station Node`;
            
            let maxPower = 50;
            if (el.tags?.max_power) {
              const parsedPower = parseInt(el.tags.max_power);
              if (!isNaN(parsedPower)) maxPower = parsedPower;
            } else if (el.tags?.power) {
              const parsedPower = parseInt(el.tags.power);
              if (!isNaN(parsedPower)) maxPower = parsedPower;
            }

            fetchedOutages.push({
              id: portIdx,
              stationName: name,
              portId: `P-${100 + portIdx}`,
              status: "Active",
              loadKw: Math.round(maxPower * 0.7),
              maxLoadKw: maxPower
            });
            portIdx++;

            fetchedOutages.push({
              id: portIdx,
              stationName: name,
              portId: `P-${100 + portIdx}`,
              status: Math.random() > 0.8 ? "Outage" : "Active",
              loadKw: 0,
              maxLoadKw: maxPower
            });
            portIdx++;
          });

          // Correct load capacity based on 100% grid limit
          fetchedOutages.forEach(o => {
            if (o.status === 'Active') {
              o.loadKw = Math.round(o.maxLoadKw * 0.7);
            } else {
              o.loadKw = 0;
            }
          });

          const state = {
            gridLimitPercentage: 100,
            emergencyMode: false,
            emergencyType: null,
            evacCorridors: [],
            outages: fetchedOutages
          };
          localStorage.setItem('ev_smartnav_simulation_state', JSON.stringify(state));
          setIsActive(false);
          setEmergencyType('GRID_OVERLOAD');
          setEvacCorridors([]);
          setGridLimit(100);
          setLoading(false);
          return;
        }
    } catch (e) {
      console.error("Failed to load real OSM stations for simulator:", e);
    }

    // Fallback if API fails or returns no stations
    const defaultState = {
      gridLimitPercentage: 100,
      emergencyMode: false,
      emergencyType: null,
      evacCorridors: [],
      outages: [
        { id: 1, stationName: "Bandra Expressway Junction", portId: "P-101", status: "Active" as const, loadKw: 35, maxLoadKw: 50 },
        { id: 2, stationName: "Bandra Expressway Junction", portId: "P-102", status: "Active" as const, loadKw: 35, maxLoadKw: 50 },
        { id: 3, stationName: "Kharadi IT Sector-3", portId: "P-201", status: "Active" as const, loadKw: 15, maxLoadKw: 22 },
        { id: 4, stationName: "Kharadi IT Sector-3", portId: "P-202", status: "Active" as const, loadKw: 15, maxLoadKw: 22 },
        { id: 5, stationName: "Delhi Outer Ring Road", portId: "P-301", status: "Active" as const, loadKw: 84, maxLoadKw: 120 },
        { id: 6, stationName: "Delhi Outer Ring Road", portId: "P-302", status: "Outage" as const, loadKw: 0, maxLoadKw: 120 },
        { id: 7, stationName: "Bengaluru Indiranagar Hub", portId: "P-401", status: "Active" as const, loadKw: 35, maxLoadKw: 50 },
        { id: 8, stationName: "Bengaluru Indiranagar Hub", portId: "P-402", status: "Active" as const, loadKw: 35, maxLoadKw: 50 },
      ]
    };
    localStorage.setItem('ev_smartnav_simulation_state', JSON.stringify(defaultState));
    setIsActive(false);
    setEmergencyType('GRID_OVERLOAD');
    setEvacCorridors([]);
    setGridLimit(100);
    setLoading(false);
  }, []);

  const fetchStatus = useCallback(() => {
    const saved = localStorage.getItem('ev_smartnav_simulation_state');
    if (saved) {
      const state = JSON.parse(saved);
      setIsActive(state.emergencyMode);
      setEmergencyType(state.emergencyType || 'GRID_OVERLOAD');
      setEvacCorridors(state.evacCorridors || []);
      setGridLimit(state.gridLimitPercentage);
    } else {
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            void fetchRealStationsAndInit(pos.coords.latitude, pos.coords.longitude);
          },
          () => {
            void fetchRealStationsAndInit(23.2599, 77.4126);
          }
        );
      } else {
        void fetchRealStationsAndInit(23.2599, 77.4126);
      }
    }
  }, [fetchRealStationsAndInit]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetchStatus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchStatus]);

  const handleToggleEmergency = (activeState: boolean) => {
    setLoading(true);
    const saved = localStorage.getItem('ev_smartnav_simulation_state');
    if (saved) {
      const state = JSON.parse(saved);
      state.emergencyMode = activeState;
      state.emergencyType = activeState ? emergencyType : null;
      
      if (activeState) {
        state.gridLimitPercentage = 30;
        const s1 = state.outages?.[0]?.stationName || "Local Station Hub Alpha";
        const s2 = state.outages?.[2]?.stationName || "Local Station Hub Beta";
        state.evacCorridors = [
          { from: s1, to: s2, status: "Priority evacuation corridor active" }
        ];
        if (state.outages && state.outages[1]) {
          state.outages[1].status = 'Outage';
          state.outages[1].loadKw = 0;
        }
      } else {
        state.gridLimitPercentage = 100;
        state.evacCorridors = [];
        if (state.outages && state.outages[1]) {
          state.outages[1].status = 'Active';
          state.outages[1].loadKw = Math.round(state.outages[1].maxLoadKw * 0.7);
        }
      }

      localStorage.setItem('ev_smartnav_simulation_state', JSON.stringify(state));
      setIsActive(state.emergencyMode);
      setEmergencyType(state.emergencyType || 'GRID_OVERLOAD');
      setEvacCorridors(state.evacCorridors || []);
      setGridLimit(state.gridLimitPercentage);
    }
    setLoading(false);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
      
      {/* Control Panel Card */}
      <div className="xl:col-span-1 space-y-6">
        <div className={`liquid-glass border rounded-2xl p-5 space-y-5 transition-all duration-300 ${
          isActive ? 'border-red-300 bg-red-50/40' : 'border-[#E2E8F0]'
        }`}>
          <div className="flex justify-between items-center">
            <div>
              <h3 className="text-lg font-bold tracking-tight text-[#0F172A]">Emergency Deck</h3>
              <p className="text-xs text-[#64748B] mt-1">Activate emergency grid operations and evacuation routing.</p>
            </div>
            {isActive && (
              <span className="flex h-2.5 w-2.5 relative">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500"></span>
              </span>
            )}
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs text-[#64748B] font-semibold uppercase tracking-wider block">Crisis Event Class</label>
              <select
                disabled={isActive}
                value={emergencyType}
                onChange={(e) => setEmergencyType(e.target.value as 'GRID_OVERLOAD' | 'SEVERE_WEATHER')}
                className="w-full ev-input rounded-xl px-4 py-2.5 disabled:opacity-50 transition-all text-xs"
              >
                <option value="GRID_OVERLOAD">⚠️ Grid Overload (Shedding)</option>
                <option value="SEVERE_WEATHER">⛈️ Severe Weather evacuation</option>
              </select>
            </div>

            {isActive ? (
              <button
                onClick={() => handleToggleEmergency(false)}
                disabled={loading}
                className="w-full bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-bold py-3 px-4 rounded-xl transition-all duration-200 shadow-sm text-xs flex items-center justify-center gap-2 uppercase tracking-wider"
              >
                <ShieldAlert className="w-4 h-4" />
                <span>Deactivate Emergency Mode</span>
              </button>
            ) : (
              <button
                onClick={() => handleToggleEmergency(true)}
                disabled={loading}
                className="w-full bg-[#059669] hover:bg-[#047857] disabled:opacity-50 text-white font-bold py-3 px-4 rounded-xl transition-all duration-200 shadow-sm text-xs flex items-center justify-center gap-2 uppercase tracking-wider"
              >
                <Play className="w-4 h-4" />
                <span>Deploy Emergency Mode</span>
              </button>
            )}
          </div>

          <div className="bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl p-3 text-[11px] text-[#64748B] space-y-2 leading-relaxed">
            <span className="font-bold text-[#0F172A] block uppercase">Operational Restrictions:</span>
            {isActive ? (
              <>
                <p className="text-red-700 font-medium">⚡ Charger Port Power Output: capped at {gridLimit}% limit.</p>
                <p className="text-red-700 font-medium">🚘 Non-essential EV queues are redirected to auxiliary stations.</p>
                <p className="text-red-700 font-medium">🛣️ Evacuation corridor routing active on map terminals.</p>
              </>
            ) : (
              <p>No active restrictions. All grid stations operating at standard capacity. Charger speeds limits at 100%.</p>
            )}
          </div>
        </div>
      </div>

      {/* Evacuation Corridors & HUD Alert */}
      <div className="xl:col-span-2 space-y-6">
        {isActive ? (
          <div className="bg-red-50 border border-red-200 rounded-2xl p-5 flex items-center gap-4 relative overflow-hidden">
            <div className="w-12 h-12 rounded-xl bg-red-100 border border-red-200 flex items-center justify-center text-red-600">
              <Radio className="w-6 h-6 text-red-600" />
            </div>
            <div>
              <span className="text-[10px] text-red-700 font-bold uppercase tracking-widest block">Broadcast State Warning</span>
              <h4 className="text-sm font-bold text-[#0F172A] mt-1">
                {emergencyType === 'GRID_OVERLOAD' 
                  ? 'CRITICAL GRID SHEADING INTERVENTION ACTIVE' 
                  : 'CYCLONE / SEVERE FLOOD EVACUATION CORRIDORS DEPLOYED'}
              </h4>
              <p className="text-xs text-[#64748B] mt-1">
                Charging ports speed limited to {gridLimit}% capacity. Public EV maps are updated.
              </p>
            </div>
          </div>
        ) : (
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-sm flex items-center gap-4 relative overflow-hidden">
            <div className="w-12 h-12 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-center text-[#059669]">
              <CheckCircle className="w-6 h-6 text-[#059669]" />
            </div>
            <div>
              <span className="text-[10px] text-[#047857] font-bold uppercase tracking-widest block">System Broadcast</span>
              <h4 className="text-sm font-bold text-[#0F172A] mt-1">All grids functioning under nominal parameters.</h4>
              <p className="text-xs text-[#64748B] mt-1">Ready for dispatcher action override.</p>
            </div>
          </div>
        )}

        <div className="liquid-glass border border-[#E2E8F0] rounded-2xl p-5 space-y-4">
          <div>
            <h4 className="text-sm font-bold text-[#0F172A]">Evacuation Grid Priority Channels</h4>
            <p className="text-[11px] text-[#64748B]">Real-time corridors assigned to prioritize emergency fleets and evacuation grids.</p>
          </div>

          <div className="overflow-x-auto w-full">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[#64748B] uppercase tracking-widest text-[9px] bg-[#F1F5F9]">
                  <th className="py-2.5 px-3">Segment</th>
                  <th className="py-2.5 px-2">Corridor Route</th>
                  <th className="py-2.5 px-2 text-center">Status</th>
                  <th className="py-2.5 px-3 text-center">Grid Override</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {evacCorridors.length > 0 ? (
                  evacCorridors.map((c, idx) => (
                    <tr key={idx} className="hover:bg-[#F1F5F9] transition-colors">
                      <td className="py-3 px-3 font-mono font-bold text-red-600">SEG-0{idx + 1}</td>
                      <td className="py-3 px-2 font-medium text-[#0F172A]">
                        {c.from} <span className="text-[#64748B] font-bold">➔</span> {c.to}
                      </td>
                      <td className="py-3 px-2 text-center">
                        <span className="bg-red-50 border border-red-200 px-2.5 py-0.5 rounded-full text-red-700 font-semibold text-[10px]">
                          {c.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center text-red-700 font-bold font-mono">HIGH PRIORITY</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-[#64748B] text-xs">
                      No active evacuation corridors. Enable Emergency Mode to deploy.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

    </div>
  );
}
