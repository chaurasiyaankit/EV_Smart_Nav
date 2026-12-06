import React, { useCallback, useEffect, useState } from 'react';
import { LandingNavbar } from '../components/landing/LandingNavbar';
import { HeroSection } from '../components/landing/HeroSection';
import { HowItWorksSection } from '../components/landing/HowItWorksSection';
import { AboutSection } from '../components/landing/AboutSection';
import { LandingFooter } from '../components/landing/LandingFooter';
import type { PublicHealthStatus } from '../components/landing/types';

interface LandingPageProps {
  initialFocusAuth?: boolean;
  autoRedirectIfSignedIn?: boolean;
}

export default function LandingPage({
  initialFocusAuth = false,
  autoRedirectIfSignedIn = false,
}: LandingPageProps) {
  const [health, setHealth] = useState<PublicHealthStatus | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PublicHealthStatus | null) => {
        if (active && data && data.status) {
          setHealth(data);
        }
      })
      .catch(() => {
        // Non-blocking public health indicator fallback
      });
    return () => {
      active = false;
    };
  }, []);

  const scrollToSection = useCallback((id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    if (id === 'auth-panel') {
      const emailInput = el.querySelector<HTMLInputElement>('input[type="email"]');
      if (emailInput) {
        window.setTimeout(() => {
          emailInput.focus({ preventScroll: true });
        }, reduced ? 0 : 280);
      }
    }
  }, []);

  useEffect(() => {
    if (!initialFocusAuth) return;
    const timer = window.setTimeout(() => {
      scrollToSection('auth-panel');
    }, 60);
    return () => window.clearTimeout(timer);
  }, [initialFocusAuth, scrollToSection]);

  return (
    <div className="min-h-screen bg-[#F1F5F9] text-[#0F172A] selection:bg-[#059669]/25">
      <LandingNavbar onNavigateSection={scrollToSection} />

      <main>
        {/* Unified Split-Screen Hero: Left = Info & Tech, Right = Auth Panel */}
        <HeroSection
          health={health}
          autoRedirectIfSignedIn={autoRedirectIfSignedIn}
          onGetStarted={() => scrollToSection('auth-panel')}
          onHowItWorks={() => scrollToSection('how-it-works')}
        />

        <HowItWorksSection />

        <AboutSection />
      </main>

      <LandingFooter onNavigateSection={scrollToSection} />
    </div>
  );
}
