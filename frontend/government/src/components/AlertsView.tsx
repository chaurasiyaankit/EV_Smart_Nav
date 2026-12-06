import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Bell, Sparkles } from 'lucide-react';
import { fetchOverpassElements, type OsmElement } from '../utils/overpass';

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
  const fetchOSMStations = useCallback(async (lat: number, lng: number) => {
    try {
      const radius = 25000; // 25 km
      const query = `[out:json][timeout:15];
(
  node["amenity"="charging_station"](around:${radius},${lat},${lng});
  way["amenity"="charging_station"](around:${radius},${lat},${lng});
);
out center;`;

      const { elements } = await fetchOverpassElements(query);

      if (elements.length > 0) {
          const names = elements.map((el: OsmElement) => {
            const cLat = el.lat ?? el.center?.lat ?? 0;
            const cLon = el.lon ?? el.center?.lon ?? 0;
            return el.tags?.name || el.tags?.operator || el.tags?.brand || `EV Station (${cLat.toFixed(3)}, ${cLon.toFixed(3)})`;
          });

          // Map names to maintenance reminders
          setReminders(prev => prev.map((rem, idx) => {
            const realName = names[(idx + 2) % names.length];
            return { ...rem, target: realName };
          }));
        }
    } catch (err) {
      console.error("Overpass query failed for AlertsView:", err);
    }
  }, []);

  const loadData = useCallback(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => { void fetchOSMStations(pos.coords.latitude, pos.coords.longitude); },
        () => { void fetchOSMStations(23.2599, 77.4126); }
      );
    } else {
      void fetchOSMStations(23.2599, 77.4126);
    }
  }, [fetchOSMStations]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadData();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadData]);

  return (
  <div className="space-y-6">
    {/* Maintenance Reminders */}
    <div className="liquid-glass border border-[#E2E8F0] rounded-2xl p-5 space-y-4">
      <div>
        <h3 className="text-lg font-bold tracking-tight flex items-center gap-2 text-[#0F172A]">
          <AlertTriangle className="w-5 h-5 text-amber-600" />
          <span>Maintenance Reminders</span>
        </h3>
        <p className="text-xs text-[#64748B] mt-1">Scheduled checks and preventive operations due shortly.</p>
      </div>
      <div className="space-y-3">
        {reminders.map((rem) => (
          <div
            key={rem.id}
            className="bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl p-4 space-y-3 hover:border-[#059669] transition-all duration-200"
          >
            <div className="flex justify-between items-start">
              <span className="text-[9px] font-bold font-mono text-[#047857] bg-[#F1F5F9] border border-[#E2E8F0] px-2 py-0.5 rounded">
                {rem.id}
              </span>
              <span
                className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
                  rem.priority === 'high'
                    ? 'bg-red-50 text-red-700 border border-red-200'
                    : rem.priority === 'medium'
                    ? 'bg-amber-50 text-amber-700 border border-amber-200'
                    : 'bg-[#F1F5F9] text-[#047857] border border-[#E2E8F0]'
                }`}
              >
                {rem.priority} Priority
              </span>
            </div>
            <div className="space-y-1">
              <p className="text-[10px] text-[#64748B] font-semibold uppercase tracking-wider font-mono">
                {rem.target}
              </p>
              <h4 className="text-xs font-bold text-[#0F172A] leading-snug">
                {rem.title}
              </h4>
            </div>
            <div className="pt-2 border-t border-[#E2E8F0] flex items-center justify-between text-[10px]">
              <span className="text-[#64748B]">
                Due in: <strong className="text-[#0F172A]">{rem.dueIn}</strong>
              </span>
              <span className="text-[#059669] group-hover:underline cursor-pointer flex items-center gap-1 font-semibold">
                <span>Inspect</span>
                <Sparkles className="w-3.5 h-3.5 text-[#059669]" />
              </span>
            </div>
          </div>
        ))}
      </div>
      <div className="bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl p-4 flex items-start gap-3">
        <Bell className="w-5 h-5 text-[#059669] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <h4 className="text-xs font-bold text-[#0F172A]">Auto-Schedule Configured</h4>
          <p className="text-[11px] text-[#64748B] leading-relaxed">
            System automatically dispatches third-party maintenance contractors if checks are delayed past due date.
          </p>
        </div>
      </div>
    </div>
  </div>
);
}
