import { clearSavedEvents, saveEvents } from "./persistentEventCache";
import { BoundedCache } from "./boundedCache";
import { buildEventsUrl } from "@/lib/eventFetchUrl";
import type { CalendarEvent, ImportantDay, Todo } from "@/types/calendar";

const CALENDAR_DATA_CACHE_TTL_MS = 5 * 60 * 1000;

type CacheEntry<T> = {
  data?: T;
  expiresAt: number;
  inFlight?: Promise<T>;
};

type FetchOptions = {
  force?: boolean;
  priority?: RequestPriority;
};

type EventsVersionResponse = {
  version: string;
};

const cache = new BoundedCache<CacheEntry<unknown>>(96);
let eventsVersionInFlight: Promise<string> | null = null;

function cacheKey(scope: string, parts: string[]) {
  return [scope, ...parts].join(":");
}

async function fetchJson<T>(
  key: string,
  url: string,
  options: FetchOptions = {},
  onAccepted?: (data: T) => void
): Promise<T> {
  const now = Date.now();
  const existing = cache.get(key) as CacheEntry<T> | undefined;

  if (!options.force && existing?.data !== undefined && existing.expiresAt > now) {
    return existing.data;
  }

  if (existing?.inFlight) {
    return existing.inFlight;
  }

  const request = (options.priority ? fetch(url, { priority: options.priority }) : fetch(url))
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`Request failed with status ${res.status}`);
      }
      return (await res.json()) as T;
    })
    .then((data) => {
      if (cache.get(key)?.inFlight !== request) return data;
      cache.set(key, {
        data,
        expiresAt: Date.now() + CALENDAR_DATA_CACHE_TTL_MS,
      }, CALENDAR_DATA_CACHE_TTL_MS);
      onAccepted?.(data);
      return data;
    })
    .finally(() => {
      const current = cache.get(key);
      if (current?.inFlight === request) {
        current.inFlight = undefined;
      }
    });

  cache.set(key, {
    data: existing?.data,
    expiresAt: existing?.expiresAt ?? 0,
    inFlight: request,
  }, CALENDAR_DATA_CACHE_TTL_MS);

  return request;
}

function invalidateScope(scope: string) {
  for (const key of cache.keys()) {
    if (key.startsWith(`${scope}:`)) {
      cache.delete(key);
    }
  }
}

export function invalidateEventsCache() {
  invalidateScope("events");
  clearSavedEvents();
}

export function invalidateTodosCache() {
  invalidateScope("todos");
}

export async function deleteTodo(id: string) {
  const response = await fetch(`/api/todos/${encodeURIComponent(id)}`, { method: "DELETE" });
  if (!response.ok && response.status !== 404) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error ?? "Could not delete to-do. Please try again.");
  }
  invalidateTodosCache();
}

export function invalidateImportantDaysCache() {
  invalidateScope("importantDays");
}

export function invalidateCalendarDataCache() {
  cache.clear();
  clearSavedEvents();
}

function eventsRangeKey(start: string, end: string, userId?: string) {
  return cacheKey("events", [userId ?? "", start, end, buildEventsUrl(start, end)]);
}

export function getCachedEventsForRange(start: string, end: string, userId?: string) {
  const entry = cache.get(eventsRangeKey(start, end, userId)) as CacheEntry<CalendarEvent[]> | undefined;
  return entry && entry.expiresAt > Date.now() ? entry.data : undefined;
}

export function fetchEventsForRange(
  start: string,
  end: string,
  options?: FetchOptions & { userId?: string }
) {
  const userId = options?.userId;
  return fetchJson<CalendarEvent[]>(
    eventsRangeKey(start, end, userId),
    buildEventsUrl(start, end),
    options,
    userId ? (events) => saveEvents(userId, start, end, events) : undefined
  );
}

export function getCachedTodosForRange(start: string, end: string) {
  const entry = cache.get(cacheKey("todos", [start, end])) as CacheEntry<Todo[]> | undefined;
  return entry && entry.expiresAt > Date.now() ? entry.data : undefined;
}

export function fetchTodosForRange(
  start: string,
  end: string,
  options?: FetchOptions
) {
  return fetchJson<Todo[]>(
    cacheKey("todos", [start, end]),
    `/api/todos?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`,
    options
  );
}

export function getCachedImportantDaysForRange(startKey: string, endKey: string) {
  const entry = cache.get(cacheKey("importantDays", [startKey, endKey])) as CacheEntry<ImportantDay[]> | undefined;
  return entry && entry.expiresAt > Date.now() ? entry.data : undefined;
}

export function fetchImportantDaysForRange(
  startKey: string,
  endKey: string,
  options?: FetchOptions
) {
  return fetchJson<ImportantDay[]>(
    cacheKey("importantDays", [startKey, endKey]),
    `/api/important-days?startKey=${encodeURIComponent(startKey)}&endKey=${encodeURIComponent(endKey)}`,
    options
  );
}

export function fetchEventsVersion() {
  if (!eventsVersionInFlight) {
    eventsVersionInFlight = fetch("/api/events/version")
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`Request failed with status ${res.status}`);
        }
        const body = (await res.json()) as EventsVersionResponse;
        return body.version;
      })
      .finally(() => {
        eventsVersionInFlight = null;
      });
  }

  return eventsVersionInFlight;
}
