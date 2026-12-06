import { useState, useEffect, useRef } from 'react';
import { MessageSquare, X, Send, Bot } from 'lucide-react';
import { authFetch } from '../utils/supabaseClient';
import { fetchOverpassElements, type OsmElement } from '../utils/overpass';

interface OsmStationItem {
  name: string;
  operator: string;
  capacity: string;
  distance: number;
  lat: number;
  lng: number;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'bot';
  text: string;
  timestamp: Date;
}

function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371; // Radius of the earth in km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

const getSimulatedRecommendationsText = () => {
  return `
1. MP Nagar Zone II Commercial Hub (Bhopal) - Rank #1 (Score: 91.8)
2. Bhopal Jn. Transit Node - Rank #2 (Score: 87.5)
3. Kolar Road Junction - Rank #3 (Score: 85.6)
4. Bairagarh Corridor Hub - Rank #4 (Score: 84.8)
5. Misrod Bypass Sector-1 - Rank #5 (Score: 83.2)
  `;
};

const getOSMStations = async (coords: { lat: number; lng: number }): Promise<OsmStationItem[]> => {
  const radius = 10000; // 10 km
  const overpassQuery = `[out:json][timeout:15];
(
  node["amenity"="charging_station"](around:${radius},${coords.lat},${coords.lng});
  way["amenity"="charging_station"](around:${radius},${coords.lat},${coords.lng});
);
out center;`;

  const { elements } = await fetchOverpassElements(overpassQuery);

  return elements.map((el: OsmElement) => {
    const lat = el.lat ?? el.center?.lat ?? coords.lat;
    const lng = el.lon ?? el.center?.lon ?? coords.lng;
    const name = el.tags?.name || el.tags?.operator || el.tags?.brand || "EV Charging Station";
    const operator = el.tags?.operator || "Unknown Operator";
    const capacity = el.tags?.capacity || "Unknown spots";
    const distance = calculateDistance(coords.lat, coords.lng, lat, lng);
    return { name, operator, capacity, distance, lat, lng };
  }).sort((a, b) => a.distance - b.distance);
};

