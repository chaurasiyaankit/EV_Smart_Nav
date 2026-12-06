import React, { useState } from 'react';
import { MapPin, Navigation, Zap, Plus, X, Route as RouteIcon } from 'lucide-react';

interface JourneyPlannerProps {
  onRouteCalculated: (routeData: {
    source: string;
    destination: string;
    stops: string[];
    battery: string;
    connector: string;
    distance: number;
  }) => void;
  currentBattery: string;
  layout?: 'vertical' | 'horizontal';
}

export function JourneyPlanner({
  onRouteCalculated,
  currentBattery,
  layout = 'vertical',
}: JourneyPlannerProps) {
  const [source, setSource] = useState('');
  const [destination, setDestination] = useState('');
  const [stops, setStops] = useState<string[]>([]);
  const [connector, setConnector] = useState('Type 2');
  const [isCalculating, setIsCalculating] = useState(false);

  const handleAddStop = () => {
    setStops([...stops, '']);
  };

  const handleRemoveStop = (index: number) => {
    const newStops = [...stops];
    newStops.splice(index, 1);
    setStops(newStops);
  };

  const handleStopChange = (index: number, value: string) => {
    const newStops = [...stops];
    newStops[index] = value;
    setStops(newStops);
  };

  const handleUseMyLocation = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition((pos) => {
        setSource(`${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`);
      });
    }
  };

  const calculateRoute = async () => {
    setIsCalculating(true);
    try {
      await onRouteCalculated({
        source,
        destination,
        stops,
        battery: currentBattery,
        connector,
        distance: 0,
      });
    } finally {
      setIsCalculating(false);
    }
  };

  return (
    <div
      className={`bg-white border border-[#E2E8F0] shadow-[0_10px_28px_rgba(23,43,58,0.05)] ${
        layout === 'horizontal' ? 'rounded-2xl p-4 sm:p-5' : 'rounded-3xl p-6'
      } relative overflow-hidden`}
    >
      {layout === 'vertical' && (
        <div className="flex items-center gap-2.5 mb-5">
          <div className="w-8 h-8 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-center text-[#059669]">
            <RouteIcon className="w-4 h-4" />
          </div>
          <h2 className="text-xl font-extrabold text-[#0F172A] tracking-tight">Journey Details</h2>
        </div>
      )}

      <div
        className={
          layout === 'horizontal'
            ? 'flex flex-col lg:flex-row lg:items-end gap-3.5 overflow-x-auto scrollbar-hide pb-1'
            : 'space-y-4'
        }
      >
        {/* Current Location */}
        <div className={layout === 'horizontal' ? 'flex-1 min-w-[200px]' : ''}>
          <div className="flex items-center justify-between mb-1.5">
            <label
              className={
                layout === 'horizontal'
                  ? 'text-xs font-bold text-[#64748B]'
                  : 'text-sm font-bold text-[#0F172A]'
              }
            >
              Current Location
            </label>
            {layout === 'vertical' && (
              <button
                type="button"
                onClick={handleUseMyLocation}
                className="text-xs font-bold text-[#059669] flex items-center gap-1 hover:text-[#047857] transition-colors"
              >
                <Navigation className="w-3 h-3" />
                Use My Location
              </button>
            )}
          </div>
          <div className="relative">
            <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#059669]" />
            <input
              type="text"
              placeholder="e.g. Indore, MP or Lat, Lng"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="w-full bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl pl-10 pr-4 py-2.5 text-[#0F172A] placeholder-[#64748B]/60 focus:outline-none focus:bg-white focus:border-[#059669] focus:ring-2 focus:ring-[#059669]/15 transition-all text-sm"
            />
          </div>
        </div>

        {/* Dynamic Stops */}
        {stops.map((stop, index) => (
          <div key={index} className={layout === 'horizontal' ? 'flex-1 min-w-[200px]' : 'relative'}>
            <label
              className={`${
                layout === 'horizontal' ? 'text-xs text-[#64748B]' : 'text-sm text-[#0F172A]'
              } font-bold block mb-1.5`}
            >
              Stop {index + 1}
            </label>
            <div className="relative flex items-center gap-2">
              <div className="relative flex-1">
                <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#059669]" />
                <input
                  type="text"
                  placeholder="e.g. Charging Station A"
                  value={stop}
                  onChange={(e) => handleStopChange(index, e.target.value)}
                  className="w-full bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl pl-10 pr-4 py-2.5 text-[#0F172A] placeholder-[#64748B]/60 focus:outline-none focus:bg-white focus:border-[#059669] transition-all text-sm"
                />
              </div>
              <button
                type="button"
                onClick={() => handleRemoveStop(index)}
                className="w-10 h-10 rounded-xl bg-red-50 border border-red-200 flex items-center justify-center text-red-600 hover:bg-red-100 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}

        {/* Add Stop Button */}
        {layout === 'vertical' && (
          <button
            type="button"
            onClick={handleAddStop}
            className="text-xs font-bold text-[#059669] flex items-center gap-1 hover:text-[#047857] transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Stop
          </button>
        )}

        {/* Destination */}
        <div className={layout === 'horizontal' ? 'flex-1 min-w-[200px]' : ''}>
          <div className="flex items-center justify-between mb-1.5">
            <label
              className={`${
                layout === 'horizontal' ? 'text-xs text-[#64748B]' : 'text-sm text-[#0F172A]'
              } font-bold block`}
            >
              Destination
            </label>
            {layout === 'horizontal' && (
              <button
                type="button"
                onClick={handleAddStop}
                className="text-xs font-bold text-[#059669] hover:text-[#047857] transition-colors"
              >
                + Add Stop
              </button>
            )}
          </div>
          <div className="relative">
            <RouteIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#059669]" />
            <input
              type="text"
              placeholder="e.g. Bhopal, MP"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              className="w-full bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl pl-10 pr-4 py-2.5 text-[#0F172A] placeholder-[#64748B]/60 focus:outline-none focus:bg-white focus:border-[#059669] focus:ring-2 focus:ring-[#059669]/15 transition-all text-sm"
            />
          </div>
        </div>

        {/* Connector Type */}
        <div className={layout === 'horizontal' ? 'w-full lg:w-36 min-w-[128px]' : ''}>
          <label
            className={`${
              layout === 'horizontal' ? 'text-xs text-[#64748B]' : 'text-sm text-[#0F172A]'
            } font-bold block mb-1.5`}
          >
            Connector
          </label>
          <div className="relative">
            <Zap className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#059669] z-10" />
            <select
              value={connector}
              onChange={(e) => setConnector(e.target.value)}
              className="w-full bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl pl-10 pr-4 py-2.5 text-[#0F172A] font-medium focus:outline-none focus:bg-white focus:border-[#059669] transition-all text-sm appearance-none relative z-0"
            >
              <option>Type 2</option>
              <option>CCS2</option>
              <option>CHAdeMO</option>
              <option>Tesla Supercharger</option>
            </select>
          </div>
        </div>

        {/* Submit Button */}
        <button
          type="button"
          onClick={calculateRoute}
          disabled={isCalculating || !source || !destination}
          className={`${
            layout === 'horizontal' ? 'px-6 py-2.5 shrink-0' : 'w-full py-3 mt-2'
          } bg-gradient-to-r from-[#059669] to-[#047857] hover:opacity-95 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold rounded-xl transition-all flex items-center justify-center gap-2 shadow-[0_6px_18px_rgba(7,155,80,0.22)] text-sm`}
        >
          {isCalculating ? (
            <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            <>
              <Zap className="w-4 h-4" />
              <span>Generate AI Recommendation</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
