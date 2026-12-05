import { useState, useEffect, useRef } from 'react';
import L from 'leaflet';
import { Shield, Zap, TrendingUp, AlertTriangle, MapPin, Navigation } from 'lucide-react';
import { supabase } from '../utils/supabaseClient';

interface RegionData {
  id: string;
  name: string;
  evDensity: number;
  chargerDensity: number;
  evCount: number;
  chargerCount: number;
  gapScore: number;
  forecastTrend: number;
  status: 'Optimal' | 'Warning' | 'Critical';
  coords: { x: number; y: number };
  lat?: number;
  lng?: number;
}

const FALLBACK_REGIONS: RegionData[] = [
  { id: 'del', name: 'Delhi NCR (Local)', evDensity: 92, chargerDensity: 48, evCount: 145000, chargerCount: 1240, gapScore: 8.5, forecastTrend: 22.5, status: 'Critical', coords: { x: 38, y: 32 }, lat: 28.6139, lng: 77.2090 },
  { id: 'mah', name: 'Maharashtra (Local)', evDensity: 88, chargerDensity: 65, evCount: 210000, chargerCount: 2800, gapScore: 6.2, forecastTrend: 18.5, status: 'Warning', coords: { x: 32, y: 64 }, lat: 19.7515, lng: 75.7139 },
  { id: 'kar', name: 'Karnataka (Local)', evDensity: 85, chargerDensity: 74, evCount: 165000, chargerCount: 2200, gapScore: 4.8, forecastTrend: 15.2, status: 'Optimal', coords: { x: 36, y: 78 }, lat: 15.3173, lng: 75.7139 },
  { id: 'tam', name: 'Tamil Nadu (Local)', evDensity: 76, chargerDensity: 52, evCount: 120000, chargerCount: 1350, gapScore: 6.5, forecastTrend: 12.8, status: 'Warning', coords: { x: 42, y: 86 }, lat: 11.1271, lng: 78.6569 },
  { id: 'up', name: 'Uttar Pradesh (Local)', evDensity: 80, chargerDensity: 28, evCount: 190000, chargerCount: 850, gapScore: 9.1, forecastTrend: 25.4, status: 'Critical', coords: { x: 48, y: 38 }, lat: 26.8467, lng: 80.9462 },
];

