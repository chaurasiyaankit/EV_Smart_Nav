import React from 'react';
import { Activity, Cpu, MapPin, Navigation, Search } from 'lucide-react';

const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    title: 'Enter Destination',
    desc: 'Search your route via OpenStreetMap Nominatim geocoding alongside your battery percentage and reserve threshold.',
    icon: MapPin,
  },
  {
    step: '02',
    title: 'Analyze Battery',
    desc: 'FastAPI evaluates GraphHopper distance, speed, elevation delta, and traffic dynamics using the XGBoost Energy Regressor.',
    icon: Cpu,
  },
  {
    step: '03',
    title: 'Find Charging Station',
    desc: 'When projected arrival charge drops below safety buffer, EV SmartNav picks a reachable PostGIS charger with open slots.',
    icon: Search,
  },
  {
    step: '04',
    title: 'Optimized Navigation',
    desc: 'Follow your split origin-to-pit-stop-to-destination route, reserve a bay conflict-free, and earn Eco Points.',
    icon: Navigation,
  },
] as const;

export const HowItWorksSection: React.FC = () => {
  return (
    <section id="how-it-works" className="py-16 sm:py-24 bg-white border-b border-[#E2E8F0]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto space-y-3 mb-12 sm:mb-14">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D1FAE5] text-[#059669] text-xs font-bold uppercase tracking-wider">
            <Activity className="w-3.5 h-3.5" />
            <span>How It Works</span>
          </span>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0F172A] tracking-tight">
            Intelligent EV Routing in Four Simple Steps
          </h2>
          <p className="text-base text-[#64748B] font-medium">
            Coordinated route calculation, machine learning energy forecasting, and database-enforced bay booking.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {HOW_IT_WORKS_STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="bg-[#F1F5F9] rounded-3xl border border-[#E2E8F0] p-6 shadow-xs hover:border-[#059669] hover:-translate-y-0.5 transition-all"
              >
                <div className="flex items-center justify-between mb-5">
                  <div className="w-11 h-11 rounded-2xl bg-white border border-[#E2E8F0] text-[#059669] flex items-center justify-center shadow-xs">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-extrabold tracking-widest text-[#059669] bg-[#D1FAE5] px-2.5 py-1 rounded-full">
                    STEP {item.step}
                  </span>
                </div>
                <h3 className="text-lg font-extrabold text-[#0F172A] mb-2">{item.title}</h3>
                <p className="text-sm text-[#64748B] leading-relaxed">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

