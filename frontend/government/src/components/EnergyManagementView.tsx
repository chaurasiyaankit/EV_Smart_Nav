import { useState, useEffect, useMemo, useCallback } from 'react';
import { Activity, Battery, Cpu, Leaf, TrendingDown, RefreshCw } from 'lucide-react';
import { fetchOverpassElements, type OsmElement } from '../utils/overpass';

interface ConsumptionPoint {
  hour: number;
  label: string;
  fastCharging: number;
  slowCharging: number;
}

export function EnergyManagementView() {
  const [loading, setLoading] = useState(false);
  const [stationName, setStationName] = useState('Bandra Expressway Junction');

  const [isAutoPilot, setIsAutoPilot] = useState(false);
  const [phaseLoad, setPhaseLoad] = useState({ L1: 85, L2: 62, L3: 75 });
  const [frequency, setFrequency] = useState(50.04);
  const [powerFactor, setPowerFactor] = useState(0.94);
  const [voltage, setVoltage] = useState(413);

  // Deterministic hourly diurnal power consumption simulation curve (no render-time flicker)
  const consumptionData: ConsumptionPoint[] = useMemo(
    () =>
      Array.from({ length: 12 }).map((_, i) => {
        const hour = i * 2;
        const factor = Math.sin(((hour - 4) * Math.PI) / 12) * 0.4 + 0.6;
        const fastBase = 120 * factor + Math.cos(i * 1.1) * 10 + 10;
        const slowBase = 60 * (factor * 0.8) + Math.sin(i * 0.9) * 5 + 5;
        return {
          hour,
          label: `${hour === 0 ? '12' : hour > 12 ? hour - 12 : hour} ${hour >= 12 ? 'PM' : 'AM'}`,
          fastCharging: Math.round(fastBase),
          slowCharging: Math.round(slowBase),
        };
      }),
    []
  );

  // Fetch real OSM stations near coordinates
  const fetchOSMStations = useCallback(async (lat: number, lng: number) => {
    setLoading(true);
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
            return el.tags?.name || el.tags?.operator || el.tags?.brand || `EV Station (${Number(cLat).toFixed(3)}, ${Number(cLon).toFixed(3)})`;
          });
          setStationName(names[0]);
        }
    } catch (err) {
      console.error("Overpass query failed for EnergyManagementView:", err);
    } finally {
      setLoading(false);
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

  // Automatically update phase load, grid frequency, power factor, etc., based on auto-pilot switch
  useEffect(() => {
    if (isAutoPilot) {
      // Auto-pilot balances the loads and optimizes the grid parameters
      const timer = setTimeout(() => {
        setPhaseLoad({ L1: 72, L2: 70, L3: 71 });
        setPowerFactor(0.99);
        setFrequency(50.00);
        setVoltage(415);
      }, 500);
      return () => clearTimeout(timer);
    } else {
      const timer = setTimeout(() => {
        setPhaseLoad({ L1: 85, L2: 62, L3: 75 });
        setPowerFactor(0.94);
        setFrequency(50.04);
        setVoltage(413);
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [isAutoPilot]);

  // Fluctuations in live telemetry grid params
  useEffect(() => {
    const interval = setInterval(() => {
      setFrequency(() => {
        const target = isAutoPilot ? 50.00 : 50.04;
        const drift = (Math.random() - 0.5) * 0.02;
        return parseFloat((target + drift).toFixed(2));
      });
      setVoltage(() => {
        const target = isAutoPilot ? 415 : 413;
        const drift = Math.round((Math.random() - 0.5) * 4);
        return target + drift;
      });
    }, 3000);
    return () => clearInterval(interval);
  }, [isAutoPilot]);

  // Calculations for custom SVG chart
  const width = 800;
  const height = 240;
  const padding = 40;

  const maxVal = 220; // Max load in kW for graph scaling
  const minVal = 0;

  const getX = (index: number) => padding + (index / (consumptionData.length - 1)) * (width - padding * 2);
  const getY = (value: number) => height - padding - ((value - minVal) / (maxVal - minVal)) * (height - padding * 2);

  // Path generator for Fast Charging Area Chart
  const fastPath = consumptionData
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${getX(i)} ${getY(d.fastCharging)}`)
    .join(' ');
  const fastAreaPath = `${fastPath} L ${getX(consumptionData.length - 1)} ${getY(0)} L ${getX(0)} ${getY(0)} Z`;

  // Path generator for Slow Charging Line Chart
  const slowPath = consumptionData
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${getX(i)} ${getY(d.slowCharging)}`)
    .join(' ');
  const slowAreaPath = `${slowPath} L ${getX(consumptionData.length - 1)} ${getY(0)} L ${getX(0)} ${getY(0)} Z`;

  const stressPercent = isAutoPilot ? 45 : 74;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
      
      {/* COLUMN 1 & 2: Power Consumption Tracking Chart */}
      <div className="xl:col-span-2 space-y-6">
        
        {/* Power Chart Card */}
        <div className="liquid-glass border border-[#E2E8F0] rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
            <div>
              <h3 className="text-lg font-bold tracking-tight flex items-center gap-2 text-[#0F172A]">
                <Activity className="w-5 h-5 text-[#059669]" />
                <span>Power Consumption Tracking</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-semibold">
                  Simulated Curve
                </span>
              </h3>
              <p className="text-xs text-[#64748B] mt-1">Diurnal grid load profile (kW) aggregated across public fast chargers &amp; slow charging hubs.</p>
            </div>
            
            <div className="flex items-center gap-4 text-[10px] text-[#64748B] font-semibold self-end sm:self-auto">
              <button
                onClick={loadData}
                disabled={loading}
                className="p-1.5 bg-[#F1F5F9] hover:bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg text-[#0F172A] transition-all disabled:opacity-50"
                title="Refresh Real Data"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#059669] ${loading ? 'animate-spin' : ''}`} />
              </button>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-[#059669] rounded-sm" />
                <span>Fast Chargers (DC)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-[#047857] opacity-70 rounded-sm" />
                <span>Slow Stations (AC)</span>
              </div>
            </div>
          </div>

          <div className="bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl p-4 overflow-hidden relative">
            <svg className="w-full h-full min-h-[200px]" viewBox={`0 0 ${width} ${height}`}>
              <defs>
                <linearGradient id="fastGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#059669" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#059669" stopOpacity="0.02" />
                </linearGradient>
                <linearGradient id="slowGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#047857" stopOpacity="0.18" />
                  <stop offset="100%" stopColor="#047857" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {/* Grid Lines */}
              {Array.from({ length: 5 }).map((_, idx) => {
                const y = padding + (idx / 4) * (height - padding * 2);
                const gridVal = Math.round(maxVal - (idx / 4) * (maxVal - minVal));
                return (
                  <g key={idx}>
                    <line x1={padding} y1={y} x2={width - padding} y2={y} stroke="#E2E8F0" strokeWidth="1" />
                    <text x={padding - 8} y={y + 4} textAnchor="end" fill="#64748B" className="text-[9px] font-mono">
                      {gridVal} kW
                    </text>
                  </g>
                );
              })}

              {/* X Axis Labels */}
              {consumptionData.map((d, idx) => (
                <text key={idx} x={getX(idx)} y={height - padding + 16} textAnchor="middle" fill="#64748B" className="text-[9px] font-mono">
                  {d.label}
                </text>
              ))}

              {/* Fast Area path */}
              <path d={fastAreaPath} fill="url(#fastGrad)" stroke="none" />
              <path d={fastPath} fill="none" stroke="#059669" strokeWidth="2.5" strokeLinecap="round" />

              {/* Slow Area path */}
              <path d={slowAreaPath} fill="url(#slowGrad)" stroke="none" />
              <path d={slowPath} fill="none" stroke="#047857" strokeWidth="2" strokeDasharray="3 3" strokeLinecap="round" />
            </svg>
          </div>

          {/* Stats Row */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl p-3.5">
              <span className="text-[10px] text-[#64748B] font-semibold uppercase tracking-wider block">Today&apos;s Consumption</span>
              <span className="text-base font-bold font-mono text-[#0F172A] mt-1 block">14,248 kWh</span>
            </div>
            <div className="bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl p-3.5">
              <span className="text-[10px] text-[#64748B] font-semibold uppercase tracking-wider block">Peak Power Draw</span>
              <span className="text-base font-bold font-mono text-[#0F172A] mt-1 block">382 kW</span>
            </div>
            <div className="bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl p-3.5 flex items-center gap-3">
              <div>
                <span className="text-[10px] text-[#64748B] font-semibold uppercase tracking-wider block">Carbon Offset</span>
                <span className="text-base font-bold font-mono text-[#059669] mt-1 block">5,420 kg</span>
              </div>
              <Leaf className="w-7 h-7 text-[#059669]/35 shrink-0 ml-auto" />
            </div>
            <div className="bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl p-3.5 flex items-center gap-3">
              <div>
                <span className="text-[10px] text-[#64748B] font-semibold uppercase tracking-wider block">Off-Peak Savings</span>
                <span className="text-base font-bold font-mono text-[#0F172A] mt-1 block">₹48,250</span>
              </div>
              <TrendingDown className="w-7 h-7 text-[#047857]/35 shrink-0 ml-auto" />
            </div>
          </div>
        </div>

      </div>

      {/* COLUMN 3: Load Balancing & Grid Impact */}
      <div className="xl:col-span-1 space-y-6">
        
        {/* Load Balancing Insights */}
        <div className="liquid-glass border border-[#E2E8F0] rounded-2xl p-5 space-y-5">
          <div className="flex justify-between items-start">
            <div>
              <h3 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
                <Cpu className="w-4 h-4 text-[#059669]" />
                <span>Load Balancing Insights</span>
              </h3>
              <p className="text-[11px] text-[#64748B] mt-0.5">Real-time transformer phase utilization index.</p>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[9px] text-[#64748B] uppercase font-mono font-bold">Auto-Pilot</span>
              <button
                onClick={() => setIsAutoPilot(!isAutoPilot)}
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  isAutoPilot ? 'bg-[#059669]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                    isAutoPilot ? 'translate-x-4' : 'translate-x-0.5'
                  } mt-0.5`}
                />
              </button>
            </div>
          </div>

          <div className="space-y-4">
            {/* Stress Index Circle/Gauge */}
            <div className="bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl p-4 flex items-center gap-5">
              <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
                <svg className="w-full h-full transform -rotate-90">
                  <circle cx="32" cy="32" r="26" stroke="#E2E8F0" strokeWidth="4" fill="transparent" />
                  <circle 
                    cx="32" 
                    cy="32" 
                    r="26" 
                    stroke={stressPercent > 70 ? "#dc2626" : "#059669"} 
                    strokeWidth="4" 
                    fill="transparent" 
                    strokeDasharray={163.36}
                    strokeDashoffset={163.36 * (1 - stressPercent / 100)}
                    className="transition-all duration-500"
                  />
                </svg>
                <span className="absolute font-mono text-xs font-bold text-[#0F172A]">{stressPercent}%</span>
              </div>
              
              <div className="space-y-0.5">
                <h4 className="text-xs font-bold text-[#0F172A]">Transformer Stress Index</h4>
                <p className="text-[11px] text-[#64748B] leading-relaxed">
                  {isAutoPilot 
                    ? "Optimal. Auto-Pilot distributed EV charger phase assignment evenly." 
                    : `Caution. Phase L1 overload warning at ${stationName}. Enable AI Auto-Pilot to rebalance.`
                  }
                </p>
              </div>
            </div>

            {/* Phase bars */}
            <div className="space-y-3">
              {Object.entries(phaseLoad).map(([phase, load]) => (
                <div key={phase} className="space-y-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-[#64748B] font-semibold">{phase} Phase Load</span>
                    <span className="font-mono font-bold text-[#0F172A]">{load}A / 100A</span>
                  </div>
                  <div className="w-full bg-[#F1F5F9] h-2 border border-[#E2E8F0] rounded-full overflow-hidden">
                    <div 
                      className={`h-full rounded-full transition-all duration-500 ${
                        load > 80 ? 'bg-red-500' : 'bg-[#059669]'
                      }`}
                      style={{ width: `${load}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Grid Impact Monitoring */}
        <div className="liquid-glass border border-[#E2E8F0] rounded-2xl p-5 space-y-4">
          <h3 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
            <Battery className="w-4 h-4 text-[#059669]" />
            <span>Grid Impact Telemetry</span>
            <span className="text-[9px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-semibold ml-auto">
              Simulated
            </span>
          </h3>

          <div className="grid grid-cols-2 gap-3">
            <div className="bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl p-3 text-center">
              <span className="text-[9px] text-[#64748B] uppercase font-bold block">Grid Frequency</span>
              <span className="text-sm font-bold font-mono text-[#0F172A] mt-1 block">{frequency} Hz</span>
              <span className="text-[9px] font-mono mt-0.5 block text-[#047857] font-semibold">
                {isAutoPilot ? 'Synced (0% Drift)' : 'Drift +0.08%'}
              </span>
            </div>
            
            <div className="bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl p-3 text-center">
              <span className="text-[9px] text-[#64748B] uppercase font-bold block">Power Factor</span>
              <span className="text-sm font-bold font-mono text-[#0F172A] mt-1 block">{powerFactor}</span>
              <span className="text-[9px] text-[#64748B] font-mono mt-0.5 block">Target: 0.99</span>
            </div>

            <div className="bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl p-3 text-center">
              <span className="text-[9px] text-[#64748B] uppercase font-bold block">Voltage Stability</span>
              <span className="text-sm font-bold font-mono text-[#0F172A] mt-1 block">{voltage}V RMS</span>
              <span className="text-[9px] text-[#047857] font-mono mt-0.5 block font-semibold">±0.8% (Stable)</span>
            </div>

            <div className="bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl p-3 text-center flex flex-col justify-center items-center">
              <span className="text-[9px] text-[#047857] uppercase font-bold block">Renewable Ratio</span>
              <span className="text-sm font-bold font-mono text-[#059669] mt-1 block">50.2%</span>
              <span className="text-[9px] text-[#64748B] font-mono mt-0.5 block">Solar + Wind</span>
            </div>
          </div>
        </div>

      </div>

    </div>
  );
}
