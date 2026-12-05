import { useState, useEffect } from 'react';
import { Settings, Save, Shield, User } from 'lucide-react';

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

interface SettingsViewProps {
  govData: GovData;
}

export function SettingsView({ govData }: SettingsViewProps) {
  const email = govData.officialEmail;
  const orgName = govData.orgName;
  const [fullName, setFullName] = useState(govData.fullName);
  const [designation, setDesignation] = useState(govData.designation);
  

  const [dbMode, setDbMode] = useState('memory');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const savedDb = localStorage.getItem('ev_smartnav_db_mode') || 'memory';
    setDbMode(savedDb);
  }, []);

  const handleSave = () => {
    localStorage.setItem('ev_smartnav_db_mode', dbMode);
    
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      
      {/* Profile & Organization */}
      <div className="lg:col-span-2 space-y-6">
        <div className="liquid-glass border border-white/5 rounded-2xl p-5 space-y-5">
          <h3 className="text-sm font-bold tracking-tight uppercase text-cyan-400 flex items-center gap-2">
            <User className="w-4 h-4" />
            <span>Profile & Jurisdiction Configuration</span>
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-[10px] text-white/60 font-semibold uppercase tracking-wider">Lead Official</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full bg-[#12101a]/70 border border-white/10 rounded-xl px-4 py-2.5 text-white placeholder-white/20 focus:outline-none focus:border-cyan-500/50 transition-all text-xs"
              />
            </div>
            
            <div className="space-y-1.5">
              <label className="text-[10px] text-white/60 font-semibold uppercase tracking-wider">Official Designation</label>
              <input
                type="text"
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                className="w-full bg-[#12101a]/70 border border-white/10 rounded-xl px-4 py-2.5 text-white placeholder-white/20 focus:outline-none focus:border-cyan-500/50 transition-all text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-[10px] text-white/60 font-semibold uppercase tracking-wider">Official Email</label>
              <input
                type="email"
                value={email}
                disabled
                className="w-full bg-white/5 border border-white/5 rounded-xl px-4 py-2.5 text-white/50 cursor-not-allowed text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] text-white/60 font-semibold uppercase tracking-wider">Jurisdiction Org</label>
              <input
                type="text"
                value={orgName}
                disabled
                className="w-full bg-white/5 border border-white/5 rounded-xl px-4 py-2.5 text-white/50 cursor-not-allowed text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-[10px] text-white/60 font-semibold uppercase tracking-wider">State</label>
              <input
                type="text"
                value={govData.state || 'N/A'}
                disabled
                className="w-full bg-white/5 border border-white/5 rounded-xl px-4 py-2.5 text-white/50 cursor-not-allowed text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] text-white/60 font-semibold uppercase tracking-wider">Region / District</label>
              <input
                type="text"
                value={govData.region || 'N/A'}
                disabled
                className="w-full bg-white/5 border border-white/5 rounded-xl px-4 py-2.5 text-white/50 cursor-not-allowed text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-[10px] text-white/60 font-semibold uppercase tracking-wider">Total Managed Stations</label>
              <input
                type="text"
                value={govData.numChargingStations || '0'}
                disabled
                className="w-full bg-white/5 border border-white/5 rounded-xl px-4 py-2.5 text-white/50 cursor-not-allowed text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] text-white/60 font-semibold uppercase tracking-wider">Assigned Station IDs</label>
              <input
                type="text"
                value={govData.stationIds || 'None'}
                disabled
                className="w-full bg-white/5 border border-white/5 rounded-xl px-4 py-2.5 text-white/50 cursor-not-allowed text-xs overflow-hidden text-ellipsis"
              />
            </div>
          </div>

          <div className="bg-black/30 border border-white/5 rounded-xl p-3 text-[10px] text-white/40 leading-relaxed">
            Note: Core jurisdiction assignments and organizational permissions are verified by MORTH/National Central databases and cannot be modified locally without secure admin credentials.
          </div>
        </div>


      </div>

      {/* App Configurations */}
      <div className="lg:col-span-1 space-y-6">
        <div className="liquid-glass border border-white/5 rounded-2xl p-5 space-y-5">
          <h3 className="text-sm font-bold tracking-tight uppercase text-blue-400 flex items-center gap-2">
            <Settings className="w-4 h-4" />
            <span>App Preferences</span>
          </h3>

          <div className="space-y-4">


            <div className="space-y-1.5">
              <label className="text-[10px] text-white/60 font-semibold uppercase tracking-wider flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5" />
                <span>Database Client Node</span>
              </label>
              <select
                value={dbMode}
                onChange={(e) => setDbMode(e.target.value)}
                className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-cyan-500/50 transition-all text-xs"
              >
                <option value="memory">Local Memory State (Cache Fallback)</option>
                <option value="postgres">PostgreSQL database tables</option>
                <option value="supabase">Supabase Client REST API</option>
              </select>
            </div>
          </div>

          <div className="pt-2 border-t border-white/5">
            <button
              onClick={handleSave}
              className="w-full bg-cyan-500 hover:bg-cyan-600 text-white font-bold py-2.5 px-4 rounded-xl transition-all duration-300 shadow-[0_4px_15px_rgba(6,182,212,0.2)] text-xs flex items-center justify-center gap-2"
            >
              <Save className="w-4 h-4" />
              <span>Save Configurations</span>
            </button>
          </div>

          {saved && (
            <div className="text-[10px] text-cyan-400 bg-cyan-955/20 border border-cyan-800/30 p-2 rounded-lg text-center animate-pulse">
              Settings and credentials saved successfully.
            </div>
          )}
        </div>
      </div>

    </div>
  );
}
