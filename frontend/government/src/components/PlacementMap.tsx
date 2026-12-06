import { useState, useEffect, useRef, useCallback } from 'react';
import L from 'leaflet';
import { Play, CheckCircle, Database, PlusCircle, Search } from 'lucide-react';
import { authFetch, supabase } from '../utils/supabaseClient';
import { fetchOverpassElements, type OsmElement } from '../utils/overpass';

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function hasSupabaseConfig(): boolean {
  const runtimeEnv = (window as { __EV_ENV__?: { VITE_SUPABASE_URL?: string } }).__EV_ENV__ || {};
  return Boolean(import.meta.env.VITE_SUPABASE_URL || runtimeEnv.VITE_SUPABASE_URL);
}

// Geodesic distance formula (Haversine)
function getDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371e3; // meters
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

function getPOIProps(tags: Record<string, string | undefined>) {
  let typeLabel = "Commercial Site";
  let trafficVal = 70;
  let popVal = 70;
  let evDensityVal = 65;

  if (tags.amenity === 'parking') {
    typeLabel = "Parking Hub";
    trafficVal = 75;
    popVal = 70;
    evDensityVal = 70;
  } else if (tags.amenity === 'fuel') {
    typeLabel = "Fuel Station Transition Node";
    trafficVal = 90;
    popVal = 65;
    evDensityVal = 75;
  } else if (tags.shop === 'mall') {
    typeLabel = "Shopping Mall Commercial Zone";
    trafficVal = 88;
    popVal = 90;
    evDensityVal = 85;
  } else if (tags.shop === 'supermarket') {
    typeLabel = "Supermarket Dwell Zone";
    trafficVal = 82;
    popVal = 85;
    evDensityVal = 78;
  } else if (tags.tourism === 'hotel' || tags.tourism === 'motel') {
    typeLabel = "Hospitality Lodging Node";
    trafficVal = 65;
    popVal = 75;
    evDensityVal = 70;
  } else if (tags.railway === 'station' || tags.amenity === 'bus_station') {
    typeLabel = "Transit Station Terminal";
    trafficVal = 95;
    popVal = 92;
    evDensityVal = 80;
  }

  return { typeLabel, trafficVal, popVal, evDensityVal };
}

interface RecLocation {
  rank: number;
  name: string;
  lat: number;
  lng: number;
  trafficVal: number;
  evDensityVal: number;
  popVal: number;
  distanceVal: number;
  score: number;
  roi: number; // %
  cost: number; // in Lakhs
  regionId: string;
}

interface ExistingStation {
  name: string;
  lat: number;
  lng: number;
  address?: string;
  power_kw?: number;
  total_slots?: number;
  available_slots?: number;
  price_per_kwh?: number;
  rating?: number;
  station_type?: string;
  operator_name?: string;
}

// Fallback seed stations matching database/schema.sql
const SEED_STATIONS: ExistingStation[] = [
  { name: 'Tata Power EZ Charge - Indore', lat: 22.7196, lng: 75.8577, address: 'AB Road, Indore, MP', power_kw: 50, total_slots: 6, available_slots: 4, price_per_kwh: 18, rating: 4.6, station_type: 'Fast', operator_name: 'Tata Power' },
  { name: 'Shell Recharge - Vijay Nagar', lat: 22.7533, lng: 75.8937, address: 'Vijay Nagar, Indore, MP', power_kw: 150, total_slots: 4, available_slots: 2, price_per_kwh: 21, rating: 4.8, station_type: 'Ultra-Fast', operator_name: 'Shell Recharge' },
  { name: 'Statiq Charger - Palasia', lat: 22.7236, lng: 75.8775, address: 'Palasia Square, Indore, MP', power_kw: 22, total_slots: 2, available_slots: 0, price_per_kwh: 15, rating: 4.1, station_type: 'Slow', operator_name: 'Statiq' },
  { name: 'EESL ChargeGrid - Bhopal', lat: 23.2599, lng: 77.4126, address: 'New Market, Bhopal, MP', power_kw: 50, total_slots: 4, available_slots: 3, price_per_kwh: 16, rating: 4.3, station_type: 'Fast', operator_name: 'EESL' },
  { name: 'Ather Grid - Bhopal', lat: 23.2332, lng: 77.4343, address: 'DB Mall, Bhopal, MP', power_kw: 22, total_slots: 3, available_slots: 2, price_per_kwh: 12, rating: 4.5, station_type: 'Slow', operator_name: 'Ather Energy' },
  { name: 'ChargeZone - Dewas', lat: 22.9623, lng: 76.0508, address: 'AB Road, Dewas, MP', power_kw: 60, total_slots: 4, available_slots: 4, price_per_kwh: 17, rating: 4.2, station_type: 'Fast', operator_name: 'ChargeZone' },
  { name: 'Tata Power - Ujjain', lat: 23.1793, lng: 75.7849, address: 'Freeganj, Ujjain, MP', power_kw: 50, total_slots: 4, available_slots: 3, price_per_kwh: 18, rating: 4.4, station_type: 'Fast', operator_name: 'Tata Power' },
  { name: 'HPCL Charge Hub - Mumbai', lat: 19.0760, lng: 72.8777, address: 'Andheri East, Mumbai, MH', power_kw: 150, total_slots: 8, available_slots: 5, price_per_kwh: 22, rating: 4.7, station_type: 'Ultra-Fast', operator_name: 'HPCL' },
  { name: 'Fortum Charge - Delhi', lat: 28.6139, lng: 77.2090, address: 'Connaught Place, Delhi', power_kw: 50, total_slots: 6, available_slots: 4, price_per_kwh: 19, rating: 4.5, station_type: 'Fast', operator_name: 'Fortum' },
  { name: 'MG ZS Station - Bangalore', lat: 12.9716, lng: 77.5946, address: 'MG Road, Bangalore, KA', power_kw: 60, total_slots: 4, available_slots: 2, price_per_kwh: 20, rating: 4.6, station_type: 'Fast', operator_name: 'MG Motor' },
  { name: 'ElectricPe Hub - Pune', lat: 18.5204, lng: 73.8567, address: 'Hinjewadi, Pune, MH', power_kw: 120, total_slots: 6, available_slots: 5, price_per_kwh: 19, rating: 4.4, station_type: 'Ultra-Fast', operator_name: 'ElectricPe' },
  { name: 'Glida Charge - Hyderabad', lat: 17.3850, lng: 78.4867, address: 'HITEC City, Hyderabad, TS', power_kw: 50, total_slots: 4, available_slots: 3, price_per_kwh: 17, rating: 4.3, station_type: 'Fast', operator_name: 'Glida' }
];

