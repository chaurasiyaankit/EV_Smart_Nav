import React from 'react';
import {
  ArrowRight,
  BatteryCharging,
  Compass,
  MapPin,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { AuthPanel } from './AuthPanel';
import type { PublicHealthStatus } from './types';

interface HeroSectionProps {
  health: PublicHealthStatus | null;
  autoRedirectIfSignedIn?: boolean;
  onGetStarted: () => void;
  onHowItWorks: () => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  health,
  autoRedirectIfSignedIn = false,
  onGetStarted,
  onHowItWorks,
}) => {
  return (
    <section
      id="hero"
      className="relative overflow-hidden bg-[#F1F5F9] min-h-[calc(100vh-72px)] flex items-center py-8 sm:py-12 lg:py-10 border-b border-[#E2E8F0]"
    >
      {/* Subtle Eco Green Atmospheric Wave & Soft Radial Highlights */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden z-0" aria-hidden="true">
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 12% 18%, rgba(209, 250, 229, 0.85) 0%, transparent 46%), radial-gradient(circle at 86% 24%, rgba(209, 250, 229, 0.85) 0%, transparent 52%), linear-gradient(135deg, #F1F5F9 0%, #FFFFFF 48%, #F1F5F9 100%)',
          }}
        />
        <svg
          className="hidden lg:block absolute right-0 top-0 h-full w-[52%] opacity-75"
          viewBox="0 0 600 900"
          fill="none"
          preserveAspectRatio="none"
        >
          <path
            d="M120 0 C 30 260, 40 620, 140 900 L 600 900 L 600 0 Z"
            fill="url(#splitHeroWave)"
          />
          <defs>
            <linearGradient id="splitHeroWave" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#D1FAE5" stopOpacity="0.6" />
              <stop offset="55%" stopColor="#F1F5F9" stopOpacity="0.68" />
              <stop offset="100%" stopColor="#D1FAE5" stopOpacity="0.38" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* LEFT SIDE (50% Desktop / First on Mobile): EV SmartNav Information */}
          <div className="lg:col-span-6 space-y-5">
            {/* AI-Powered EV Mobility Badge */}
            <div>
              <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#D1FAE5] border border-[#D1FAE5] text-[#059669] text-xs font-bold tracking-wider uppercase shadow-[0_2px_10px_rgba(16,185,129,0.12)]">
                <Sparkles className="w-3.5 h-3.5 text-[#059669]" />
                <span>AI-Powered EV Mobility Ecosystem</span>
              </span>
            </div>

            {/* Main Hero Heading */}
            <h1 className="text-3xl sm:text-5xl xl:text-[50px] font-extrabold text-[#0F172A] leading-[1.08] tracking-tight">
              Powering Smarter{' '}
              <span className="relative inline-block text-[#059669]">
                Electric Mobility
                <svg
                  className="w-full h-3 mt-0.5"
                  viewBox="0 0 360 14"
                  fill="none"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path
                    d="M3 10C108 2.5 248 2.5 357 8"
                    stroke="url(#heroUnderlineGrad)"
                    strokeWidth="4"
                    strokeLinecap="round"
                  />
                  <defs>
                    <linearGradient
                      id="heroUnderlineGrad"
                      x1="0"
                      y1="0"
                      x2="360"
                      y2="0"
                      gradientUnits="userSpaceOnUse"
                    >
                      <stop offset="0%" stopColor="#059669" />
                      <stop offset="70%" stopColor="#059669" />
                      <stop offset="100%" stopColor="#D1FAE5" />
                    </linearGradient>
                  </defs>
                </svg>
              </span>
            </h1>

            {/* Project Description */}
            <p className="text-sm sm:text-base lg:text-[17px] text-[#64748B] leading-relaxed max-w-xl font-medium">
              Unifying GraphHopper EV route intelligence, XGBoost battery consumption modeling,
              conflict-free charging bay reservations, and Prophet regional grid demand forecasting
              in one unified platform.
            </p>

            {/* Primary & Secondary Action Buttons */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-0.5">
              <button
                type="button"
                onClick={onGetStarted}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl text-sm sm:text-base font-bold text-white bg-gradient-to-r from-[#059669] to-[#0F172A] hover:from-[#059669] hover:to-[#059669] shadow-[0_12px_28px_rgba(5,150,105,0.26)] hover:shadow-[0_16px_34px_rgba(5,150,105,0.32)] transition-all"
              >
                <span>Get Started</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onHowItWorks}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl text-sm sm:text-base font-bold text-[#0F172A] bg-white border border-[#E2E8F0] hover:border-[#059669] hover:bg-[#D1FAE5]/40 shadow-sm transition-all"
              >
                <Compass className="w-4 h-4 text-[#059669]" />
                <span>How It Works</span>
              </button>
            </div>

            {/* Technology Highlight Cards: GraphHopper, XGBoost ML, PostGIS GiST */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div className="rounded-2xl bg-white/95 border border-[#E2E8F0] p-3.5 shadow-[0_6px_18px_rgba(18,55,42,0.04)]">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#059669]">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Routing</span>
                </div>
                <div className="text-sm font-extrabold text-[#0F172A] mt-1">GraphHopper</div>
                <div className="text-[11px] text-[#64748B]">Auto Pit-Stops</div>
              </div>
              <div className="rounded-2xl bg-white/95 border border-[#E2E8F0] p-3.5 shadow-[0_6px_18px_rgba(18,55,42,0.04)]">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#059669]">
                  <Zap className="w-3.5 h-3.5" />
                  <span>Energy AI</span>
                </div>
                <div className="text-sm font-extrabold text-[#0F172A] mt-1">XGBoost ML</div>
                <div className="text-[11px] text-[#64748B]">R² 0.9978 Eval</div>
              </div>
              <div className="rounded-2xl bg-white/95 border border-[#E2E8F0] p-3.5 shadow-[0_6px_18px_rgba(18,55,42,0.04)]">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#059669]">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Booking</span>
                </div>
                <div className="text-sm font-extrabold text-[#0F172A] mt-1">PostGIS GiST</div>
                <div className="text-[11px] text-[#64748B]">Zero Overlaps</div>
              </div>
            </div>

            {/* Backend Status & Platform Information Badges */}
            <div className="flex flex-wrap items-center gap-2.5 text-xs font-semibold text-[#0F172A]">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#E2E8F0] shadow-xs">
                <span
                  className={`w-2 h-2 rounded-full ${
                    health?.status === 'ok' ? 'bg-[#059669]' : 'bg-[#059669]'
                  }`}
                />
                <span>
                  {health?.status === 'ok'
                    ? `Backend Online${health.model_version ? ` · XGBoost v${health.model_version}` : ''}`
                    : 'FastAPI Unified Architecture'}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#E2E8F0] shadow-xs">
                <ShieldCheck className="w-3.5 h-3.5 text-[#059669]" />
                <span>Supabase Auth + PostGIS RLS</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#E2E8F0] shadow-xs">
                <BatteryCharging className="w-3.5 h-3.5 text-[#059669]" />
                <span>Driver &amp; Gov Portals</span>
              </span>
            </div>
          </div>

          {/* RIGHT SIDE (50% Desktop / Second on Mobile): Integrated Authentication Panel */}
          <div className="lg:col-span-6 w-full">
            <AuthPanel autoRedirectIfSignedIn={autoRedirectIfSignedIn} />
          </div>
        </div>
      </div>
    </section>
  );
};
