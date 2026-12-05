import React, { useState, useEffect, useMemo } from 'react';
import { X, Zap, Calendar, Clock, CheckCircle2, AlertTriangle, Loader2, MapPin } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { SlotBooking, StationAvailabilityResponse } from '../lib/supabase';
import { createSlotBooking, getStationAvailability } from '../lib/bookings';

export interface BookableStation {
  id: string;
  name: string;
  address?: string | null;
  power_kw?: number;
  price_per_kwh?: number;
  station_type?: string;
  connector_types?: string[];
  total_slots?: number;
  available_slots?: number;
}

interface SlotBookingModalProps {
  station: BookableStation | null;
  onClose: () => void;
  onBooked?: (booking: SlotBooking) => void;
  onViewBookings?: () => void;
}

function getDefaultDateAndTime(): { date: string; time: string } {
  const now = new Date();
  const rounded = new Date(Math.ceil((now.getTime() + 15 * 60000) / (15 * 60000)) * (15 * 60000));
  const yyyy = rounded.getFullYear();
  const mm = String(rounded.getMonth() + 1).padStart(2, '0');
  const dd = String(rounded.getDate()).padStart(2, '0');
  const hh = String(rounded.getHours()).padStart(2, '0');
  const min = String(rounded.getMinutes()).padStart(2, '0');
  return { date: `${yyyy}-${mm}-${dd}`, time: `${hh}:${min}` };
}

