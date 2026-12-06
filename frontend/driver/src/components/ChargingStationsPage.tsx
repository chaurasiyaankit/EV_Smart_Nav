import React, { useEffect, useState, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { Zap, Search, MapPin, Loader2 } from 'lucide-react';
import { renderToString } from 'react-dom/server';
import { authFetch } from '../lib/supabase';

// ── Icon Setup (matching RouteMap style) ──
const makeChargingIcon = (color: string) => {
  const html = renderToString(
    <div style={{ backgroundColor: color, borderRadius: '50%', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid white', boxShadow: '0 2px 8px rgba(0,0,0,0.4)' }}>
      <Zap size={18} color="white" fill="white" />
    </div>
  );
  return new L.DivIcon({ html, className: 'custom-charging-icon', iconSize: [32, 32], iconAnchor: [16, 16], popupAnchor: [0, -16] });
};

const iconOperational = makeChargingIcon('#22c55e');
const iconFast = makeChargingIcon('#3b82f6');
const iconUltraFast = makeChargingIcon('#a855f7');
const iconOffline = makeChargingIcon('#ef4444');



// ── Types ──
interface OCMStation {
  ID: number;
  AddressInfo: {
    Title: string;
    AddressLine1: string | null;
    AddressLine2: string | null;
    Town: string | null;
    StateOrProvince: string | null;
    Postcode: string | null;
    Latitude: number;
    Longitude: number;
    Distance: number;
    DistanceUnit: number;
    ContactTelephone1: string | null;
  };
  Connections: Array<{
    ConnectionType?: { Title: string };
    Level?: { Title: string; IsFastChargeCapable: boolean };
    PowerKW: number | null;
    CurrentType?: { Title: string };
    Quantity: number | null;
  }>;
  OperatorInfo?: { Title: string; WebsiteURL: string | null };
  UsageType?: { Title: string };
  StatusType?: { IsOperational: boolean; Title: string };
  NumberOfPoints: number | null;
  UsageCost: string | null;
  DateLastVerified: string | null;
}

// ── Map sub-component: fly to position ──
function FlyTo({ position, zoom }: { position: [number, number]; zoom: number }) {
  const map = useMap();
  useEffect(() => { map.flyTo(position, zoom, { animate: true, duration: 1.2 }); }, [position, zoom, map]);
  return null;
}

// ── Helpers ──
function getMaxPower(station: OCMStation): number {
  return Math.max(0, ...station.Connections.map(c => c.PowerKW ?? 0));
}

function getStationIcon(station: OCMStation) {
  if (!station.StatusType?.IsOperational) return iconOffline;
  const power = getMaxPower(station);
  if (power >= 50) return iconUltraFast;
  if (power >= 22) return iconFast;
  return iconOperational;
}

function getSpeedLabel(station: OCMStation): string {
  const power = getMaxPower(station);
  if (power >= 50) return 'Ultra-Fast';
  if (power >= 22) return 'Fast';
  if (power > 0) return 'Standard';
  return 'Unknown';
}

function getConnectorTypes(station: OCMStation): string[] {
  return [...new Set(station.Connections.map(c => c.ConnectionType?.Title ?? 'Unknown').filter(Boolean))];
}

interface DbStationRow {
  id?: string | number;
  name?: string;
  address?: string | null;
  operator_name?: string | null;
  connector_types?: unknown;
  power_kw?: number | string;
  total_slots?: number | string;
  latitude?: number | string;
  longitude?: number | string;
  distance_km?: number | string;
  distance_from_start_km?: number | string;
  is_active?: boolean;
  price_per_kwh?: number | string | null;
}

function mapDbStationToOcm(row: DbStationRow, idx: number): OCMStation {
  const connectors: string[] = Array.isArray(row.connector_types) ? row.connector_types.map(String) : ['CCS2'];
  const power = Number(row.power_kw) || 50;
  return {
    ID: Number.isFinite(Number(row.id)) ? Number(row.id) : 900000 + idx,
    AddressInfo: {
      Title: row.name ? String(row.name) : 'EV Charging Station',
      AddressLine1: row.address ? String(row.address) : null,
      AddressLine2: null,
      Town: null,
      StateOrProvince: null,
      Postcode: null,
      Latitude: Number(row.latitude),
      Longitude: Number(row.longitude),
      Distance: Number(row.distance_km ?? row.distance_from_start_km ?? 0),
      DistanceUnit: 2,
      ContactTelephone1: null,
    },
    Connections: connectors.map((ct) => ({
      ConnectionType: { Title: String(ct) },
      PowerKW: power,
      Quantity: Number(row.total_slots) || 1,
    })),
    OperatorInfo: row.operator_name ? { Title: String(row.operator_name), WebsiteURL: null } : undefined,
    UsageType: { Title: 'Public Network (EV SmartNav DB)' },
    StatusType: { IsOperational: row.is_active !== false, Title: row.is_active !== false ? 'Operational' : 'Offline' },
    NumberOfPoints: Number(row.total_slots) || 1,
    UsageCost: row.price_per_kwh != null ? `₹${row.price_per_kwh}/kWh` : null,
    DateLastVerified: null,
  };
}

// ══════════════════════════════════════════
// ── Main Component ──
// ══════════════════════════════════════════
export default function ChargingStationsPage() {
  const [stations, setStations] = useState<OCMStation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dataSourceLabel, setDataSourceLabel] = useState('EV SmartNav + Open Charge Map');
  const [queryCenter, setQueryCenter] = useState<[number, number]>([28.6139, 77.2090]);
  const [mapCenter, setMapCenter] = useState<[number, number]>([28.6139, 77.2090]);
  const [mapZoom, setMapZoom] = useState(12);
  const [selectedStation, setSelectedStation] = useState<OCMStation | null>(null);
  const [searchRadius, setSearchRadius] = useState(50);
  const [maxResults] = useState(80);
  const [speedFilter, setSpeedFilter] = useState<'all' | 'fast' | 'ultra'>('all');
  const [stationFilter, setStationFilter] = useState('');
  const [locationQuery, setLocationQuery] = useState('');
  const [locationSearching, setLocationSearching] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const fetchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Fetch stations via authenticated backend proxy (OCM with Supabase/PostGIS fallback)
  // Triggered ONLY by queryCenter/searchRadius, never when clicking an individual station card.
  useEffect(() => {
    if (fetchTimerRef.current) clearTimeout(fetchTimerRef.current);
    fetchTimerRef.current = setTimeout(() => {
      const fetchStations = async () => {
        setLoading(true);
        setError(null);
        try {
          const ocmRes = await authFetch(
            `/api/stations/openchargemap?lat=${queryCenter[0]}&lng=${queryCenter[1]}&distance_km=${searchRadius}&maxresults=${maxResults}`
          );
          const ocmJson = ocmRes.ok ? await ocmRes.json() : { stations: [], configured: false, fallback: true };
          const list: OCMStation[] = Array.isArray(ocmJson.stations) ? ocmJson.stations : [];

          if (list.length > 0 && ocmJson.configured && !ocmJson.fallback) {
            setDataSourceLabel('Live data from Open Charge Map');
            setStations(list);
            setLoading(false);
            return;
          }

          // Fallback to backend nearby database stations (PostGIS RPC / Haversine)
          const dbRes = await authFetch(
            `/api/stations/nearby?lat=${queryCenter[0]}&lng=${queryCenter[1]}&radius_km=${Math.max(searchRadius, 100)}&limit=${maxResults}`
          );
          if (dbRes.ok) {
            const dbJson = await dbRes.json();
            const mapped = (Array.isArray(dbJson.stations) ? dbJson.stations : []).map(mapDbStationToOcm);
            setStations(mapped);
            setDataSourceLabel('Showing EV SmartNav Verified Stations');
            if (!ocmJson.configured) {
              setError('OpenChargeMap external key not configured; showing verified EV SmartNav stations.');
            } else if (mapped.length === 0) {
              setError(`No stations within ${searchRadius} km of this location.`);
            }
          } else {
            throw new Error('Could not load charging stations.');
          }
        } catch (err: unknown) {
          setError(err instanceof Error && err.message ? err.message : 'Failed to fetch stations');
        } finally {
          setLoading(false);
        }
      };
      fetchStations();
    }, 300);
    return () => { if (fetchTimerRef.current) clearTimeout(fetchTimerRef.current); };
  }, [queryCenter, searchRadius, maxResults]);

  // Location search via backend /api/geocode proxy (global + India friendly)
  const handleLocationSearch = async () => {
    if (!locationQuery.trim()) return;
    setLocationSearching(true);
    setError(null);
    try {
      const res = await authFetch(`/api/geocode?q=${encodeURIComponent(locationQuery.trim())}&limit=1`);
      if (!res.ok) throw new Error('Location lookup failed');
      const data = await res.json();
      const first = data?.results?.[0];
      if (first) {
        const nextCoords: [number, number] = [first.lat, first.lng];
        setQueryCenter(nextCoords);
        setMapCenter(nextCoords);
        setMapZoom(12);
      } else {
        setError(`No location found for "${locationQuery}". Try another city or area.`);
      }
    } catch {
      setError('Failed to search location. Please try again.');
    } finally {
      setLocationSearching(false);
    }
  };

  // Filters (filter the already-fetched list by name/operator text)
  const filtered = stations.filter((s) => {
    if (speedFilter === 'fast' && getMaxPower(s) < 22) return false;
    if (speedFilter === 'ultra' && getMaxPower(s) < 50) return false;
    if (stationFilter) {
      const q = stationFilter.toLowerCase();
      const title = s.AddressInfo?.Title?.toLowerCase() || '';
      const addr = s.AddressInfo?.AddressLine1?.toLowerCase() || '';
      const op = s.OperatorInfo?.Title?.toLowerCase() || '';
      if (!title.includes(q) && !addr.includes(q) && !op.includes(q)) return false;
    }
    return true;
  });

  const handleStationClick = (station: OCMStation) => {
    setSelectedStation(station);
    setMapCenter([station.AddressInfo.Latitude, station.AddressInfo.Longitude]);
    setMapZoom(16);
  };

  return (
    <div className="flex flex-col gap-6 w-full max-w-[1600px] mx-auto h-full">

      {/* ── Controls Bar ── */}
      <div className="flex flex-wrap items-center gap-3 bg-white border border-[#E2E8F0] rounded-2xl p-3.5 shadow-[0_6px_20px_rgba(23,43,58,0.04)]">
        {/* Location Search (geocode to re-center map) */}
        <div className="flex-1 min-w-[220px] relative">
          <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#059669]" />
          <input
            type="text"
            placeholder="Search city or area (e.g. Delhi, Mumbai, Pune)..."
            value={locationQuery}
            onChange={(e) => setLocationQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') handleLocationSearch(); }}
            className="w-full bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl pl-10 pr-24 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B]/60 outline-none focus:bg-white focus:border-[#059669] transition-colors"
          />
          <button
            onClick={handleLocationSearch}
            disabled={locationSearching}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 bg-[#059669] hover:bg-[#047857] disabled:opacity-50 text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5"
          >
            {locationSearching ? <Loader2 className="w-3 h-3 animate-spin" /> : <Search className="w-3 h-3" />}
            Search
          </button>
        </div>

        {/* Speed Filter */}
        <div className="flex gap-1.5 bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl p-1">
          {(['all', 'fast', 'ultra'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setSpeedFilter(f)}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                speedFilter === f
                  ? 'bg-[#059669] text-white shadow-xs'
                  : 'text-[#64748B] hover:text-[#0F172A] hover:bg-white'
              }`}
            >
              {f === 'all' ? 'All' : f === 'fast' ? '⚡ Fast 22kW+' : '🔥 Ultra 50kW+'}
            </button>
          ))}
        </div>

        {/* Radius */}
        <div className="flex items-center gap-2 bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl px-3 py-2">
          <MapPin className="w-4 h-4 text-[#059669]" />
          <select
            value={searchRadius}
            onChange={(e) => setSearchRadius(Number(e.target.value))}
            className="bg-transparent text-sm font-semibold text-[#0F172A] outline-none cursor-pointer"
          >
            <option value={10} className="bg-white">10 km</option>
            <option value={25} className="bg-white">25 km</option>
            <option value={50} className="bg-white">50 km</option>
            <option value={100} className="bg-white">100 km</option>
            <option value={200} className="bg-white">200 km</option>
          </select>
        </div>

        {/* Count */}
        <div className="text-xs font-semibold text-[#64748B] ml-auto px-2">
          {loading ? 'Loading...' : `${filtered.length} stations found`}
        </div>
      </div>

      {/* ── Main Layout: Map + List ── */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 flex-1 min-h-[600px]">

        {/* ── Map (2/3 width) ── */}
        <div className="xl:col-span-2 bg-white border border-[#E2E8F0] rounded-3xl overflow-hidden relative min-h-[500px] shadow-[0_10px_28px_rgba(23,43,58,0.05)]">
          <MapContainer center={mapCenter} zoom={mapZoom} scrollWheelZoom={true} style={{ height: '100%', width: '100%' }} className="z-0">
            <TileLayer attribution='&copy; Google Maps' url="https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}" />
            <FlyTo position={mapCenter} zoom={mapZoom} />



            {/* Station markers */}
            {filtered.map((station) => (
              <Marker
                key={station.ID}
                position={[station.AddressInfo.Latitude, station.AddressInfo.Longitude]}
                icon={getStationIcon(station)}
                eventHandlers={{ click: () => setSelectedStation(station) }}
              >
                <Popup>
                  <div className="text-zinc-900 min-w-[200px]">
                    <p className="font-bold text-sm">{station.AddressInfo.Title}</p>
                    {station.OperatorInfo?.Title && station.OperatorInfo.Title !== '(Unknown Operator)' && (
                      <p className="text-xs text-gray-500">by {station.OperatorInfo.Title}</p>
                    )}
                    <p className="text-xs text-gray-400 mt-1">{station.AddressInfo.AddressLine1}{station.AddressInfo.Town ? `, ${station.AddressInfo.Town}` : ''}</p>
                    <div className="mt-2 space-y-1 text-xs">
                      <p>⚡ {getMaxPower(station) > 0 ? `${getMaxPower(station)} kW` : 'N/A'} • {getSpeedLabel(station)}</p>
                      <p>🔌 {getConnectorTypes(station).join(', ')}</p>
                      <p>📊 {station.NumberOfPoints ?? '?'} charging point(s)</p>
                      <p className={station.StatusType?.IsOperational ? 'text-green-600 font-bold' : 'text-red-600 font-bold'}>
                        {station.StatusType?.IsOperational ? '✅ Operational' : '❌ Not Operational'}
                      </p>
                      {station.UsageType && <p>🏷️ {station.UsageType.Title}</p>}
                      {station.AddressInfo.Distance > 0 && <p>📏 {station.AddressInfo.Distance.toFixed(1)} km away</p>}
                    </div>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>

          {/* Loading overlay */}
          {loading && (
            <div className="absolute inset-0 z-[400] bg-white/75 backdrop-blur-sm flex items-center justify-center">
              <div className="flex items-center gap-3 bg-white px-6 py-3 rounded-full border border-[#E2E8F0] shadow-lg">
                <Loader2 className="w-5 h-5 text-[#059669] animate-spin" />
                <span className="text-sm text-[#0F172A] font-bold">Finding charging stations...</span>
              </div>
            </div>
          )}

          {/* Legend */}
          <div className="absolute bottom-4 left-4 z-[400] bg-white/95 backdrop-blur-md border border-[#E2E8F0] rounded-2xl p-3.5 shadow-lg">
            <p className="text-[10px] text-[#64748B] uppercase tracking-widest font-bold mb-2">Legend</p>
            <div className="space-y-1.5 text-xs font-medium text-[#0F172A]">
              <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-green-500" /> Standard</div>
              <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-blue-500" /> Fast (22kW+)</div>
              <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-purple-500" /> Ultra-Fast (50kW+)</div>
              <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-red-500" /> Offline</div>
            </div>
          </div>

          {/* Error banner */}
          {error && (
            <div className={`absolute top-4 left-1/2 -translate-x-1/2 z-[400] px-4 py-2 rounded-full text-xs font-bold shadow-lg max-w-[90%] text-center border ${
              error.includes('No stations within') || error.includes('Showing') || error.includes('showing')
                ? 'bg-amber-50 border-amber-200 text-amber-800'
                : 'bg-red-50 border-red-200 text-red-700'
            }`}>
              {error}
            </div>
          )}
        </div>

        {/* ── Station List (1/3 width) ── */}
        <div className="xl:col-span-1 bg-white border border-[#E2E8F0] rounded-3xl flex flex-col overflow-hidden max-h-[560px] xl:max-h-[calc(100vh-260px)] min-h-[420px] shadow-[0_10px_28px_rgba(23,43,58,0.05)]">
          <div className="p-5 border-b border-[#F1F5F9] bg-[#F1F5F9]">
            <h3 className="font-extrabold text-lg text-[#0F172A] flex items-center gap-2">
              <Zap className="w-5 h-5 text-[#059669]" />
              Nearby Stations
            </h3>
            <p className="text-xs text-[#64748B] font-medium mt-1">{dataSourceLabel}</p>
            <div className="relative mt-3">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#64748B]" />
              <input
                type="text"
                placeholder="Filter by name..."
                value={stationFilter}
                onChange={(e) => setStationFilter(e.target.value)}
                className="w-full bg-white border border-[#E2E8F0] rounded-xl pl-8 pr-3 py-2 text-xs text-[#0F172A] placeholder:text-[#64748B]/60 outline-none focus:border-[#059669] transition-colors"
              />
            </div>
          </div>

          <div ref={listRef} className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-3">
            {loading ? (
              <div className="flex items-center justify-center py-16">
                <div className="w-8 h-8 border-[3px] border-[#F1F5F9] border-t-[#059669] rounded-full animate-spin" />
              </div>
            ) : filtered.length === 0 ? (
              <div className="text-center py-16 text-[#64748B] text-sm">
                <MapPin className="w-10 h-10 mx-auto mb-3 opacity-30 text-[#059669]" />
                <p className="font-bold text-[#0F172A]">No stations found</p>
                <p className="text-xs mt-1">Try increasing the search radius</p>
              </div>
            ) : (
              filtered.map((station) => {
                const isSelected = selectedStation?.ID === station.ID;
                const power = getMaxPower(station);
                const speedLabel = getSpeedLabel(station);
                const isOnline = station.StatusType?.IsOperational ?? false;

                return (
                  <button
                    key={station.ID}
                    onClick={() => handleStationClick(station)}
                    className={`w-full text-left border rounded-2xl p-4 transition-all hover:border-[#059669] cursor-pointer ${
                      isSelected
                        ? 'border-[#059669] bg-[#F1F5F9]/70 ring-1 ring-[#059669]/20'
                        : 'bg-[#F1F5F9] border-[#E2E8F0] hover:bg-[#F1F5F9]/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-sm text-[#0F172A] truncate">{station.AddressInfo.Title}</p>
                        {station.OperatorInfo?.Title && station.OperatorInfo.Title !== '(Unknown Operator)' && (
                          <p className="text-xs text-[#059669] font-semibold mt-0.5">{station.OperatorInfo.Title}</p>
                        )}
                        <p className="text-xs text-[#64748B] mt-1 truncate">
                          {station.AddressInfo.AddressLine1}{station.AddressInfo.Town ? `, ${station.AddressInfo.Town}` : ''}
                        </p>
                      </div>
                      <div className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${isOnline ? 'bg-[#F1F5F9] text-[#047857] border border-[#E2E8F0]' : 'bg-red-50 text-red-600 border border-red-200'}`}>
                        {isOnline ? 'ONLINE' : 'OFFLINE'}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 mt-3 text-xs text-[#64748B] font-medium">
                      <span className="flex items-center gap-1 text-[#0F172A]">
                        <Zap className="w-3 h-3 text-[#059669]" /> {power > 0 ? `${power} kW` : 'N/A'}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        speedLabel === 'Ultra-Fast' ? 'bg-purple-50 text-purple-700 border border-purple-200' :
                        speedLabel === 'Fast' ? 'bg-sky-50 text-sky-700 border border-sky-200' :
                        'bg-white text-[#64748B] border border-[#E2E8F0]'
                      }`}>
                        {speedLabel}
                      </span>
                      {station.AddressInfo.Distance > 0 && (
                        <span className="ml-auto text-[#64748B]">
                          {station.AddressInfo.Distance.toFixed(1)} km
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {getConnectorTypes(station).map((ct) => (
                        <span key={ct} className="px-2 py-0.5 bg-white border border-[#E2E8F0] rounded-md text-[10px] font-semibold text-[#0F172A]">
                          {ct}
                        </span>
                      ))}
                    </div>

                    {station.UsageType && (
                      <p className="text-[10px] text-[#64748B] mt-2">{station.UsageType.Title}</p>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
