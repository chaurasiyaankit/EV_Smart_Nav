import React, { useState } from 'react';
import { AlertTriangle, PhoneCall, MapPin, ShieldAlert, Wind, ZapOff, BatteryWarning, Wrench, XCircle } from 'lucide-react';

export default function EmergencyModePage({ onFindClosestCharger }: { onFindClosestCharger?: () => void }) {
  const [sosActive, setSosActive] = useState(false);
  const [towRequested, setTowRequested] = useState(false);

  return (
    <div className="flex flex-col gap-6 w-full min-w-0 pb-10">
      {/* Header */}
      <div className="flex justify-between items-end mb-2">
        <div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-red-600 mb-1.5 flex items-center gap-3">
            <ShieldAlert className="w-8 h-8" />
            Emergency Mode
          </h2>
          <p className="text-[#64748B] font-medium">
            Critical tools for low-battery or vehicle breakdown situations.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left Column */}
        <div className="flex flex-col gap-6">
          {/* Huge SOS Button */}
          <div
            className={`border rounded-3xl p-8 flex flex-col items-center justify-center text-center transition-all duration-300 relative overflow-hidden shadow-[0_10px_28px_rgba(23,43,58,0.05)] ${
              sosActive
                ? 'bg-red-50 border-red-400 shadow-[0_0_40px_rgba(220,38,38,0.18)]'
                : 'bg-white border-red-200 hover:border-red-400'
            }`}
          >
            {sosActive && (
              <div className="absolute inset-0 bg-red-500/5 animate-pulse pointer-events-none" />
            )}

            <button
              onClick={() => setSosActive(!sosActive)}
              className={`w-32 h-32 rounded-full flex items-center justify-center mb-6 transition-all duration-300 shadow-lg ${
                sosActive
                  ? 'bg-red-600 text-white shadow-[0_0_30px_rgba(220,38,38,0.5)] scale-105'
                  : 'bg-red-50 border-4 border-red-200 text-red-600 hover:bg-red-100 hover:border-red-300'
              }`}
            >
              <AlertTriangle className={`w-12 h-12 ${sosActive ? 'animate-bounce' : ''}`} />
            </button>

            <h3 className={`text-2xl font-extrabold mb-2 ${sosActive ? 'text-red-700' : 'text-red-600'}`}>
              {sosActive ? 'SOS TRANSMITTING' : 'ACTIVATE SOS'}
            </h3>
            <p className="text-[#64748B] text-sm max-w-sm">
              {sosActive
                ? 'Your GPS coordinates are being broadcasted to nearby emergency services and tow trucks.'
                : 'Tap to instantly share your live location with emergency services and roadside assistance.'}
            </p>

            {sosActive && (
              <button
                onClick={() => setSosActive(false)}
                className="mt-6 px-6 py-2 bg-white border border-red-200 hover:bg-red-50 text-red-700 rounded-full font-bold text-sm transition-colors flex items-center gap-2"
              >
                <XCircle className="w-4 h-4" /> Cancel SOS
              </button>
            )}
          </div>

          {/* Quick Actions */}
          <div className="grid grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => onFindClosestCharger?.()}
              className="bg-white border border-[#E2E8F0] hover:border-[#059669] hover:bg-[#F1F5F9]/50 transition-all p-6 rounded-3xl flex flex-col items-center justify-center gap-3 text-center group shadow-[0_8px_24px_rgba(23,43,58,0.04)]"
            >
              <div className="w-12 h-12 rounded-full bg-[#F1F5F9] border border-[#E2E8F0] text-[#059669] flex items-center justify-center group-hover:scale-110 transition-transform">
                <MapPin className="w-6 h-6" />
              </div>
              <div>
                <div className="font-extrabold text-[#0F172A] mb-1">Closest Charger</div>
                <div className="text-xs text-[#64748B]">Open Station Explorer</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTowRequested((prev) => !prev)}
              className={`border transition-all p-6 rounded-3xl flex flex-col items-center justify-center gap-3 text-center group shadow-[0_8px_24px_rgba(23,43,58,0.04)] ${
                towRequested
                  ? 'bg-sky-50 border-sky-300'
                  : 'bg-white border-[#E2E8F0] hover:border-sky-300 hover:bg-sky-50/40'
              }`}
            >
              <div className="w-12 h-12 rounded-full bg-sky-50 border border-sky-200 text-sky-600 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Wrench className="w-6 h-6" />
              </div>
              <div>
                <div className="font-extrabold text-[#0F172A] mb-1">
                  {towRequested ? 'Roadside Requested' : 'Tow Truck'}
                </div>
                <div className="text-xs text-[#64748B]">
                  {towRequested
                    ? 'Simulated alert • Dial 112 / 1073 for real help'
                    : 'Simulate roadside dispatch'}
                </div>
              </div>
            </button>
          </div>
        </div>

        {/* Right Column - Battery Preservation Guide */}
        <div className="bg-white border border-[#E2E8F0] rounded-3xl p-6 sm:p-8 shadow-[0_8px_24px_rgba(23,43,58,0.04)]">
          <div className="flex items-center gap-3 mb-7">
            <div className="p-3 bg-amber-50 border border-amber-200 text-amber-600 rounded-xl">
              <BatteryWarning className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-xl font-extrabold text-[#0F172A]">Critical Battery Guide</h3>
              <p className="text-sm text-amber-700 font-semibold">
                Follow these steps immediately to maximize remaining range.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex items-start gap-4 p-4 rounded-2xl bg-[#F1F5F9] border border-[#E2E8F0]">
              <div className="mt-1 text-red-600">
                <Wind className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-[#0F172A] font-bold mb-1">1. Turn off AC/Heater</h4>
                <p className="text-sm text-[#64748B]">
                  Climate control consumes massive battery power. Turn it off completely to instantly gain 10-15% range.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-4 p-4 rounded-2xl bg-[#F1F5F9] border border-[#E2E8F0]">
              <div className="mt-1 text-[#059669]">
                <ZapOff className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-[#0F172A] font-bold mb-1">2. Limit Speed to 60 km/h</h4>
                <p className="text-sm text-[#64748B]">
                  Aerodynamic drag squares with speed. Driving at 60 km/h instead of 100 km/h drastically reduces battery drain.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-4 p-4 rounded-2xl bg-[#F1F5F9] border border-[#E2E8F0]">
              <div className="mt-1 text-sky-600">
                <PhoneCall className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-[#0F172A] font-bold mb-1">3. Avoid Hard Braking</h4>
                <p className="text-sm text-[#64748B]">
                  Use regenerative braking by slowly lifting off the accelerator instead of using the brake pedal.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-7 p-4 bg-red-50 border border-red-200 rounded-2xl">
            <h4 className="text-red-700 font-bold flex items-center gap-2 mb-1.5">
              <AlertTriangle className="w-4 h-4" /> Warning
            </h4>
            <p className="text-sm text-red-900/80 leading-relaxed">
              If your battery drops below 2%, pull over to a safe location immediately. The car may shut down the drivetrain without further warning to protect the battery cells from permanent damage.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