export const SlotBookingModal: React.FC<SlotBookingModalProps> = ({
  station,
  onClose,
  onBooked,
  onViewBookings,
}) => {
  const { session } = useAuth();
  const defaults = useMemo(() => getDefaultDateAndTime(), [station?.id]);

  const [date, setDate] = useState(defaults.date);
  const [startTime, setStartTime] = useState(defaults.time);
  const [durationMins, setDurationMins] = useState(60);
  const [connectorType, setConnectorType] = useState('Type 2');
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);

  const [availability, setAvailability] = useState<StationAvailabilityResponse | null>(null);
  const [availLoading, setAvailLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<SlotBooking | null>(null);

  useEffect(() => {
    if (!station) return;
    const d = getDefaultDateAndTime();
    setDate(d.date);
    setStartTime(d.time);
    setDurationMins(60);
    setConnectorType(station.connector_types?.[0] || 'Type 2');
    setSelectedSlot(null);
    setConfirmedBooking(null);
    setError(null);
  }, [station?.id]);

  const timeWindow = useMemo(() => {
    if (!date || !startTime) return null;
    const start = new Date(`${date}T${startTime}:00`);
    if (Number.isNaN(start.getTime())) return null;
    const end = new Date(start.getTime() + durationMins * 60000);
    return { startIso: start.toISOString(), endIso: end.toISOString(), start, end };
  }, [date, startTime, durationMins]);

  const loadAvailability = async () => {
    if (!station || !timeWindow) return;
    setAvailLoading(true);
    setError(null);
    try {
      const res = await getStationAvailability(
        station.id,
        timeWindow.startIso,
        timeWindow.endIso,
        session?.access_token
      );
      setAvailability(res);
      const firstFree = res.slots.find((s) => s.available)?.slot_number ?? null;
      setSelectedSlot((prev) => {
        if (prev && res.slots.some((s) => s.slot_number === prev && s.available)) {
          return prev;
        }
        return firstFree;
      });
    } catch (err: any) {
      setError(err?.message || 'Unable to load slot availability.');
      setAvailability(null);
    } finally {
      setAvailLoading(false);
    }
  };

  useEffect(() => {
    if (station && timeWindow && !confirmedBooking) {
      loadAvailability();
    }
  }, [station?.id, timeWindow?.startIso, timeWindow?.endIso]);

  if (!station) return null;

  const powerKw = availability?.power_kw ?? station.power_kw ?? 50;
  const pricePerKwh = availability?.price_per_kwh ?? station.price_per_kwh ?? 18;
  const connectors = availability?.connector_types?.length
    ? availability.connector_types
    : station.connector_types?.length
      ? station.connector_types
      : ['Type 2', 'CCS2'];
  const estKwh = Math.round(Math.min(powerKw * (durationMins / 60), 75) * 10) / 10;
  const estCost = Math.round(estKwh * pricePerKwh);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.access_token) {
      setError('Please sign in again to book a charging slot.');
      return;
    }
    if (!timeWindow) {
      setError('Please choose a valid date and time.');
      return;
    }
    if (!selectedSlot) {
      setError('No available bay for this time window. Please pick another time.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const result = await createSlotBooking(
        {
          station_id: station.id,
          start_time: timeWindow.startIso,
          end_time: timeWindow.endIso,
          connector_type: connectorType,
          slot_number: selectedSlot,
          estimated_kwh: estKwh,
        },
        session.access_token
      );
      setConfirmedBooking(result.booking);
      onBooked?.(result.booking);
    } catch (err: any) {
      setError(err?.message || 'Failed to book slot.');
      if (err?.status === 409) {
        loadAvailability();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4">
      <div className="w-full max-w-lg bg-zinc-950 border border-emerald-500/30 rounded-3xl shadow-[0_0_50px_rgba(16,185,129,0.2)] overflow-hidden text-white">
        {/* Header */}
        <div className="flex items-start justify-between p-6 border-b border-white/10 bg-gradient-to-r from-emerald-500/10 to-transparent">
          <div>
            <span className="text-[10px] uppercase tracking-widest font-bold text-emerald-400">
              EV SmartNav Slot Reservation
            </span>
            <h3 className="text-xl font-bold mt-1">{station.name}</h3>
            {station.address && (
              <p className="text-xs text-white/50 flex items-center gap-1 mt-1">
                <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                {station.address}
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-full bg-white/5 hover:bg-white/10 text-white/60 hover:text-white transition-colors"
            aria-label="Close booking modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {confirmedBooking ? (
          <div className="p-6 space-y-5 text-center">
            <div className="w-16 h-16 mx-auto rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
              <CheckCircle2 className="w-9 h-9 text-emerald-400" />
            </div>
            <div>
              <h4 className="text-2xl font-bold">Slot Confirmed!</h4>
              <p className="text-sm text-white/60 mt-1">
                Your charging bay is reserved. Present this code at the station.
              </p>
            </div>

            <div className="bg-black/50 border border-emerald-500/20 rounded-2xl p-4 text-left space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-white/50">Booking Code</span>
                <span className="font-mono font-bold text-emerald-400">{confirmedBooking.booking_code}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/50">Assigned Bay</span>
                <span className="font-bold">Bay #{confirmedBooking.slot_number} ({confirmedBooking.connector_type})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/50">Window</span>
                <span className="font-medium">
                  {new Date(confirmedBooking.start_time).toLocaleString([], {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}{' '}
                  –{' '}
                  {new Date(confirmedBooking.end_time).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/50">Est. Cost</span>
                <span className="font-bold text-emerald-400">
                  ₹{confirmedBooking.estimated_cost ?? estCost} ({confirmedBooking.estimated_kwh ?? estKwh} kWh)
                </span>
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              {onViewBookings && (
                <button
                  onClick={() => {
                    onClose();
                    onViewBookings();
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 font-semibold text-sm transition-colors"
                >
                  View My Bookings
                </button>
              )}
              <button
                onClick={onClose}
                className="flex-1 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 font-semibold text-sm transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleConfirm} className="p-6 space-y-5">
            {error && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                <span>{error}</span>
              </div>
            )}

            {/* Date & Time Row */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-[11px] uppercase tracking-wider text-white/50 font-semibold flex items-center gap-1 mb-1.5">
                  <Calendar className="w-3.5 h-3.5 text-emerald-400" /> Date
                </label>
                <input
                  type="date"
                  value={date}
                  min={defaults.date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-emerald-500/50"
                />
              </div>
              <div>
                <label className="text-[11px] uppercase tracking-wider text-white/50 font-semibold flex items-center gap-1 mb-1.5">
                  <Clock className="w-3.5 h-3.5 text-emerald-400" /> Start Time
                </label>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  required
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-emerald-500/50"
                />
              </div>
            </div>

            {/* Duration & Connector */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-[11px] uppercase tracking-wider text-white/50 font-semibold mb-1.5 block">
                  Duration
                </label>
                <select
                  value={durationMins}
                  onChange={(e) => setDurationMins(Number(e.target.value))}
                  className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-emerald-500/50"
                >
                  <option value={30}>30 minutes</option>
                  <option value={60}>1 hour</option>
                  <option value={90}>1.5 hours</option>
                  <option value={120}>2 hours</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] uppercase tracking-wider text-white/50 font-semibold mb-1.5 block">
                  Connector
                </label>
                <select
                  value={connectorType}
                  onChange={(e) => setConnectorType(e.target.value)}
                  className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-emerald-500/50"
                >
                  {connectors.map((ct) => (
                    <option key={ct} value={ct}>
                      {ct}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Bay / Slot Picker */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] uppercase tracking-wider text-white/50 font-semibold">
                  Select Charging Bay
                </span>
                {availability && (
                  <span className="text-xs text-emerald-400 font-semibold">
                    {availability.available_slots_count} / {availability.total_slots} free
                  </span>
                )}
              </div>

              {availLoading ? (
                <div className="flex items-center justify-center py-5 bg-white/5 rounded-xl border border-white/10 text-xs text-white/60 gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                  Checking live bay availability...
                </div>
              ) : availability && availability.slots.length > 0 ? (
                <div className="grid grid-cols-4 gap-2">
                  {availability.slots.map((slot) => {
                    const isSelected = selectedSlot === slot.slot_number;
                    return (
                      <button
                        type="button"
                        key={slot.slot_number}
                        disabled={!slot.available}
                        onClick={() => setSelectedSlot(slot.slot_number)}
                        className={`py-2.5 px-2 rounded-xl border text-xs font-bold transition-all ${
                          !slot.available
                            ? 'bg-red-500/10 border-red-500/20 text-red-400/60 cursor-not-allowed line-through'
                            : isSelected
                              ? 'bg-emerald-500 border-emerald-400 text-white shadow-[0_0_15px_rgba(16,185,129,0.4)]'
                              : 'bg-white/5 border-white/10 text-white/80 hover:border-emerald-500/40'
                        }`}
                      >
                        Bay #{slot.slot_number}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="py-3 px-4 rounded-xl bg-white/5 border border-white/10 text-xs text-white/50">
                  No bay inventory available for this station/window.
                </div>
              )}
            </div>

            {/* Summary */}
            <div className="flex items-center justify-between bg-black/40 border border-white/10 rounded-2xl p-4 text-xs">
              <div>
                <p className="text-white/50 flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5 text-emerald-400" />
                  {powerKw} kW • Est. {estKwh} kWh
                </p>
                <p className="text-white/40 mt-0.5">Rate: ₹{pricePerKwh}/kWh</p>
              </div>
              <div className="text-right">
                <p className="text-white/50">Est. Total</p>
                <p className="text-lg font-bold text-emerald-400">₹{estCost}</p>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-sm font-semibold text-white/70 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || availLoading || !selectedSlot}
                className="flex-1 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-sm transition-all flex items-center justify-center gap-2 shadow-[0_4px_20px_rgba(16,185,129,0.3)]"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Confirming...
                  </>
                ) : (
                  'Confirm Slot Booking'
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
