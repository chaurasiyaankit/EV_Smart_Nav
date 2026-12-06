import React, { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { Route as RouteIcon, Zap, Trash2, Calendar, Clock, Loader2, AlertCircle } from 'lucide-react';

interface TripRecord {
  id: string;
  created_at: string;
  source_name?: string | null;
  destination_name?: string | null;
  distance_km: number;
  duration_minutes: number;
  charging_stops: number;
  estimated_cost: number;
}

export default function TripHistoryPage() {
  const [trips, setTrips] = useState<TripRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchTrips = useCallback(async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();

      if (!user) {
        setError('You must be logged in to view trip history.');
        setIsLoading(false);
        return;
      }

      const { data, error } = await supabase
        .from('trips')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;

      setTrips((data as TripRecord[]) || []);
    } catch (err: unknown) {
      console.error('Error fetching trips:', err);
      setError('Failed to load trip history.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const run = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          if (active) {
            setError('You must be logged in to view trip history.');
            setIsLoading(false);
          }
          return;
        }

        const { data, error } = await supabase
          .from('trips')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false });

        if (error) throw error;
        if (active) setTrips((data as TripRecord[]) || []);
      } catch (err: unknown) {
        console.error('Error fetching trips:', err);
        if (active) setError('Failed to load trip history.');
      } finally {
        if (active) setIsLoading(false);
      }
    };
    void run();
    return () => {
      active = false;
    };
  }, []);

  const deleteTrip = async (id: string) => {
    try {
      setTrips(trips.filter((t) => t.id !== id));

      const { error } = await supabase
        .from('trips')
        .delete()
        .eq('id', id);

      if (error) throw error;
    } catch (err: unknown) {
      console.error('Error deleting trip:', err);
      alert('Failed to delete trip.');
      void fetchTrips();
    }
  };

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="flex flex-col gap-6 w-full min-w-0 pb-10">
      {/* Header */}
      <div className="flex justify-between items-end mb-2 bg-white border border-[#E2E8F0] rounded-3xl p-6 shadow-[0_8px_24px_rgba(23,43,58,0.04)]">
        <div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] mb-1.5 flex items-center gap-3">
            <Calendar className="w-7 h-7 text-[#059669]" />
            Trip History
          </h2>
          <p className="text-[#64748B] font-medium">
            Review your past generated routes and AI charging logs.
          </p>
        </div>
        <div className="text-right">
          <div className="text-3xl font-extrabold text-[#059669]">{trips.length}</div>
          <div className="text-xs text-[#64748B] uppercase tracking-widest font-bold">
            Total Trips
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="flex flex-col items-center justify-center h-64 bg-white border border-[#E2E8F0] rounded-3xl">
          <Loader2 className="w-10 h-10 text-[#059669] animate-spin mb-4" />
          <p className="text-[#64748B] font-semibold">Loading history...</p>
        </div>
      ) : error ? (
        <div className="bg-red-50 border border-red-200 rounded-3xl p-8 flex flex-col items-center justify-center text-center">
          <AlertCircle className="w-12 h-12 text-red-600 mb-4" />
          <p className="text-[#0F172A] font-extrabold text-lg mb-1">Could not load history</p>
          <p className="text-[#64748B]">{error}</p>
        </div>
      ) : trips.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-3xl p-12 flex flex-col items-center justify-center text-center shadow-[0_8px_24px_rgba(23,43,58,0.04)]">
          <RouteIcon className="w-14 h-14 text-[#059669]/40 mb-4" />
          <p className="text-xl font-extrabold text-[#0F172A] mb-2">No trips found</p>
          <p className="text-[#64748B] max-w-md">
            You haven&apos;t generated any AI routes yet. Head over to the Dashboard or Route Planner to start your first journey!
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {trips.map((trip) => (
            <div
              key={trip.id}
              className="bg-white border border-[#E2E8F0] rounded-3xl p-6 shadow-[0_8px_24px_rgba(23,43,58,0.04)] hover:border-[#059669] transition-all group relative overflow-hidden"
            >
              {/* Delete Button */}
              <button
                onClick={() => deleteTrip(trip.id)}
                className="absolute top-4 right-4 w-8 h-8 bg-red-50 border border-red-200 text-red-600 hover:bg-red-600 hover:text-white rounded-full flex items-center justify-center transition-all opacity-0 group-hover:opacity-100 z-10"
                title="Delete Trip"
              >
                <Trash2 className="w-4 h-4" />
              </button>

              <div className="text-xs font-bold text-[#059669] mb-4 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                {formatDate(trip.created_at)}
              </div>

              <div className="flex items-center gap-4 mb-6">
                <div className="flex flex-col items-center">
                  <div className="w-3 h-3 rounded-full bg-[#0F172A] shrink-0" />
                  <div className="w-0.5 h-6 bg-gradient-to-b from-[#0F172A] to-[#059669] my-1" />
                  <div className="w-3 h-3 rounded-full bg-[#059669] shrink-0" />
                </div>
                <div className="flex-1 min-w-0">
                  <p
                    className="text-[#0F172A] font-bold truncate"
                    title={trip.source_name || 'Unknown Source'}
                  >
                    {trip.source_name || 'Current Location'}
                  </p>
                  <p className="text-xs text-[#64748B] font-semibold my-1.5">to</p>
                  <p
                    className="text-[#0F172A] font-bold truncate"
                    title={trip.destination_name || 'Unknown Destination'}
                  >
                    {trip.destination_name || 'Destination'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 mt-5 pt-5 border-t border-[#F1F5F9]">
                <div>
                  <div className="text-xs text-[#64748B] font-bold uppercase tracking-wider mb-1">
                    Distance
                  </div>
                  <div className="text-lg font-extrabold text-[#0F172A]">{trip.distance_km} km</div>
                </div>
                <div>
                  <div className="text-xs text-[#64748B] font-bold uppercase tracking-wider mb-1">
                    Time
                  </div>
                  <div className="text-lg font-extrabold text-[#0F172A]">
                    {Math.floor(trip.duration_minutes / 60)}h{' '}
                    {Math.floor(trip.duration_minutes % 60)}m
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#64748B] font-bold uppercase tracking-wider mb-1">
                    AI Pitstops
                  </div>
                  <div className="text-lg font-extrabold text-[#059669] flex items-center gap-1.5">
                    <Zap className="w-4 h-4" />
                    {trip.charging_stops} Stops
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#64748B] font-bold uppercase tracking-wider mb-1">
                    Est. Cost
                  </div>
                  <div className="text-lg font-extrabold text-[#0F172A]">
                    ₹{Math.round(trip.estimated_cost)}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
