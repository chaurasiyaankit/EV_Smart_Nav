import React, { useEffect, useState } from 'react';
import { CalendarCheck, Clock, MapPin, Zap, XCircle, RefreshCw, AlertTriangle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { SlotBooking } from '../lib/supabase';
import { cancelSlotBooking, getMyBookings } from '../lib/bookings';

interface BookingsPageProps {
  onExploreStations?: () => void;
}

export default function BookingsPage({ onExploreStations }: BookingsPageProps) {
  const { session } = useAuth();
  const [bookings, setBookings] = useState<SlotBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'confirmed' | 'cancelled'>('all');
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const loadBookings = async () => {
    if (!session?.access_token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const list = await getMyBookings(session.access_token);
      setBookings(list);
    } catch (err: any) {
      setError(err?.message || 'Unable to load bookings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBookings();
  }, [session?.access_token]);

  const handleCancel = async (bookingId: string) => {
    if (!session?.access_token) return;
    setCancellingId(bookingId);
    setError(null);
    try {
      const updated = await cancelSlotBooking(bookingId, session.access_token);
      setBookings((prev) =>
        prev.map((b) => (b.id === bookingId ? { ...b, status: updated.status || 'cancelled' } : b))
      );
    } catch (err: any) {
      setError(err?.message || 'Could not cancel booking.');
    } finally {
      setCancellingId(null);
    }
  };

  const filtered = bookings.filter((b) => (filter === 'all' ? true : b.status === filter));
  const confirmedCount = bookings.filter((b) => b.status === 'confirmed').length;

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white/5 border border-white/10 rounded-3xl p-6">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2">
            <CalendarCheck className="w-5 h-5 text-emerald-400" />
            My Charging Slot Bookings
          </h2>
          <p className="text-xs text-white/50 mt-1">
            {confirmedCount} active confirmed reservation{confirmedCount === 1 ? '' : 's'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {(['all', 'confirmed', 'cancelled'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setFilter(tab)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold capitalize transition-colors ${
                filter === tab
                  ? 'bg-emerald-500 text-white'
                  : 'bg-white/5 text-white/60 hover:bg-white/10'
              }`}
            >
              {tab}
            </button>
          ))}
          <button
            onClick={loadBookings}
            disabled={loading}
            className="p-2 rounded-full bg-white/5 hover:bg-white/10 text-white/70 transition-colors"
            title="Refresh bookings"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-300 text-sm flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20 bg-white/5 border border-white/10 rounded-3xl">
          <div className="w-8 h-8 border-2 border-emerald-500/30 border-t-emerald-500 rounded-full animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 bg-white/5 border border-white/10 rounded-3xl space-y-4">
          <CalendarCheck className="w-12 h-12 mx-auto text-emerald-400/40" />
          <div>
            <p className="font-bold text-lg">No {filter === 'all' ? '' : filter} bookings yet</p>
            <p className="text-sm text-white/50 mt-1">
              Reserve a charging bay from Dashboard stations or your planned Route Pitstops.
            </p>
          </div>
          {onExploreStations && (
            <button
              onClick={onExploreStations}
              className="px-5 py-2.5 rounded-full bg-emerald-500 hover:bg-emerald-600 text-sm font-semibold transition-colors"
            >
              Browse Stations
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((b) => {
            const st = b.charging_stations;
            const isConfirmed = b.status === 'confirmed';
            return (
              <div
                key={b.id}
                className={`rounded-3xl p-5 border transition-all flex flex-col justify-between gap-4 ${
                  isConfirmed
                    ? 'bg-white/5 border-emerald-500/25'
                    : 'bg-black/30 border-white/5 opacity-75'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="font-mono text-[11px] font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 rounded-full">
                        {b.booking_code}
                      </span>
                      <h3 className="font-bold text-base mt-2">{st?.name || 'Charging Station'}</h3>
                      {st?.address && (
                        <p className="text-xs text-white/50 flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3 h-3" /> {st.address}
                        </p>
                      )}
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        isConfirmed
                          ? 'bg-emerald-500/20 text-emerald-400'
                          : 'bg-red-500/15 text-red-400'
                      }`}
                    >
                      {b.status}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs bg-black/35 border border-white/5 rounded-2xl p-3">
                    <div className="flex items-center gap-1.5 text-white/75">
                      <Zap className="w-3.5 h-3.5 text-emerald-400" />
                      <span>
                        Bay #{b.slot_number} • {b.connector_type}
                      </span>
                    </div>
                    <div className="text-right font-semibold text-emerald-400">
                      {b.estimated_cost != null ? `₹${b.estimated_cost}` : '--'}
                    </div>
                    <div className="col-span-2 flex items-center gap-1.5 text-white/60">
                      <Clock className="w-3.5 h-3.5 text-emerald-400" />
                      <span>
                        {new Date(b.start_time).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        –{' '}
                        {new Date(b.end_time).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  </div>
                </div>

                {isConfirmed && (
                  <button
                    onClick={() => handleCancel(b.id)}
                    disabled={cancellingId === b.id}
                    className="w-full py-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/25 text-red-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    {cancellingId === b.id ? 'Cancelling...' : 'Cancel Booking'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
