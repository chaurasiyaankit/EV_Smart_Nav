import { authFetch } from './supabase';
import type { SlotBooking, StationAvailabilityResponse } from './supabase';

const API_BASE = '/api/bookings';

export class BookingApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'BookingApiError';
    this.status = status;
  }
}

async function parseApiError(resp: Response, fallback: string): Promise<BookingApiError> {
  try {
    const data = await resp.json();
    const detail = data?.detail || data?.message || fallback;
    return new BookingApiError(String(detail), resp.status);
  } catch {
    return new BookingApiError(fallback, resp.status);
  }
}

export async function getStationAvailability(
  stationId: string,
  startTimeIso: string,
  endTimeIso: string,
  accessToken?: string
): Promise<StationAvailabilityResponse> {
  const params = new URLSearchParams({
    station_id: stationId,
    start_time: startTimeIso,
    end_time: endTimeIso,
  });

  const headers: Record<string, string> = {};
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const resp = await authFetch(`${API_BASE}/availability?${params.toString()}`, { headers });
  if (!resp.ok) {
    throw await parseApiError(resp, 'Failed to fetch station slot availability.');
  }
  return resp.json();
}

export async function createSlotBooking(
  payload: {
    station_id: string;
    start_time: string;
    end_time: string;
    connector_type: string;
    slot_number?: number;
    estimated_kwh?: number;
  },
  accessToken: string
): Promise<{ success: boolean; booking: SlotBooking; station: any }> {
  const resp = await authFetch(API_BASE, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  });

  if (!resp.ok) {
    throw await parseApiError(resp, 'Failed to confirm slot booking.');
  }
  return resp.json();
}

export async function getMyBookings(accessToken: string): Promise<SlotBooking[]> {
  const resp = await authFetch(`${API_BASE}/my`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!resp.ok) {
    throw await parseApiError(resp, 'Failed to load your bookings.');
  }
  const data = await resp.json();
  return Array.isArray(data.bookings) ? data.bookings : [];
}

export async function cancelSlotBooking(
  bookingId: string,
  accessToken: string
): Promise<SlotBooking> {
  const resp = await authFetch(`${API_BASE}/${encodeURIComponent(bookingId)}/cancel`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!resp.ok) {
    throw await parseApiError(resp, 'Failed to cancel booking.');
  }
  const data = await resp.json();
  return data.booking;
}
