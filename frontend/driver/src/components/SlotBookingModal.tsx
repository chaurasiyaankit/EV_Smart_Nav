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
  const defaults = useMemo(() => getDefaultDateAndTime(), []);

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
  const [lastStationId, setLastStationId] = useState<string | undefined>(station?.id);

  if (station?.id !== lastStationId) {
    setLastStationId(station?.id);
    if (station) {
      const d = getDefaultDateAndTime();
      setDate(d.date);
      setStartTime(d.time);
      setDurationMins(60);
      setConnectorType(station.connector_types?.[0] || 'Type 2');
      setSelectedSlot(null);
      setConfirmedBooking(null);
      setError(null);
    }
  }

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
    } catch (err: unknown) {
      setError(err instanceof Error && err.message ? err.message : 'Unable to load slot availability.');
      setAvailability(null);
    } finally {
      setAvailLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    const run = async () => {
      if (!station || !timeWindow || confirmedBooking) return;
      if (active) {
        setAvailLoading(true);
        setError(null);
      }
      try {
        const res = await getStationAvailability(
          station.id,
          timeWindow.startIso,
          timeWindow.endIso,
          session?.access_token
        );
        if (!active) return;
        setAvailability(res);
        const firstFree = res.slots.find((s) => s.available)?.slot_number ?? null;
        setSelectedSlot((prev) => {
          if (prev && res.slots.some((s) => s.slot_number === prev && s.available)) {
            return prev;
          }
          return firstFree;
        });
      } catch (err: unknown) {
        if (!active) return;
        setError(err instanceof Error && err.message ? err.message : 'Unable to load slot availability.');
        setAvailability(null);
      } finally {
        if (active) setAvailLoading(false);
      }
    };
    void run();
    return () => {
      active = false;
    };
  }, [station, timeWindow, confirmedBooking, session?.access_token]);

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
    } catch (err: unknown) {
      const typedErr = err as { message?: string; status?: number } | null;
      setError(typedErr?.message || 'Failed to book slot.');
      if (typedErr?.status === 409) {
        loadAvailability();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 backdrop-blur-md p-4 overflow-y-auto overscroll-contain">
      <div className="w-full max-w-lg max-h-[90dvh] flex flex-col bg-white border border-[#E2E8F0] rounded-3xl shadow-[0_24px_60px_rgba(23,43,58,0.2)] overflow-hidden text-[#0F172A] my-auto">
        {/* Header */}
        <div className="shrink-0 flex items-start justify-between p-6 border-b border-[#F1F5F9] bg-gradient-to-r from-[#F1F5F9] to-white">
          <div>
            <span className="text-[10px] uppercase tracking-widest font-extrabold text-[#059669]">
              EV SmartNav Slot Reservation
            </span>
            <h3 className="text-xl font-extrabold text-[#0F172A] mt-1">{station.name}</h3>
            {station.address && (
              <p className="text-xs text-[#64748B] flex items-center gap-1 mt-1 font-medium">
                <MapPin className="w-3.5 h-3.5 text-[#059669]" />
                {station.address}
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-full bg-white border border-[#E2E8F0] hover:bg-[#F1F5F9] text-[#64748B] hover:text-[#0F172A] transition-colors"
            aria-label="Close booking modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {confirmedBooking ? (
          <div className="p-6 space-y-5 text-center overflow-y-auto custom-scrollbar flex-1 min-h-0">
            <div className="w-16 h-16 mx-auto rounded-full bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-center">
              <CheckCircle2 className="w-9 h-9 text-[#059669]" />
            </div>
            <div>
              <h4 className="text-2xl font-extrabold text-[#0F172A]">Slot Confirmed!</h4>
              <p className="text-sm text-[#64748B] mt-1">
                Your charging bay is reserved. Present this code at the station.
              </p>
            </div>

            <div className="bg-[#F1F5F9] border border-[#E2E8F0] rounded-2xl p-4 text-left space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Booking Code</span>
                <span className="font-mono font-bold text-[#059669]">{confirmedBooking.booking_code}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Assigned Bay</span>
                <span className="font-bold text-[#0F172A]">Bay #{confirmedBooking.slot_number} ({confirmedBooking.connector_type})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Window</span>
                <span className="font-semibold text-[#0F172A]">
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
                <span className="text-[#64748B]">Est. Cost</span>
                <span className="font-extrabold text-[#059669]">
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
                  className="flex-1 py-2.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white font-bold text-sm transition-colors shadow-xs"
                >
                  View My Bookings
                </button>
              )}
              <button
                onClick={onClose}
                className="flex-1 py-2.5 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] hover:bg-[#F1F5F9] text-[#0F172A] font-bold text-sm transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleConfirm} className="p-6 space-y-5 overflow-y-auto custom-scrollbar flex-1 min-h-0">
            {error && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                <span>{error}</span>
              </div>
            )}

            {/* Date & Time Row */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-[11px] uppercase tracking-wider text-[#64748B] font-bold flex items-center gap-1 mb-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#059669]" /> Date
                </label>
                <input
                  type="date"
                  value={date}
                  min={defaults.date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                  className="w-full bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl px-3 py-2 text-sm text-[#0F172A] outline-none focus:bg-white focus:border-[#059669]"
                />
              </div>
              <div>
                <label className="text-[11px] uppercase tracking-wider text-[#64748B] font-bold flex items-center gap-1 mb-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#059669]" /> Start Time
                </label>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  required
                  className="w-full bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl px-3 py-2 text-sm text-[#0F172A] outline-none focus:bg-white focus:border-[#059669]"
                />
              </div>
            </div>

            {/* Duration & Connector */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-[11px] uppercase tracking-wider text-[#64748B] font-bold mb-1.5 block">
                  Duration
                </label>
                <select
                  value={durationMins}
                  onChange={(e) => setDurationMins(Number(e.target.value))}
                  className="w-full bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl px-3 py-2 text-sm text-[#0F172A] font-medium outline-none focus:bg-white focus:border-[#059669]"
                >
                  <option value={30}>30 minutes</option>
                  <option value={60}>1 hour</option>
                  <option value={90}>1.5 hours</option>
                  <option value={120}>2 hours</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] uppercase tracking-wider text-[#64748B] font-bold mb-1.5 block">
                  Connector
                </label>
                <select
                  value={connectorType}
                  onChange={(e) => setConnectorType(e.target.value)}
                  className="w-full bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl px-3 py-2 text-sm text-[#0F172A] font-medium outline-none focus:bg-white focus:border-[#059669]"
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
                <span className="text-[11px] uppercase tracking-wider text-[#64748B] font-bold">
                  Select Charging Bay
                </span>
                {availability && (
                  <span className="text-xs text-[#059669] font-bold">
                    {availability.available_slots_count} / {availability.total_slots} free
                  </span>
                )}
              </div>

              {availLoading ? (
                <div className="flex items-center justify-center py-5 bg-[#F1F5F9] rounded-xl border border-[#E2E8F0] text-xs text-[#64748B] gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#059669]" />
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
                            ? 'bg-red-50 border-red-200 text-red-400 cursor-not-allowed line-through'
                            : isSelected
                              ? 'bg-[#059669] border-[#047857] text-white shadow-[0_6px_16px_rgba(7,155,80,0.28)]'
                              : 'bg-[#F1F5F9] border-[#E2E8F0] text-[#0F172A] hover:border-[#059669] hover:bg-[#F1F5F9]'
                        }`}
                      >
                        Bay #{slot.slot_number}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="py-3 px-4 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] text-xs text-[#64748B]">
                  No bay inventory available for this station/window.
                </div>
              )}
            </div>

            {/* Summary */}
            <div className="flex items-center justify-between bg-[#F1F5F9] border border-[#E2E8F0] rounded-2xl p-4 text-xs">
              <div>
                <p className="text-[#0F172A] font-bold flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5 text-[#059669]" />
                  {powerKw} kW • Est. {estKwh} kWh
                </p>
                <p className="text-[#64748B] mt-0.5 font-medium">Rate: ₹{pricePerKwh}/kWh</p>
              </div>
              <div className="text-right">
                <p className="text-[#64748B] font-medium">Est. Total</p>
                <p className="text-lg font-extrabold text-[#047857]">₹{estCost}</p>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0] hover:bg-[#F1F5F9] text-sm font-bold text-[#64748B] hover:text-[#0F172A] transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || availLoading || !selectedSlot}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-[#059669] to-[#047857] hover:opacity-95 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-sm transition-all flex items-center justify-center gap-2 shadow-[0_6px_18px_rgba(7,155,80,0.25)]"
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
