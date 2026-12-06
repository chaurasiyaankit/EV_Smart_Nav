import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import AdminDashboard from './pages/AdminDashboard';
import { ProtectedRoute } from './components/ProtectedRoute';
import { supabase } from './utils/supabaseClient';

/** Smoothly resets scroll position on route or hash navigation while respecting reduced motion */
function ScrollToTop() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const behavior: ScrollBehavior = reduced ? 'auto' : 'smooth';

    if (hash) {
      const target = document.getElementById(hash.slice(1));
      if (target) {
        target.scrollIntoView({ behavior, block: 'start' });
        return;
      }
    }

    window.scrollTo({ top: 0, behavior });
  }, [pathname, hash]);

  return null;
}

export default function App() {
  return (
    <BrowserRouter basename="/admin">
      <ScrollToTop />
      <Routes>
        <Route path="/unauthorized" element={<UnauthorizedView />} />
        <Route
          path="/*"
          element={
            <ProtectedRoute
              allowedRoles={['operator', 'government', 'admin']}
              renderAuthorized={(govData) => <AdminDashboard govData={govData} />}
            />
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

function UnauthorizedView() {
  useEffect(() => {
    const timer = window.setTimeout(() => {
      window.location.href = '/auth';
    }, 3500);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#F1F5F9] text-[#0F172A] p-6 text-center">
      <div className="max-w-md w-full bg-white border border-[#E2E8F0] rounded-2xl p-8 shadow-sm space-y-4">
        <div className="mx-auto w-12 h-12 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-center text-[#059669] font-extrabold text-sm">
          GOV
        </div>
        <h2 className="text-lg font-bold text-[#0F172A] tracking-tight">
          Government / Operator Clearance Required
        </h2>
        <p className="text-[#64748B] text-sm leading-relaxed">
          Your signed-in account does not hold active Operator, Government, or Admin permissions.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            onClick={() => {
              window.location.href = '/dashboard';
            }}
            className="px-5 py-2.5 bg-white hover:bg-[#F1F5F9] text-[#0F172A] font-bold uppercase text-xs rounded-xl border border-[#E2E8F0] transition-all"
          >
            Driver Dashboard
          </button>
          <button
            onClick={async () => {
              await supabase.auth.signOut();
              window.location.href = '/auth';
            }}
            className="px-5 py-2.5 bg-[#059669] hover:bg-[#047857] text-white font-bold uppercase text-xs rounded-xl shadow-sm transition-all"
          >
            Switch Account
          </button>
        </div>
      </div>
    </div>
  );
}
