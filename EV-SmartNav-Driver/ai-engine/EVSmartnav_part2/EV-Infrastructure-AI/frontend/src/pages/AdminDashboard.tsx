import { useState, useEffect, useRef } from 'react';
import { 
  LayoutDashboard, Compass, MapPin, Zap, 
  Settings, HelpCircle, LogOut, 
  Info, AlertTriangle, TrendingUp,
  Activity, Leaf, Coins
} from 'lucide-react';
import { AdminHeatmap } from '../components/AdminHeatmap';
import { PlacementMap } from '../components/PlacementMap';
import { ForecastChart } from '../components/ForecastChart';
import { ChargingStationsSim } from '../components/ChargingStationsSim';
import { SettingsView } from '../components/SettingsView';
import { HelpSupportView } from '../components/HelpSupportView';
import { ChatbotWidget } from '../components/ChatbotWidget';

import { EnergyManagementView } from '../components/EnergyManagementView';

import { supabase } from '../utils/supabaseClient';

interface GovData {
  officialEmail: string;
  orgName: string;
  orgType: string;
  fullName: string;
  designation: string;
  role: string;
  state?: string;
  region?: string;
  numChargingStations?: string;
  stationIds?: string;
}

interface DashboardProps {
  govData: GovData;
}

export default function AdminDashboard({ govData }: DashboardProps) {
  const [activeTab, setActiveTab] = useState<'heatmap' | 'placement' | 'forecast' | 'charging-sim' | 'energy' | 'settings' | 'help'>('heatmap');
  const videoRef = useRef<HTMLVideoElement>(null);

  const [stats, setStats] = useState({
    totalStations: 12,
    activeChargers: 55,
    dailySessions: 275,
    energyDelivered: 8250,
    co2Saved: 7012,
    revenueGenerated: 148500
  });

  useEffect(() => {
    const fetchDBStats = async () => {
      try {
        const { data, error } = await supabase
          .from('ev_charging_stations')
          .select('*');

        if (error) throw error;
        if (data && data.length > 0) {
          const total = data.length;
          const active = data.reduce((sum, s) => sum + (s.total_slots || 4), 0);
          const sessions = active * 6;
          const energy = data.reduce((sum, s) => sum + (s.power_kw || 50) * 15, 0);
          const co2 = Math.round(energy * 0.85);
          const revenue = data.reduce((sum, s) => sum + (s.price_per_kwh || 18) * (s.power_kw || 50) * 8, 0);

          setStats({
            totalStations: total,
            activeChargers: active,
            dailySessions: sessions,
            energyDelivered: energy,
            co2Saved: co2,
            revenueGenerated: revenue
          });
        }
      } catch (err) {
        console.error("Error fetching stats from Supabase:", err);
      }
    };
    fetchDBStats();
    // Refresh stats when window focusing or switching tab
    window.addEventListener('focus', fetchDBStats);
    return () => window.removeEventListener('focus', fetchDBStats);
  }, [activeTab]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    let isRunning = true;
    let animationFrameId: number;

    const updateOpacity = () => {
      if (!isRunning) return;
      if (video.duration) {
        const t = video.currentTime;
        const d = video.duration;
        let opacity = 0;

        const maxOpacity = 0.45;
        if (t < 0.5) {
          opacity = (t / 0.5) * maxOpacity;
        } else if (t > d - 0.5) {
          opacity = Math.max(0, (d - t) / 0.5) * maxOpacity;
        } else {
          opacity = maxOpacity;
        }
        video.style.opacity = opacity.toString();
      }
      animationFrameId = requestAnimationFrame(updateOpacity);
    };

    const handleEnded = () => {
      video.style.opacity = '0';
      setTimeout(() => {
        if (!isRunning) return;
        video.currentTime = 0;
        video.play().catch(err => console.log('Replay error:', err));
      }, 100);
    };

    video.addEventListener('ended', handleEnded);
    video.play().catch(err => console.log('Play error:', err));
    animationFrameId = requestAnimationFrame(updateOpacity);

    return () => {
      isRunning = false;
      cancelAnimationFrame(animationFrameId);
      if (video) {
        video.removeEventListener('ended', handleEnded);
      }
    };
  }, []);

  // Derive display name from email if fullName is empty
  const emailDerivedName = govData.officialEmail
    ? govData.officialEmail.split('@')[0].replace(/[._-]/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase())
    : '';

  const orgName = govData.orgName || 'Organization';
  const orgType = govData.orgType || 'Government';
  const userName = govData.fullName || emailDerivedName || govData.officialEmail || 'User';
  const designation = govData.designation || '';
  const userRole = govData.role || 'Government User';
  const userState = govData.state || '';

  const licenseFee = orgType === 'Government' ? '₹8.5 Lakhs/year' : '₹10 Lakhs/year';

  const handleLogout = () => {
    // Redirect to port 5173's /logout route which clears the Supabase session on that origin
    window.location.href = "http://localhost:5173/logout";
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
    <div className="relative h-screen w-full bg-[#1c192d] text-[#f8f6e2] flex overflow-hidden font-sans select-none">
      
      {/* Background Loop Video */}
      <video
        ref={videoRef}
        src="https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260328_065045_c44942da-53c6-4804-b734-f9e07fc22e08.mp4"
        muted
        playsInline
        className="absolute inset-0 w-full h-full object-cover pointer-events-none z-0"
        style={{ opacity: 0, filter: 'brightness(0.5) saturate(0.7)' }}
      />

      {/* Glow Backdrops */}
      <div className="absolute w-[600px] h-[300px] opacity-10 bg-cyan-500 blur-[130px] top-1/4 left-1/3 pointer-events-none z-0" />
      <div className="absolute w-[500px] h-[400px] opacity-10 bg-purple-600 blur-[150px] bottom-1/4 right-1/4 pointer-events-none z-0" />

      {/* LEFT SIDEBAR */}
      <aside className="w-72 h-screen sticky top-0 bg-[#312b4f]/45 border-r border-white/10 flex flex-col justify-between shrink-0 z-30 backdrop-blur-2xl shadow-[4px_0_32px_0_rgba(0,0,0,0.3)]">
        
        {/* Sidebar Header / Logo */}
        <div>
          <div className="flex items-center gap-3 px-6 py-6 border-b border-white/5">
            <div className="w-12 h-12 bg-white rounded-xl flex items-center justify-center p-1 shadow-[0_4px_20px_rgba(255,255,255,0.15)] shrink-0">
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
              <h2 className="font-extrabold text-sm text-white tracking-tight leading-none uppercase">EV SmartNav</h2>
              <span className="text-[8px] font-mono tracking-widest text-cyan-400 font-extrabold uppercase mt-1 block">
                Platform Intelligence
              </span>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="px-3 py-6 space-y-1.5 overflow-y-auto max-h-[calc(100vh-260px)] custom-scrollbar">
            <span className="px-4 text-[9px] font-bold text-white/30 uppercase tracking-widest block mb-2">Navigation</span>
            
            <button
              onClick={() => setActiveTab('heatmap')}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-semibold transition-all duration-200 border ${
                activeTab === 'heatmap'
                  ? 'border-cyan-500/10 bg-cyan-500/10 text-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.05)]'
                  : 'border-transparent text-white/60 hover:text-white hover:bg-white/5'
              }`}
            >
              <LayoutDashboard className="w-4 h-4" />
              <span>Dashboard Overview</span>
            </button>

            <button
              onClick={() => setActiveTab('energy')}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-semibold transition-all duration-200 border ${
                activeTab === 'energy'
                  ? 'border-cyan-500/10 bg-cyan-500/10 text-cyan-400'
                  : 'border-transparent text-white/60 hover:text-white hover:bg-white/5'
              }`}
            >
              <Zap className="w-4 h-4" />
              <span>Energy Management</span>
            </button>

            <button
              onClick={() => setActiveTab('placement')}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-semibold transition-all duration-200 border ${
                activeTab === 'placement'
                  ? 'border-cyan-500/10 bg-cyan-500/10 text-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.05)]'
                  : 'border-transparent text-white/60 hover:text-white hover:bg-white/5'
              }`}
            >
              <Compass className="w-4 h-4" />
              <span>Station Placement AI</span>
            </button>

            <button
              onClick={() => setActiveTab('forecast')}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-semibold transition-all duration-200 border ${
                activeTab === 'forecast'
                  ? 'border-cyan-500/10 bg-cyan-500/10 text-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.05)]'
                  : 'border-transparent text-white/60 hover:text-white hover:bg-white/5'
              }`}
            >
              <Zap className="w-4 h-4" />
              <span>Demand Forecasting</span>
            </button>

            <button
              onClick={() => setActiveTab('charging-sim')}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-semibold transition-all duration-200 border ${
                activeTab === 'charging-sim'
                  ? 'border-cyan-500/10 bg-cyan-500/10 text-cyan-400'
                  : 'border-transparent text-white/60 hover:text-white hover:bg-white/5'
              }`}
            >
              <MapPin className="w-4 h-4" />
              <span>Charging Stations</span>
            </button>
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="p-3 border-t border-white/5 space-y-1 bg-[#312b4f]/45">
          <button
            onClick={() => setActiveTab('settings')}
            className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-xs font-semibold transition-all duration-200 border ${
              activeTab === 'settings'
                ? 'border-cyan-500/10 bg-cyan-500/10 text-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.05)]'
                : 'border-transparent text-white/60 hover:text-white hover:bg-white/5'
            }`}
          >
            <Settings className="w-4 h-4" />
            <span>Settings</span>
          </button>
          <button
            onClick={() => setActiveTab('help')}
            className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-xs font-semibold transition-all duration-200 border ${
              activeTab === 'help'
                ? 'border-cyan-500/10 bg-cyan-500/10 text-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.05)]'
                : 'border-transparent text-white/60 hover:text-white hover:bg-white/5'
            }`}
          >
            <HelpCircle className="w-4 h-4" />
            <span>Help & Support</span>
          </button>
        </div>

      </aside>

      {/* MAIN VIEWPORT */}
      <div className="flex-1 flex flex-col h-screen overflow-y-auto z-10">
        
        {/* TOP HEADER BAR */}
        <header className="w-full px-6 py-4 flex items-center justify-end bg-transparent z-20">
          {/* Opaque container for profile & notification bell */}
          <div className="flex items-center gap-4 bg-[#0f111a] border border-white/10 rounded-full px-4 py-1.5 shadow-lg">
            


            <button
              onClick={handleLogout}
              className="w-9 h-9 rounded-full bg-transparent flex items-center justify-center text-red-400 hover:text-red-300 hover:bg-red-500/5 transition-all"
              title="Logout"
            >
              <LogOut className="w-5 h-5" />
            </button>
            <div className="h-5 w-[1px] bg-white/10" />

            {/* Vertically centered user Profile info */}
            <div className="flex items-center gap-3">
              <div className="text-right hidden sm:block">
                <p className="text-xs font-bold text-white">{userName}</p>
                <p className="text-[10px] text-white/40 mt-0.5">
                  {designation ? `${designation} | ${userRole}` : userRole}
                </p>
              </div>
              <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-cyan-500 to-blue-400 p-0.5 flex items-center justify-center">
                <div className="w-full h-full rounded-full bg-transparent flex items-center justify-center text-cyan-400 font-extrabold text-xs">
                  {userName.split(' ').filter(Boolean).map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                </div>
              </div>
            </div>

          </div>
        </header>

        {/* PAGE CONTENT PANEL */}
        <main className="flex-1 w-full px-6 py-6 space-y-6 max-w-7xl mx-auto">
          
          {/* Dashboard Header banner with action button */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <span className="text-[9px] font-mono tracking-widest text-cyan-400 font-bold bg-cyan-500/10 px-2.5 py-1 rounded-full border border-cyan-500/20 uppercase">
                {orgName} Jurisdiction Node
              </span>
              <h1 className="text-2xl font-bold tracking-tight text-white mt-2">
                {getTabTitle()}
              </h1>
              <p className="text-xs text-white/60 mt-1 max-w-xl">
                {getTabSubtitle()}
              </p>
            </div>

            {/* Cyan Gradient action button */}
            <button 
              onClick={() => {
                if (activeTab === 'placement') {
                  const btn = document.querySelector('button[class*="Execute Placement"]') as HTMLButtonElement;
                  if (btn) btn.click();
                } else if (activeTab === 'forecast') {
                  const btn = document.querySelector('button[class*="Retrain Prophet"]') as HTMLButtonElement;
                  if (btn) btn.click();
                } else {
                  alert("Syncing jurisdiction live telemetry...");
                }
              }}
              className="bg-gradient-to-r from-cyan-500 to-blue-500 hover:from-cyan-600 hover:to-blue-600 text-black font-extrabold text-xs px-6 py-3 rounded-xl transition-all duration-300 shadow-[0_4px_20px_rgba(6,182,212,0.25)] flex items-center gap-1.5"
            >
              <Zap className="w-4 h-4" />
              <span>
                {activeTab === 'placement' ? 'Recalculate AI Placements' : activeTab === 'forecast' ? 'Retrain Model' : 'Sync Live Telemetry'}
              </span>
            </button>
          </div>

          {/* PLATFORM OVERVIEW STATS ROW */}
          {activeTab === 'heatmap' && (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
              
              <div className="bg-[#12101A]/40 border border-white/5 rounded-2xl p-4 flex flex-col justify-between hover:border-cyan-500/20 transition-all duration-300 relative overflow-hidden group">
                <div className="flex justify-between items-start">
                  <span className="text-[10px] text-white/40 uppercase font-bold block leading-tight">Total Charging<br/>Stations</span>
                  <MapPin className="w-4 h-4 text-cyan-400" />
                </div>
                <span className="text-xl font-bold font-mono text-white mt-3 block">{stats.totalStations}</span>
              </div>

              <div className="bg-[#12101A]/40 border border-white/5 rounded-2xl p-4 flex flex-col justify-between hover:border-cyan-500/20 transition-all duration-300 relative overflow-hidden group">
                <div className="flex justify-between items-start">
                  <span className="text-[10px] text-white/40 uppercase font-bold block leading-tight">Active<br/>Chargers</span>
                  <Zap className="w-4 h-4 text-amber-400" />
                </div>
                <span className="text-xl font-bold font-mono text-white mt-3 block">{stats.activeChargers}</span>
              </div>

              <div className="bg-[#12101A]/40 border border-white/5 rounded-2xl p-4 flex flex-col justify-between hover:border-cyan-500/20 transition-all duration-300 relative overflow-hidden group">
                <div className="flex justify-between items-start">
                  <span className="text-[10px] text-white/40 uppercase font-bold block leading-tight">Daily<br/>Sessions</span>
                  <Compass className="w-4 h-4 text-purple-400" />
                </div>
                <span className="text-xl font-bold font-mono text-white mt-3 block">{stats.dailySessions}</span>
              </div>

              <div className="bg-[#12101A]/40 border border-white/5 rounded-2xl p-4 flex flex-col justify-between hover:border-cyan-500/20 transition-all duration-300 relative overflow-hidden group">
                <div className="flex justify-between items-start">
                  <span className="text-[10px] text-white/40 uppercase font-bold block leading-tight">Energy<br/>Delivered</span>
                  <Activity className="w-4 h-4 text-emerald-400" />
                </div>
                <span className="text-xl font-bold font-mono text-white mt-3 block">{stats.energyDelivered.toLocaleString()} kWh</span>
              </div>

              <div className="bg-[#12101A]/40 border border-white/5 rounded-2xl p-4 flex flex-col justify-between hover:border-cyan-500/20 transition-all duration-300 relative overflow-hidden group">
                <div className="flex justify-between items-start">
                  <span className="text-[10px] text-white/40 uppercase font-bold block leading-tight">CO₂<br/>Saved</span>
                  <Leaf className="w-4 h-4 text-green-400" />
                </div>
                <span className="text-xl font-bold font-mono text-emerald-400 mt-3 block">{stats.co2Saved.toLocaleString()} kg</span>
              </div>

              <div className="bg-[#12101A]/40 border border-white/5 rounded-2xl p-4 flex flex-col justify-between hover:border-cyan-500/20 transition-all duration-300 relative overflow-hidden group">
                <div className="flex justify-between items-start">
                  <span className="text-[10px] text-white/40 uppercase font-bold block leading-tight">Revenue<br/>Generated</span>
                  <Coins className="w-4 h-4 text-amber-500" />
                </div>
                <span className="text-xl font-bold font-mono text-white mt-3 block">₹{stats.revenueGenerated.toLocaleString()}</span>
              </div>

            </div>
          )}

          {/* PLATFORM STATS ROW */}
          {activeTab === 'placement' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              
              <div className="bg-[#12101A]/40 border border-white/5 rounded-2xl p-4 flex items-center gap-4 relative overflow-hidden group hover:border-cyan-500/20 transition-all duration-300">
                <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400 group-hover:scale-105 transition-transform">
                  <Zap className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] text-white/40 uppercase font-bold block">Agg. EV Density</span>
                  <span className="text-lg font-bold font-mono text-white mt-0.5 block">84.2%</span>
                </div>
              </div>

              <div className="bg-[#12101A]/40 border border-white/5 rounded-2xl p-4 flex items-center gap-4 relative overflow-hidden group hover:border-cyan-500/20 transition-all duration-300">
                <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 group-hover:scale-105 transition-transform">
                  <MapPin className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] text-white/40 uppercase font-bold block">Active Chargers</span>
                  <span className="text-lg font-bold font-mono text-white mt-0.5 block">9,440 ports</span>
                </div>
              </div>

              <div className="bg-[#12101A]/40 border border-white/5 rounded-2xl p-4 flex items-center gap-4 relative overflow-hidden group hover:border-cyan-500/20 transition-all duration-300">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 group-hover:scale-105 transition-transform">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] text-white/40 uppercase font-bold block">Avg. Gap Score</span>
                  <span className="text-lg font-bold font-mono text-white mt-0.5 block">6.9 / 10</span>
                </div>
              </div>

              <div className="bg-[#12101A]/40 border border-white/5 rounded-2xl p-4 flex items-center gap-4 relative overflow-hidden group hover:border-cyan-500/20 transition-all duration-300">
                <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 group-hover:scale-105 transition-transform">
                  <TrendingUp className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] text-white/40 uppercase font-bold block">Prophet Forecast Trend</span>
                  <span className="text-lg font-bold font-mono text-white mt-0.5 block">+18.5% (Bullish)</span>
                </div>
              </div>

            </div>
          )}

          {/* ACTIVE CONTENT VIEW */}
          <div className="w-full">
            {activeTab === 'heatmap' && <AdminHeatmap />}
            {activeTab === 'placement' && <PlacementMap />}
            {activeTab === 'forecast' && <ForecastChart />}
            {activeTab === 'charging-sim' && <ChargingStationsSim />}

            {activeTab === 'energy' && <EnergyManagementView />}

            {activeTab === 'settings' && <SettingsView govData={govData} />}
            {activeTab === 'help' && <HelpSupportView />}
          </div>

        </main>

        {/* FOOTER */}
        <footer className="text-center py-4 border-t border-white/5 text-[9px] text-white/30 uppercase tracking-widest mt-auto bg-[#09070f]/20">
          EV Infrastructure Intelligence Platform v1.2.0 • Secured Government Cloud Portal
        </footer>

      </div>

      <ChatbotWidget />

    </div>
  );
}
