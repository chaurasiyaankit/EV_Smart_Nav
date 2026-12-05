import { useEffect, useState } from 'react';
import { AlertTriangle, Bell, Sparkles } from 'lucide-react';

export function AlertsView() {
  // Maintenance Reminders State
  const [reminders, setReminders] = useState([
    {
      id: 'REM-101',
      target: 'Transformer T-4 (Kharadi)',
      title: 'Dielectric Insulation Fluid Level Check',
      dueIn: '2 days',
      priority: 'high'
    },
    {
      id: 'REM-102',
      target: 'Bandra Expressway Junction',
      title: 'AC Surge Arrester Replacement',
      dueIn: '5 days',
      priority: 'medium'
    },
    {
      id: 'REM-103',
      target: 'Bengaluru Indiranagar Hub',
      title: 'Ventech Cabinet Air Filter Replacement',
      dueIn: '12 days',
      priority: 'low'
    }
  ]);

  // Fetch real OSM stations near coordinates
  const fetchOSMStations = async (lat: number, lng: number) => {
    try {
      const radius = 25000; // 25 km
      const query = `[out:json][timeout:15];
(
  node["amenity"="charging_station"](around:${radius},${lat},${lng});
  way["amenity"="charging_station"](around:${radius},${lat},${lng});
);
out center;`;

      const res = await fetch(`https://overpass-api.de/api/interpreter`, {
        method: 'POST',
        body: query
      });

      if (res.ok) {
        const data = await res.json();
        const elements = data.elements || [];
        if (elements.length > 0) {
          const names = elements.map((el: any) => {
            return el.tags?.name || el.tags?.operator || el.tags?.brand || `EV Station (${el.lat.toFixed(3)}, ${el.lon.toFixed(3)})`;
          });

          // Map names to maintenance reminders
          setReminders(prev => prev.map((rem, idx) => {
            const realName = names[(idx + 2) % names.length];
            return { ...rem, target: realName };
          }));
        }
      }
    } catch (err) {
      console.error("Overpass query failed for AlertsView:", err);
    }
  };

  const loadData = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => fetchOSMStations(pos.coords.latitude, pos.coords.longitude),
        () => fetchOSMStations(23.2599, 77.4126) // default fallback
      );
    } else {
      fetchOSMStations(23.2599, 77.4126);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  return (
  <div className="space-y-6">
    {/* Maintenance Reminders */}
    <div className="liquid-glass border border-white/5 rounded-2xl p-5 space-y-4">
      <div>
        <h3 className="text-lg font-bold tracking-tight flex items-center gap-2 text-white">
          <AlertTriangle className="w-5 h-5 text-amber-500" />
          <span>Maintenance Reminders</span>
        </h3>
        <p className="text-xs text-white/50 mt-1">Scheduled checks and preventive operations due shortly.</p>
      </div>
      <div className="space-y-3">
        {reminders.map((rem) => (
          <div
            key={rem.id}
            className="bg-black/35 border border-white/5 rounded-xl p-4 space-y-3 hover:border-cyan-500/20 transition-all duration-300"
          >
            <div className="flex justify-between items-start">
              <span className="text-[9px] font-bold font-mono text-zinc-300 bg-cyan-500/10 border border-cyan-500/20 px-2 py-0.5 rounded">
                {rem.id}
              </span>
              <span
                className={`text-[8px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${
                  rem.priority === 'high'
                    ? 'bg-red-500/10 text-zinc-200 border border-red-500/10'
                    : rem.priority === 'medium'
                    ? 'bg-amber-500/10 text-zinc-200 border border-amber-500/10'
                    : 'bg-zinc-800 text-white/40'
                }}`}
              >
                {rem.priority} Priority
              </span>
            </div>
            <div className="space-y-1">
              <p className="text-[10px] text-white/30 font-semibold uppercase tracking-wider font-mono">
                {rem.target}
              </p>
              <h4 className="text-xs font-bold text-white leading-snug">
                {rem.title}
              </h4>
            </div>
            <div className="pt-2 border-t border-white/5 flex items-center justify-between text-[10px]">
              <span className="text-white/40">
                Due in: <strong className="text-white">{rem.dueIn}</strong>
              </span>
              <span className="text-zinc-200 group-hover:underline cursor-pointer flex items-center gap-1 font-semibold">
                <span>Inspect</span>
                <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
              </span>
            </div>
          </div>
        ))}
      </div>
      <div className="bg-gradient-to-tr from-purple-500/10 to-indigo-500/10 border border-purple-500/20 rounded-xl p-4 flex items-start gap-3">
        <Bell className="w-5 h-5 text-purple-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <h4 className="text-xs font-bold text-white">Auto-Schedule Configured</h4>
          <p className="text-[10px] text-white/50 leading-relaxed">
            System automatically dispatches third-party maintenance contractors if checks are delayed past due date.
          </p>
        </div>
      </div>
    </div>
  </div>
);
}