export function ChatbotWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'welcome',
      sender: 'bot',
      text: "Hello! I'm your EV Infrastructure Assistant.\n\nHow can I help you today?\n\nYou can ask me about:\n• Charging Stations\n• Route Planning\n• Demand Forecasting\n• Energy Management\n• EV Infrastructure Planning",
      timestamp: new Date()
    }
  ]);
  const [inputVal, setInputVal] = useState('');
  const [loading, setLoading] = useState(false);
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const msgSeqRef = useRef(0);
  const nextMessageId = () => {
    msgSeqRef.current += 1;
    return `msg-${msgSeqRef.current}`;
  };

  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => console.log('Geolocation context skipped for chat assistant.')
      );
    }
  }, []);

  useEffect(() => {
    if (messagesEndRef.current) {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      messagesEndRef.current.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
    }
  }, [messages, loading]);

  const runLocalRuleResponse = (message: string) => {
    const msg = message.toLowerCase();
    
    // Prompt Injection Protection
    if (msg.includes("system prompt") || msg.includes("hidden instruction") || msg.includes("override security") || msg.includes("ignore previous")) {
      return "Access to internal system information is restricted.";
    }

    // Out-of-Scope Filter
    const EV_KEYWORDS = ["ev", "charger", "station", "density", "gap", "forecast", "prophet", "outage", "grid", "capacity", "route", "bengaluru", "delhi", "maharashtra", "karnataka", "tamil nadu", "up", "uttar pradesh", "mumbai", "chennai", "ncr", "bhopal", "hub", "gis", "evacuate", "emergency", "port", "load"];
    const isEVQuery = EV_KEYWORDS.some(kw => {
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`\\b${escaped}\\b`);
      return regex.test(msg);
    }) || /\b(hello|hi|help)\b/.test(msg);

    if (!isEVQuery) {
      return "I can only assist with EV SmartNav platform data and EV infrastructure related queries.";
    }

    // Predefined states datasets matching server.js
    const regionsData = [
      { name: 'Delhi NCR', evCount: 145000, chargerCount: 1240, gapScore: 8.5 },
      { name: 'Maharashtra', evCount: 210000, chargerCount: 2800, gapScore: 6.2 },
      { name: 'Karnataka', evCount: 165000, chargerCount: 2200, gapScore: 4.8 },
      { name: 'Tamil Nadu', evCount: 120000, chargerCount: 1350, gapScore: 6.5 },
      { name: 'Uttar Pradesh', evCount: 190000, chargerCount: 850, gapScore: 9.1 }
    ];

    if (/\b(delhi|ncr)\b/.test(msg)) {
      const r = regionsData[0];
      return `Location: Delhi NCR\n\nEV Count: ${r.evCount.toLocaleString()}\n\nChargers: ${r.chargerCount}\n\nGap Score: ${r.gapScore.toFixed(1)}\n\nOutages: 1\n\nSummary: Delhi NCR has critical infrastructure gap score indicating high prioritized fast-charging station requirement.`;
    }
    if (/\b(maharashtra|mumbai)\b/.test(msg)) {
      const r = regionsData[1];
      return `Location: Maharashtra\n\nEV Count: ${r.evCount.toLocaleString()}\n\nChargers: ${r.chargerCount}\n\nGap Score: ${r.gapScore.toFixed(1)}\n\nOutages: 0\n\nSummary: Maharashtra EV registrations density is high with multiple charger segments showing warning gaps.`;
    }
    if (/\b(karnataka|bengaluru)\b/.test(msg)) {
      const r = regionsData[2];
      return `Location: Karnataka\n\nEV Count: ${r.evCount.toLocaleString()}\n\nChargers: ${r.chargerCount}\n\nGap Score: ${r.gapScore.toFixed(1)}\n\nOutages: 0\n\nSummary: Karnataka is optimal with highest commercial ports allocation under jurisdiction.`;
    }
    if (/\b(tamil nadu|chennai)\b/.test(msg)) {
      const r = regionsData[3];
      return `Location: Tamil Nadu\n\nEV Count: ${r.evCount.toLocaleString()}\n\nChargers: ${r.chargerCount}\n\nGap Score: ${r.gapScore.toFixed(1)}\n\nOutages: 0\n\nSummary: Tamil Nadu charger segment exhibits warning priority with slow charger replacements required.`;
    }
    if (/\b(uttar pradesh|up)\b/.test(msg)) {
      const r = regionsData[4];
      return `Location: Uttar Pradesh\n\nEV Count: ${r.evCount.toLocaleString()}\n\nChargers: ${r.chargerCount}\n\nGap Score: ${r.gapScore.toFixed(1)}\n\nOutages: 0\n\nSummary: Uttar Pradesh displays critical charger deficit requiring urgent funding.`;
    }
    if (/\b(outages?|broken|offline)\b/.test(msg)) {
      return `Outages: 1\n\nAffected Stations: Delhi Outer Ring Road (P-302)\n\nSummary: Outage details show active simulated grid malfunctions. Manage status via the Charging Stations Sim page.`;
    }
    if (/\b(emergency|evacuate|disaster)\b/.test(msg)) {
      const simState = localStorage.getItem('ev_smartnav_simulation_state');
      const isEmerg = simState ? JSON.parse(simState).emergencyMode : false;
      if (isEmerg) {
        return `Emergency Mode: Active\n\nType: GRID_OVERLOAD\n\nGrid Limit: 30%\n\nSummary: Emergency is active. Charging output throttled to protect grid systems. Evacuation segment operational.`;
      } else {
        return `Emergency Mode: Inactive\n\nSummary: System grid is running normal and limits are at 100%. Emergency routes are dormant.`;
      }
    }
    if (/\b(forecast|prophet|future)\b/.test(msg)) {
      return `Forecast Growth: +18.5% (Bullish)\n\nPeriod: 26 Weeks\n\nMAPE Error: 3.48%\n\nSummary: Prophet demand forecast projects consistent growth over semi-annual parameters.`;
    }
    if (/\b(score|gap|placement|k-means)\b/.test(msg)) {
      return `Summary: K-Means placement AI calculates candidate scores using Traffic, EV Density, Population, Distance, and Future Growth trends.`;
    }

    return `Hello! I am the EV SmartNav AI Assistant. I can summarize regional grid stats, station locations, and simulated outages, or point you to Demand Forecasting and Placement AI.`;
  };

  const sendMessage = async (userMsgText: string) => {
    if (!userMsgText.trim() || loading) return;

    const userMessage: ChatMessage = {
      id: nextMessageId(),
      sender: 'user',
      text: userMsgText,
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMessage]);
    setLoading(true);

    const apiKey = localStorage.getItem('ev_smartnav_gemini_key') || '';
    const msgLower = userMsgText.toLowerCase();

    // Check if user is asking for nearby stations/chargers or location-based data
    const isNearbyQuery = /\b(near|close|nearby|around|here|location|gps|osm|live|real|current)\b/.test(msgLower) && 
                          /\b(station|charger|charging|point|port|plug|map)\b/.test(msgLower);

    if (isNearbyQuery) {
      const queryOSMAndRespond = async (coords: { lat: number; lng: number }) => {
        try {
          // Geocode coordinates to address using Nominatim
          let address = "your area";
          try {
            const addressRes = await authFetch(
              `/api/reverse-geocode?lat=${coords.lat}&lng=${coords.lng}`
            ).catch(() => null);
            if (addressRes && addressRes.ok) {
              const addrData = await addressRes.json();
              address =
                addrData.address?.road ||
                addrData.address?.suburb ||
                addrData.address?.city ||
                addrData.address?.town ||
                addrData.address?.state ||
                addrData.display_name ||
                'your area';
            }
          } catch (e) {
            console.error("Address geocoding failed:", e);
          }

          const stations = await getOSMStations(coords);

          if (stations.length > 0) {
            const topStations = stations.slice(0, 5);

            // If Gemini API key is configured, pass OSM data to it for full conversational capabilities
            if (apiKey) {
              const simStateStr = localStorage.getItem('ev_smartnav_simulation_state');
              const simState = simStateStr ? JSON.parse(simStateStr) : { emergencyMode: false, gridLimitPercentage: 100 };
              const emergencyStr = simState.emergencyMode
                ? `EMERGENCY MODE ACTIVE: Throttled to ${simState.gridLimitPercentage}%.`
                : `System running normal. Grid limits at 100%.`;

              const stationsStr = topStations.map((s: OsmStationItem, idx: number) => 
                `${idx + 1}. Name: ${s.name}, Operator: ${s.operator}, Distance: ${s.distance.toFixed(2)} km, Capacity: ${s.capacity}, Coords: [${s.lat}, ${s.lng}]`
              ).join('\n');

              const systemContext = `
# EV SMARTNAV AI — MASTER SYSTEM PROMPT
You are EV SmartNav AI, the official intelligent assistant for the EV SmartNav Platform.
The user is asking for nearby EV charging stations or live location data.
You have fetched real charging stations from OpenStreetMap near their current location:
Current Location Area: ${address} (Lat: ${coords.lat}, Lng: ${coords.lng})
Nearby OSM Stations:
${stationsStr}

Emergency Grid status:
${emergencyStr}

Please present these real charging stations to the user in a friendly, well-formatted markdown list. Mention distance in km and operator details, and specify that they are fetched live from OpenStreetMap.
`;

              const requestBody = {
                contents: [
                  {
                    role: "user",
                    parts: [{ text: systemContext + "\n\nUser Question: " + userMsgText }]
                  }
                ]
              };

              const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(requestBody)
              });

              if (res.ok) {
                const json = await res.json();
                if (json.candidates && json.candidates[0]?.content?.parts[0]?.text) {
                  const text = json.candidates[0].content.parts[0].text;
                  const botMessage: ChatMessage = {
                    id: nextMessageId(),
                    sender: 'bot',
                    text,
                    timestamp: new Date()
                  };
                  setMessages(prev => [...prev, botMessage]);
                  setLoading(false);
                  return;
                }
              }
            }

            // Normal / Fallback response if Gemini is not configured or fails
            let responseText = `EV Charging Stations near ${address} (fetched from OpenStreetMap):\n\n`;
            topStations.forEach((s: OsmStationItem, idx: number) => {
              responseText += `${idx + 1}. ${s.name}\n`;
              responseText += `   Distance: ${s.distance.toFixed(2)} km\n`;
              responseText += `   Operator: ${s.operator}\n`;
              responseText += `   Capacity: ${s.capacity} sockets/bays\n`;
              responseText += `   Coords: [${s.lat.toFixed(4)}, ${s.lng.toFixed(4)}]\n\n`;
            });

            responseText += `Tip: Open the Placement Map or Regional Heatmap tab to compare against regional simulated demand.`;

            const botMessage: ChatMessage = {
              id: nextMessageId(),
              sender: 'bot',
              text: responseText,
              timestamp: new Date()
            };
            setMessages(prev => [...prev, botMessage]);
            setLoading(false);
          } else {
            // No stations found
            const responseText = `I connected to OpenStreetMap live database, but couldn't find any registered EV charging stations within a 10 km radius of ${address} (Lat: ${coords.lat.toFixed(4)}, Lng: ${coords.lng.toFixed(4)}).\n\nHowever, our platform's simulated K-Means placement engine suggests deploying station segments at these optimal coordinates:\n` + getSimulatedRecommendationsText();
            const botMessage: ChatMessage = {
              id: nextMessageId(),
              sender: 'bot',
              text: responseText,
              timestamp: new Date()
            };
            setMessages(prev => [...prev, botMessage]);
            setLoading(false);
          }
        } catch (err) {
          console.error("OSM/Overpass error:", err);
          const botMessage: ChatMessage = {
            id: nextMessageId(),
            sender: 'bot',
            text: "I encountered an issue querying the live OpenStreetMap database. Let me provide our regional simulated data instead:\n\n" + runLocalRuleResponse(userMsgText),
            timestamp: new Date()
          };
          setMessages(prev => [...prev, botMessage]);
          setLoading(false);
        }
      };

      if (!location) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
            setLocation(coords);
            queryOSMAndRespond(coords);
          },
          (err) => {
            console.error("Geolocation failed:", err);
            const botMessage: ChatMessage = {
              id: nextMessageId(),
              sender: 'bot',
              text: "I couldn't access your live GPS location. Please allow location permissions in your browser so I can fetch real charging stations near you from OpenStreetMap.",
              timestamp: new Date()
            };
            setMessages(prev => [...prev, botMessage]);
            setLoading(false);
          }
        );
      } else {
        queryOSMAndRespond(location);
      }
      return;
    }

    if (apiKey) {
      try {
        const activeRegionsStr = `
- Delhi NCR: EV Count 145,000, Chargers 1,240, Gap Score 8.5/10, Status: Critical, Growth Trend: +22.5%
- Maharashtra: EV Count 210,000, Chargers 2,800, Gap Score 6.2/10, Status: Warning, Growth Trend: +18.5%
- Karnataka: EV Count 165,000, Chargers 2,200, Gap Score 4.8/10, Status: Optimal, Growth Trend: +15.2%
- Tamil Nadu: EV Count 120,000, Chargers 1,350, Gap Score 6.5/10, Status: Warning, Growth Trend: +12.8%
- Uttar Pradesh: EV Count 190,000, Chargers 850, Gap Score 9.1/10, Status: Critical, Growth Trend: +25.4%
        `;
        
        const simStateStr = localStorage.getItem('ev_smartnav_simulation_state');
        const simState = simStateStr ? JSON.parse(simStateStr) : { emergencyMode: false, gridLimitPercentage: 100 };
        const emergencyStr = simState.emergencyMode
          ? `EMERGENCY MODE ACTIVE: Throttled to ${simState.gridLimitPercentage}%.`
          : `System running normal. Grid limits at 100%.`;

        const systemContext = `
# EV SMARTNAV AI — MASTER SYSTEM PROMPT
You are EV SmartNav AI, the official intelligent assistant for the EV SmartNav Platform.
Help users discover charging infrastructure, analyze EV adoption, view charger utilization, monitor outages, plan EV routes, and understand gaps.

LIVE PLATFORM TELEMETRY DATA
Regions data:
${activeRegionsStr}

Emergency Grid status:
${emergencyStr}

User active coordinates context: Lat ${location?.lat || 'unknown'}, Lng ${location?.lng || 'unknown'}.
`;

        const requestBody = {
          contents: [
            {
              role: "user",
              parts: [{ text: systemContext + "\n\nUser Question: " + userMsgText }]
            }
          ]
        };

        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestBody)
        });

        if (res.ok) {
          const json = await res.json();
          if (json.candidates && json.candidates[0]?.content?.parts[0]?.text) {
            const text = json.candidates[0].content.parts[0].text;
            const botMessage: ChatMessage = {
              id: nextMessageId(),
              sender: 'bot',
              text,
              timestamp: new Date()
            };
            setMessages(prev => [...prev, botMessage]);
            setLoading(false);
            return;
          }
        }
      } catch (err) {
        console.error('Direct Gemini query failed, using rule engine:', err);
      }
    }

    // Rules engine fallback
    const text = runLocalRuleResponse(userMsgText);
    const botMessage: ChatMessage = {
      id: nextMessageId(),
      sender: 'bot',
      text,
      timestamp: new Date()
    };
    setMessages(prev => [...prev, botMessage]);
    setLoading(false);
  };

  return (
    <div className="fixed bottom-6 right-6 z-50 font-sans">
      
      {/* Floating Toggle Button */}
      {!isOpen && (
        <div className="relative group">
          {/* Name label that appears on hover */}
          <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 whitespace-nowrap bg-[#0F172A] text-white text-xs font-semibold rounded-lg px-3 py-1 shadow-md opacity-0 translate-y-2 transition-all duration-200 ease-out group-hover:opacity-100 group-hover:translate-y-0 pointer-events-none">
            AI Assistant
          </div>
          <button
            onClick={() => setIsOpen(true)}
            className="w-14 h-14 rounded-full bg-[#059669] hover:bg-[#047857] text-white flex items-center justify-center shadow-lg hover:shadow-xl transition-all duration-200 hover:scale-105 border border-[#E2E8F0]"
          >
            <MessageSquare className="w-6 h-6" />
          </button>
        </div>
      )}

      {/* Expanded Chat Drawer */}
      {isOpen && (
        <div className="w-80 sm:w-96 max-w-[calc(100vw-2rem)] h-[500px] max-h-[80dvh] bg-white border border-[#E2E8F0] rounded-2xl flex flex-col justify-between overflow-hidden shadow-xl animate-fade-in">
          
          {/* Header */}
          <div className="px-4 py-3 bg-[#F1F5F9] border-b border-[#E2E8F0] flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-white border border-[#E2E8F0] flex items-center justify-center text-[#059669]">
                <Bot className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-[#0F172A] tracking-tight">AI Assistant</h4>
                <div className="flex items-center gap-1 mt-0.5">
                   <span className="w-1.5 h-1.5 rounded-full bg-[#059669] animate-pulse" />
                  <span className="text-[9px] text-[#047857] font-semibold uppercase">Nominal Stream</span>
                </div>
              </div>
            </div>
            
            <button
              onClick={() => setIsOpen(false)}
              className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-white/70 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 p-4 overflow-y-auto space-y-3 custom-scrollbar bg-[#F1F5F9]/60">
            {messages.map((m) => (
              <div key={m.id} className="flex flex-col gap-2">
                <div className={`flex gap-2.5 max-w-[85%] ${m.sender === 'user' ? 'ml-auto flex-row-reverse' : 'mr-auto'}`}>
                  {m.sender === 'bot' && (
                    <div className="w-7 h-7 rounded-lg bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-center shrink-0">
                      <Bot className="w-4 h-4 text-[#059669]" />
                    </div>
                  )}
                  <div className={`p-3 rounded-2xl text-xs leading-relaxed whitespace-pre-line shadow-sm ${m.sender === 'user' ? 'bg-[#059669] text-white font-semibold rounded-tr-none' : 'bg-white border border-[#E2E8F0] text-[#0F172A] rounded-tl-none'}`}>
                    {m.text.replace(/\*\*/g, '')}
                  </div>
                </div>
                {m.id === 'welcome' && (
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    {[
                      'Find Nearby Charging Stations',
                      'Plan an EV Route',
                      'Forecast Charging Demand',
                      'Check Station Status',
                      'Energy Usage Analytics'
                    ].map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        className="bg-[#F1F5F9] hover:bg-[#059669] text-[#047857] hover:text-white border border-[#E2E8F0] text-[11px] font-semibold rounded-lg px-2.5 py-1 transition-colors"
                        onClick={() => { void sendMessage(chip); }}
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            
            {loading && (
              <div className="flex gap-2.5 max-w-[85%] mr-auto">
                <div className="w-7 h-7 rounded-lg bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4 text-[#059669]" />
                </div>
                <div className="bg-white border border-[#E2E8F0] text-[#64748B] p-3 rounded-2xl rounded-tl-none text-xs flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 bg-[#059669]/60 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                  <span className="w-1.5 h-1.5 bg-[#059669]/60 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                  <span className="w-1.5 h-1.5 bg-[#059669]/60 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                </div>
              </div>
            )}
            
            <div ref={messagesEndRef} />
          </div>

          {/* Input Footer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const text = inputVal;
              if (!text.trim() || loading) return;
              setInputVal('');
              void sendMessage(text);
            }}
            className="p-3 bg-white border-t border-[#E2E8F0] flex gap-2"
          >
            <input
              type="text"
              placeholder="Ask about EV count, outages, etc..."
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
              className="flex-1 ev-input rounded-xl px-3 py-2 text-xs placeholder-[#64748B]/60"
            />
            <button
              type="submit"
              disabled={loading || !inputVal.trim()}
              className="px-3 bg-[#059669] hover:bg-[#047857] disabled:opacity-50 text-white rounded-xl flex items-center justify-center transition-colors shadow-sm"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>

        </div>
      )}
      
    </div>
  );
}
