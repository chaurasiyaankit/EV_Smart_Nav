import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { BarChart3, Leaf, Banknote, Zap, BatteryCharging, Gauge, TrendingUp } from 'lucide-react';

export default function AnalyticsPage() {
  const [totalKm, setTotalKm] = useState(0);
  const [totalTrips, setTotalTrips] = useState(0);
  
  // Calculate stats based on real trips if available, otherwise mock a baseline
  useEffect(() => {
    const fetchStats = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data } = await supabase.from('trips').select('distance_km').eq('user_id', user.id);
        if (data && data.length > 0) {
          const sum = data.reduce((acc, trip) => acc + (trip.distance_km || 0), 0);
          setTotalKm(Math.round(sum));
          setTotalTrips(data.length);
        }
      }
    };
    fetchStats();
  }, []);

  // Assumptions for calculations
  const displayKm = totalKm > 0 ? totalKm : 4250; // Use mock if no trips yet
  const petrolCostPerKm = 10; // ₹10 per km for petrol
  const evCostPerKm = 2; // ₹2 per km for EV
  const moneySaved = displayKm * (petrolCostPerKm - evCostPerKm);
  const co2SavedKg = Math.round(displayKm * 0.192); // 192g CO2 per km for average petrol car

  // Mock bar chart data
  const monthlyData = [
    { month: 'Jan', km: 850, height: '60%' },
    { month: 'Feb', km: 620, height: '45%' },
    { month: 'Mar', km: 1100, height: '80%' },
    { month: 'Apr', km: 940, height: '65%' },
    { month: 'May', km: 1450, height: '100%' },
    { month: 'Jun', km: displayKm > 0 ? displayKm : 1200, height: '85%' },
  ];

  return (
    <div className="flex flex-col gap-6 w-full min-w-0 pb-10">
      {/* Header */}
      <div className="flex justify-between items-end mb-1">
        <div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] mb-1.5 flex items-center gap-3">
            <BarChart3 className="w-8 h-8 text-[#059669]" />
            Driving Analytics
          </h2>
          <p className="text-[#64748B] font-medium">
            Your lifetime environmental impact, savings, and charging behavior.
          </p>
        </div>
      </div>

      {/* Top Stats Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-gradient-to-br from-[#F1F5F9] to-white border border-[#059669]/25 rounded-3xl p-6 shadow-[0_8px_24px_rgba(23,43,58,0.04)] hover:border-[#059669] transition-all">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-xl bg-white border border-[#E2E8F0] flex items-center justify-center">
              <Banknote className="w-5 h-5 text-[#059669]" />
            </div>
            <h3 className="text-base font-bold text-[#0F172A]">Money Saved</h3>
          </div>
          <div className="text-4xl font-extrabold text-[#0F172A] mt-4">
            ₹{moneySaved.toLocaleString()}
          </div>
          <p className="text-sm text-[#059669] mt-2 font-semibold flex items-center gap-1">
            <TrendingUp className="w-4 h-4" /> vs. Petrol Vehicles
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-3xl p-6 shadow-[0_8px_24px_rgba(23,43,58,0.04)] hover:border-[#059669] transition-all">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-center">
              <Leaf className="w-5 h-5 text-[#059669]" />
            </div>
            <h3 className="text-base font-bold text-[#0F172A]">CO₂ Prevented</h3>
          </div>
          <div className="text-4xl font-extrabold text-[#0F172A] mt-4">
            {co2SavedKg.toLocaleString()} <span className="text-xl text-[#64748B]">kg</span>
          </div>
          <p className="text-sm text-[#047857] mt-2 font-semibold">
            Equivalent to planting 12 trees
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-3xl p-6 shadow-[0_8px_24px_rgba(23,43,58,0.04)] hover:border-[#059669] transition-all">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-center">
              <Gauge className="w-5 h-5 text-[#047857]" />
            </div>
            <h3 className="text-base font-bold text-[#0F172A]">Lifetime Distance</h3>
          </div>
          <div className="text-4xl font-extrabold text-[#0F172A] mt-4">
            {displayKm.toLocaleString()} <span className="text-xl text-[#64748B]">km</span>
          </div>
          <p className="text-sm text-[#64748B] mt-2 font-semibold">
            Across {totalTrips > 0 ? totalTrips : 14} total trips
          </p>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-1">
        {/* Left Column: Chart */}
        <div className="bg-white border border-[#E2E8F0] rounded-3xl p-6 sm:p-8 shadow-[0_8px_24px_rgba(23,43,58,0.04)]">
          <h3 className="text-xl font-extrabold text-[#0F172A] mb-8">Monthly Distance Driven</h3>

          {/* Custom CSS Bar Chart */}
          <div className="h-64 flex items-end justify-between gap-4 mt-8 pb-2 border-b border-[#F1F5F9]">
            {monthlyData.map((data) => (
              <div key={data.month} className="flex flex-col items-center flex-1 group">
                <div className="w-full flex justify-center mb-2 opacity-0 group-hover:opacity-100 transition-opacity">
                  <span className="text-xs font-bold bg-[#0F172A] text-white px-2 py-1 rounded-lg shadow-xs">
                    {data.km}km
                  </span>
                </div>
                <div
                  className="w-full max-w-[48px] bg-[#F1F5F9] group-hover:bg-[#059669] transition-all duration-300 rounded-t-xl relative overflow-hidden border border-b-0 border-[#E2E8F0]"
                  style={{ height: data.height }}
                >
                  <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#059669]/25 to-transparent" />
                </div>
              </div>
            ))}
          </div>
          <div className="flex justify-between mt-4 text-sm font-bold text-[#64748B] px-2">
            {monthlyData.map((d) => (
              <span key={d.month}>{d.month}</span>
            ))}
          </div>
        </div>

        {/* Right Column: Charging & Eco Score */}
        <div className="flex flex-col gap-6">
          {/* Charging Habits */}
          <div className="bg-white border border-[#E2E8F0] rounded-3xl p-6 sm:p-8 shadow-[0_8px_24px_rgba(23,43,58,0.04)] flex-1">
            <div className="flex items-center gap-3 mb-6">
              <div className="p-3 bg-[#F1F5F9] text-[#059669] rounded-xl border border-[#E2E8F0]">
                <BatteryCharging className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-extrabold text-[#0F172A]">Charging Habits</h3>
            </div>

            <div className="flex justify-between items-end mb-2.5">
              <span className="text-[#0F172A] font-semibold">Fast Charging (DC)</span>
              <span className="text-2xl font-extrabold text-[#0F172A]">72%</span>
            </div>
            <div className="w-full h-3 bg-[#F1F5F9] rounded-full overflow-hidden mb-6">
              <div className="h-full bg-[#059669] w-[72%] rounded-full" />
            </div>

            <div className="flex justify-between items-end mb-2.5">
              <span className="text-[#0F172A] font-semibold">Slow Charging (AC)</span>
              <span className="text-2xl font-extrabold text-[#0F172A]">28%</span>
            </div>
            <div className="w-full h-3 bg-[#F1F5F9] rounded-full overflow-hidden mb-6">
              <div className="h-full bg-[#047857] w-[28%] rounded-full" />
            </div>

            <div className="pt-5 border-t border-[#F1F5F9] mt-5 grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-[#64748B] font-medium mb-1">Avg. Cost / kWh</p>
                <p className="text-xl font-extrabold text-[#0F172A]">₹18.40</p>
              </div>
              <div>
                <p className="text-sm text-[#64748B] font-medium mb-1">Total Plug-ins</p>
                <p className="text-xl font-extrabold text-[#0F172A]">47</p>
              </div>
            </div>
          </div>

          {/* Eco Score */}
          <div className="bg-gradient-to-r from-[#F1F5F9] to-white border border-[#059669]/30 rounded-3xl p-6 shadow-[0_8px_24px_rgba(23,43,58,0.04)] flex items-center justify-between">
            <div>
              <h3 className="text-xl font-extrabold text-[#0F172A] flex items-center gap-2 mb-1.5">
                <Zap className="w-5 h-5 text-[#059669]" />
                Driver Eco-Score
              </h3>
              <p className="text-sm text-[#047857] font-semibold">
                Top 15% most efficient drivers
              </p>
            </div>
            <div className="w-20 h-20 rounded-full border-4 border-[#059669] flex items-center justify-center bg-white shadow-[0_8px_20px_rgba(7,155,80,0.18)]">
              <span className="text-2xl font-black text-[#059669]">92</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
