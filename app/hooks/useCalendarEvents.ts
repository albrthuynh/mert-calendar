"use client";

import { useCallback, useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { addWeeks, format } from "date-fns";
import { fetchEventsForRange, fetchImportantDaysForRange, fetchTodosForRange, getCachedEventsForRange } from "@/lib/calendarDataCache";
import { readSavedEvents } from "@/lib/persistentEventCache";
import { useCalendarCacheUserId } from "../context/CalendarCacheContext";
import { useCalendarEventRefresh } from "./useCalendarEventRefresh";
import type { CalendarEvent } from "@/types/calendar";

export function useCalendarEvents(
  start: string,
  end: string,
  setEvents: Dispatch<SetStateAction<CalendarEvent[]>>,
  prefetchAdjacentWeeks = false,
) {
  const userId = useCalendarCacheUserId();
  const [loading, setLoading] = useState(true);
  const [hasOpened, setHasOpened] = useState(false);
  const requestSequence = useRef({ value: 0 });
  const initialRead = useRef<Promise<unknown> | null>(null);

  const prefetchWeeks = useCallback(() => {
    if (!prefetchAdjacentWeeks) return;

    for (const offset of [-1, 1]) {
      const weekStart = addWeeks(new Date(start), offset);
      const weekEnd = addWeeks(new Date(end), offset);
      // Each request may fail independently. Navigation can retry the missing data.
      void Promise.allSettled([
        fetchEventsForRange(weekStart.toISOString(), weekEnd.toISOString(), { userId, priority: "low" }),
        fetchTodosForRange(weekStart.toISOString(), weekEnd.toISOString(), { priority: "low" }),
        fetchImportantDaysForRange(format(weekStart, "yyyy-MM-dd"), format(weekEnd, "yyyy-MM-dd"), { priority: "low" }),
      ]);
    }
  }, [start, end, userId, prefetchAdjacentWeeks]);

  const refreshEvents = useCallback(async (options?: { force?: boolean }) => {
    const sequence = ++requestSequence.current.value;
    try {
      const nextEvents = await fetchEventsForRange(start, end, { ...options, userId });
      if (sequence !== requestSequence.current.value) return false;
      setEvents(nextEvents);
      prefetchWeeks();
      return true;
    } finally {
      if (sequence === requestSequence.current.value) {
        setLoading(false);
        setHasOpened(true);
      }
    }
  }, [start, end, userId, setEvents, prefetchWeeks]);

  useLayoutEffect(() => {
    const cachedEvents = prefetchAdjacentWeeks ? getCachedEventsForRange(start, end, userId) : undefined;
    if (cachedEvents !== undefined) {
      setEvents(cachedEvents);
      setLoading(false);
      setHasOpened(true);
      initialRead.current = null;
      prefetchWeeks();
    } else {
      const savedEvents = userId ? readSavedEvents(userId, start, end) : undefined;
      // Keep the saved schedule available as a fallback if the range request fails.
      setEvents(savedEvents ?? []);
      setLoading(true);
      initialRead.current = refreshEvents({ force: true }).catch(() => {
        // The saved schedule becomes visible if the network read fails.
      });
    }
    const requests = requestSequence.current;
    return () => {
      requests.value++;
    };
  }, [start, end, userId, refreshEvents, setEvents, prefetchAdjacentWeeks, prefetchWeeks]);

  useCalendarEventRefresh(refreshEvents, initialRead);

  return { loading, hasOpened, refreshEvents };
}
