import React, { useState, useEffect, useRef } from 'react';
import { Sidebar } from '../components/Sidebar';
import { TopBar } from '../components/TopBar';
import { DashboardGrid } from '../components/DashboardGrid';
import ChargingStationsPage from '../components/ChargingStationsPage';
import RouteMap, { type MapStationItem } from '../components/RouteMap';
import { authFetch, supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { JourneyPlanner } from '../components/JourneyPlanner';
import AIPredictionPage from '../components/AIPredictionPage';
import TripHistoryPage from '../components/TripHistoryPage';
import EmergencyModePage from '../components/EmergencyModePage';
import AnalyticsPage from '../components/AnalyticsPage';
import SettingsPage from '../components/SettingsPage';
import HelpPage from '../components/HelpPage';
import BookingsPage from '../components/BookingsPage';
import { SlotBookingModal, type BookableStation } from '../components/SlotBookingModal';

export default function UserDashboard() {
  const { profile, vehicle } = useAuth();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [currentBattery, setCurrentBattery] = useState('100');
  const [routeCoordinates, setRouteCoordinates] = useState<[number, number][]>([]);
  const [routeStations, setRouteStations] = useState<MapStationItem[]>([]);
  const [tripStats, setTripStats] = useState({ distance: '0 km', eta: '0h 0m' });
  const [isCalculatingRoute, setIsCalculatingRoute] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [bookingStation, setBookingStation] = useState<BookableStation | null>(null);
  const mainScrollRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = mainScrollRef.current;
    if (!el) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  }, [activeTab]);

  const handleRouteCalculated = async (data: {
    source: string;
    destination: string;
    stops: string[];
    battery: string;
    connector: string;
    distance: number;
  }) => {
    setActiveTab('navigation');
    setIsCalculatingRoute(true);
    setRouteError(null);
    try {
      const places = [
        data.source,
        ...(Array.isArray(data.stops) ? data.stops : []),
        data.destination,
      ].filter(Boolean);
      const coords: [number, number][] = [];

      for (const place of places) {
        if (typeof place === 'string' && place.match(/^-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?$/)) {
          const [lat, lng] = place.split(',').map(Number);
          coords.push([lat, lng]);
          continue;
        }

        const response = await authFetch(
          `/api/geocode?q=${encodeURIComponent(String(place))}&limit=1`
        );
        if (!response.ok) {
          throw new Error(`Could not geocode "${place}". Check spelling or enter coordinates.`);
        }
        const geo = await response.json();
        const first = geo?.results?.[0];
        if (first && typeof first.lat === 'number' && typeof first.lng === 'number') {
          coords.push([first.lat, first.lng]);
        } else {
          throw new Error(`Location not found: "${place}".`);
        }
      }

      if (coords.length >= 2) {
        const intermediateStops = coords.slice(1, -1).map(([lat, lng]) => ({ lat, lng }));
        const reqBody = {
          source_lat: coords[0][0],
          source_lng: coords[0][1],
          dest_lat: coords[coords.length - 1][0],
          dest_lng: coords[coords.length - 1][1],
          stops: intermediateStops,
          current_battery_pct: Math.min(100, Math.max(0, parseFloat(data.battery) || 100)),
          battery_capacity_kwh: vehicle?.battery_capacity_kwh ?? 60.0,
          battery_health_pct: vehicle?.battery_health_pct ?? 100.0,
          fear_threshold_pct: profile?.min_battery_buffer ?? 15.0,
          preferred_connector: vehicle?.connector_type || undefined,
        };

        const aiResponse = await authFetch('/api/route', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(reqBody),
        });

        const aiData = await aiResponse.json().catch(() => ({}));
        if (!aiResponse.ok || !aiData.success) {
          throw new Error(aiData?.detail || 'Failed to compute route from AI engine.');
        }

        const rawCoords = Array.isArray(aiData.route_geojson?.coordinates)
          ? aiData.route_geojson.coordinates
          : [];
        const routeLatLngs = rawCoords.map((c: number[]) => [c[1], c[0]] as [number, number]);
        setRouteCoordinates(routeLatLngs);

        setTripStats({
          distance: `${aiData.total_distance_km} km`,
          eta: `${Math.floor(aiData.total_drive_time_mins / 60)}h ${aiData.total_drive_time_mins % 60}m`,
        });

        const allStations: MapStationItem[] = [];
        if (Array.isArray(aiData.pitstops) && aiData.pitstops.length > 0) {
          allStations.push(
            ...aiData.pitstops.map((st: MapStationItem) => ({ ...st, is_pitstop: true }))
          );
        }
        if (Array.isArray(aiData.nearby_stations) && aiData.nearby_stations.length > 0) {
          allStations.push(
            ...aiData.nearby_stations.map((st: MapStationItem) => ({ ...st, is_pitstop: false }))
          );
        }
        setRouteStations(allStations);

        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (user) {
          await supabase.from('trips').insert({
            user_id: user.id,
            source_name: data.source,
            destination_name: data.destination,
            source_lat: coords[0][0],
            source_lng: coords[0][1],
            destination_lat: coords[coords.length - 1][0],
            destination_lng: coords[coords.length - 1][1],
            distance_km: aiData.total_distance_km,
            duration_minutes: aiData.total_drive_time_mins,
            battery_start_pct: parseInt(data.battery, 10) || null,
            charging_stops: aiData.pitstops ? aiData.pitstops.length : 0,
            estimated_cost: aiData.total_distance_km * 3.6,
            route_geojson: aiData.route_geojson,
          });
        }
      }
    } catch (error: unknown) {
      console.error('Routing error:', error);
      setRouteError(
        error instanceof Error && error.message
          ? error.message
          : 'Failed to calculate route. Please try again.'
      );
    } finally {
      setIsCalculatingRoute(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F1F5F9] text-[#0F172A] flex font-sans overflow-hidden">
      {/* Left Sidebar */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        isOpen={mobileSidebarOpen}
        onClose={() => setMobileSidebarOpen(false)}
      />

      {/* Main Content wrapper */}
      <div className="flex-1 min-w-0 flex flex-col lg:ml-64 h-screen relative z-10">
        {/* Top Navigation */}
        <TopBar
          currentBattery={currentBattery}
          setCurrentBattery={setCurrentBattery}
          onToggleMobileMenu={() => setMobileSidebarOpen((v) => !v)}
        />

        {/* Scrollable Content Area */}
        <main
          ref={mainScrollRef}
          className="flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar p-4 sm:p-6 lg:p-8"
        >
          {/* Header Title based on Tab */}
          <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] capitalize tracking-tight mb-1.5">
                {activeTab === 'dashboard' ? 'Overview' : activeTab.replace('-', ' ')}
              </h1>
              <p className="text-[#64748B] text-sm font-medium">
                AI-powered EV navigation with predictive charging intelligence.
              </p>
            </div>

            {activeTab === 'dashboard' && (
              <button
                type="button"
                onClick={() => setActiveTab('navigation')}
                className="bg-gradient-to-r from-[#059669] to-[#047857] hover:opacity-95 text-white px-5 py-2.5 rounded-full text-sm font-bold transition-all shadow-[0_6px_20px_rgba(7,155,80,0.24)] shrink-0"
              >
                Start Navigation
              </button>
            )}
          </div>

          {routeError && (
            <div className="mb-6 p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center justify-between gap-4 shadow-xs">
              <span>{routeError}</span>
              <button
                type="button"
                onClick={() => setRouteError(null)}
                className="px-3 py-1 rounded-lg bg-white border border-red-200 hover:bg-red-100 text-xs font-bold text-red-700 shrink-0 transition-colors"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Dynamic Tab Rendering */}
          {activeTab === 'dashboard' && (
            <DashboardGrid
              currentBattery={currentBattery}
              routeCoordinates={routeCoordinates}
              setRouteCoordinates={setRouteCoordinates}
              tripStats={tripStats}
              setTripStats={setTripStats}
              setActiveTab={setActiveTab}
              onRouteCalculated={handleRouteCalculated}
              onBookStation={(st) => setBookingStation(st)}
            />
          )}
          {activeTab === 'stations' && <ChargingStationsPage />}
          {activeTab === 'bookings' && (
            <BookingsPage onExploreStations={() => setActiveTab('dashboard')} />
          )}

          {activeTab === 'navigation' && (
            <div className="flex flex-col gap-6 w-full lg:h-[calc(100vh-195px)]">
              {/* Horizontal Journey Planner at the top */}
              <div className="w-full shrink-0">
                <JourneyPlanner
                  onRouteCalculated={handleRouteCalculated}
                  currentBattery={currentBattery}
                  layout="horizontal"
                />
              </div>
              {/* Map and Stations Panel */}
              <div className="flex-1 flex flex-col lg:flex-row gap-6 w-full min-h-[420px] lg:overflow-hidden">
                {/* Map taking 75% space */}
                <div className="flex-[3] bg-white border border-[#E2E8F0] rounded-3xl overflow-hidden relative min-h-[380px] shadow-[0_10px_28px_rgba(23,43,58,0.06)]">
                  <RouteMap
                    routeCoordinates={routeCoordinates}
                    stations={routeStations}
                    onBookStation={(st) => setBookingStation(st)}
                  />

                  {isCalculatingRoute && (
                    <div className="absolute inset-0 bg-white/85 backdrop-blur-md z-50 flex flex-col items-center justify-center rounded-3xl transition-all duration-300">
                      <div className="w-16 h-16 border-4 border-[#F1F5F9] border-t-[#059669] rounded-full animate-spin mb-5 shadow-sm" />
                      <p className="text-[#0F172A] font-extrabold text-xl sm:text-2xl tracking-tight">
                        Calculating Optimal Route...
                      </p>
                      <p className="text-[#059669] text-xs sm:text-sm mt-2 font-bold tracking-wider uppercase">
                        AI is analyzing battery drain and pitstops
                      </p>
                    </div>
                  )}
                </div>

                {/* Right panel for Stations taking 25% space */}
                {routeStations.length > 0 && (
                  <div className="flex-[1] bg-white border border-[#E2E8F0] rounded-3xl overflow-hidden flex flex-col shadow-[0_10px_28px_rgba(23,43,58,0.06)] max-h-[480px] lg:max-h-none">
                    <div className="p-5 bg-[#F1F5F9] border-b border-[#E2E8F0] shrink-0 z-10">
                      <h3 className="text-lg font-extrabold text-[#0F172A]">
                        Stations on Route
                      </h3>
                    </div>
                    <div className="flex-1 overflow-y-auto custom-scrollbar p-4 flex flex-col gap-3">
                      {[...routeStations]
                        .sort((a, b) => {
                          if (a.is_pitstop && !b.is_pitstop) return -1;
                          if (!a.is_pitstop && b.is_pitstop) return 1;
                          return (a.distance_from_start_km || 0) - (b.distance_from_start_km || 0);
                        })
                        .map((st, idx) => (
                          <div
                            key={st.id || idx}
                            className={`p-4 rounded-2xl border transition-all ${
                              st.is_pitstop
                                ? 'bg-[#F1F5F9] border-[#059669] shadow-[0_8px_20px_rgba(7,155,80,0.14)]'
                                : 'bg-[#F1F5F9] border-[#E2E8F0] hover:border-[#059669]/60'
                            }`}
                          >
                            <div className="flex justify-between items-start mb-2">
                              <h4
                                className="font-bold text-[#0F172A] truncate"
                                title={st.name}
                              >
                                {st.name}
                              </h4>
                              {st.is_pitstop && (
                                <span className="bg-[#059669] text-white text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider ml-2 shrink-0">
                                  AI Pitstop
                                </span>
                              )}
                            </div>
                            <div className="flex justify-between items-center text-sm text-[#64748B] mb-2">
                              <span className="flex items-center gap-1 font-medium">
                                <svg
                                  className="w-4 h-4 text-[#059669]"
                                  fill="none"
                                  viewBox="0 0 24 24"
                                  stroke="currentColor"
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M13 10V3L4 14h7v7l9-11h-7z"
                                  />
                                </svg>
                                {st.power_kw} kW {st.station_type}
                              </span>
                              <span className="font-semibold text-[#0F172A]">
                                {st.distance_from_start_km
                                  ? `${st.distance_from_start_km} km`
                                  : 'Nearby'}
                              </span>
                            </div>
                            <div className="flex justify-between items-center text-sm">
                              <span className="text-[#64748B]">Available Slots:</span>
                              <span
                                className={`font-bold ${
                                  st.available_slots > 0 ? 'text-[#059669]' : 'text-red-600'
                                }`}
                              >
                                {st.available_slots} / {st.total_slots}
                              </span>
                            </div>
                            {st.id && (
                              <button
                                type="button"
                                onClick={() => setBookingStation(st)}
                                className="mt-3 w-full py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold transition-colors shadow-xs"
                              >
                                {st.is_pitstop ? 'Book Pitstop Slot' : 'Book Slot'}
                              </button>
                            )}
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'ai' && <AIPredictionPage />}
          {activeTab === 'history' && <TripHistoryPage />}
          {activeTab === 'emergency' && (
            <EmergencyModePage onFindClosestCharger={() => setActiveTab('stations')} />
          )}
          {activeTab === 'analytics' && <AnalyticsPage />}
          {activeTab === 'settings' && <SettingsPage />}
          {activeTab === 'help' && <HelpPage />}
        </main>
      </div>

      <SlotBookingModal
        station={bookingStation}
        onClose={() => setBookingStation(null)}
        onViewBookings={() => setActiveTab('bookings')}
      />
    </div>
  );
}
