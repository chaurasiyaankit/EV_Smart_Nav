import React, { useState, useEffect } from 'react';
import {
  Battery,
  CloudRain,
  ShieldAlert,
  Leaf,
  TrendingUp,
  Zap,
  Activity,
} from 'lucide-react';
import RouteMap, { type MapStationItem } from './RouteMap';
import { JourneyPlanner } from './JourneyPlanner';
import { supabase } from '../lib/supabase';
import type { ChargingStation } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

interface DashboardGridProps {
  currentBattery: string;
  routeCoordinates: [number, number][];
  setRouteCoordinates: React.Dispatch<React.SetStateAction<[number, number][]>>;
  tripStats: { distance: string; eta: string };
  setTripStats: React.Dispatch<React.SetStateAction<{ distance: string; eta: string }>>;
  setActiveTab: React.Dispatch<React.SetStateAction<string>>;
  onRouteCalculated: (data: {
    source: string;
    destination: string;
    stops: string[];
    battery: string;
    connector: string;
    distance: number;
  }) => Promise<void>;
  onBookStation?: (station: MapStationItem | ChargingStation) => void;
}

export function DashboardGrid({
  currentBattery,
  routeCoordinates,
  tripStats,
  setActiveTab,
  onRouteCalculated,
  onBookStation,
}: DashboardGridProps) {
  const { vehicle } = useAuth();
  const [stations, setStations] = useState<ChargingStation[]>([]);
  const [stationsLoading, setStationsLoading] = useState(true);
  const [stationFilter, setStationFilter] = useState<'all' | 'Fast' | 'Ultra-Fast'>('all');
  const [selectedPredictionId, setSelectedPredictionId] = useState<string>('');

  // Fetch charging stations from Supabase
  useEffect(() => {
    const fetchStations = async () => {
      setStationsLoading(true);
      const { data, error } = await supabase
        .from('charging_stations')
        .select('*')
        .eq('is_active', true)
        .order('rating', { ascending: false })
        .limit(20);

      if (data && !error) {
        setStations(data as ChargingStation[]);
      }
      setStationsLoading(false);
    };

    fetchStations();
  }, []);

  const filteredStations =
    stationFilter === 'all' ? stations : stations.filter((s) => s.station_type === stationFilter);

  // Use real vehicle battery data synced with TopBar
  const batteryPct = parseInt(currentBattery) || 0;
  const batteryCapacity = vehicle?.battery_capacity_kwh ?? 60;
  const maxRange = vehicle?.total_range_km || batteryCapacity * 5;
  const estimatedRange = Math.round(maxRange * (batteryPct / 100));

  // Selected station for "AI Charging Prediction" widget
  const nextStation = stations.length > 0 ? stations[0] : null;
  const activePredictionStation =
    stations.find((s) => s.id === selectedPredictionId) || nextStation;
  const totalPredSlots = Math.max(1, activePredictionStation?.total_slots || 0);
  const availPredSlots = Math.min(
    totalPredSlots,
    Math.max(0, activePredictionStation?.available_slots || 0)
  );
  const waitEstMins = activePredictionStation
    ? availPredSlots > 0
      ? Math.max(0, (totalPredSlots - availPredSlots) * 5)
      : 20
    : 12;

  return (
    <div className="flex flex-col gap-6 w-full max-w-[1600px] mx-auto">
      {/* TOP ROW: Trip & Map */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Left: Journey Planner & Stats */}
        <div className="xl:col-span-1 flex flex-col gap-6">
          <JourneyPlanner onRouteCalculated={onRouteCalculated} currentBattery={currentBattery} />

          {/* Quick Stats Grid */}
          <div className="grid grid-cols-2 gap-4">
            {/* Battery Status */}
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 shadow-[0_8px_24px_rgba(23,43,58,0.04)]">
              <div className="flex items-center justify-between mb-3.5">
                <p className="text-xs text-[#64748B] uppercase font-bold tracking-wider">
                  Battery Status
                </p>
                <Battery className="w-4 h-4 text-[#059669]" />
              </div>
              <p className="text-3xl font-extrabold text-[#0F172A] mb-2.5">{batteryPct}%</p>
              <div className="w-full bg-[#F1F5F9] h-2 rounded-full overflow-hidden mb-3.5">
                <div
                  className="bg-gradient-to-r from-[#059669] to-[#047857] h-full rounded-full transition-all"
                  style={{ width: `${batteryPct}%` }}
                />
              </div>
              <div className="flex justify-between text-xs text-[#64748B]">
                <span>Est. Range</span>
                <span className="font-bold text-[#0F172A]">{estimatedRange} km</span>
              </div>
            </div>

            {/* Weather Impact */}
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 flex flex-col justify-between shadow-[0_8px_24px_rgba(23,43,58,0.04)]">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs text-[#64748B] uppercase font-bold tracking-wider">
                  Weather Impact
                </p>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[#047857] font-bold">
                  Simulated
                </span>
              </div>
              <div className="text-center py-2">
                <div className="flex items-center justify-center gap-1.5 mb-1">
                  <CloudRain className="w-4 h-4 text-sky-600" />
                  <p className="text-2xl font-extrabold text-amber-600">-6% Range</p>
                </div>
                <p className="text-xs text-[#64748B] mt-1 font-medium">Estimated ambient drag</p>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Map Area */}
        <div className="xl:col-span-2 bg-white border border-[#E2E8F0] rounded-3xl overflow-hidden relative min-h-[400px] shadow-[0_12px_30px_rgba(23,43,58,0.06)]">
          <RouteMap
            routeCoordinates={routeCoordinates}
            stations={stations}
            onBookStation={onBookStation}
          />

          {/* Floating Traffic Heuristic Widget */}
          <div className="absolute top-6 right-6 z-[400] bg-white/95 backdrop-blur-md border border-[#E2E8F0] rounded-2xl p-4 shadow-lg">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <p className="text-[10px] text-[#64748B] uppercase tracking-widest font-bold">
                Traffic Model
              </p>
              <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#F1F5F9] text-[#047857] font-bold uppercase">
                Est.
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <div className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse" />
              <div>
                <p className="text-sm font-extrabold text-amber-700">Moderate</p>
                <p className="text-xs text-[#64748B]">Applied to drain prediction</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* MIDDLE ROW: AI & Navigation Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
        {/* AI Recommendation */}
        <div className="bg-gradient-to-br from-[#F1F5F9] to-white border border-[#059669]/25 rounded-3xl p-6 relative shadow-[0_8px_24px_rgba(23,43,58,0.04)] flex flex-col justify-between">
          <div className="absolute top-5 right-5 w-9 h-9 rounded-xl bg-white border border-[#E2E8F0] flex items-center justify-center">
            <Leaf className="w-5 h-5 text-[#059669]" />
          </div>
          <div>
            <p className="text-xs text-[#047857] uppercase font-bold tracking-wider mb-2">
              AI Recommendation
            </p>
            <p className="text-xl font-extrabold text-[#0F172A] mb-1">Energy Efficient Route</p>
            <p className="text-sm text-[#059669] font-semibold mb-6">
              Avoids steep inclines where possible
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('navigation')}
            className="w-full bg-[#059669] hover:bg-[#047857] text-white rounded-xl py-2.5 text-sm font-bold transition-all shadow-xs"
          >
            Apply Route
          </button>
        </div>

        {/* Next Charging Stop — from real data */}
        <div className="bg-white border border-[#E2E8F0] rounded-3xl p-6 shadow-[0_8px_24px_rgba(23,43,58,0.04)] flex flex-col justify-between">
          <div>
            <p className="text-xs text-[#64748B] uppercase font-bold tracking-wider mb-4">
              Next Charging Stop
            </p>
            <div className="flex items-start gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-center shrink-0">
                <Zap className="w-5 h-5 text-[#059669]" />
              </div>
              <div className="min-w-0">
                <p className="font-extrabold text-base text-[#0F172A] truncate">
                  {nextStation?.name || 'No stations found'}
                </p>
                <p className="text-xs text-[#64748B] font-medium mt-0.5">
                  {nextStation
                    ? `${nextStation.power_kw} kW ${nextStation.station_type} Charger`
                    : 'Loading...'}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between text-sm pt-4 border-t border-[#F1F5F9]">
              <span className="text-[#64748B]">
                Price:{' '}
                <span className="text-[#059669] font-bold">
                  ₹{nextStation?.price_per_kwh ?? '--'}/kWh
                </span>
              </span>
              <span className="text-[#64748B]">
                Slots:{' '}
                <span className="text-[#0F172A] font-bold">
                  {nextStation?.available_slots ?? '--'}/{nextStation?.total_slots ?? '--'}
                </span>
              </span>
            </div>
          </div>
          {nextStation && onBookStation && (
            <button
              onClick={() => onBookStation(nextStation)}
              className="mt-4 w-full bg-[#F1F5F9] hover:bg-[#059669] text-[#047857] hover:text-white border border-[#059669]/30 rounded-xl py-2 text-xs font-bold transition-all"
            >
              Book Charging Slot
            </button>
          )}
        </div>

        {/* Dynamic Re-routing Status */}
        <div className="bg-white border border-[#E2E8F0] rounded-3xl p-6 shadow-[0_8px_24px_rgba(23,43,58,0.04)] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <p className="text-xs text-[#64748B] uppercase font-bold tracking-wider">
                Dynamic Re-routing
              </p>
              <Activity className="w-4 h-4 text-[#059669]" />
            </div>
            <p className="text-3xl font-extrabold text-[#0F172A] mb-2">Active</p>
            <p className="text-sm text-[#64748B] mb-4">
              Monitoring traffic, weather, and battery consumption in real-time.
            </p>
          </div>
          <div className="h-2.5 w-full bg-[#F1F5F9] rounded-full overflow-hidden">
            <div
              className="h-full w-full bg-[#059669] bg-[length:1rem_1rem] animate-[progress_1s_linear_infinite]"
              style={{
                backgroundImage:
                  'linear-gradient(45deg,rgba(255,255,255,.22) 25%,transparent 25%,transparent 50%,rgba(255,255,255,.22) 50%,rgba(255,255,255,.22) 75%,transparent 75%,transparent)',
              }}
            />
          </div>
        </div>

        {/* Cost Estimator */}
        <div className="bg-white border border-[#E2E8F0] rounded-3xl p-6 shadow-[0_8px_24px_rgba(23,43,58,0.04)] flex flex-col justify-between">
          <div>
            <p className="text-xs text-[#64748B] uppercase font-bold tracking-wider mb-4">
              Trip Cost Estimate
            </p>
            <div className="flex items-baseline gap-2 mb-2">
              <span className="text-4xl font-extrabold text-[#0F172A]">
                ₹{tripStats.distance !== '0 km' ? Math.round(parseFloat(tripStats.distance) * 3.6) : '0'}
              </span>
              <span className="text-sm text-[#64748B] font-medium">Total</span>
            </div>
            <p className="text-sm text-[#059669] font-bold mb-6 flex items-center gap-1">
              <TrendingUp className="w-4 h-4" />
              <span>₹3.6 / km</span>
            </p>
          </div>
          <div className="text-xs text-[#64748B] space-y-2 pt-3 border-t border-[#F1F5F9]">
            <div className="flex justify-between">
              <span>Distance:</span>
              <span className="font-bold text-[#0F172A]">{tripStats.distance}</span>
            </div>
            <div className="flex justify-between">
              <span>ETA:</span>
              <span className="font-bold text-[#0F172A]">{tripStats.eta}</span>
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM ROW: AI Prediction Chart & Stations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* AI Charging Prediction */}
        <div className="bg-white border border-[#E2E8F0] rounded-3xl p-6 shadow-[0_8px_24px_rgba(23,43,58,0.04)]">
          <div className="flex items-center justify-between mb-6 gap-3">
            <h3 className="font-extrabold text-lg text-[#0F172A]">AI Charging Prediction</h3>
            <select
              aria-label="Select charging station for prediction"
              value={activePredictionStation?.id || ''}
              onChange={(e) => setSelectedPredictionId(e.target.value)}
              className="bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl px-3 py-1.5 text-xs font-semibold text-[#0F172A] outline-none focus:border-[#059669] max-w-[190px]"
            >
              {stations.slice(0, 6).map((s) => (
                <option key={s.id} value={s.id} className="bg-white text-[#0F172A]">
                  {s.name}
                </option>
              ))}
              {stations.length === 0 && (
                <option className="bg-white text-[#0F172A]">Loading...</option>
              )}
            </select>
          </div>

          <div className="flex flex-col sm:flex-row gap-6 sm:gap-8 items-center">
            <div className="flex flex-col items-center justify-center w-32 h-32 relative shrink-0">
              <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                <circle cx="50" cy="50" r="40" fill="none" stroke="#F1F5F9" strokeWidth="8" />
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  fill="none"
                  stroke="#059669"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray="251.2"
                  strokeDashoffset={
                    activePredictionStation
                      ? 251.2 - 251.2 * (availPredSlots / totalPredSlots)
                      : 251.2 * 0.33
                  }
                  className="transition-all duration-1000"
                />
              </svg>
              <div className="absolute flex flex-col items-center">
                <span className="text-2xl font-extrabold text-[#0F172A]">
                  {activePredictionStation
                    ? `${activePredictionStation.available_slots}/${activePredictionStation.total_slots}`
                    : '--'}
                </span>
                <span className="text-[10px] text-[#64748B] font-bold uppercase">Available</span>
              </div>
            </div>

            <div className="flex-1 grid grid-cols-2 gap-4 w-full">
              <div className="bg-[#F1F5F9] border border-[#E2E8F0]/70 rounded-2xl p-4">
                <p className="text-xs text-[#64748B] font-semibold uppercase mb-1">Est. Wait</p>
                <p className="text-xl font-extrabold text-[#0F172A]">{waitEstMins} min</p>
              </div>
              <div className="bg-[#F1F5F9] border border-[#E2E8F0]/70 rounded-2xl p-4">
                <p className="text-xs text-[#64748B] font-semibold uppercase mb-1">
                  Off-Peak Window
                </p>
                <p className="text-sm font-extrabold text-[#0F172A]">10:00 PM - 6:00 AM</p>
              </div>
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 col-span-2 flex items-center justify-between">
                <div>
                  <p className="text-xs text-amber-700 font-bold uppercase mb-1">Load Heuristic</p>
                  <p className="text-sm font-bold text-[#0F172A]">
                    Peak queue risk (6 PM - 9 PM)
                  </p>
                </div>
                <ShieldAlert className="w-5 h-5 text-amber-600" />
              </div>
            </div>
          </div>
        </div>

        {/* Nearby Charging Stations List — from real Supabase data */}
        <div className="bg-white border border-[#E2E8F0] rounded-3xl p-6 flex flex-col shadow-[0_8px_24px_rgba(23,43,58,0.04)]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
            <h3 className="font-extrabold text-lg text-[#0F172A]">Nearby Charging Stations</h3>
            <div className="flex gap-2">
              <button
                onClick={() => setStationFilter('all')}
                className={`px-3 py-1 rounded-full text-xs font-bold transition-colors ${
                  stationFilter === 'all'
                    ? 'bg-[#059669] text-white'
                    : 'bg-[#F1F5F9] text-[#64748B] border border-[#E2E8F0] hover:bg-[#F1F5F9]'
                }`}
              >
                All
              </button>
              <button
                onClick={() => setStationFilter('Fast')}
                className={`px-3 py-1 rounded-full text-xs font-bold transition-colors ${
                  stationFilter === 'Fast'
                    ? 'bg-[#059669] text-white'
                    : 'bg-[#F1F5F9] text-[#64748B] border border-[#E2E8F0] hover:bg-[#F1F5F9]'
                }`}
              >
                Fast
              </button>
              <button
                onClick={() => setStationFilter('Ultra-Fast')}
                className={`px-3 py-1 rounded-full text-xs font-bold transition-colors ${
                  stationFilter === 'Ultra-Fast'
                    ? 'bg-[#059669] text-white'
                    : 'bg-[#F1F5F9] text-[#64748B] border border-[#E2E8F0] hover:bg-[#F1F5F9]'
                }`}
              >
                Ultra
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto custom-scrollbar space-y-3 pr-2 max-h-[340px]">
            {stationsLoading ? (
              <div className="flex items-center justify-center py-10">
                <div className="w-8 h-8 border-[3px] border-[#F1F5F9] border-t-[#059669] rounded-full animate-spin" />
              </div>
            ) : filteredStations.length === 0 ? (
              <div className="text-center py-10 text-[#64748B] text-sm">
                No stations found. Run the schema.sql in Supabase to seed data.
              </div>
            ) : (
              filteredStations.map((station) => (
                <div
                  key={station.id}
                  onClick={() => onBookStation?.(station)}
                  className="bg-[#F1F5F9] border border-[#E2E8F0] rounded-2xl p-4 flex items-center justify-between hover:border-[#059669] hover:bg-[#F1F5F9]/45 transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        station.available_slots === 0 ? 'bg-red-50 border border-red-200' : 'bg-[#F1F5F9] border border-[#E2E8F0]'
                      }`}
                    >
                      <Zap
                        className={`w-5 h-5 ${
                          station.available_slots === 0 ? 'text-red-600' : 'text-[#059669]'
                        }`}
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-[#0F172A] truncate">{station.name}</p>
                      <div className="flex gap-2 text-xs text-[#64748B] mt-1">
                        <span>{station.station_type}</span>
                        <span>•</span>
                        <span>{station.power_kw} kW</span>
                        <span>•</span>
                        <span>★ {station.rating}</span>
                      </div>
                    </div>
                  </div>
                  <div className="text-right flex items-center gap-3 shrink-0">
                    <div>
                      <p className="text-sm font-extrabold text-[#059669]">
                        ₹{station.price_per_kwh}/kWh
                      </p>
                      <p className="text-[10px] text-[#64748B] font-semibold mt-1 uppercase">
                        {station.available_slots}/{station.total_slots} available
                      </p>
                    </div>
                    {onBookStation && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onBookStation(station);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold transition-colors"
                      >
                        Book
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
