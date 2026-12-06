import { authFetch } from './supabaseClient';

export interface OsmElement {
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string | undefined>;
}

export interface OverpassResult {
  elements: OsmElement[];
  fallback: boolean;
}

const CACHE_TTL_MS = 10 * 60 * 1000;
const FALLBACK_TTL_MS = 60 * 1000;
const OVERPASS_PROXY_URL = '/api/overpass';

const responseCache = new Map<string, { ts: number; data: OverpassResult }>();
const inFlightRequests = new Map<string, Promise<OverpassResult>>();

/**
 * Fetches OpenStreetMap elements via the local backend proxy with in-memory
 * caching and in-flight deduplication to avoid browser 429/502 console errors.
 */
export async function fetchOverpassElements(query: string): Promise<OverpassResult> {
  const key = query.trim();
  const now = Date.now();
  const cached = responseCache.get(key);
  if (cached) {
    const ttl = cached.data.fallback ? FALLBACK_TTL_MS : CACHE_TTL_MS;
    if (now - cached.ts < ttl) {
      return cached.data;
    }
  }

  const existing = inFlightRequests.get(key);
  if (existing) {
    return existing;
  }

  const requestPromise = (async (): Promise<OverpassResult> => {
    try {
      const res = await authFetch(OVERPASS_PROXY_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: key,
      });

      if (res.ok) {
        const json = await res.json();
        const result: OverpassResult = {
          elements: Array.isArray(json.elements) ? json.elements : [],
          fallback: Boolean(json.fallback),
        };
        responseCache.set(key, { ts: Date.now(), data: result });
        return result;
      }
    } catch {
      // Backend unreachable or aborted; return clean fallback without throwing
    }

    const fallbackResult: OverpassResult = { elements: [], fallback: true };
    responseCache.set(key, { ts: Date.now(), data: fallbackResult });
    return fallbackResult;
  })().finally(() => {
    inFlightRequests.delete(key);
  });

  inFlightRequests.set(key, requestPromise);
  return requestPromise;
}