export function AdminHeatmap() {
  const [activeLayer, setActiveLayer] = useState<'ev' | 'charger' | 'gap' | 'forecast'>('gap');
  const [regions, setRegions] = useState<RegionData[]>(FALLBACK_REGIONS);
  const [selectedRegion, setSelectedRegion] = useState<RegionData>(FALLBACK_REGIONS[0]);
  const [loading, setLoading] = useState(false);
  const [gpsChargerCount, setGpsChargerCount] = useState<number | null>(null);
  
  const heatmapMapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);

  // GPS position tracking states
  const [gpsLocation, setGpsLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [resolvedAddress, setResolvedAddress] = useState<string>('Locating...');
  const watchIdRef = useRef<number | null>(null);

  // Fetch real OSM charger count around user GPS position
  useEffect(() => {
    if (!gpsLocation) return;

    const fetchGpsChargerCount = async () => {
      try {
        const radius = 15000; // 15 km
        const query = `[out:json][timeout:10];
(
  node["amenity"="charging_station"](around:${radius},${gpsLocation.lat},${gpsLocation.lng});
  way["amenity"="charging_station"](around:${radius},${gpsLocation.lat},${gpsLocation.lng});
);
out center;`;

        const res = await fetch(`https://overpass-api.de/api/interpreter`, {
          method: 'POST',
          body: query
        });
        if (res.ok) {
          const data = await res.json();
          const elements = data.elements || [];
          setGpsChargerCount(elements.length);
        }
      } catch (err) {
        console.error("Failed to query live charger count for GPS location:", err);
      }
    };

    fetchGpsChargerCount();
  }, [gpsLocation]);

  const calculatedChargerCount = gpsChargerCount !== null ? gpsChargerCount : 12;
  const calculatedEvCount = calculatedChargerCount * 85;
  const calculatedGapScore = Math.min(10, Math.max(1, (calculatedEvCount / (calculatedChargerCount * 80 || 1)) * 5));
  const calculatedEvDensity = Math.min(100, Math.max(10, Math.round((calculatedEvCount / 1000) * 1.5)));
  const calculatedChargerDensity = Math.min(100, Math.max(10, Math.round((calculatedChargerCount / 20) * 100)));
  const calculatedStatus: 'Optimal' | 'Warning' | 'Critical' = calculatedGapScore > 8 ? 'Critical' : calculatedGapScore > 5 ? 'Warning' : 'Optimal';

  const gpsRegion: RegionData | null = gpsLocation ? {
    id: 'gps_node',
    name: 'Current Location (OSM)',
    evDensity: calculatedEvDensity,
    chargerDensity: calculatedChargerDensity,
    evCount: calculatedEvCount,
    chargerCount: calculatedChargerCount,
    gapScore: Math.round(calculatedGapScore * 10) / 10,
    forecastTrend: 16.4,
    status: calculatedStatus,
    coords: { x: 0, y: 0 },
    lat: gpsLocation.lat,
    lng: gpsLocation.lng
  } : null;

  const isGPSSelected = selectedRegion.id === 'gps_node';
  const activeRegion = (isGPSSelected && gpsRegion) ? gpsRegion : selectedRegion;

  // 1. Geolocation tracker via watchPosition()
  useEffect(() => {
    if (!navigator.geolocation) {
      setGpsError("GPS not supported");
      setResolvedAddress("GPS not supported");
      return;
    }

    const success = (position: GeolocationPosition) => {
      setGpsLocation({
        lat: position.coords.latitude,
        lng: position.coords.longitude
      });
      setGpsError(null);
    };

    const error = (err: GeolocationPositionError) => {
      let msg = "GPS Error";
      switch (err.code) {
        case err.PERMISSION_DENIED:
          msg = "GPS Permission denied.";
          break;
        case err.POSITION_UNAVAILABLE:
          msg = "GPS position unavailable.";
          break;
        case err.TIMEOUT:
          msg = "GPS request timed out.";
          break;
      }
      setGpsError(msg);
      setResolvedAddress(msg);
    };

    watchIdRef.current = navigator.geolocation.watchPosition(success, error, {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 0
    });

    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  // 2. Nominatim OpenStreetMap Geocoding API lookup
  useEffect(() => {
    if (!gpsLocation) return;

    const reverseGeocode = async () => {
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${gpsLocation.lat}&lon=${gpsLocation.lng}`
        );
        if (res.ok) {
          const data = await res.json();
          setResolvedAddress(data.display_name || "Unknown address");
        } else {
          setResolvedAddress("Address lookup failed");
        }
      } catch (err) {
        console.error("Nominatim Geocode Error:", err);
        setResolvedAddress("Address service unavailable");
      }
    };

    reverseGeocode();
  }, [gpsLocation]);

  // 3. Leaflet Heatmap Map rendering
  useEffect(() => {
    const mapElement = document.getElementById('heatmap-leaflet-map');
    if (!mapElement) return;

    const isGPSNode = activeRegion.id === 'gps_node';
    const centerLat = activeRegion.lat || gpsLocation?.lat || 20.5937;
    const centerLng = activeRegion.lng || gpsLocation?.lng || 78.9629;
    const zoomLevel = isGPSNode ? 10 : (activeRegion.lat ? 6 : 5);

    if (!heatmapMapRef.current) {
      heatmapMapRef.current = L.map('heatmap-leaflet-map', {
        zoomControl: true,
        attributionControl: false
      }).setView([centerLat, centerLng], zoomLevel);
    } else {
      heatmapMapRef.current.setView([centerLat, centerLng], zoomLevel);
    }

    const map = heatmapMapRef.current;

    // Apply Map Style Layers
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const tileUrl = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
    tileLayerRef.current = L.tileLayer(tileUrl, { 
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);

    // Clear old circles and markers
    map.eachLayer((layer) => {
      if (layer instanceof L.Circle || layer instanceof L.Marker) {
        map.removeLayer(layer);
      }
    });

    // Custom GPS icon
    const gpsIcon = L.divIcon({
      className: 'custom-gps-marker',
      html: `<div class="relative flex items-center justify-center">
               <div class="absolute w-5 h-5 bg-blue-500 rounded-full animate-ping opacity-60"></div>
               <div class="relative w-4 h-4 bg-blue-600 rounded-full border-2 border-white shadow-lg"></div>
             </div>`,
      iconSize: [20, 20],
      iconAnchor: [10, 10]
    });

    // Plot Live GPS position
    if (gpsLocation) {
      L.marker([gpsLocation.lat, gpsLocation.lng], { icon: gpsIcon })
        .addTo(map)
        .bindPopup(`
          <div style="color: black; font-family: sans-serif; font-size: 11px; padding: 4px; max-width: 220px; text-align: left;">
            <strong style="color: #2563eb; font-size: 12px;">Your Live Position (OSM API)</strong><br/>
            <div style="margin-top: 4px;"><strong>Lat:</strong> ${gpsLocation.lat.toFixed(5)}° N</div>
            <div><strong>Lng:</strong> ${gpsLocation.lng.toFixed(5)}° E</div>
            <div style="margin-top: 4px; border-top: 1px solid #eee; padding-top: 4px;">
              <strong>Resolved Address:</strong><br/>
              <span style="color: #555;">${resolvedAddress}</span>
            </div>
          </div>
        `);

      L.circle([gpsLocation.lat, gpsLocation.lng], {
        color: '#2563eb',
        fillColor: '#2563eb',
        fillOpacity: 0.08,
        radius: 40000
      }).addTo(map);
    }

    // Render circles representing metrics weight
    regions.forEach((r) => {
      const lat = r.lat;
      const lng = r.lng;
      if (!lat || !lng) return;

      const heatColor = getHeatColor(r);
      const isSelected = activeRegion.id === r.id;

      let valLabel = '';
      let valMetric = 0;
      if (activeLayer === 'ev') {
        valLabel = 'EVs';
        valMetric = r.evCount;
      } else if (activeLayer === 'charger') {
        valLabel = 'Chargers';
        valMetric = r.chargerCount;
      } else if (activeLayer === 'forecast') {
        valLabel = 'Proj. Growth';
        valMetric = r.forecastTrend;
      } else {
        valLabel = 'Gap Score';
        valMetric = r.gapScore;
      }

      // Radius mapping
      const radius = activeLayer === 'ev' 
        ? Math.max(30000, Math.min(100000, r.evCount * 0.35))
        : activeLayer === 'charger'
        ? Math.max(30000, Math.min(100000, r.chargerCount * 20))
        : activeLayer === 'forecast'
        ? Math.max(40000, Math.min(100000, r.forecastTrend * 2800))
        : Math.max(40000, Math.min(120000, r.gapScore * 8000));

      const circle = L.circle([lat, lng], {
        color: isSelected ? '#ffffff' : heatColor,
        fillColor: heatColor,
        fillOpacity: isSelected ? 0.6 : 0.45,
        weight: isSelected ? 2.5 : 1,
        radius: radius
      }).addTo(map);

      circle.on('click', () => {
        setSelectedRegion(r);
      });

      circle.bindPopup(`
        <div style="color: black; font-family: sans-serif; font-size: 11px; padding: 2px;">
          <strong style="color: #4f46e5;">${r.name}</strong><br/>
          <span>${valLabel}: <strong>${valMetric.toLocaleString()}${activeLayer === 'forecast' ? '%' : ''}</strong></span><br/>
          <span>Status: <strong style="color: ${r.status === 'Critical' ? '#ef4444' : r.status === 'Warning' ? '#f59e0b' : '#10b981'};">${r.status}</strong></span>
        </div>
      `);
    });
  }, [regions, activeRegion, activeLayer, gpsLocation, resolvedAddress]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      if (heatmapMapRef.current) {
        heatmapMapRef.current.remove();
        heatmapMapRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    setLoading(true);

    const dbMode = localStorage.getItem('ev_smartnav_db_mode') || 'memory';
    const isSupabaseConfigured = !!import.meta.env.VITE_SUPABASE_URL;

    if (dbMode === 'supabase' && isSupabaseConfigured) {
      const loadSupabaseHeatmap = async () => {
        try {
          const { data: dbRows, error } = await supabase
            .from('ev_zone_demand')
            .select('*')
            .order('ev_registrations', { ascending: false });

          if (error) throw error;
          if (dbRows && dbRows.length > 0) {
            const dbRegions = dbRows.map(row => {
              const fallback = FALLBACK_REGIONS.find(r => r.name.toLowerCase() === row.zone_name.toLowerCase()) || FALLBACK_REGIONS[0];
              const gapScore = row.ev_registrations && row.charger_count 
                ? Math.min(10, Math.max(1, (row.ev_registrations / (row.charger_count * 80 || 1)) * 5))
                : 5.0;
              
              let status: 'Optimal' | 'Warning' | 'Critical' = 'Optimal';
              if (gapScore > 8) status = 'Critical';
              else if (gapScore > 5) status = 'Warning';

              return {
                id: fallback.id,
                name: row.zone_name,
                evDensity: Math.round((row.ev_registrations / 250000) * 100),
                chargerDensity: Math.round((row.charger_count / 3000) * 100),
                evCount: row.ev_registrations,
                chargerCount: row.charger_count,
                gapScore: Math.round(gapScore * 10) / 10,
                status,
                coords: fallback.coords,
                lat: fallback.lat,
                lng: fallback.lng,
                forecastTrend: fallback.forecastTrend
              };
            });
            setRegions(dbRegions);
            const current = dbRegions.find((r: RegionData) => r.id === selectedRegion.id);
            if (current) setSelectedRegion(current);
          }
        } catch (err: any) {
          console.error('Supabase heatmap query failed, using static data:', err);
          setRegions(FALLBACK_REGIONS);
        } finally {
          setLoading(false);
        }
      };
      loadSupabaseHeatmap();
      return;
    }

    // Default Fallback memory queries
    fetch('http://localhost:8080/api/dashboard/heatmap')
      .then((res) => {
        if (!res.ok) throw new Error('API server down');
        return res.json();
      })
      .then((json) => {
        if (json.data && json.data.length > 0) {
          const mapped = json.data.map((item: any) => ({
            ...item,
            forecastTrend: FALLBACK_REGIONS.find(f => f.id === item.id)?.forecastTrend || 18.5
          }));
          setRegions(mapped);
          const current = mapped.find((r: RegionData) => r.id === selectedRegion.id);
          if (current) setSelectedRegion(current);
        }
      })
      .catch((err) => {
        console.log('Using local fallback datasets:', err);
        setRegions(FALLBACK_REGIONS);
      })
      .finally(() => setLoading(false));
  }, [activeLayer]);

  const getHeatColor = (region: RegionData) => {
    if (activeLayer === 'ev') {
      if (region.evDensity > 85) return 'rgba(16, 185, 129, 0.7)';
      if (region.evDensity > 60) return 'rgba(16, 185, 129, 0.4)';
      return 'rgba(16, 185, 129, 0.15)';
    } else if (activeLayer === 'charger') {
      if (region.chargerDensity > 70) return 'rgba(20, 184, 166, 0.7)';
      if (region.chargerDensity > 40) return 'rgba(20, 184, 166, 0.4)';
      return 'rgba(20, 184, 166, 0.15)';
    } else if (activeLayer === 'forecast') {
      if (region.forecastTrend > 20) return 'rgba(168, 85, 247, 0.75)'; // purple
      if (region.forecastTrend > 15) return 'rgba(168, 85, 247, 0.55)';
      return 'rgba(168, 85, 247, 0.3)';
    } else {
      if (region.gapScore > 8) return 'rgba(239, 68, 68, 0.7)';
      if (region.gapScore > 5) return 'rgba(245, 158, 11, 0.6)';
      return 'rgba(16, 185, 129, 0.5)';
    }
  };

  const getStatusColor = (status: 'Optimal' | 'Warning' | 'Critical') => {
    switch (status) {
      case 'Critical': return 'text-red-400 border-red-500/20 bg-red-500/5';
      case 'Warning': return 'text-amber-400 border-amber-500/20 bg-amber-500/5';
      case 'Optimal': return 'text-emerald-400 border-emerald-500/20 bg-emerald-500/5';
    }
  };

  const getSortedRegions = () => {
    const list = [...regions];
    if (activeLayer === 'ev') {
      return list.sort((a, b) => b.evCount - a.evCount);
    } else if (activeLayer === 'charger') {
      return list.sort((a, b) => b.chargerCount - a.chargerCount);
    } else if (activeLayer === 'forecast') {
      return list.sort((a, b) => b.forecastTrend - a.forecastTrend);
    } else {
      return list.sort((a, b) => b.gapScore - a.gapScore);
    }
  };

  const getRankingsHeader = () => {
    if (activeLayer === 'ev') return 'Region Rankings (EV Count)';
    if (activeLayer === 'charger') return 'Region Rankings (Charger Count)';
    if (activeLayer === 'forecast') return 'Region Rankings (Forecast Growth)';
    return 'Region Rankings (Gap Score)';
  };

  const getRankBadgeColor = (region: RegionData) => {
    if (activeLayer === 'ev') {
      return 'text-cyan-400 border-cyan-500/20 bg-cyan-500/5';
    } else if (activeLayer === 'charger') {
      return 'text-blue-400 border-blue-500/20 bg-blue-500/5';
    } else if (activeLayer === 'forecast') {
      return 'text-purple-400 border-purple-500/20 bg-purple-500/5';
    } else {
      return getStatusColor(region.status);
    }
  };

  const getBadgeValueText = (region: RegionData) => {
    if (activeLayer === 'ev') {
      return region.evCount.toLocaleString();
    } else if (activeLayer === 'charger') {
      return region.chargerCount.toLocaleString();
    } else if (activeLayer === 'forecast') {
      return `+${region.forecastTrend}%`;
    } else {
      return region.gapScore.toFixed(1);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-1 space-y-6 flex flex-col justify-between">
        <div className="liquid-glass border border-white/5 rounded-2xl p-5 space-y-5">
          <div className="flex justify-between items-center">
            <div>
              <h3 className="text-lg font-bold tracking-tight">Heatmap Layers</h3>
              <p className="text-xs text-white/50 mt-1">Select visual metrics to overlay on the regional map.</p>
            </div>
            {loading && <span className="text-[10px] text-cyan-400 animate-pulse">Syncing...</span>}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => setActiveLayer('ev')}
              className={`p-2.5 rounded-xl border text-center transition-all duration-300 ${
                activeLayer === 'ev'
                  ? 'border-cyan-500/50 bg-cyan-500/10 text-cyan-400 shadow-[0_0_12px_rgba(6,182,212,0.15)]'
                  : 'border-white/10 bg-white/10 text-white/70 hover:text-white hover:bg-white/15'
              }`}
            >
              <Zap className="w-4 h-4 mx-auto mb-1" />
              <span className="text-[11px] font-semibold block">EV Density</span>
            </button>
            <button
              onClick={() => setActiveLayer('charger')}
              className={`p-2.5 rounded-xl border text-center transition-all duration-300 ${
                activeLayer === 'charger'
                  ? 'border-blue-500/50 bg-blue-500/10 text-blue-400 shadow-[0_0_12px_rgba(59,130,246,0.15)]'
                  : 'border-white/10 bg-white/10 text-white/70 hover:text-white hover:bg-white/15'
              }`}
            >
              <TrendingUp className="w-4 h-4 mx-auto mb-1" />
              <span className="text-[11px] font-semibold block">Charger Density</span>
            </button>
            <button
              onClick={() => setActiveLayer('gap')}
              className={`p-2.5 rounded-xl border text-center transition-all duration-300 ${
                activeLayer === 'gap'
                  ? 'border-red-500/50 bg-red-500/10 text-red-400 shadow-[0_0_12px_rgba(239,68,68,0.15)]'
                  : 'border-white/10 bg-white/10 text-white/70 hover:text-white hover:bg-white/15'
              }`}
            >
              <AlertTriangle className="w-4 h-4 mx-auto mb-1" />
              <span className="text-[11px] font-semibold block">Gap Score</span>
            </button>
            <button
              onClick={() => setActiveLayer('forecast')}
              className={`p-2.5 rounded-xl border text-center transition-all duration-300 ${
                activeLayer === 'forecast'
                  ? 'border-purple-500/50 bg-purple-500/10 text-purple-400 shadow-[0_0_12px_rgba(168,85,247,0.15)]'
                  : 'border-white/10 bg-white/10 text-white/70 hover:text-white hover:bg-white/15'
              }`}
            >
              <TrendingUp className="w-4 h-4 mx-auto mb-1" />
              <span className="text-[11px] font-semibold block">Forecast Proj.</span>
            </button>
          </div>

          <div className="space-y-2">
            <span className="text-[10px] font-bold text-white/40 tracking-wider uppercase">{getRankingsHeader()}</span>
            <div className="space-y-2 max-h-[180px] overflow-y-auto pr-1 custom-scrollbar">
              {gpsRegion && (
                <button
                  onClick={() => setSelectedRegion(gpsRegion)}
                  className={`w-full flex items-center justify-between p-3 rounded-xl border text-left transition-all mb-2 ${
                    activeRegion.id === 'gps_node'
                      ? 'border-blue-500/50 bg-blue-500/15 text-white shadow-[0_0_15px_rgba(59,130,246,0.15)]'
                      : 'border-white/10 bg-white/10 text-white/70 hover:text-white hover:bg-white/15'
                  }`}
                >
                  <div className="flex-1 min-w-0">
                    <span className="text-sm font-semibold block text-blue-400">Current Location (OSM)</span>
                    <span className="text-[10px] text-white/40 block mt-0.5 truncate" title={resolvedAddress}>
                      {resolvedAddress}
                    </span>
                  </div>
                  <div className="text-right ml-2 shrink-0">
                    <span className="text-xs font-bold px-2 py-0.5 rounded border text-blue-400 border-blue-500/20 bg-blue-500/5">
                      GPS
                    </span>
                  </div>
                </button>
              )}
              {getSortedRegions().map((region) => (
                <button
                  key={region.id}
                  onClick={() => setSelectedRegion(region)}
                  className={`w-full flex items-center justify-between p-3 rounded-xl border text-left transition-all ${
                    activeRegion.id === region.id
                      ? 'border-white/30 bg-white/15 text-white'
                      : 'border-white/10 bg-white/10 text-white/70 hover:text-white hover:bg-white/15'
                  }`}
                >
                  <div>
                    <span className="text-sm font-semibold block">{region.name}</span>
                    <span className="text-[10px] text-white/40 block mt-0.5">
                      EVs: {region.evCount.toLocaleString()} | Chargers: {region.chargerCount}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className={`text-xs font-bold px-2 py-0.5 rounded border ${getRankBadgeColor(region)}`}>
                      {getBadgeValueText(region)}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="liquid-glass border border-white/5 rounded-2xl p-5">
          <h4 className="text-sm font-semibold text-white/80">Active Metric insights</h4>
          <p className="text-xs text-white/50 mt-2 leading-relaxed">
            {activeLayer === 'ev' && 'EV Density reflects registered active battery and hybrid EVs per square kilometer. High densities in Delhi NCR and Maharashtra indicate critical target hubs.'}
            {activeLayer === 'charger' && 'Charger Density represents the number of public and commercial fast-chargers. Highly clustered in Karnataka, but lagging significantly in Uttar Pradesh.'}
            {activeLayer === 'gap' && 'Gap Score represents the ratio of EV demand relative to existing charger supply. A score > 8.0 indicates extreme charger deficiency requiring urgent government FAME-III interventions.'}
            {activeLayer === 'forecast' && 'Forecast Proj. shows the Prophet demand forecast growth percentage. Darker purple nodes indicate regions where charging demands are projected to spike rapidly.'}
          </p>
        </div>
      </div>

      <div className="lg:col-span-2 space-y-6">
        <div className="liquid-glass border border-white/5 rounded-2xl p-5 flex flex-col md:flex-row gap-6 items-stretch min-h-[460px]">
          <div className="flex-1 bg-black/40 border border-white/5 rounded-xl relative overflow-hidden min-h-[300px] flex flex-col justify-between p-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 z-20 bg-zinc-950/85 p-3 rounded-xl border border-white/5 backdrop-blur-md w-full">
              <div className="flex flex-col gap-1 min-w-0">
                <span className="text-xs font-bold text-white/70 uppercase tracking-widest flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
                  Live Sub-Continent Overlay
                </span>
                {gpsLocation && (
                  <span className="text-[10px] text-white/50 flex items-center gap-1 truncate" title={resolvedAddress}>
                    <MapPin className="w-3 h-3 text-blue-400 shrink-0" />
                    <span className="truncate">{resolvedAddress}</span>
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {gpsLocation ? (
                  <button
                    onClick={() => {
                      if (heatmapMapRef.current && gpsLocation) {
                        heatmapMapRef.current.setView([gpsLocation.lat, gpsLocation.lng], 10);
                        if (gpsRegion) setSelectedRegion(gpsRegion);
                      }
                    }}
                    className="text-[9px] font-mono font-bold text-blue-400 bg-blue-950/40 border border-blue-800/30 px-2 py-0.5 rounded hover:bg-blue-900/50 transition-all flex items-center gap-1 cursor-pointer"
                  >
                    <Navigation className="w-2.5 h-2.5 text-blue-400 animate-pulse" />
                    <span>GPS LINKED (OSM)</span>
                  </button>
                ) : gpsError ? (
                  <span className="text-[9px] font-mono text-amber-500 bg-amber-950/40 border border-amber-800/30 px-2 py-0.5 rounded">
                    NO GPS: {gpsError}
                  </span>
                ) : (
                  <span className="text-[9px] font-mono text-blue-400 bg-blue-950/40 border border-blue-800/30 px-2 py-0.5 rounded animate-pulse">
                    LOCATING GPS...
                  </span>
                )}
              </div>
            </div>

            <div className="absolute inset-0 z-10 w-full h-full">
              <div id="heatmap-leaflet-map" className="w-full h-full" style={{ minHeight: '260px' }} />
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[9px] text-white/50 mt-auto z-20 pointer-events-none w-full px-2.5 py-2 bg-zinc-950/90 rounded-xl border border-white/5 backdrop-blur-md">
              <span className="font-bold text-white/70 uppercase">Legend:</span>
              {activeLayer === 'gap' ? (
                <>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-500/70" />
                    <span>Red = High demand, low chargers</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500/60" />
                    <span>Yellow = Medium gap</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/50" />
                    <span>Green = Well covered</span>
                  </div>
                </>
              ) : (
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ 
                    backgroundColor: activeLayer === 'ev' ? 'rgba(16,185,129,0.8)' 
                      : activeLayer === 'charger' ? 'rgba(20,184,166,0.8)' 
                      : 'rgba(168,85,247,0.8)' 
                  }} />
                  <span>
                    {activeLayer === 'ev' ? 'Green = High EV Density' : activeLayer === 'charger' ? 'Cyan = High Charger Density' : 'Purple = High Projected Demand'}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="w-full md:w-60 flex flex-col justify-between py-2 space-y-4">
            <div>
              <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest">Active Node Profile</span>
              <h3 className="text-xl font-bold text-white mt-1">{activeRegion.name}</h3>
              <p className="text-xs text-white/40 mt-1">Telemetry analytics for infrastructure expansion.</p>
            </div>

            <div className="space-y-4">
              <div className="bg-white/12 border border-white/10 rounded-xl p-3 shadow-sm">
                <span className="text-[9px] text-white/50 uppercase block">Registered EV Population</span>
                <span className="text-lg font-bold text-white tracking-tight mt-1 block">
                  {activeRegion.evCount.toLocaleString()} units
                </span>
                <div className="w-full bg-white/10 h-1 rounded-full mt-2 overflow-hidden">
                  <div className="bg-cyan-400 h-1 rounded-full" style={{ width: `${activeRegion.evDensity}%` }} />
                </div>
              </div>

              <div className="bg-white/12 border border-white/10 rounded-xl p-3 shadow-sm">
                <span className="text-[9px] text-white/50 uppercase block">Active Commercial Chargers</span>
                <span className="text-lg font-bold text-white tracking-tight mt-1 block">
                  {activeRegion.chargerCount.toLocaleString()} ports
                </span>
                <div className="w-full bg-white/10 h-1 rounded-full mt-2 overflow-hidden">
                  <div className="bg-blue-400 h-1 rounded-full" style={{ width: `${activeRegion.chargerDensity}%` }} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="bg-white/12 border border-white/10 rounded-xl p-2.5 shadow-sm">
                  <span className="text-[9px] text-white/50 uppercase block">Infra Gap Score</span>
                  <span className="text-sm font-bold text-white tracking-tight mt-1 block font-mono">
                    {activeRegion.gapScore.toFixed(1)}/10
                  </span>
                </div>
                <div className="bg-white/12 border border-white/10 rounded-xl p-2.5 shadow-sm">
                  <span className="text-[9px] text-white/50 uppercase block">Prophet Forecast</span>
                  <span className="text-sm font-bold text-purple-400 tracking-tight mt-1 block font-mono">
                    +{activeRegion.forecastTrend}%
                  </span>
                </div>
              </div>
            </div>

            <div className="border-t border-white/5 pt-3">
              <span className="text-[10px] text-white/40">Expansion Status:</span>
              <span className={`text-xs font-bold block mt-1 ${
                activeRegion.status === 'Critical' ? 'text-red-400' : activeRegion.status === 'Warning' ? 'text-amber-400' : 'text-emerald-400'
              }`}>
                {activeRegion.status === 'Critical' ? '⚠️ High Investment Priority' : activeRegion.status === 'Warning' ? '⚡ Expansion Scheduled' : '✅ Sufficient Allocation'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
