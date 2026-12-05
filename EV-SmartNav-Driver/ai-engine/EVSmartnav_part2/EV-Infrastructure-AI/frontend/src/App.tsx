import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import AdminDashboard from './pages/AdminDashboard';

export default function App() {
  // Decode session properties passed via query parameters
  const params = new URLSearchParams(window.location.search);
  const email = params.get('officialEmail');
  const orgName = params.get('orgName');
  const orgType = params.get('orgType');
  const fullName = params.get('fullName');
  const designation = params.get('designation');
  const role = params.get('role');
  const state = params.get('state') || undefined;
  const region = params.get('region') || undefined;
  const numChargingStations = params.get('numChargingStations') || undefined;
  const stationIds = params.get('stationIds') || undefined;

  // Check if user arrived with valid session params from the login portal (port 5173)
  const hasValidSession = !!(email || role);

  const govData = {
    officialEmail: email || 'admin@evsmartnav.gov',
    orgName: orgName || 'Ministry of Power',
    orgType: orgType || 'Government',
    fullName: fullName || 'System Admin',
    designation: designation || 'Chief Officer',
    role: role || 'admin',
    state,
    region,
    numChargingStations,
    stationIds
  };

  return (
    <BrowserRouter>
      <Routes>
        {/* Dashboard Route — accessible when redirected from login portal with valid params */}
        <Route 
          path="/admin/*" 
          element={
            hasValidSession 
              ? <AdminDashboard govData={govData} />
              : <RedirectToLogin />
          } 
        />
        
        {/* Unauthorized / No session — redirect to login portal */}
        <Route path="/unauthorized" element={<RedirectToLogin />} />

        {/* Catch-all: forward URL params to /admin, or redirect to login if no params */}
        <Route path="*" element={
          hasValidSession 
            ? <Navigate to={`/admin${window.location.search}`} replace />
            : <RedirectToLogin />
        } />
      </Routes>
    </BrowserRouter>
  );
}

/** Redirect component that sends unauthenticated users to the unified login portal */
function RedirectToLogin() {
  return (
    <div className="h-screen flex flex-col items-center justify-center bg-[#1c192d] text-white">
      <div className="w-10 h-10 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin mb-6" />
      <h2 className="text-lg font-semibold text-cyan-400 mb-2 tracking-tight">Redirecting to Login Portal...</h2>
      <p className="text-white/50 text-sm mb-6">You need to sign in through the EV SmartNav auth portal.</p>
      <button 
        onClick={() => window.location.href = "http://localhost:5173/auth"}
        className="px-6 py-2.5 bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 font-bold tracking-wider uppercase text-xs rounded-xl hover:bg-cyan-500/20 transition-all"
      >
        Go to Login
      </button>
      {/* Auto-redirect after 2 seconds */}
      <script dangerouslySetInnerHTML={{ __html: `setTimeout(function(){ window.location.href = "http://localhost:5173/auth"; }, 2000);` }} />
    </div>
  );
}
