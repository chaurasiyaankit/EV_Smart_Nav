import React, { useState, useEffect } from 'react';
import { Menu, X, ArrowRight } from 'lucide-react';

interface LandingNavbarProps {
  onNavigateSection: (id: string) => void;
}

const SECTION_LINKS = [
  { label: 'Home', target: 'hero' },
  { label: 'How It Works', target: 'how-it-works' },
  { label: 'About', target: 'about' },
] as const;

export const LandingNavbar: React.FC<LandingNavbarProps> = ({ onNavigateSection }) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, targetId: string) => {
    e.preventDefault();
    setMobileOpen(false);
    onNavigateSection(targetId);
  };

  return (
    <header
      className={`sticky top-0 z-50 w-full transition-all duration-200 ${
        scrolled
          ? 'bg-white/95 backdrop-blur-md border-b border-[#E2E8F0] shadow-[0_6px_24px_rgba(18,55,42,0.06)]'
          : 'bg-[#F1F5F9]/95 backdrop-blur-md border-b border-[#E2E8F0]'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 sm:h-[72px] gap-4">
          {/* Logo */}
          <a
            href="#hero"
            onClick={(e) => handleLinkClick(e, 'hero')}
            className="flex items-center gap-3 shrink-0 group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#059669] rounded-xl"
          >
            <div className="w-11 h-10 rounded-xl bg-white border border-[#E2E8F0] shadow-sm flex items-center justify-center p-1 group-hover:border-[#059669] transition-colors">
              <img
                src="/logo.png"
                alt="EV SmartNav Logo"
                width={36}
                height={32}
                loading="eager"
                decoding="async"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="flex flex-col leading-none">
              <span className="text-lg sm:text-xl font-extrabold tracking-tight">
                <span className="text-[#0F172A]">EV </span>
                <span className="text-[#059669]">SmartNav</span>
              </span>
              <span className="hidden xl:block text-[10px] font-bold uppercase tracking-[0.12em] text-[#64748B] mt-0.5">
                Smart EV Platform
              </span>
            </div>
          </a>

          {/* Desktop Navigation Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-semibold text-[#0F172A]"
          >
            {SECTION_LINKS.map((item) => (
              <a
                key={item.target}
                href={`#${item.target}`}
                onClick={(e) => handleLinkClick(e, item.target)}
                className="whitespace-nowrap text-[#0F172A]/85 hover:text-[#059669] transition-colors py-1"
              >
                {item.label}
              </a>
            ))}
          </nav>

          {/* Desktop Action Buttons */}
          <div className="hidden md:flex items-center gap-2.5 shrink-0">
            <a
              href="#auth-panel"
              onClick={(e) => handleLinkClick(e, 'auth-panel')}
              className="px-4 py-2 rounded-xl text-[13px] font-bold text-[#0F172A] hover:bg-[#D1FAE5]/60 border border-transparent hover:border-[#D1FAE5] transition-all whitespace-nowrap"
            >
              Sign In
            </a>
            <a
              href="#auth-panel"
              onClick={(e) => handleLinkClick(e, 'auth-panel')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[13px] font-bold text-white bg-gradient-to-r from-[#059669] to-[#0F172A] hover:from-[#059669] hover:to-[#059669] shadow-[0_6px_18px_rgba(5,150,105,0.24)] transition-all whitespace-nowrap"
            >
              <span>Get Started</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white border border-[#E2E8F0] text-[#0F172A] hover:bg-[#D1FAE5]/40 transition-colors"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile Dropdown Drawer */}
        {mobileOpen && (
          <div className="md:hidden pb-5 pt-2 border-t border-[#E2E8F0] animate-dropdown-in">
            <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
              {SECTION_LINKS.map((item) => (
                <a
                  key={item.target}
                  href={`#${item.target}`}
                  onClick={(e) => handleLinkClick(e, item.target)}
                  className="px-3 py-2.5 rounded-xl text-sm font-semibold text-[#0F172A] hover:bg-[#D1FAE5]/60 hover:text-[#059669] transition-colors"
                >
                  {item.label}
                </a>
              ))}
            </nav>

            <div className="grid grid-cols-2 gap-2.5 mt-4 pt-3 border-t border-[#E2E8F0]">
              <a
                href="#auth-panel"
                onClick={(e) => handleLinkClick(e, 'auth-panel')}
                className="flex items-center justify-center py-2.5 px-4 rounded-xl text-sm font-bold text-[#0F172A] bg-white border border-[#E2E8F0] hover:bg-[#D1FAE5]/50 transition-colors"
              >
                Sign In
              </a>
              <a
                href="#auth-panel"
                onClick={(e) => handleLinkClick(e, 'auth-panel')}
                className="flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl text-sm font-bold text-white bg-gradient-to-r from-[#059669] to-[#0F172A] shadow-sm"
              >
                <span>Get Started</span>
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </div>
        )}
      </div>
    </header>
  );
};