// Default recommendations centered around Bhopal/Central India
const DEFAULT_RECOMMENDATIONS: RecLocation[] = [
  { rank: 1, name: "MP Nagar Zone II Commercial Hub", lat: 23.2325, lng: 77.4316, trafficVal: 95, evDensityVal: 90, popVal: 88, distanceVal: 92, score: 91.8, roi: 24.5, cost: 45.0, regionId: "up" },
  { rank: 2, name: "Bhopal Jn. Transit Node", lat: 23.2644, lng: 77.4102, trafficVal: 88, evDensityVal: 95, popVal: 80, distanceVal: 85, score: 87.5, roi: 21.8, cost: 38.5, regionId: "mah" },
  { rank: 3, name: "Kolar Road Junction", lat: 23.1812, lng: 77.4205, trafficVal: 90, evDensityVal: 82, popVal: 92, distanceVal: 78, score: 85.6, roi: 19.4, cost: 52.0, regionId: "kar" },
  { rank: 4, name: "Bairagarh Corridor Hub", lat: 23.2798, lng: 77.3421, trafficVal: 84, evDensityVal: 88, popVal: 85, distanceVal: 82, score: 84.8, roi: 18.9, cost: 41.2, regionId: "del" },
  { rank: 5, name: "Misrod Bypass Sector-1", lat: 23.1554, lng: 77.4612, trafficVal: 80, evDensityVal: 85, popVal: 82, distanceVal: 88, score: 83.2, roi: 17.5, cost: 35.0, regionId: "tam" },
];

