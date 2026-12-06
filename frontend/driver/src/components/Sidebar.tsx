import React from 'react';
import {
  LayoutDashboard,
  Navigation,
  Zap,
  BrainCircuit,
  History,
  BarChart3,
  Settings,
  HelpCircle,
  ShieldAlert,
  CalendarCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function Sidebar({
  activeTab,
  setActiveTab,
  isOpen = false,
  onClose,
}: {
  activeTab: string;
  setActiveTab: (t: string) => void;
  isOpen?: boolean;
  onClose?: () => void;
}) {
  const { profile } = useAuth();

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'navigation', label: 'Route Planner', icon: Navigation },
    { id: 'stations', label: 'Charging Stations', icon: Zap },
    { id: 'bookings', label: 'My Bookings', icon: CalendarCheck },
    { id: 'ai', label: 'AI Prediction', icon: BrainCircuit },
    { id: 'history', label: 'Trip History', icon: History },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'emergency', label: 'Emergency Mode', icon: ShieldAlert },
  ];

  const bottomItems = [
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'help', label: 'Help & Support', icon: HelpCircle },
  ];

  const ecoPoints = profile?.eco_points ?? 0;

  const handleSelect = (id: string) => {
    setActiveTab(id);
    onClose?.();
  };

  return (
    <>
      {isOpen && (
        <div
          onClick={() => onClose?.()}
          className="fixed inset-0 bg-[#0F172A]/40 backdrop-blur-sm z-30 lg:hidden"
        />
      )}
      <aside
        className={`w-64 border-r border-[#E2E8F0] bg-white shadow-[4px_0_24px_rgba(15,23,42,0.04)] flex flex-col h-screen fixed left-0 top-0 z-40 transition-transform duration-300 ${
          isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-5 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-10 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-center p-1 shrink-0 shadow-xs">
              <img
                src="/logo.png"
                alt="EV SmartNav Logo"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="leading-none truncate">
              <div className="text-lg font-extrabold tracking-tight">
                <span className="text-[#0F172A]">EV </span>
                <span className="text-[#059669]">SmartNav</span>
              </div>
              <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#64748B] block mt-0.5">
                Driver Portal
              </span>
            </div>
          </div>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close navigation menu"
              className="lg:hidden p-2 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <nav className="flex-1 px-3.5 py-4 space-y-1 overflow-y-auto custom-scrollbar">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const isEmergency = item.id === 'emergency';
            return (
              <button
                key={item.id}
                onClick={() => handleSelect(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                  isActive
                    ? isEmergency
                      ? 'bg-red-50 text-red-700 border border-red-200 shadow-xs font-bold'
                      : 'bg-[#D1FAE5] text-[#059669] border border-[#059669]/25 shadow-xs font-bold'
                    : 'text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] border border-transparent'
                }`}
              >
                <Icon
                  className={`w-[18px] h-[18px] shrink-0 ${
                    isActive
                      ? isEmergency
                        ? 'text-red-600'
                        : 'text-[#059669]'
                      : isEmergency
                      ? 'text-red-600'
                      : 'text-[#64748B]'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}

          {/* Eco Points Widget in Sidebar */}
          <div className="mt-6 mx-1 p-4 rounded-2xl bg-[#F1F5F9] border border-[#E2E8F0] shadow-xs">
            <p className="text-[10px] text-[#047857] uppercase tracking-widest font-extrabold mb-1">
              Eco Points
            </p>
            <p className="text-2xl font-extrabold text-[#0F172A]">{ecoPoints.toLocaleString()}</p>
            <p className="text-xs text-[#059669] font-semibold mt-1">
              {ecoPoints === 0
                ? 'Start driving to earn'
                : `+${Math.min(ecoPoints, 120)} total earned`}
            </p>
          </div>
        </nav>

        <div className="p-3.5 border-t border-[#E2E8F0] space-y-1">
          {bottomItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleSelect(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                  isActive
                    ? 'bg-[#D1FAE5] text-[#059669] border border-[#059669]/25 shadow-xs font-bold'
                    : 'text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] border border-transparent'
                }`}
              >
                <Icon className={`w-[18px] h-[18px] ${isActive ? 'text-[#059669]' : 'text-[#64748B]'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </aside>
    </>
  );
}
