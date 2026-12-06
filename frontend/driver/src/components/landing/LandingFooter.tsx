import React from 'react';
import { Link } from 'react-router-dom';
import { Mail } from 'lucide-react';

interface LandingFooterProps {
  onNavigateSection: (id: string) => void;
}

export const LandingFooter: React.FC<LandingFooterProps> = ({ onNavigateSection }) => {
  const scrollSection = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    e.preventDefault();
    onNavigateSection(id);
  };

  return (
    <footer className="bg-white pt-12 pb-8 text-[#0F172A]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8 pb-8 border-b border-[#E2E8F0]">
          {/* Brand Summary */}
          <div className="lg:col-span-5 space-y-3.5">
            <div className="flex items-center gap-3">
              <div className="w-11 h-10 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] shadow-xs flex items-center justify-center p-1">
                <img
                  src="/logo.png"
                  alt="EV SmartNav Logo"
                  width={36}
                  height={32}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-contain"
                />
              </div>
              <div>
                <div className="text-lg font-extrabold leading-none">
                  <span className="text-[#0F172A]">EV </span>
                  <span className="text-[#059669]">SmartNav</span>
                </div>
                <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#64748B] mt-1">
                  Smart EV Route Planning Platform
                </div>
              </div>
            </div>
            <p className="text-sm text-[#64748B] max-w-sm leading-relaxed">
              Unified AI EV route planning, XGBoost energy estimation, atomic slot booking, and public charging infrastructure analytics.
            </p>
          </div>

          {/* Navigation Column */}
          <div className="lg:col-span-2 space-y-2.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A]">
              Navigation
            </h3>
            <ul className="space-y-2 text-sm text-[#64748B] font-medium">
              <li>
                <a
                  href="#hero"
                  onClick={(e) => scrollSection(e, 'hero')}
                  className="hover:text-[#059669] transition-colors"
                >
                  Home
                </a>
              </li>
              <li>
                <a
                  href="#how-it-works"
                  onClick={(e) => scrollSection(e, 'how-it-works')}
                  className="hover:text-[#059669] transition-colors"
                >
                  How It Works
                </a>
              </li>
              <li>
                <a
                  href="#about"
                  onClick={(e) => scrollSection(e, 'about')}
                  className="hover:text-[#059669] transition-colors"
                >
                  About
                </a>
              </li>
              <li>
                <a
                  href="#auth-panel"
                  onClick={(e) => scrollSection(e, 'auth-panel')}
                  className="hover:text-[#059669] transition-colors"
                >
                  Sign In
                </a>
              </li>
            </ul>
          </div>

          {/* Portals Column */}
          <div className="lg:col-span-2 space-y-2.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A]">
              Portals
            </h3>
            <ul className="space-y-2 text-sm text-[#64748B] font-medium">
              <li>
                <Link to="/dashboard" className="hover:text-[#059669] transition-colors">
                  Driver Portal
                </Link>
              </li>
              <li>
                <a href="/admin" className="hover:text-[#059669] transition-colors">
                  Government Portal
                </a>
              </li>
              <li>
                <a href="/docs" className="hover:text-[#059669] transition-colors">
                  API Docs (/docs)
                </a>
              </li>
            </ul>
          </div>

          {/* Contact Column */}
          <div className="lg:col-span-3 space-y-2.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A]">
              Contact &amp; Status
            </h3>
            <ul className="space-y-2 text-sm text-[#64748B] font-medium">
              <li>
                <a
                  href="mailto:support@ev-smartnav.local?subject=EV%20SmartNav%20Inquiry"
                  className="inline-flex items-center gap-2 hover:text-[#059669] transition-colors"
                >
                  <Mail className="w-4 h-4 text-[#059669] shrink-0" />
                  <span>support@ev-smartnav.local</span>
                </a>
              </li>
              <li className="text-xs text-[#64748B]">
                Health Endpoint:{' '}
                <a href="/api/health" className="font-semibold text-[#059669] hover:underline">
                  /api/health
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-medium text-[#64748B]">
          <p>&copy; {new Date().getFullYear()} EV SmartNav. Unified EV Navigation &amp; Infrastructure Platform.</p>
          <p>Supabase PostGIS &amp; FastAPI Single-Origin Architecture</p>
        </div>
      </div>
    </footer>
  );
};

