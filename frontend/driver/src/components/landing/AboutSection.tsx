import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Building2, Car, CheckCircle2, Database, Shield } from 'lucide-react';

const DRIVER_POINTS = [
  'AI route planning with automatic charging stops (/api/route)',
  'Charging station discovery via Supabase, OpenChargeMap & OSM',
  'Conflict-free slot booking backed by PostgreSQL btree_gist',
];

const GOV_POINTS = [
  'Prophet weekly EV demand forecasting & confidence intervals',
  'Regional Gap Score heatmaps & K-Means station placement AI',
  'Invitation-based registration & manual admin approval RBAC',
];

export const AboutSection: React.FC = () => {
  return (
    <section id="about" className="py-16 sm:py-24 bg-[#0F172A] text-white border-b border-[#047857]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto space-y-3 mb-12">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#059669]/20 border border-[#059669]/40 text-[#D1FAE5] text-xs font-bold uppercase tracking-wider">
            <Shield className="w-3.5 h-3.5 text-[#059669]" />
            <span>About EV SmartNav</span>
          </span>
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
            Two Interconnected Portals on One Unified Origin
          </h2>
          <p className="text-base text-[#D1FAE5]/80 font-medium">
            Built with React, TypeScript, FastAPI, Python ML, Supabase Auth, PostgreSQL + PostGIS, GraphHopper, OpenStreetMap, and Row Level Security.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8">
          {/* Driver Portal Overview */}
          <div className="bg-white/6 backdrop-blur-sm rounded-3xl border border-white/12 p-7 sm:p-8 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-4 mb-5">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#059669] to-[#059669] text-white flex items-center justify-center shadow-md">
                  <Car className="w-6 h-6" />
                </div>
                <span className="px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[#D1FAE5] text-xs font-bold">
                  Driver Portal · /dashboard
                </span>
              </div>

              <h3 className="text-2xl font-extrabold text-white mb-2">For EV Drivers</h3>
              <p className="text-sm sm:text-base text-[#D1FAE5]/75 leading-relaxed mb-6">
                Plan long-distance electric trips with real battery forecasts, discover available fast chargers, book slots atomically, and track CO₂ savings.
              </p>

              <ul className="space-y-3 mb-7">
                {DRIVER_POINTS.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-sm text-white/90 font-medium">
                    <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-4 border-t border-white/10">
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-bold text-[#0F172A] bg-white hover:bg-[#D1FAE5] transition-colors"
              >
                <span>Open Driver Portal</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          {/* Government & Operator Portal Overview */}
          <div className="bg-white/6 backdrop-blur-sm rounded-3xl border border-white/12 p-7 sm:p-8 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-4 mb-5">
                <div className="w-12 h-12 rounded-2xl bg-[#D1FAE5] text-[#0F172A] flex items-center justify-center shadow-md">
                  <Building2 className="w-6 h-6" />
                </div>
                <span className="px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[#D1FAE5] text-xs font-bold">
                  Gov &amp; Operator · /admin
                </span>
              </div>

              <h3 className="text-2xl font-extrabold text-white mb-2">
                For Government &amp; Operators
              </h3>
              <p className="text-sm sm:text-base text-[#D1FAE5]/75 leading-relaxed mb-6">
                Identify charger deserts, forecast weekly grid load, evaluate candidate sites via spatial K-Means scoring, and manage live bay utilization.
              </p>

              <ul className="space-y-3 mb-7">
                {GOV_POINTS.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-sm text-white/90 font-medium">
                    <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
              <a
                href="/admin"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-bold text-white bg-gradient-to-r from-[#059669] to-[#059669] hover:opacity-95 transition-all"
              >
                <span>Open Government Portal</span>
                <ArrowRight className="w-4 h-4" />
              </a>
              <span className="inline-flex items-center gap-1.5 text-xs text-[#D1FAE5]/75 font-semibold">
                <Database className="w-3.5 h-3.5 text-[#059669]" />
                <span>Supabase JWT + RLS Protected</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