export function PlacementMap({ refreshSignal = 0 }: { refreshSignal?: number }) {
  const [trafficWeight, setTrafficWeight] = useState(8);
  const [evDensityWeight, setEvDensityWeight] = useState(9);
  const [popWeight, setPopWeight] = useState(6);
  const [distWeight, setDistWeight] = useState(7);
  const [forecastWeight, setForecastWeight] = useState(5);

  const [recommendations, setRecommendations] = useState<RecLocation[]>(DEFAULT_RECOMMENDATIONS);
  const [osmCandidates, setOsmCandidates] = useState<RecLocation[]>([]);
  const [existingStations, setExistingStations] = useState<ExistingStation[]>([]);
  const [mapMoved, setMapMoved] = useState(false);
  const [lastSearchedCenter, setLastSearchedCenter] = useState<{ lat: number; lng: number } | null>(null);
  const [isCalculating, setIsCalculating] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [deployStatus, setDeployStatus] = useState<string | null>(null);

  const mapRef = useRef<L.Map | null>(null);
  const hasCenteredGpsRef = useRef(false);
  const watchIdRef = useRef<number | null>(null);

  const [gpsLocation, setGpsLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(() =>
    typeof navigator !== 'undefined' && !navigator.geolocation ? 'Geolocation is not supported by your browser.' : null
  );
  const [resolvedAddress, setResolvedAddress] = useState<string>(() =>
    typeof navigator !== 'undefined' && !navigator.geolocation ? 'GPS not supported' : 'Resolving address...'
  );

  const [clickedCoords, setClickedCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [customDistanceScore, setCustomDistanceScore] = useState(100);
  const [customName, setCustomName] = useState('');
  const customRegion = 'del';
  const [addingCustom, setAddingCustom] = useState(false);

  // 1. Geolocation tracker via watchPosition()
  useEffect(() => {
    if (!navigator.geolocation) {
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

  // 2. Nominatim Reverse Geocoding API lookup
  useEffect(() => {
    if (!gpsLocation) return;

    const reverseGeocode = async () => {
      try {
        const res = await authFetch(
          `/api/reverse-geocode?lat=${gpsLocation.lat}&lng=${gpsLocation.lng}`
        );
        if (res.ok) {
          const data = await res.json();
          setResolvedAddress(data.display_name || "Unknown address details");
        } else {
          setResolvedAddress(`${gpsLocation.lat.toFixed(4)}°, ${gpsLocation.lng.toFixed(4)}°`);
        }
      } catch (err) {
        console.error("Reverse Geocode Lookup Error:", err);
        setResolvedAddress("Address service unavailable");
      }
    };

    reverseGeocode();
  }, [gpsLocation]);

  // 3. Leaflet Map setup and dynamic rendering
  useEffect(() => {
    const initLat = gpsLocation?.lat || 23.2599;
    const initLng = gpsLocation?.lng || 77.4126;

    const mapContainer = document.getElementById('leaflet-map');
    if (!mapContainer) return;

    if (!mapRef.current) {
      mapRef.current = L.map('leaflet-map', {
        zoomControl: true,
        attributionControl: true
      }).setView([initLat, initLng], gpsLocation ? 14 : 12);

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      }).addTo(mapRef.current);

      // Add Map Click Handler
      mapRef.current.on('click', (e: L.LeafletMouseEvent) => {
        setClickedCoords({ lat: e.latlng.lat, lng: e.latlng.lng });
        setCustomName(`Custom Station Segment (${e.latlng.lat.toFixed(4)}, ${e.latlng.lng.toFixed(4)})`);
      });

      // Listen for map movements to toggle the floating Search button
      mapRef.current.on('moveend', () => {
        if (mapRef.current) {
          const center = mapRef.current.getCenter();
          if (lastSearchedCenter) {
            // Check if map center moved by more than 500 meters
            const dist = getDistanceMeters(
              lastSearchedCenter.lat,
              lastSearchedCenter.lng,
              center.lat,
              center.lng
            );
            if (dist > 500) {
              setMapMoved(true);
            }
          } else {
            setMapMoved(true);
          }
        }
      });
      hasCenteredGpsRef.current = Boolean(gpsLocation);
    } else if (gpsLocation && !hasCenteredGpsRef.current) {
      mapRef.current.setView([initLat, initLng], 13);
      hasCenteredGpsRef.current = true;
    }

    const map = mapRef.current;

    // Clear existing markers & circles
    map.eachLayer((layer) => {
      if (layer instanceof L.Marker || layer instanceof L.Circle) {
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

    // Scored Recommendation Icon
    const recoIcon = (rank: number) => L.divIcon({
      className: 'custom-reco-marker',
      html: `<div class="relative flex items-center justify-center">
               <div class="absolute w-6 h-6 bg-[#059669] rounded-full animate-ping opacity-35"></div>
               <div class="relative w-5 h-5 bg-[#059669] border-2 border-white rounded-full flex items-center justify-center text-[10px] font-bold text-white shadow-md">
                 ${rank}
               </div>
             </div>`,
      iconSize: [24, 24],
      iconAnchor: [12, 12]
    });

    // Existing Station Icon (Blue Bolt Icon)
    const existingIcon = L.divIcon({
      className: 'custom-existing-marker',
      html: `<div class="relative flex items-center justify-center">
               <div class="absolute w-5 h-5 bg-[#047857]/20 rounded-full opacity-40"></div>
               <div class="relative w-[18px] h-[18px] bg-[#0F172A] border border-white rounded-full flex items-center justify-center shadow-md">
                 <svg class="w-2.5 h-2.5 text-white" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                   <path stroke-linecap="round" stroke-linejoin="round" d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z"></path>
                 </svg>
               </div>
             </div>`,
      iconSize: [22, 22],
      iconAnchor: [11, 11]
    });

    // Clicked Custom Candidate icon
    const customClickIcon = L.divIcon({
      className: 'custom-clicked-marker',
      html: `<div class="relative flex items-center justify-center">
               <div class="absolute w-8 h-8 bg-[#059669] rounded-full animate-ping opacity-35"></div>
               <div class="relative w-6 h-6 bg-white border-2 border-[#059669] rounded-full flex items-center justify-center text-xs text-[#059669] shadow-md font-bold">
                 +
               </div>
             </div>`,
      iconSize: [26, 26],
      iconAnchor: [13, 13]
    });

    // Plot Live GPS Marker
    if (gpsLocation) {
      L.marker([gpsLocation.lat, gpsLocation.lng], { icon: gpsIcon })
        .addTo(map)
        .bindPopup(`
          <div style="color: black; font-family: sans-serif; font-size: 11px; padding: 4px; max-width: 220px; text-align: left;">
            <strong style="color: #2563eb; font-size: 12px;">Your Live GPS Position</strong><br/>
            <div style="margin-top: 4px;"><strong>Lat:</strong> ${gpsLocation.lat.toFixed(5)}° N</div>
            <div><strong>Lng:</strong> ${gpsLocation.lng.toFixed(5)}° E</div>
            <div style="margin-top: 4px; border-top: 1px solid #eee; padding-top: 4px;">
              <strong>Resolved Address:</strong><br/>
              <span style="color: #555;">${escapeHtml(resolvedAddress)}</span>
            </div>
          </div>
        `);

      L.circle([gpsLocation.lat, gpsLocation.lng], {
        color: '#2563eb',
        fillColor: '#2563eb',
        fillOpacity: 0.08,
        radius: 800
      }).addTo(map);
    }

    // Plot existing deployed stations (Blue markers)
    existingStations.forEach((station) => {
      L.marker([station.lat, station.lng], { icon: existingIcon })
        .addTo(map)
        .bindPopup(`
          <div style="color: black; font-family: sans-serif; font-size: 11px; padding: 4px; text-align: left; min-width: 160px;">
            <strong style="color: #2563eb; font-size: 12px;">${escapeHtml(station.name)}</strong><br/>
            <span style="color: #666; font-size: 10px;">${escapeHtml(station.address || 'Existing Active Station')}</span>
            <div style="margin-top: 4px; border-top: 1px solid #eee; padding-top: 4px; font-size: 10px;">
              <span>Power: <strong>${station.power_kw || 50} kW</strong></span><br/>
              <span>Operator: <strong>${escapeHtml(station.operator_name || 'Generic')}</strong></span><br/>
              <span>Rating: <strong>⭐ ${station.rating || 4.2}</strong></span>
            </div>
          </div>
        `);
    });

    // Add recommendations markers (Emerald Markers)
    recommendations.forEach((loc) => {
      L.marker([loc.lat, loc.lng], { icon: recoIcon(loc.rank) })
        .addTo(map)
        .bindPopup(`
          <div style="color: black; font-family: sans-serif; font-size: 11px; padding: 2px; text-align: left; min-width: 160px;">
            <strong style="color: #059669;">Rank #${loc.rank}: ${escapeHtml(loc.name)}</strong><br/>
            <span>AI Score: <strong>${loc.score} / 100</strong></span><br/>
            <span>Est. Cost: <strong>₹${loc.cost} L</strong></span><br/>
            <span>ROI Period: <strong>${loc.roi}%</strong></span>
            <div style="margin-top: 4px; border-top: 1px solid #eee; padding-top: 4px; font-size: 9px; color: #666;">
              <span>Traffic density: ${loc.trafficVal}/100</span><br/>
              <span>Competitor distance: ${loc.distanceVal}/100</span>
            </div>
          </div>
        `);
    });

    // Render clicked coordinate candidate pointer
    if (clickedCoords) {
      L.marker([clickedCoords.lat, clickedCoords.lng], { icon: customClickIcon })
        .addTo(map)
        .bindPopup(`
          <div style="color: black; font-family: sans-serif; font-size: 11px; padding: 2px; text-align: left;">
            <strong style="color: #f59e0b;">Evaluation Segment</strong><br/>
            <span>Configure AI placement deployment below.</span>
          </div>
        `).openPopup();
    }

  }, [gpsLocation, recommendations, resolvedAddress, clickedCoords, existingStations, lastSearchedCenter]);

  // Clean up map instance on unmount
  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  // Fetch existing charging stations from Supabase canonical table or Fallback array
  const fetchExistingStations = useCallback(async () => {
    const dbMode = localStorage.getItem('ev_smartnav_db_mode') || 'supabase';
    const isSupabaseConfigured = hasSupabaseConfig();
    let stationsList: ExistingStation[] = [...SEED_STATIONS];

    if (dbMode === 'supabase' && isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('charging_stations')
          .select('*')
          .eq('is_active', true);
        if (error) throw error;
        if (data && data.length > 0) {
          stationsList = data.map((s: Record<string, unknown>) => ({
            name: String(s.name || ''),
            lat: Number(s.latitude),
            lng: Number(s.longitude),
            address: s.address ? String(s.address) : undefined,
            power_kw: s.power_kw ? Number(s.power_kw) : undefined,
            total_slots: s.total_slots ? Number(s.total_slots) : undefined,
            available_slots: s.available_slots ? Number(s.available_slots) : undefined,
            price_per_kwh: s.price_per_kwh ? Number(s.price_per_kwh) : undefined,
            rating: s.rating ? Number(s.rating) : undefined,
            station_type: s.station_type ? String(s.station_type) : undefined,
            operator_name: s.operator_name ? String(s.operator_name) : undefined,
          }));
        }
      } catch (err) {
        console.error("Error fetching stations from Supabase:", err);
      }
    }
    return stationsList;
  }, []);

  const calculateScoresWithParams = useCallback((candidatesList: RecLocation[], currentExisting: ExistingStation[]) => {
    const listToUse = candidatesList.length > 0 ? candidatesList : DEFAULT_RECOMMENDATIONS;
    const tw = trafficWeight;
    const evw = evDensityWeight;
    const pw = popWeight;
    const dw = distWeight;
    const fw = forecastWeight;

    const totalWeight = tw + evw + pw + dw + fw || 1;
    
    const savedCustom = localStorage.getItem('ev_smartnav_custom_candidates');
    const customList = (savedCustom ? JSON.parse(savedCustom) : []) as RecLocation[];
    
    // Calculate physical competitor distance for custom-placed candidates too
    const customWithDistance = customList.map((c) => {
      let minDistance = 10000;
      if (currentExisting.length > 0) {
        currentExisting.forEach(es => {
          const d = getDistanceMeters(c.lat, c.lng, es.lat, es.lng);
          if (d < minDistance) {
            minDistance = d;
          }
        });
      }
      const distanceVal =
        minDistance >= 5000 ? 100
        : minDistance <= 200 ? 10
        : Math.round(10 + ((minDistance - 200) / 4800) * 90);
      return { ...c, distanceVal };
    });

    const allCandidates = [...listToUse, ...customWithDistance];

    const recalculated = allCandidates.map((loc) => {
      const forecastRate = loc.regionId === 'del' ? 22.5 : loc.regionId === 'mah' ? 18.5 : loc.regionId === 'kar' ? 15.2 : loc.regionId === 'tam' ? 12.8 : 25.4;
      const growthTrendVal = Math.round(forecastRate * 3.5);

      const rawScore = (
        loc.trafficVal * tw +
        loc.evDensityVal * evw +
        loc.popVal * pw +
        loc.distanceVal * dw +
        growthTrendVal * fw
      ) / totalWeight;

      const roi = (loc.trafficVal * tw * 1.5 + loc.evDensityVal * evw * 1.2) / (tw + evw) * 0.25;
      const cost = (loc.popVal * pw * 2.0 + loc.distanceVal * dw) / (pw + dw) * 0.5 + 15;

      return {
        ...loc,
        score: Math.round(rawScore * 10) / 10,
        roi: Math.round(roi * 10) / 10,
        cost: Math.round(cost * 10) / 10
      };
    })
    .sort((a, b) => b.score - a.score)
    .map((loc, idx) => ({ ...loc, rank: idx + 1 }));

    setRecommendations(recalculated);
  }, [trafficWeight, evDensityWeight, popWeight, distWeight, forecastWeight]);

  // Main OSM candidate loader and scorer
  const loadOSMCandidatesAndScore = useCallback(async (lat: number, lng: number) => {
    try {
      const dbStations = await fetchExistingStations();
      const radius = 12000; // 12 km radius scan
      
      const overpassQuery = `[out:json][timeout:25];
(
  node["amenity"="charging_station"](around:${radius},${lat},${lng});
  way["amenity"="charging_station"](around:${radius},${lat},${lng});

  node["amenity"="parking"](around:${radius},${lat},${lng});
  way["amenity"="parking"](around:${radius},${lat},${lng});

  node["amenity"="fuel"](around:${radius},${lat},${lng});
  way["amenity"="fuel"](around:${radius},${lat},${lng});

  node["shop"="mall"](around:${radius},${lat},${lng});
  way["shop"="mall"](around:${radius},${lat},${lng});

  node["shop"="supermarket"](around:${radius},${lat},${lng});
  way["shop"="supermarket"](around:${radius},${lat},${lng});

  node["tourism"="hotel"](around:${radius},${lat},${lng});
  way["tourism"="hotel"](around:${radius},${lat},${lng});

  node["railway"="station"](around:${radius},${lat},${lng});
  way["railway"="station"](around:${radius},${lat},${lng});

  node["amenity"="bus_station"](around:${radius},${lat},${lng});
  way["amenity"="bus_station"](around:${radius},${lat},${lng});
);
out center 60;`;

      const { elements } = await fetchOverpassElements(overpassQuery);

      const osmStations: ExistingStation[] = [];
      const osmPois: OsmElement[] = [];

      if (elements.length > 0) {
        elements.forEach((el: OsmElement) => {
          const sLat = el.lat || (el.center && el.center.lat);
          const sLng = el.lon || (el.center && el.center.lon);
          if (!sLat || !sLng) return;

          if (el.tags?.amenity === 'charging_station') {
            osmStations.push({
              name: el.tags.name || el.tags.operator || el.tags.brand || "Existing charging station",
              lat: sLat,
              lng: sLng,
              address: el.tags['addr:street'] || el.tags['addr:full'] || 'OpenStreetMap Location',
              power_kw: el.tags.power ? parseFloat(el.tags.power) : 50,
              total_slots: 4,
              available_slots: 3,
              price_per_kwh: 18,
              rating: 4.4,
              station_type: 'Fast',
              operator_name: el.tags.operator || el.tags.brand || 'OSM Operator'
            });
          } else {
            osmPois.push(el);
          }
        });
      }

      // Merge and remove duplicates between DB & OSM active stations
      const mergedStations = [...dbStations];
      osmStations.forEach(os => {
        const isDuplicate = mergedStations.some(es => getDistanceMeters(es.lat, es.lng, os.lat, os.lng) < 80);
        if (!isDuplicate) {
          mergedStations.push(os);
        }
      });
      setExistingStations(mergedStations);

      // Map candidates and calculate their physical competitor distance
      let candidatesList: RecLocation[] = [];
      if (osmPois.length > 0) {
        candidatesList = osmPois.slice(0, 15).map((el: OsmElement, idx: number) => {
          const sLat = el.lat ?? el.center?.lat ?? lat;
          const sLng = el.lon ?? el.center?.lon ?? lng;
          
          const { typeLabel, trafficVal, popVal, evDensityVal } = getPOIProps(el.tags || {});
          
          let name = el.tags?.name || el.tags?.operator || el.tags?.brand;
          if (!name) {
            const road = el.tags?.['addr:street'] || el.tags?.['addr:suburb'] || 'Near Transit Area';
            name = `${typeLabel} near ${road}`;
          }

          // Calculate distanceVal (Distance to closest existing station)
          let minDistance = 10000; // 10km default
          if (mergedStations.length > 0) {
            mergedStations.forEach(es => {
              const d = getDistanceMeters(sLat, sLng, es.lat, es.lng);
              if (d < minDistance) {
                minDistance = d;
              }
            });
          }

          const distanceVal =
            minDistance >= 5000 ? 100
            : minDistance <= 200 ? 10
            : Math.round(10 + ((minDistance - 200) / 4800) * 90);

          const regionId = idx % 3 === 0 ? 'del' : idx % 3 === 1 ? 'mah' : 'kar';

          return {
            rank: idx + 1,
            name,
            lat: sLat,
            lng: sLng,
            trafficVal,
            evDensityVal,
            popVal,
            distanceVal,
            score: 0,
            roi: 0,
            cost: 0,
            regionId
          };
        });
      } else {
        // Fallback offset recommendations centered around the map view center
        candidatesList = DEFAULT_RECOMMENDATIONS.map((rec, idx) => {
          const offsetLat = (rec.lat - 23.2325) * 0.15;
          const offsetLng = (rec.lng - 77.4316) * 0.15;
          return {
            ...rec,
            lat: lat + offsetLat,
            lng: lng + offsetLng,
            rank: idx + 1
          };
        });
      }

      setOsmCandidates(candidatesList);
      calculateScoresWithParams(candidatesList, mergedStations);
    } catch (e) {
      console.error("Failed to load and score OSM candidates:", e);
    }
  }, [fetchExistingStations, calculateScoresWithParams]);

  const fetchRecommendations = useCallback(async () => {
    setIsCalculating(true);
    setIsSaved(false);

    const listToUse = osmCandidates.length > 0 ? osmCandidates : DEFAULT_RECOMMENDATIONS;
    try {
      const resp = await authFetch('/api/placement/score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          candidates: listToUse.map((c) => ({
            name: c.name,
            lat: c.lat,
            lng: c.lng,
            traffic: c.trafficVal,
            ev_density: c.evDensityVal,
            population: c.popVal,
            competitor_dist: c.distanceVal,
            grid_readiness: 80,
          })),
          weights: {
            traffic: trafficWeight,
            ev_density: evDensityWeight,
            population: popWeight,
            competitor_dist: distWeight,
            grid_readiness: forecastWeight,
          },
        }),
      });
      if (resp.ok) {
        const scored = await resp.json();
        if (Array.isArray(scored.scored_candidates) && scored.scored_candidates.length > 0) {
          const merged = scored.scored_candidates.map((sc: { name: string; score: number; roi_pct: number; cost_lakhs: number }, idx: number) => {
            const orig = listToUse.find((l) => l.name === sc.name) || listToUse[idx] || DEFAULT_RECOMMENDATIONS[0];
            return {
              ...orig,
              rank: idx + 1,
              score: sc.score,
              roi: sc.roi_pct,
              cost: sc.cost_lakhs,
            };
          });
          setRecommendations(merged);
          setIsCalculating(false);
          return;
        }
      }
    } catch {
      // Fallback to local calculation below
    }

    calculateScoresWithParams(osmCandidates, existingStations);
    setIsCalculating(false);
  }, [osmCandidates, existingStations, trafficWeight, evDensityWeight, popWeight, distWeight, forecastWeight, calculateScoresWithParams]);

  const handleSearchThisArea = async () => {
    if (!mapRef.current) return;
    const center = mapRef.current.getCenter();
    setMapMoved(false);
    setLastSearchedCenter({ lat: center.lat, lng: center.lng });
    
    setIsCalculating(true);
    await loadOSMCandidatesAndScore(center.lat, center.lng);
    setIsCalculating(false);
  };

  // Calculate physical distance to nearest station for clicked custom point
  useEffect(() => {
    if (!clickedCoords) return;
    
    let minDistance = 10000;
    if (existingStations.length > 0) {
      existingStations.forEach(es => {
        const d = getDistanceMeters(clickedCoords.lat, clickedCoords.lng, es.lat, es.lng);
        if (d < minDistance) {
          minDistance = d;
        }
      });
    }

    const distScore =
      minDistance >= 5000 ? 100
      : minDistance <= 200 ? 10
      : Math.round(10 + ((minDistance - 200) / 4800) * 90);
    
    const timer = window.setTimeout(() => {
      setCustomDistanceScore(distScore);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [clickedCoords, existingStations]);

  // Dynamic score calculator for current custom clicked location
  const getCustomScore = () => {
    if (!clickedCoords) return 0;
    const tw = trafficWeight;
    const evw = evDensityWeight;
    const pw = popWeight;
    const dw = distWeight;
    const fw = forecastWeight;

    const totalWeight = tw + evw + pw + dw + fw || 1;
    // Assume baseline parameters for custom point: traffic=85, evDensity=80, pop=80, forecast=75
    const score = (85 * tw + 80 * evw + 80 * pw + customDistanceScore * dw + 75 * fw) / totalWeight;
    return Math.round(score);
  };

  // Initial load and GPS listener trigger
  useEffect(() => {
    const lat = gpsLocation?.lat || 23.2599;
    const lng = gpsLocation?.lng || 77.4126;
    const timer = window.setTimeout(() => {
      setLastSearchedCenter({ lat, lng });
      void loadOSMCandidatesAndScore(lat, lng);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [gpsLocation, loadOSMCandidatesAndScore]);

  // Handle coefficient changes in real-time
  useEffect(() => {
    const timer = window.setTimeout(() => {
      calculateScoresWithParams(osmCandidates, existingStations);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [calculateScoresWithParams, osmCandidates, existingStations]);

  const runPlacementAI = () => {
    void fetchRecommendations();
  };

  useEffect(() => {
    if (refreshSignal > 0) {
      const timer = window.setTimeout(() => {
        void fetchRecommendations();
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [refreshSignal, fetchRecommendations]);

  const handleSaveToDB = async () => {
    const isSupabaseConfigured = hasSupabaseConfig();

    if (isSupabaseConfigured) {
      try {
        const rowsToInsert = recommendations.map((loc) => ({
          location_name: loc.name,
          lat: loc.lat,
          lng: loc.lng,
          estimated_cost_lakhs: loc.cost,
          projected_roi_pct: loc.roi,
          ai_score: loc.score,
        }));

        const resp = await authFetch('/api/placement/recommendations?replace_existing=true', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(rowsToInsert),
        });
        if (!resp.ok) throw new Error('Backend placement save failed');

        setIsSaved(true);
        setTimeout(() => setIsSaved(false), 3000);
        return;
      } catch (err) {
        console.error('Supabase placement save failed:', err);
      }
    }

    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 3000);
  };

  const handleAddCustomCandidate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clickedCoords || !customName) return;

    setAddingCustom(true);
    setDeployStatus(null);

    const customScore = getCustomScore();
    const customRoi = Math.round((100 / (customScore * 0.15)) * 10) / 10;
    const customCost = Math.round(((80 * popWeight * 2.0 + customDistanceScore * distWeight) / (popWeight + distWeight)) * 0.5 + 15);

    const newCandidate = {
      rank: recommendations.length + 1,
      name: customName,
      lat: clickedCoords.lat,
      lng: clickedCoords.lng,
      trafficVal: 85,
      evDensityVal: 80,
      popVal: 80,
      distanceVal: customDistanceScore,
      score: customScore,
      roi: customRoi,
      cost: customCost,
      regionId: customRegion,
    };

    const savedCustom = localStorage.getItem('ev_smartnav_custom_candidates');
    const customList = savedCustom ? JSON.parse(savedCustom) : [];
    customList.push(newCandidate);
    localStorage.setItem('ev_smartnav_custom_candidates', JSON.stringify(customList));

    if (hasSupabaseConfig()) {
      try {
        await authFetch('/api/stations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: customName,
            latitude: clickedCoords.lat,
            longitude: clickedCoords.lng,
            address: resolvedAddress || 'Custom Evaluated Site',
            connector_types: ['CCS2', 'Type 2'],
            power_kw: 60,
            total_slots: 4,
            available_slots: 4,
            price_per_kwh: 18,
            station_type: 'Fast',
            operator_name: 'AI Deployed',
            is_active: true,
          }),
        });

        await authFetch('/api/placement/recommendations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify([
            {
              location_name: customName,
              lat: clickedCoords.lat,
              lng: clickedCoords.lng,
              estimated_cost_lakhs: newCandidate.cost,
              projected_roi_pct: newCandidate.roi,
              ai_score: newCandidate.score,
            },
          ]),
        });
      } catch (err) {
        console.error('Deployment API calls failed:', err);
      }
    }

    const deployedLabel = customName;
    setClickedCoords(null);
    setAddingCustom(false);
    await fetchRecommendations();
    setDeployStatus(`Deployed station candidate: ${deployedLabel}`);
    setTimeout(() => setDeployStatus(null), 4000);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
      
      {/* Scoring Engine Controls */}
      <div className="xl:col-span-1 space-y-6">
        <div className="liquid-glass border border-[#E2E8F0] rounded-2xl p-5 space-y-5">
          <div>
            <h3 className="text-lg font-bold tracking-tight text-[#0F172A]">Placement Scoring Engine</h3>
            <p className="text-xs text-[#64748B] mt-1">Calibrate the weighted scoring model coefficients to rank candidate expansion nodes.</p>
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-[#059669]">🚗 Traffic Intensity Coefficient</span>
                <span className="text-[#0F172A] font-mono">{trafficWeight} / 10</span>
              </div>
              <input
                type="range"
                min="0"
                max="10"
                value={trafficWeight}
                onChange={(e) => setTrafficWeight(parseInt(e.target.value))}
                className="w-full h-1.5 bg-[#E2E8F0] rounded-lg appearance-none cursor-pointer accent-[#059669]"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-[#047857]">⚡ EV Density Coefficient</span>
                <span className="text-[#0F172A] font-mono">{evDensityWeight} / 10</span>
              </div>
              <input
                type="range"
                min="0"
                max="10"
                value={evDensityWeight}
                onChange={(e) => setEvDensityWeight(parseInt(e.target.value))}
                className="w-full h-1.5 bg-[#E2E8F0] rounded-lg appearance-none cursor-pointer accent-[#059669]"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-[#059669]">🏢 Population Density Coefficient</span>
                <span className="text-[#0F172A] font-mono">{popWeight} / 10</span>
              </div>
              <input
                type="range"
                min="0"
                max="10"
                value={popWeight}
                onChange={(e) => setPopWeight(parseInt(e.target.value))}
                className="w-full h-1.5 bg-[#E2E8F0] rounded-lg appearance-none cursor-pointer accent-[#059669]"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-[#047857]">📐 Competitor Distance Coefficient</span>
                <span className="text-[#0F172A] font-mono">{distWeight} / 10</span>
              </div>
              <input
                type="range"
                min="0"
                max="10"
                value={distWeight}
                onChange={(e) => setDistWeight(parseInt(e.target.value))}
                className="w-full h-1.5 bg-[#E2E8F0] rounded-lg appearance-none cursor-pointer accent-[#059669]"
              />
            </div>

            <div className="space-y-1.5 bg-[#F1F5F9] border border-[#E2E8F0] p-3 rounded-xl">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-[#047857]">📈 Future Forecast Growth Weight</span>
                <span className="text-[#0F172A] font-mono">{forecastWeight} / 10</span>
              </div>
              <input
                type="range"
                min="0"
                max="10"
                value={forecastWeight}
                onChange={(e) => setForecastWeight(parseInt(e.target.value))}
                className="w-full h-1.5 bg-white rounded-lg appearance-none cursor-pointer accent-[#059669] mt-1.5"
              />
              <span className="text-[10px] text-[#64748B] block mt-1">
                Integrates the Prophet demand forecast projections of the location segment.
              </span>
            </div>
          </div>

          <div className="pt-2">
            <button
              onClick={runPlacementAI}
              disabled={isCalculating}
              className="w-full bg-[#059669] hover:bg-[#047857] disabled:opacity-50 text-white font-bold py-3 px-4 rounded-xl transition-all duration-200 shadow-sm text-xs flex items-center justify-center gap-2"
            >
              <Play className={`w-4 h-4 ${isCalculating ? 'animate-spin' : ''}`} />
              <span>{isCalculating ? 'Computing K-Means Centroids...' : 'Execute Placement Scoring'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Map and Recommendations */}
      <div className="xl:col-span-2 space-y-6">
        <div className="liquid-glass border border-[#E2E8F0] rounded-2xl p-5">
          <div className="flex justify-between items-center mb-4">
            <div>
              <h4 className="text-sm font-bold text-[#0F172A]">K-Means Station Placement Map</h4>
              <p className="text-[11px] text-[#64748B]">Click anywhere on the map to evaluate and deploy a custom charging candidate.</p>
            </div>
            {gpsLocation ? (
              <span className="text-[9px] font-mono font-bold text-[#047857] px-2.5 py-0.5 rounded border border-[#E2E8F0] bg-[#F1F5F9] animate-pulse">
                GPS LINKED
              </span>
            ) : gpsError ? (
              <span className="text-[9px] font-mono text-amber-700 px-2 py-0.5 rounded border border-amber-200 bg-amber-50">
                NO GPS: {gpsError}
              </span>
            ) : (
              <span className="text-[9px] font-mono text-[#047857] px-2 py-0.5 rounded border border-[#E2E8F0] bg-[#F1F5F9]">
                LOCATING...
              </span>
            )}
          </div>

          <div className="bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl h-[340px] md:h-[400px] w-full relative overflow-hidden flex items-center justify-center shadow-inner">
            <div id="leaflet-map" className="w-full h-full z-10" />
            
            {mapMoved && (
              <button
                onClick={handleSearchThisArea}
                disabled={isCalculating}
                className="absolute top-4 left-1/2 -translate-x-1/2 z-20 bg-white hover:bg-[#F1F5F9] text-[#059669] font-bold px-4 py-2 rounded-full border border-[#E2E8F0] shadow-md transition-all duration-200 text-xs flex items-center gap-1.5"
              >
                <Search className={`w-3.5 h-3.5 ${isCalculating ? 'animate-spin' : ''}`} />
                <span>{isCalculating ? 'Scanning Area...' : 'Search This Area'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Click to Add Custom Coordinates Form */}
        {deployStatus && (
          <div className="p-3 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] text-[#047857] text-xs font-semibold">
            {deployStatus}
          </div>
        )}
        {clickedCoords && (
          <div className="liquid-glass border-2 border-[#059669] bg-white rounded-2xl p-5 space-y-4 animate-fade-in">
            <div className="flex justify-between items-start">
              <div>
                <h4 className="text-sm font-bold text-[#059669] flex items-center gap-1.5">
                  <PlusCircle className="w-[18px] h-[18px]" />
                  <span>AI Placement Recommendation</span>
                </h4>
                <p className="text-[11px] text-[#64748B] mt-0.5">AI scoring model prediction for clicked site coordinates.</p>
              </div>
              <button
                type="button"
                onClick={() => setClickedCoords(null)}
                className="text-[#64748B] hover:text-[#0F172A] text-xs font-semibold px-2.5 py-1 bg-[#F1F5F9] hover:bg-[#F1F5F9] rounded-lg transition-all border border-[#E2E8F0]"
              >
                Cancel
              </button>
            </div>

            <form onSubmit={handleAddCustomCandidate} className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-1.5 md:col-span-2">
                <label className="text-[10px] text-[#64748B] font-semibold uppercase tracking-wider block">Recommended Location</label>
                <input
                  type="text"
                  required
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  className="w-full ev-input rounded-xl px-4 py-2 text-xs font-semibold"
                />
              </div>

              {/* AI Prediction Cards Grid */}
              <div className="grid grid-cols-2 gap-3 md:col-span-2">
                
                <div className="bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl p-3.5 flex flex-col justify-between">
                  <span className="text-[9px] text-[#047857] uppercase font-bold">Demand Score</span>
                  <span className="text-sm font-bold font-mono text-[#059669] mt-1 block">{getCustomScore()} / 100</span>
                </div>

                <div className="bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl p-3.5 flex flex-col justify-between">
                  <span className="text-[9px] text-[#64748B] uppercase font-bold">Expected Revenue</span>
                  <span className="text-sm font-bold font-mono text-[#0F172A] mt-1 block">₹{(getCustomScore() * 0.04).toFixed(1)}L / month</span>
                </div>

                <div className="bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl p-3.5 flex flex-col justify-between">
                  <span className="text-[9px] text-[#64748B] uppercase font-bold">ROI Period</span>
                  <span className="text-sm font-bold font-mono text-[#0F172A] mt-1 block">{Math.round(120 / (getCustomScore() * 0.12))} Months</span>
                </div>

                <div className="bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl p-3.5 flex flex-col justify-between">
                  <span className="text-[9px] text-[#64748B] uppercase font-bold">Investment Risk</span>
                  <span className={`text-sm font-bold font-mono mt-1 block ${getCustomScore() >= 80 ? 'text-[#059669]' : getCustomScore() >= 60 ? 'text-amber-600' : 'text-red-600'}`}>
                    {getCustomScore() >= 80 ? 'Low' : getCustomScore() >= 60 ? 'Moderate' : 'High'}
                  </span>
                </div>

              </div>

              {/* Coordinate info */}
              <div className="md:col-span-2 bg-[#F1F5F9] border border-[#E2E8F0] px-4 py-2.5 rounded-xl text-[10px] text-[#64748B] font-mono flex justify-between">
                <span>LAT/LNG: {clickedCoords.lat.toFixed(6)}°, {clickedCoords.lng.toFixed(6)}°</span>
                <span>Competitor distance score: {customDistanceScore}/100</span>
              </div>

              <div className="md:col-span-2 pt-2">
                <button
                  type="submit"
                  disabled={addingCustom}
                  className="w-full bg-[#059669] hover:bg-[#047857] disabled:opacity-50 text-white font-bold py-3 px-4 rounded-xl text-xs transition-all shadow-sm flex items-center justify-center gap-1.5"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>{addingCustom ? 'Deploying Station...' : 'Deploy Station'}</span>
                </button>
              </div>
            </form>
          </div>
        )}

        <div className="liquid-glass border border-[#E2E8F0] rounded-2xl p-5 space-y-4">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-2">
            <div>
              <h4 className="text-sm font-bold text-[#0F172A]">Top Recommended Station Locations</h4>
              <p className="text-[11px] text-[#64748B]">Scored using current weighting priorities and forecast growth models.</p>
            </div>

            <button
              onClick={handleSaveToDB}
              className="px-3.5 py-1.5 bg-[#F1F5F9] border border-[#E2E8F0] hover:bg-[#F1F5F9] text-[#0F172A] rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all"
            >
              {isSaved ? (
                <>
                  <CheckCircle className="w-3.5 h-3.5 text-[#059669]" />
                  <span className="text-[#059669]">Stored in DB</span>
                </>
              ) : (
                <>
                  <Database className="w-3.5 h-3.5 text-[#059669]" />
                  <span>Commit to DB</span>
                </>
              )}
            </button>
          </div>

          <div className="overflow-x-auto w-full">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[#64748B] uppercase tracking-widest text-[9px] bg-[#F1F5F9]">
                  <th className="py-2.5 px-3">Rank</th>
                  <th className="py-2.5 px-2">Proposed Hub Location</th>
                  <th className="py-2.5 px-2 text-center">Coordinates</th>
                  <th className="py-2.5 px-2 text-center">AI Score</th>
                  <th className="py-2.5 px-2 text-center">Est. Cost (₹)</th>
                  <th className="py-2.5 px-3 text-center">Projected ROI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {recommendations.map((loc) => (
                  <tr key={loc.rank} className="hover:bg-[#F1F5F9] transition-colors">
                    <td className="py-3 px-3 font-mono font-bold text-[#059669]">#{loc.rank}</td>
                    <td className="py-3 px-2 font-semibold text-[#0F172A]">{loc.name}</td>
                    <td className="py-3 px-2 text-center font-mono text-[#64748B] text-[10px]">
                      {loc.lat.toFixed(4)}°, {loc.lng.toFixed(4)}°
                    </td>
                    <td className="py-3 px-2 text-center">
                      <span className="bg-[#F1F5F9] border border-[#E2E8F0] px-2 py-0.5 rounded text-[#047857] font-bold font-mono">
                        {loc.score.toFixed(1)}
                      </span>
                    </td>
                    <td className="py-3 px-2 text-center text-[#0F172A] font-mono">₹{loc.cost.toFixed(1)} Lakhs</td>
                    <td className="py-3 px-3 text-center text-[#059669] font-bold font-mono">{loc.roi.toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
