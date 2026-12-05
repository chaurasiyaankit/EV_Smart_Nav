import { useState, useEffect } from 'react';
import { Calendar, ClipboardList, Database, Heart, Search, Wrench, User, RefreshCw } from 'lucide-react';

interface DiagnosticLog {
  id: string;
  stationName: string;
  portId: string;
  component: string;
  reading: string;
  limit: string;
  status: 'Critical' | 'Warning' | 'Healthy';
}

interface MaintenanceTask {
  id: string;
  stationName: string;
  technician: string;
  priority: 'High' | 'Medium' | 'Low';
  date: string;
  notes: string;
}

interface ServiceRecord {
  id: string;
  date: string;
  stationName: string;
  issue: string;
  technician: string;
  partsReplaced: string;
  cost: number;
}

export function MaintenanceManagementView() {
  const [loading, setLoading] = useState(false);
  const [stationOptions, setStationOptions] = useState<string[]>([
    'Bandra Expressway Junction',
    'Kharadi IT Sector-3',
    'Delhi Outer Ring Road',
    'Bengaluru Indiranagar Hub'
  ]);

  // Fault Detection / Sensor Diagnostics logs
  const [diagnostics, setDiagnostics] = useState<DiagnosticLog[]>([
    {
      id: 'DIA-101',
      stationName: 'Bandra Expressway Junction',
      portId: 'P-102',
      component: 'Core IGBT Module',
      reading: '94°C',
      limit: '< 85°C',
      status: 'Critical'
    },
    {
      id: 'DIA-102',
      stationName: 'Kharadi IT Sector-3',
      portId: 'P-202',
      component: 'Insulation Resistance',
      reading: '0.82 MΩ',
      limit: '> 1.0 MΩ',
      status: 'Warning'
    },
    {
      id: 'DIA-103',
      stationName: 'Delhi Outer Ring Road',
      portId: 'P-302',
      component: 'Liquid Coolant Pump',
      reading: '1.2 L/min',
      limit: '> 2.0 L/min',
      status: 'Critical'
    },
    {
      id: 'DIA-104',
      stationName: 'Bengaluru Indiranagar Hub',
      portId: 'P-402',
      component: 'Surge Protection Device',
      reading: 'Leakage 2.1 mA',
      limit: '< 5.0 mA',
      status: 'Healthy'
    }
  ]);

  // Maintenance Tasks list
  const [tasks, setTasks] = useState<MaintenanceTask[]>([
    {
      id: 'TSK-01',
      stationName: 'Delhi Outer Ring Road',
      technician: 'Ramesh Patel',
      priority: 'High',
      date: '2026-06-23',
      notes: 'Replace secondary coolant loop fluid filter and purge loop air blocks.'
    },
    {
      id: 'TSK-02',
      stationName: 'Kharadi IT Sector-3',
      technician: 'Aarav Mehta',
      priority: 'Medium',
      date: '2026-06-25',
      notes: 'Perform routine megger insulation diagnostic testing on transformer terminals.'
    }
  ]);

  // Service History Records
  const [serviceRecords, setServiceRecords] = useState<ServiceRecord[]>([
    {
      id: 'REC-501',
      date: '2026-06-15',
      stationName: 'Bandra Expressway Junction',
      issue: 'Connector Lock Retract Timeout',
      technician: 'Siddharth Rao',
      partsReplaced: 'Solenoid Locking Assembly',
      cost: 12500
    },
    {
      id: 'REC-502',
      date: '2026-06-08',
      stationName: 'Bengaluru Indiranagar Hub',
      issue: 'RFID Scanner Unresponsive',
      technician: 'Neha Sharma',
      partsReplaced: 'NFC Reader PCB Shield v2',
      cost: 4800
    },
    {
      id: 'REC-503',
      date: '2026-05-28',
      stationName: 'Kharadi IT Sector-3',
      issue: 'Ventech Cabinet Overheating',
      technician: 'Aarav Mehta',
      partsReplaced: 'Cabinet Air Filter, Exhaust Fan',
      cost: 7200
    }
  ]);

  // Form States for Scheduling
  const [newStation, setNewStation] = useState('Bandra Expressway Junction');
  const [newTech, setNewTech] = useState('');
  const [newPriority, setNewPriority] = useState<'High' | 'Medium' | 'Low'>('Medium');
  const [newDate, setNewDate] = useState('');
  const [newNotes, setNewNotes] = useState('');

  // Search Filter State for Service History
  const [searchQuery, setSearchQuery] = useState('');

  // Fetch real OSM stations near coordinates
  const fetchOSMStations = async (lat: number, lng: number) => {
    setLoading(true);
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

          // Set options for the dropdown selector
          setStationOptions(names.slice(0, 10));
          setNewStation(names[0]);

          // Map names to diagnostics
          setDiagnostics(prev => prev.map((diag, idx) => {
            const realName = names[idx % names.length];
            return { ...diag, stationName: realName };
          }));

          // Map names to tasks
          setTasks(prev => prev.map((task, idx) => {
            const realName = names[(idx + 1) % names.length];
            return { ...task, stationName: realName };
          }));

          // Map names to service records
          setServiceRecords(prev => prev.map((rec, idx) => {
            const realName = names[(idx + 2) % names.length];
            return { ...rec, stationName: realName };
          }));
        }
      }
    } catch (err) {
      console.error("Overpass query failed for MaintenanceManagementView:", err);
    } finally {
      setLoading(false);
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

  const handleScheduleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTech || !newDate) {
      alert("Please fill in the technician and schedule date fields.");
      return;
    }

    const newTask: MaintenanceTask = {
      id: `TSK-${String(tasks.length + 1).padStart(2, '0')}`,
      stationName: newStation,
      technician: newTech,
      priority: newPriority,
      date: newDate,
      notes: newNotes || 'Routine preventive hardware inspection.'
    };

    setTasks(prev => [newTask, ...prev]);

    // Reset Form Fields
    setNewTech('');
    setNewDate('');
    setNewNotes('');
  };

  const getStatusBadge = (status: 'Critical' | 'Warning' | 'Healthy') => {
    switch (status) {
      case 'Critical':
        return 'bg-red-500/10 border-red-500/30 text-zinc-200 font-bold';
      case 'Warning':
        return 'bg-amber-500/10 border-amber-500/30 text-zinc-200 font-bold';
      case 'Healthy':
        return 'bg-emerald-500/10 border-emerald-500/30 text-zinc-200';
    }
  };

  const filteredHistory = serviceRecords.filter(record => 
    record.stationName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    record.issue.toLowerCase().includes(searchQuery.toLowerCase()) ||
    record.technician.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
      
      {/* COLUMN 1 & 2: Diagnostic Fault Detection & Service History Records */}
      <div className="xl:col-span-2 space-y-6">
        
        {/* Diagnostic Fault Detection Board */}
        <div className="liquid-glass border border-white/5 rounded-2xl p-5 space-y-4">
          <div className="flex justify-between items-center">
            <div>
              <h3 className="text-lg font-bold tracking-tight flex items-center gap-2 text-white">
                <Heart className="w-5 h-5 text-red-400" />
                <span>Fault Detection & Sensor Diagnostics</span>
              </h3>
              <p className="text-xs text-white/50 mt-1">Live telemetry diagnostic feed. Highlighted hardware components require immediate intervention.</p>
            </div>
            
            <button
              onClick={loadData}
              disabled={loading}
              className="p-1.5 bg-zinc-900 hover:bg-zinc-800 border border-white/10 rounded-lg text-white/70 hover:text-white transition-all disabled:opacity-50"
              title="Refresh Real Data"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="overflow-x-auto pr-1">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-white/5 text-white/40 font-mono text-[10px] uppercase tracking-wider">
                  <th className="pb-3 pl-2">Device ID</th>
                  <th className="pb-3">Location</th>
                  <th className="pb-3">Sub-Component</th>
                  <th className="pb-3">Live Reading</th>
                  <th className="pb-3">Operating Limit</th>
                  <th className="pb-3 text-right pr-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-white/80">
                {diagnostics.map((diag) => (
                  <tr key={diag.id} className="hover:bg-white/5 transition-all">
                    <td className="py-3 pl-2 font-mono text-zinc-300 font-bold">{diag.id}</td>
                    <td className="py-3 font-semibold">{diag.stationName} <span className="text-[10px] text-white/40 block font-mono">Port {diag.portId}</span></td>
                    <td className="py-3">{diag.component}</td>
                    <td className="py-3 font-mono text-white">{diag.reading}</td>
                    <td className="py-3 font-mono text-white/40">{diag.limit}</td>
                    <td className="py-3 text-right pr-2">
                      <span className={`text-[9px] uppercase border px-2 py-0.5 rounded-full ${getStatusBadge(diag.status)}`}>
                        {diag.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Service History Records Table */}
        <div className="liquid-glass border border-white/5 rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <h3 className="text-lg font-bold tracking-tight flex items-center gap-2 text-white">
                <Database className="w-5 h-5 text-cyan-400" />
                <span>Service History Records</span>
              </h3>
              <p className="text-xs text-white/50 mt-1">Audit log of resolved tickets, components replaced, and technical expenses.</p>
            </div>

            {/* History Search Bar */}
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-2.5 w-4 h-4 text-white/40" />
              <input
                type="text"
                placeholder="Search logs..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-zinc-900 border border-white/10 rounded-xl pl-9 pr-4 py-2 text-white placeholder-white/20 focus:outline-none focus:border-cyan-500/50 transition-all text-xs"
              />
            </div>
          </div>

          <div className="overflow-x-auto pr-1">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-white/5 text-white/40 font-mono text-[10px] uppercase tracking-wider">
                  <th className="pb-3 pl-2">Record ID</th>
                  <th className="pb-3">Date</th>
                  <th className="pb-3">Station Node</th>
                  <th className="pb-3">Reported Fault</th>
                  <th className="pb-3">Field Engineer</th>
                  <th className="pb-3">Parts Replaced</th>
                  <th className="pb-3 text-right pr-2">Total Expense</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-white/70">
                {filteredHistory.map((rec) => (
                  <tr key={rec.id} className="hover:bg-white/5 transition-all">
                    <td className="py-3 pl-2 font-mono text-white/40">{rec.id}</td>
                    <td className="py-3 font-mono">{rec.date}</td>
                    <td className="py-3 font-semibold text-white">{rec.stationName}</td>
                    <td className="py-3">{rec.issue}</td>
                    <td className="py-3">{rec.technician}</td>
                    <td className="py-3 italic text-white/50">{rec.partsReplaced}</td>
                    <td className="py-3 text-right pr-2 font-mono text-white font-semibold">₹{rec.cost.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filteredHistory.length === 0 && (
              <p className="text-center text-white/30 text-xs py-4 font-mono">No matching service history logs found.</p>
            )}
          </div>
        </div>

      </div>

      {/* COLUMN 3: Maintenance Scheduling Form & Active Schedule Queue */}
      <div className="xl:col-span-1 space-y-6">
        
        {/* Scheduler Form */}
        <div className="liquid-glass border border-white/5 rounded-2xl p-5 space-y-4">
          <h3 className="text-md font-bold text-white flex items-center gap-2">
            <Wrench className="w-4 h-4 text-purple-400" />
            <span>Schedule Maintenance</span>
          </h3>

          <form onSubmit={handleScheduleSubmit} className="space-y-4">
            <div className="space-y-1">
              <label className="text-[10px] text-white/60 font-semibold uppercase tracking-wider block">Target Node Station</label>
              <select
                value={newStation}
                onChange={(e) => setNewStation(e.target.value)}
                className="w-full bg-zinc-900 border border-white/10 rounded-xl px-4 py-2 text-white focus:outline-none focus:border-purple-500/50 transition-all text-xs"
              >
                {stationOptions.map((opt, i) => (
                  <option key={i} value={opt}>{opt}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] text-white/60 font-semibold uppercase tracking-wider block">Assign Technician</label>
              <div className="relative">
                <User className="absolute left-3 top-2 w-3.5 h-3.5 text-white/40" />
                <input
                  type="text"
                  placeholder="e.g. Siddharth Rao"
                  required
                  value={newTech}
                  onChange={(e) => setNewTech(e.target.value)}
                  className="w-full bg-zinc-900 border border-white/10 rounded-xl pl-9 pr-4 py-1.5 text-white placeholder-white/20 focus:outline-none focus:border-purple-500/50 transition-all text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] text-white/60 font-semibold uppercase tracking-wider block">Priority</label>
                <select
                  value={newPriority}
                  onChange={(e) => setNewPriority(e.target.value as any)}
                  className="w-full bg-zinc-900 border border-white/10 rounded-xl px-4 py-1.5 text-white focus:outline-none focus:border-purple-500/50 transition-all text-xs"
                >
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] text-white/60 font-semibold uppercase tracking-wider block">Service Date</label>
                <input
                  type="date"
                  required
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-1.5 text-white focus:outline-none focus:border-purple-500/50 transition-all text-xs color-scheme-dark"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] text-white/60 font-semibold uppercase tracking-wider block">Work Instructions / Notes</label>
              <textarea
                placeholder="Diagnostic failure details, parts to replace, etc."
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                rows={2}
                className="w-full bg-zinc-900 border border-white/10 rounded-xl px-4 py-2 text-white placeholder-white/20 focus:outline-none focus:border-purple-500/50 transition-all text-xs resize-none"
              />
            </div>

            <button
              type="submit"
              className="w-full bg-purple-500 hover:bg-purple-600 text-white font-bold py-2 rounded-xl transition-all duration-300 shadow-[0_4px_15px_rgba(168,85,247,0.25)] text-xs flex items-center justify-center gap-1"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Schedule Service Event</span>
            </button>
          </form>
        </div>

        {/* Scheduled Tasks Queue */}
        <div className="liquid-glass border border-white/5 rounded-2xl p-5 space-y-4">
          <h3 className="text-md font-bold text-white flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-cyan-400" />
            <span>Active Maintenance Queue</span>
          </h3>

          <div className="space-y-3 max-h-[220px] overflow-y-auto pr-1 custom-scrollbar">
            {tasks.map((task) => (
              <div 
                key={task.id}
                className="bg-black/35 border border-white/5 rounded-xl p-3.5 space-y-2 hover:border-purple-500/20 transition-all duration-300"
              >
                <div className="flex justify-between items-center">
                  <span className="text-[9px] font-bold font-mono text-zinc-400">{task.id}</span>
                  <span className={`text-[8px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${
                    task.priority === 'High' 
                      ? 'bg-red-500/10 text-zinc-200 border border-red-500/15'
                      : task.priority === 'Medium'
                      ? 'bg-amber-500/10 text-zinc-200 border border-amber-500/15'
                      : 'bg-zinc-850 text-white/40'
                  }`}>
                    {task.priority} Priority
                  </span>
                </div>

                <div>
                  <h4 className="text-xs font-bold text-white">{task.stationName}</h4>
                  <p className="text-[10px] text-white/50 mt-1 leading-snug">{task.notes}</p>
                </div>

                <div className="pt-2 border-t border-white/5 flex items-center justify-between text-[9px] font-mono text-white/40">
                  <span>Engineer: <strong className="text-white/70">{task.technician}</strong></span>
                  <span>Date: <strong className="text-white/70">{task.date}</strong></span>
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>

    </div>
  );
}
