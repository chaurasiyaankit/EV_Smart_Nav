import React, { useState } from 'react';
import { Bell, Battery, User, LogOut, Menu } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { normalizeRole } from '../lib/supabase';

interface TopBarProps {
  currentBattery: string;
  setCurrentBattery: (val: string) => void;
  onToggleMobileMenu?: () => void;
}

export function TopBar({ currentBattery, setCurrentBattery, onToggleMobileMenu }: TopBarProps) {
  const navigate = useNavigate();
  const { profile, vehicle, signOut } = useAuth();
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [notificationsRead, setNotificationsRead] = useState(false);

  const handleSignOut = async () => {
    await signOut();
    navigate('/auth');
  };

  // Use the shared battery state for global UI
  const batteryPct = Math.min(100, Math.max(0, parseInt(currentBattery, 10) || 0));
  const maxRange =
    vehicle?.total_range_km ||
    (vehicle?.battery_capacity_kwh ? vehicle.battery_capacity_kwh * 5 : 300);
  const estimatedRange = Math.round(maxRange * (batteryPct / 100));
  const canonicalRole = normalizeRole(profile?.role);

  return (
    <header className="h-[74px] border-b border-[#E2E8F0] bg-white/95 backdrop-blur-md flex items-center justify-between px-4 sm:px-8 sticky top-0 z-30 gap-4 shadow-[0_2px_14px_rgba(23,43,58,0.03)]">
      <div className="flex items-center gap-3 flex-1 min-w-0">
        {onToggleMobileMenu && (
          <button
            type="button"
            onClick={onToggleMobileMenu}
            aria-label="Open navigation menu"
            className="lg:hidden p-2 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] text-[#0F172A] hover:bg-[#F1F5F9] shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}

        {/* Battery Input */}
        <div className="relative max-w-xs flex items-center gap-3">
          <label className="hidden sm:inline text-sm font-semibold text-[#64748B] whitespace-nowrap">
            Current Battery (%)
          </label>
          <div className="relative flex-1 min-w-[96px]">
            <Battery className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#059669]" />
            <input
              type="number"
              min={0}
              max={100}
              aria-label="Current Battery Percentage"
              placeholder="e.g. 80"
              value={currentBattery}
              onChange={(e) => {
                const raw = e.target.value;
                if (raw === '') {
                  setCurrentBattery('');
                  return;
                }
                const num = Math.min(100, Math.max(0, Number(raw)));
                setCurrentBattery(Number.isNaN(num) ? '' : String(num));
              }}
              className="w-full bg-[#F1F5F9] border border-[#E2E8F0] rounded-full pl-10 pr-3 py-2 text-sm font-semibold text-[#0F172A] placeholder-[#64748B]/60 focus:outline-none focus:bg-white focus:border-[#059669] focus:ring-2 focus:ring-[#059669]/15 transition-all"
            />
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3 sm:gap-5">
        {/* Global Battery Status */}
        <div className="hidden xs:flex sm:flex items-center gap-2.5 px-3.5 py-2 rounded-full bg-[#F1F5F9] border border-[#E2E8F0]">
          <div className="flex items-center gap-1.5">
            <Battery className="w-4 h-4 text-[#059669]" />
            <span className="text-sm font-extrabold text-[#047857]">{batteryPct}%</span>
          </div>
          <div className="w-px h-4 bg-[#059669]/25" />
          <span className="text-xs text-[#0F172A] font-semibold">{estimatedRange} km</span>
        </div>

        {/* Notifications */}
        <div className="relative">
          <button
            type="button"
            aria-label="Notifications"
            onClick={() => setIsNotificationsOpen(!isNotificationsOpen)}
            className={`w-10 h-10 rounded-full border flex items-center justify-center transition-all relative ${
              isNotificationsOpen
                ? 'bg-[#F1F5F9] border-[#059669] text-[#059669]'
                : 'bg-[#F1F5F9] border-[#E2E8F0] text-[#0F172A] hover:bg-[#F1F5F9] hover:border-[#059669]/40'
            }`}
          >
            <Bell className="w-4 h-4" />
            {!notificationsRead && (
              <span className="absolute top-2 right-2 w-2 h-2 bg-[#059669] rounded-full ring-2 ring-white animate-pulse" />
            )}
          </button>

          {/* Dropdown Panel */}
          {isNotificationsOpen && (
            <div className="absolute right-0 mt-3 w-80 bg-white border border-[#E2E8F0] rounded-2xl shadow-[0_20px_50px_rgba(23,43,58,0.14)] overflow-hidden z-50 animate-dropdown-in">
              <div className="p-4 border-b border-[#F1F5F9] bg-[#F1F5F9] flex justify-between items-center">
                <h3 className="font-bold text-[#0F172A]">Notifications</h3>
                <span className="text-xs font-bold text-[#047857] bg-[#F1F5F9] border border-[#E2E8F0] px-2.5 py-0.5 rounded-full">
                  {notificationsRead ? 'All Read' : '3 Sample'}
                </span>
              </div>
              <div className="max-h-80 overflow-y-auto custom-scrollbar">
                <div className="p-4 border-b border-[#F1F5F9] hover:bg-[#F1F5F9] transition-colors cursor-pointer group">
                  <div className="flex items-start gap-3">
                    <div className="mt-1.5 w-2 h-2 rounded-full bg-[#059669] shrink-0" />
                    <div>
                      <p className="text-sm font-bold text-[#0F172A] group-hover:text-[#059669] transition-colors">
                        Route Optimized
                      </p>
                      <p className="text-xs text-[#64748B] mt-1">
                        Your daily commute route has been updated. You will save 4% more battery today.
                      </p>
                      <p className="text-[10px] text-[#64748B]/75 mt-2 font-semibold">10 mins ago</p>
                    </div>
                  </div>
                </div>

                <div className="p-4 border-b border-[#F1F5F9] hover:bg-[#F1F5F9] transition-colors cursor-pointer group">
                  <div className="flex items-start gap-3">
                    <div className="mt-1.5 w-2 h-2 rounded-full bg-[#059669] shrink-0" />
                    <div>
                      <p className="text-sm font-bold text-[#0F172A] group-hover:text-[#059669] transition-colors">
                        Eco Points Awarded
                      </p>
                      <p className="text-xs text-[#64748B] mt-1">
                        You earned 50 Eco Points for completing your last trip efficiently.
                      </p>
                      <p className="text-[10px] text-[#64748B]/75 mt-2 font-semibold">2 hours ago</p>
                    </div>
                  </div>
                </div>

                <div className="p-4 hover:bg-[#F1F5F9] transition-colors cursor-pointer group">
                  <div className="flex items-start gap-3">
                    <div className="mt-1.5 w-2 h-2 rounded-full bg-[#047857] shrink-0" />
                    <div>
                      <p className="text-sm font-bold text-[#0F172A] group-hover:text-[#047857] transition-colors">
                        New Station Alert
                      </p>
                      <p className="text-xs text-[#64748B] mt-1">
                        A new 150kW Ultra-Fast charger just opened 5km from your location.
                      </p>
                      <p className="text-[10px] text-[#64748B]/75 mt-2 font-semibold">Yesterday</p>
                    </div>
                  </div>
                </div>
              </div>
              <div className="p-3 bg-[#F1F5F9] text-center border-t border-[#F1F5F9]">
                <button
                  type="button"
                  onClick={() => setNotificationsRead(true)}
                  className="text-xs font-bold text-[#059669] hover:text-[#047857] transition-colors"
                >
                  {notificationsRead ? 'Marked as read' : 'Mark all as read'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Sign Out */}
        <button
          onClick={handleSignOut}
          title="Sign Out"
          aria-label="Sign Out"
          className="w-10 h-10 rounded-full bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-center hover:bg-red-50 hover:border-red-200 transition-colors group"
        >
          <LogOut className="w-4 h-4 text-[#64748B] group-hover:text-red-600 transition-colors" />
        </button>

        {/* User Profile */}
        <div className="flex items-center gap-3 pl-3 border-l border-[#E2E8F0]">
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#059669] to-[#047857] flex items-center justify-center overflow-hidden shadow-xs">
            <User className="w-5 h-5 text-white" />
          </div>
          <div className="hidden md:block">
            <p className="text-sm font-bold text-[#0F172A] leading-tight">
              {profile?.full_name || 'EV Driver'}
            </p>
            <p className="text-[11px] text-[#059669] font-bold capitalize">
              {canonicalRole === 'government'
                ? 'Government User'
                : canonicalRole === 'operator'
                ? 'Station Operator'
                : canonicalRole === 'admin'
                ? 'Administrator'
                : 'EV Driver'}
            </p>
          </div>
        </div>
      </div>
    </header>
  );
}
