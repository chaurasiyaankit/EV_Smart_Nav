import { useState, useEffect, useRef, useCallback } from 'react';
import { 
  LayoutDashboard, Compass, MapPin, Zap, 
  Settings, HelpCircle, LogOut, 
  AlertTriangle, TrendingUp,
  Activity, Leaf, Coins, Menu, X
} from 'lucide-react';
import { AdminHeatmap } from '../components/AdminHeatmap';
import { PlacementMap } from '../components/PlacementMap';
import { ForecastChart } from '../components/ForecastChart';
import { ChargingStationsSim } from '../components/ChargingStationsSim';
import { SettingsView } from '../components/SettingsView';
import { HelpSupportView } from '../components/HelpSupportView';
import { ChatbotWidget } from '../components/ChatbotWidget';

import { EnergyManagementView } from '../components/EnergyManagementView';

import { authFetch, supabase } from '../utils/supabaseClient';
import type { GovSessionData } from '../components/ProtectedRoute';

interface DashboardProps {
  govData: GovSessionData;
}

export default function AdminDashboard({ govData }: DashboardProps) {
  const [activeTab, setActiveTab] = useState<'heatmap' | 'placement' | 'forecast' | 'charging-sim' | 'energy' | 'settings' | 'help'>('heatmap');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [placementRefreshKey, setPlacementRefreshKey] = useState(0);
  const [forecastRefreshKey, setForecastRefreshKey] = useState(0);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const mainScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = mainScrollRef.current;
    if (!el) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  }, [activeTab]);

  const [stats, setStats] = useState({
    totalStations: 0,
    activeChargers: 0,
    dailySessions: 0,
    energyDelivered: 0,
    co2Saved: 0,
    revenueGenerated: 0,
    activeReservationsNow: 0,
    upcomingBookings: 0,
  });

  const fetchDBStats = useCallback(async () => {
    try {
      const [{ data, error }, overviewResp] = await Promise.all([
        supabase.from('charging_stations').select('*').eq('is_active', true),
        authFetch('/api/bookings/operator/overview?hours=24').catch(() => null),
      ]);

      if (error) throw error;
      const rows = data || [];
      const overview = overviewResp && overviewResp.ok ? await overviewResp.json() : null;

      const total = rows.length;
      const active = rows.reduce((sum, s) => sum + (s.total_slots || 4), 0);
      const upcoming = overview?.total_upcoming ?? 0;
      const activeNow = overview?.total_active_now ?? 0;
      const sessions = upcoming > 0 ? upcoming : active * 4;
      const energy = rows.reduce((sum, s) => sum + (s.power_kw || 50) * 12, 0);
      const co2 = Math.round(energy * 0.85);
      const revenue = rows.reduce((sum, s) => sum + (s.price_per_kwh || 18) * (s.power_kw || 50) * 6, 0);

      setStats({
        totalStations: total,
        activeChargers: active,
        dailySessions: sessions,
        energyDelivered: energy,
        co2Saved: co2,
        revenueGenerated: revenue,
        activeReservationsNow: activeNow,
        upcomingBookings: upcoming,
      });
    } catch (err) {
      console.error('Error fetching stats from Supabase:', err);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchDBStats();
    }, 0);
    const onFocus = () => {
      void fetchDBStats();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [activeTab, fetchDBStats]);

  // Derive display name from email if fullName is empty
  const emailDerivedName = govData.officialEmail
    ? govData.officialEmail.split('@')[0].replace(/[._-]/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase())
    : '';

  const orgName = govData.orgName || 'Organization';
  const userName = govData.fullName || emailDerivedName || govData.officialEmail || 'User';
  const designation = govData.designation || '';
  const userRole = govData.role || 'Government User';

  const handleLogout = async () => {
    await supabase.auth.signOut();
    window.location.href = '/auth';
  };

  const getTabTitle = () => {
    switch (activeTab) {
      case 'heatmap': return 'Dashboard Overview';
      case 'placement': return 'Station Placement AI';
      case 'forecast': return 'Demand Forecasting';
      case 'charging-sim': return 'Charging Stations Simulation';
      case 'energy': return 'Energy & Grid Management';

      case 'settings': return 'System Configurations';
      case 'help': return 'Help & Support Desk';
    }
  };

  const getTabSubtitle = () => {
    switch (activeTab) {
      case 'heatmap': return 'AI-powered EV regional demand mapping and infrastructure density metrics.';
      case 'placement': return 'Dynamic placements scoring models and K-Means centroid allocation.';
      case 'forecast': return 'Additive Bayesian demand curves for charging load projections.';
      case 'charging-sim': return 'Simulate live charger segment load, outages, and grid failures.';
      case 'energy': return 'Track diurnal power consumption, optimize phase balancing, and monitor grid telemetry.';

      case 'settings': return 'Manage profiles, map themes, local storage API credentials, and fallback settings.';
      case 'help': return 'Search FAQs, access grid documentations, and file engineer service tickets.';
    }
  };

  return (
    <div className="relative h-screen w-full bg-[#F1F5F9] text-[#0F172A] flex overflow-hidden font-sans">

      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 bg-[#0F172A]/40 backdrop-blur-sm z-20 lg:hidden"
        />
      )}

      {/* LEFT SIDEBAR */}
      <aside className={`w-72 h-screen fixed lg:sticky top-0 left-0 bg-white border-r border-[#E2E8F0] flex flex-col justify-between shrink-0 z-30 shadow-sm transition-transform duration-300 ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}>
        
        {/* Sidebar Header / Logo */}
        <div>
          <div className="flex items-center justify-between gap-3 px-6 py-5 border-b border-[#E2E8F0]">
            <div className="flex items-center gap-3">
            <div className="w-11 h-11 bg-white rounded-xl border border-[#E2E8F0] flex items-center justify-center p-1 shadow-sm shrink-0">
              <svg viewBox="0 0 200 200" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
                <defs>
                  <mask id="sidebarLogoMask">
                    <rect x="0" y="0" width="200" height="200" fill="white" />
                    <rect x="5" y="82" width="190" height="40" fill="black" />
                    <rect x="5" y="10" width="75" height="55" fill="black" />
                  </mask>
                </defs>
                <circle cx="110" cy="100" r="70" stroke="black" strokeWidth="6" mask="url(#sidebarLogoMask)" />
                <text x="22" y="65" fill="black" fontFamily="Georgia, serif" fontSize="58" fontWeight="bold">E</text>
                <text x="65" y="55" fill="black" fontFamily="Georgia, serif" fontSize="28">v</text>
                <text x="8" y="112" fill="black" fontFamily="Georgia, serif" fontWeight="bold">
                  <tspan fontSize="32">S</tspan>
                  <tspan fontSize="24">MART</tspan>
                  <tspan fontSize="24"> </tspan>
                  <tspan fontSize="32">N</tspan>
                  <tspan fontSize="24">AV</tspan>
                </text>
              </svg>
            </div>
            <div>
              <h2 className="font-extrabold text-sm text-[#0F172A] tracking-tight leading-none uppercase">EV SmartNav</h2>
              <span className="text-[9px] font-mono tracking-wider text-[#059669] font-bold uppercase mt-1 block">
                Gov &amp; Operator Portal
              </span>
            </div>
            </div>
            <button
              type="button"
              aria-label="Close menu"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Navigation Links */}
          <nav className="px-3 py-5 space-y-1.5 overflow-y-auto max-h-[calc(100vh-240px)] custom-scrollbar">
            <span className="px-4 text-[10px] font-bold text-[#64748B] uppercase tracking-widest block mb-2">Navigation</span>
            
            <button
              onClick={() => { setActiveTab('heatmap'); setMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-semibold transition-all duration-200 border ${
                activeTab === 'heatmap'
                  ? 'border-[#059669]/25 bg-[#D1FAE5] text-[#059669] font-bold shadow-sm'
                  : 'border-transparent text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]'
              }`}
            >
              <LayoutDashboard className="w-4 h-4" />
              <span>Dashboard Overview</span>
            </button>

            <button
              onClick={() => { setActiveTab('energy'); setMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-semibold transition-all duration-200 border ${
                activeTab === 'energy'
                  ? 'border-[#059669]/25 bg-[#D1FAE5] text-[#059669] font-bold shadow-sm'
                  : 'border-transparent text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]'
              }`}
            >
              <Zap className="w-4 h-4" />
              <span>Energy Management</span>
            </button>

            <button
              onClick={() => { setActiveTab('placement'); setMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-semibold transition-all duration-200 border ${
                activeTab === 'placement'
                  ? 'border-[#059669]/25 bg-[#D1FAE5] text-[#059669] font-bold shadow-sm'
                  : 'border-transparent text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]'
              }`}
            >
              <Compass className="w-4 h-4" />
              <span>Station Placement AI</span>
            </button>

            <button
              onClick={() => { setActiveTab('forecast'); setMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-semibold transition-all duration-200 border ${
                activeTab === 'forecast'
                  ? 'border-[#059669]/25 bg-[#D1FAE5] text-[#059669] font-bold shadow-sm'
                  : 'border-transparent text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]'
              }`}
            >
              <TrendingUp className="w-4 h-4" />
              <span>Demand Forecasting</span>
            </button>

            <button
              onClick={() => { setActiveTab('charging-sim'); setMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-semibold transition-all duration-200 border ${
                activeTab === 'charging-sim'
                  ? 'border-[#059669]/25 bg-[#D1FAE5] text-[#059669] font-bold shadow-sm'
                  : 'border-transparent text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]'
              }`}
            >
              <MapPin className="w-4 h-4" />
              <span>Charging Stations</span>
            </button>
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="p-3 border-t border-[#E2E8F0] space-y-1 bg-white">
          <button
            onClick={() => { setActiveTab('settings'); setMobileMenuOpen(false); }}
            className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-xs font-semibold transition-all duration-200 border ${
              activeTab === 'settings'
                ? 'border-[#059669]/25 bg-[#D1FAE5] text-[#059669] font-bold shadow-sm'
                : 'border-transparent text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]'
            }`}
          >
            <Settings className="w-4 h-4" />
            <span>Settings</span>
          </button>
          <button
            onClick={() => { setActiveTab('help'); setMobileMenuOpen(false); }}
            className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-xs font-semibold transition-all duration-200 border ${
              activeTab === 'help'
                ? 'border-[#059669]/25 bg-[#D1FAE5] text-[#059669] font-bold shadow-sm'
                : 'border-transparent text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]'
            }`}
          >
            <HelpCircle className="w-4 h-4" />
            <span>Help & Support</span>
          </button>
        </div>

      </aside>

      {/* MAIN VIEWPORT */}
      <div ref={mainScrollRef} className="flex-1 min-w-0 flex flex-col h-screen overflow-y-auto overflow-x-hidden custom-scrollbar z-10">
        
        {/* TOP HEADER BAR */}
        <header className="sticky top-0 w-full px-6 py-3.5 flex items-center justify-between lg:justify-end bg-white/90 backdrop-blur-md border-b border-[#E2E8F0] z-20">
          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setMobileMenuOpen(true)}
            className="lg:hidden p-2 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] text-[#0F172A] hover:bg-[#F1F5F9]"
          >
            <Menu className="w-5 h-5" />
          </button>
          {/* User Profile & Logout Pill */}
          <div className="flex items-center gap-3 bg-[#F1F5F9] border border-[#E2E8F0] rounded-full px-3.5 py-1.5 shadow-sm">
            <button
              onClick={handleLogout}
              className="w-8 h-8 rounded-full bg-white border border-[#E2E8F0] flex items-center justify-center text-red-600 hover:bg-red-50 hover:border-red-200 transition-all"
              title="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
            <div className="h-5 w-[1px] bg-[#E2E8F0]" />

            {/* Vertically centered user Profile info */}
            <div className="flex items-center gap-3">
              <div className="text-right hidden sm:block">
                <p className="text-xs font-bold text-[#0F172A]">{userName}</p>
                <p className="text-[10px] text-[#64748B] mt-0.5 capitalize">
                  {designation ? `${designation} | ${userRole}` : userRole}
                </p>
              </div>
              <div className="w-8 h-8 rounded-full bg-[#059669] flex items-center justify-center text-white font-extrabold text-xs shadow-sm">
                {userName.split(' ').filter(Boolean).map(n => n[0]).join('').slice(0, 2).toUpperCase()}
              </div>
            </div>
          </div>
        </header>

        {/* PAGE CONTENT PANEL */}
        <main className="flex-1 w-full px-6 py-6 space-y-6 max-w-7xl mx-auto">
          
          {/* Dashboard Header banner with action button */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <span className="text-[10px] font-mono tracking-wider text-[#047857] font-bold bg-[#F1F5F9] px-3 py-1 rounded-full border border-[#E2E8F0] uppercase">
                {orgName} Jurisdiction Node
              </span>
              <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] mt-2">
                {getTabTitle()}
              </h1>
              <p className="text-xs text-[#64748B] mt-1 max-w-xl">
                {getTabSubtitle()}
              </p>
            </div>

            {/* Eco-Green Primary CTA Button */}
            <button 
              type="button"
              onClick={() => {
                if (activeTab === 'placement') {
                  setPlacementRefreshKey((k) => k + 1);
                  setSyncNotice('Triggering K-Means placement clustering & scoring...');
                } else if (activeTab === 'forecast') {
                  setForecastRefreshKey((k) => k + 1);
                  setSyncNotice('Retraining Prophet demand forecast...');
                } else {
                  fetchDBStats();
                  setSyncNotice('Synced canonical charging stations and 24h reservations.');
                }
                window.setTimeout(() => setSyncNotice(null), 3500);
              }}
              className="bg-[#059669] hover:bg-[#047857] text-white font-bold text-xs px-5 py-3 rounded-xl transition-all duration-200 shadow-sm flex items-center gap-2"
            >
              <Zap className="w-4 h-4" />
              <span>
                {activeTab === 'placement' ? 'Recalculate AI Placements' : activeTab === 'forecast' ? 'Retrain Model' : 'Sync Network Data'}
              </span>
            </button>
          </div>

          {syncNotice && (
            <div className="p-3 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] text-[#047857] text-xs font-semibold flex items-center justify-between">
              <span>{syncNotice}</span>
              <button type="button" onClick={() => setSyncNotice(null)} className="text-[#64748B] hover:text-[#0F172A] font-bold">
                Dismiss
              </button>
            </div>
          )}

          {/* PLATFORM OVERVIEW STATS ROW */}
          {activeTab === 'heatmap' && (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
              
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 shadow-sm flex flex-col justify-between hover:border-[#059669]/50 transition-all duration-200">
                <div className="flex justify-between items-start gap-2">
                  <span className="text-[10px] text-[#64748B] uppercase font-bold block leading-tight">Total Charging<br/>Stations</span>
                  <span className="p-1.5 rounded-lg bg-[#F1F5F9] text-[#059669]"><MapPin className="w-4 h-4" /></span>
                </div>
                <span className="text-xl font-bold font-mono text-[#0F172A] mt-3 block">{stats.totalStations}</span>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 shadow-sm flex flex-col justify-between hover:border-[#059669]/50 transition-all duration-200">
                <div className="flex justify-between items-start gap-2">
                  <span className="text-[10px] text-[#64748B] uppercase font-bold block leading-tight">Active<br/>Chargers</span>
                  <span className="p-1.5 rounded-lg bg-[#F1F5F9] text-[#059669]"><Zap className="w-4 h-4" /></span>
                </div>
                <span className="text-xl font-bold font-mono text-[#0F172A] mt-3 block">{stats.activeChargers}</span>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 shadow-sm flex flex-col justify-between hover:border-[#059669]/50 transition-all duration-200">
                <div className="flex justify-between items-start gap-2">
                  <span className="text-[10px] text-[#64748B] uppercase font-bold block leading-tight">Daily<br/>Sessions</span>
                  <span className="p-1.5 rounded-lg bg-[#F1F5F9] text-[#059669]"><Compass className="w-4 h-4" /></span>
                </div>
                <span className="text-xl font-bold font-mono text-[#0F172A] mt-3 block">{stats.dailySessions}</span>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 shadow-sm flex flex-col justify-between hover:border-[#059669]/50 transition-all duration-200">
                <div className="flex justify-between items-start gap-2">
                  <span className="text-[10px] text-[#64748B] uppercase font-bold block leading-tight">Energy<br/>Delivered</span>
                  <span className="p-1.5 rounded-lg bg-[#F1F5F9] text-[#059669]"><Activity className="w-4 h-4" /></span>
                </div>
                <span className="text-xl font-bold font-mono text-[#0F172A] mt-3 block">{stats.energyDelivered.toLocaleString()} kWh</span>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 shadow-sm flex flex-col justify-between hover:border-[#059669]/50 transition-all duration-200">
                <div className="flex justify-between items-start gap-2">
                  <span className="text-[10px] text-[#64748B] uppercase font-bold block leading-tight">CO₂<br/>Saved</span>
                  <span className="p-1.5 rounded-lg bg-[#F1F5F9] text-[#059669]"><Leaf className="w-4 h-4" /></span>
                </div>
                <span className="text-xl font-bold font-mono text-[#059669] mt-3 block">{stats.co2Saved.toLocaleString()} kg</span>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 shadow-sm flex flex-col justify-between hover:border-[#059669]/50 transition-all duration-200">
                <div className="flex justify-between items-start gap-2">
                  <span className="text-[10px] text-[#64748B] uppercase font-bold block leading-tight">Revenue<br/>Generated</span>
                  <span className="p-1.5 rounded-lg bg-[#F1F5F9] text-[#047857]"><Coins className="w-4 h-4" /></span>
                </div>
                <span className="text-xl font-bold font-mono text-[#0F172A] mt-3 block">₹{stats.revenueGenerated.toLocaleString()}</span>
              </div>

            </div>
          )}

          {/* PLATFORM STATS ROW */}
          {activeTab === 'placement' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 shadow-sm flex items-center gap-4 hover:border-[#059669]/50 transition-all duration-200">
                <div className="w-10 h-10 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-center text-[#059669]">
                  <Zap className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] text-[#64748B] uppercase font-bold block">Active Stations</span>
                  <span className="text-lg font-bold font-mono text-[#0F172A] mt-0.5 block">{stats.totalStations} nodes</span>
                </div>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 shadow-sm flex items-center gap-4 hover:border-[#059669]/50 transition-all duration-200">
                <div className="w-10 h-10 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-center text-[#059669]">
                  <MapPin className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] text-[#64748B] uppercase font-bold block">Active Charger Bays</span>
                  <span className="text-lg font-bold font-mono text-[#0F172A] mt-0.5 block">{stats.activeChargers} bays</span>
                </div>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 shadow-sm flex items-center gap-4 hover:border-[#059669]/50 transition-all duration-200">
                <div className="w-10 h-10 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-center text-[#047857]">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] text-[#64748B] uppercase font-bold block">24h Reservations</span>
                  <span className="text-lg font-bold font-mono text-[#0F172A] mt-0.5 block">{stats.upcomingBookings} booked</span>
                </div>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 shadow-sm flex items-center gap-4 hover:border-[#059669]/50 transition-all duration-200">
                <div className="w-10 h-10 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-center text-[#059669]">
                  <TrendingUp className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] text-[#64748B] uppercase font-bold block">Placement Engine</span>
                  <span className="text-lg font-bold font-mono text-[#0F172A] mt-0.5 block">K-Means Ready</span>
                </div>
              </div>

            </div>
          )}

          {/* ACTIVE CONTENT VIEW */}
          <div className="w-full">
            {activeTab === 'heatmap' && <AdminHeatmap />}
            {activeTab === 'placement' && <PlacementMap refreshSignal={placementRefreshKey} />}
            {activeTab === 'forecast' && <ForecastChart refreshSignal={forecastRefreshKey} />}
            {activeTab === 'charging-sim' && <ChargingStationsSim />}

            {activeTab === 'energy' && <EnergyManagementView />}

            {activeTab === 'settings' && <SettingsView govData={govData} />}
            {activeTab === 'help' && <HelpSupportView />}
          </div>

        </main>

        {/* FOOTER */}
        <footer className="text-center py-4 border-t border-[#E2E8F0] text-[10px] text-[#64748B] uppercase tracking-widest mt-auto bg-white">
          EV Infrastructure Intelligence Platform v1.2.0 • Secured Government &amp; Operator Portal
        </footer>

      </div>

      <ChatbotWidget />

    </div>
  );
}
