import { useState, useEffect } from 'react';
import { Zap, RefreshCw, Power, CalendarCheck } from 'lucide-react';
import { supabase } from '../utils/supabaseClient';
import { fetchOverpassElements } from '../utils/overpass';

interface StationReservationSummary {
  station_id: string;
  station_name: string;
  operator_name?: string;
  power_kw?: number;
  total_slots: number;
  active_bookings_now: number;
  upcoming_bookings: number;
  reserved_slots: { slot_number: number; start_time: string; end_time: string }[];
}

interface OutagePort {
  id: number;
  stationName: string;
  portId: string;
  status: 'Active' | 'Outage';
  loadKw: number;
  maxLoadKw: number;
}

export function ChargingStationsSim() {
  const [outages, setOutages] = useState<OutagePort[]>([]);
  const [gridLimit, setGridLimit] = useState(100);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [bookingOverview, setBookingOverview] = useState<{
    schema_ready: boolean;
    total_active_now: number;
    total_upcoming: number;
    stations: StationReservationSummary[];
  } | null>(null);
  const [bookingsLoading, setBookingsLoading] = useState(false);

  const fetchBookingOverview = async () => {
    setBookingsLoading(true);
    try {
      const res = await fetch('http://localhost:8000/bookings/operator/overview?hours=24');
      if (res.ok) {
        const json = await res.json();
        setBookingOverview(json);
      }
    } catch {
      // Backend unavailable; leave panel in clean idle state
    } finally {
      setBookingsLoading(false);
    }
  };

  const fetchRealStations = async (lat: number, lng: number) => {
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
          const fetchedOutages: OutagePort[] = [];
          let portIdx = 1;

          elements.slice(0, 4).forEach((el: any) => {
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

          // Correct load capacity based on gridLimit
          fetchedOutages.forEach(o => {
            if (o.status === 'Active') {
              o.loadKw = Math.round(o.maxLoadKw * (gridLimit / 100) * 0.7);
            } else {
              o.loadKw = 0;
            }
          });

          const state = {
            gridLimitPercentage: gridLimit,
            emergencyMode: false,
            emergencyType: null,
            evacCorridors: [],
            outages: fetchedOutages
          };
          localStorage.setItem('ev_smartnav_simulation_state', JSON.stringify(state));
          setOutages(fetchedOutages);
          setLoading(false);
          return;
        }
    } catch (e) {
      console.error("Failed to load real OSM stations for simulator:", e);
    }

    // Fallback if API fails or returns no stations
    const defaultState = {
      gridLimitPercentage: gridLimit,
      emergencyMode: false,
      emergencyType: null,
      evacCorridors: [],
      outages: [
        { id: 1, stationName: "Bandra Expressway Junction", portId: "P-101", status: "Active" as const, loadKw: Math.round(50 * (gridLimit / 100) * 0.7), maxLoadKw: 50 },
        { id: 2, stationName: "Bandra Expressway Junction", portId: "P-102", status: "Active" as const, loadKw: Math.round(50 * (gridLimit / 100) * 0.7), maxLoadKw: 50 },
        { id: 3, stationName: "Kharadi IT Sector-3", portId: "P-201", status: "Active" as const, loadKw: Math.round(22 * (gridLimit / 100) * 0.7), maxLoadKw: 22 },
        { id: 4, stationName: "Kharadi IT Sector-3", portId: "P-202", status: "Active" as const, loadKw: Math.round(22 * (gridLimit / 100) * 0.7), maxLoadKw: 22 },
        { id: 5, stationName: "Delhi Outer Ring Road", portId: "P-301", status: "Active" as const, loadKw: Math.round(120 * (gridLimit / 100) * 0.7), maxLoadKw: 120 },
        { id: 6, stationName: "Delhi Outer Ring Road", portId: "P-302", status: "Outage" as const, loadKw: 0, maxLoadKw: 120 },
        { id: 7, stationName: "Bengaluru Indiranagar Hub", portId: "P-401", status: "Active" as const, loadKw: Math.round(50 * (gridLimit / 100) * 0.7), maxLoadKw: 50 },
        { id: 8, stationName: "Bengaluru Indiranagar Hub", portId: "P-402", status: "Active" as const, loadKw: Math.round(50 * (gridLimit / 100) * 0.7), maxLoadKw: 50 },
      ]
    };
    localStorage.setItem('ev_smartnav_simulation_state', JSON.stringify(defaultState));
    setOutages(defaultState.outages);
    setLoading(false);
  };

  const fetchStatus = (force = false) => {
    setLoading(true);
    const saved = localStorage.getItem('ev_smartnav_simulation_state');
    if (saved && !force) {
      const parsed = JSON.parse(saved);
      setOutages(parsed.outages);
      setGridLimit(parsed.gridLimitPercentage);
      setLoading(false);
    } else {
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            fetchRealStations(pos.coords.latitude, pos.coords.longitude);
          },
          () => {
            fetchRealStations(23.2599, 77.4126);
          }
        );
      } else {
        fetchRealStations(23.2599, 77.4126);
      }
    }
  };

  useEffect(() => {
    fetchStatus();
    fetchBookingOverview();

    // Supabase Realtime Subscription
    const channel = supabase
      .channel('stations')
      .on('postgres_changes', {
        event: 'UPDATE',
        table: 'charging_stations'
      }, (payload) => {
        console.log('Realtime station update:', payload);
        // Refresh simulation or show a toast message here based on the update
        setMessage(`Realtime Update: ${payload.new.name || 'Station'} updated!`);
        setTimeout(() => setMessage(''), 4000);
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const toggleOutage = (portId: string) => {
    const saved = localStorage.getItem('ev_smartnav_simulation_state');
    if (saved) {
      const state = JSON.parse(saved);
      const outage = state.outages.find((o: any) => o.portId === portId);
      if (outage) {
        outage.status = outage.status === 'Active' ? 'Outage' : 'Active';
        outage.loadKw = outage.status === 'Outage' ? 0 : Math.round(outage.maxLoadKw * (state.gridLimitPercentage / 100) * 0.7);
      }
      localStorage.setItem('ev_smartnav_simulation_state', JSON.stringify(state));
      setOutages(state.outages);
      setMessage(`Port ${portId} status toggled successfully.`);
      setTimeout(() => setMessage(''), 3000);
    }
  };

  const handleGridLimitChange = (val: number) => {
    setGridLimit(val);
    const saved = localStorage.getItem('ev_smartnav_simulation_state');
    if (saved) {
      const state = JSON.parse(saved);
      state.gridLimitPercentage = val;
      state.outages.forEach((o: any) => {
        if (o.status === 'Active') {
          o.loadKw = Math.round(o.maxLoadKw * (val / 100) * 0.7);
        }
      });
      localStorage.setItem('ev_smartnav_simulation_state', JSON.stringify(state));
      setOutages(state.outages);
    }
  };

  const activeCount = outages.filter(o => o.status === 'Active').length;
  const totalLoad = outages.reduce((acc, o) => acc + o.loadKw, 0);
  const totalMaxLoad = outages.reduce((acc, o) => acc + o.maxLoadKw, 0);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
      
      {/* Left controls column */}
      <div className="xl:col-span-1 space-y-6">
        <div className="liquid-glass border border-white/5 rounded-2xl p-5 space-y-5">
          <div>
            <h3 className="text-lg font-bold tracking-tight">Grid Load Control</h3>
            <p className="text-xs text-white/50 mt-1">Simulate peak demand throttling across connected local transformer nodes.</p>
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-cyan-400">⚡ Grid Load Capacity Limit</span>
                <span>{gridLimit}%</span>
              </div>
              <input
                type="range"
                min="10"
                max="100"
                value={gridLimit}
                onChange={(e) => handleGridLimitChange(parseInt(e.target.value))}
                className="w-full h-1 bg-white/10 rounded-lg appearance-none cursor-pointer accent-cyan-400"
              />
              <span className="text-[10px] text-white/30 block">
                Reducing capacity simulates grid-saving interventions, immediately capping fast charger speeds.
              </span>
            </div>

            <div className="bg-black/35 border border-white/5 rounded-xl p-4 space-y-3">
              <div className="flex justify-between items-center text-xs">
                <span className="text-white/40">Total Ports Simulated:</span>
                <span className="font-mono text-white font-bold">{outages.length} ports</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-white/40">Active Ports:</span>
                <span className="font-mono text-cyan-400 font-bold">{activeCount} / {outages.length}</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-white/40">Grid Telemetry Output:</span>
                <span className="font-mono text-amber-400 font-bold">{totalLoad} kW / {totalMaxLoad} kW</span>
              </div>
              <div className="w-full bg-white/10 h-1.5 rounded-full overflow-hidden mt-1">
                <div 
                  className={`h-full rounded-full transition-all duration-300 ${
                    (totalLoad / (totalMaxLoad || 1)) > 0.8 ? 'bg-red-400' : 'bg-cyan-400'
                  }`}
                  style={{ width: `${(totalLoad / (totalMaxLoad || 1)) * 100}%` }}
                />
              </div>
            </div>
          </div>

          <div className="pt-2">
            <button
              onClick={() => {
                fetchStatus(true);
                fetchBookingOverview();
              }}
              disabled={loading}
              className="w-full bg-zinc-900 border border-white/10 hover:bg-zinc-800 disabled:opacity-50 text-white font-semibold py-2.5 px-4 rounded-xl transition-all duration-300 text-xs flex items-center justify-center gap-2"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh Telemetry Stream</span>
            </button>
          </div>
          
          {message && (
            <div className="text-[10px] text-cyan-400 bg-cyan-955/20 border border-cyan-800/30 p-2 rounded-lg text-center animate-pulse">
              {message}
            </div>
          )}
        </div>
      </div>

      {/* Right active ports grid column */}
      <div className="xl:col-span-2 space-y-6">
        <div className="liquid-glass border border-white/5 rounded-2xl p-5 space-y-4">
          <div>
            <h4 className="text-sm font-semibold text-white/80">Simulated Charging Port Terminals</h4>
            <p className="text-[11px] text-white/40">Click any port node to toggle simulated outage failure and trace regional grid impact.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {outages.map((port) => (
              <div 
                key={port.id} 
                className={`border rounded-xl p-4 transition-all duration-300 relative overflow-hidden group ${
                  port.status === 'Active' 
                    ? 'bg-cyan-955/5 border-cyan-500/10 hover:border-cyan-500/25' 
                    : 'bg-red-955/5 border-red-500/10 hover:border-red-500/25'
                }`}
              >
                <div className="flex justify-between items-start">
                  <div>
                    <span className="text-[9px] font-bold text-white/30 uppercase tracking-widest block font-mono">
                      {port.portId}
                    </span>
                    <h5 className="text-xs font-bold text-white mt-1">{port.stationName}</h5>
                    <p className="text-[10px] text-white/40 mt-1 font-mono">
                      Load: {port.loadKw} kW / {port.maxLoadKw} kW
                    </p>
                  </div>
                  
                  <button
                    onClick={() => toggleOutage(port.portId)}
                    className={`p-1.5 rounded-lg border transition-all ${
                      port.status === 'Active'
                        ? 'border-cyan-500/20 bg-cyan-500/10 text-cyan-400 hover:bg-cyan-500/20'
                        : 'border-red-500/20 bg-red-500/10 text-red-400 hover:bg-red-500/20'
                    }`}
                    title={port.status === 'Active' ? 'Trigger Outage' : 'Restore Port'}
                  >
                    <Power className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-1.5 mt-3">
                  <span className={`w-1.5 h-1.5 rounded-full ${
                    port.status === 'Active' ? 'bg-cyan-400 animate-pulse' : 'bg-red-500'
                  }`} />
                  <span className={`text-[9px] font-bold uppercase tracking-wider ${
                    port.status === 'Active' ? 'text-cyan-400' : 'text-red-400'
                  }`}>
                    {port.status === 'Active' ? 'Operational' : 'Simulated Outage'}
                  </span>
                </div>

                <div className="absolute right-0 bottom-0 translate-x-2 translate-y-2 opacity-5 pointer-events-none group-hover:scale-110 transition-transform">
                  <Zap className="w-20 h-20 text-white" />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Live Driver Slot Reservations Overview */}
        <div className="liquid-glass border border-white/5 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-semibold text-white/80 flex items-center gap-2">
                <CalendarCheck className="w-4 h-4 text-cyan-400" />
                <span>Live Driver Slot Reservations (Next 24h)</span>
              </h4>
              <p className="text-[11px] text-white/40">
                Real-time bay reservations synced from the Driver Portal slot booking system.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {bookingOverview && (
                <span className="text-[10px] font-mono bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 px-2.5 py-1 rounded-full">
                  {bookingOverview.total_active_now} Active Now • {bookingOverview.total_upcoming} Upcoming
                </span>
              )}
              <button
                onClick={fetchBookingOverview}
                disabled={bookingsLoading}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/60 transition-colors"
                title="Refresh Reservations"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${bookingsLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {!bookingOverview ? (
            <p className="text-xs text-white/40">
              {bookingsLoading ? 'Loading reservation telemetry...' : 'Connect backend (:8000) to view live reservations.'}
            </p>
          ) : (
            <>
              {!bookingOverview.schema_ready && (
                <div className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2">
                  SQL migration pending: run section 10 of database_schema.sql in Supabase SQL Editor to enable live reservation counts.
                </div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-64 overflow-y-auto custom-scrollbar pr-1">
                {bookingOverview.stations.map((st) => (
                  <div
                    key={st.station_id}
                    className="bg-black/35 border border-white/5 rounded-xl p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">{st.station_name}</p>
                        <p className="text-[10px] text-white/40">
                          {st.operator_name || 'Public'} • {st.power_kw || 50} kW
                        </p>
                      </div>
                      <span className="text-[10px] font-mono font-bold text-cyan-400 shrink-0">
                        {st.active_bookings_now}/{st.total_slots} busy
                      </span>
                    </div>
                    {st.reserved_slots.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {st.reserved_slots.slice(0, 4).map((slot, idx) => (
                          <span
                            key={`${st.station_id}-${slot.slot_number}-${idx}`}
                            className="text-[9px] font-mono bg-cyan-500/10 border border-cyan-500/20 text-cyan-300 px-2 py-0.5 rounded-md"
                          >
                            Bay #{slot.slot_number} •{' '}
                            {new Date(slot.start_time).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[10px] text-white/30">All {st.total_slots} bays open in next 24h</p>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
      
    </div>
  );
}
