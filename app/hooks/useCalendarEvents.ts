"use client";

import { useCallback, useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { eventsVersionChanged, fetchEventsForRange } from "@/lib/calendarDataCache";
import { readSavedEvents } from "@/lib/persistentEventCache";
import { useCalendarCacheUserId } from "../context/CalendarCacheContext";
import { useCalendarEventRefresh } from "./useCalendarEventRefresh";
import type { CalendarEvent } from "@/types/calendar";

export function useCalendarEvents(start: string, end: string, setEvents: Dispatch<SetStateAction<CalendarEvent[]>>) {
  const userId = useCalendarCacheUserId();
  const [loading, setLoading] = useState(true);
  const requestSequence = useRef({ value: 0 });
  const initialRead = useRef<Promise<void> | null>(null);
  const rangeSync = useRef<Promise<boolean> | null>(null);

  const refreshEvents = useCallback(async (options?: { force?: boolean }) => {
    const sequence = ++requestSequence.current.value;
    try {
      await rangeSync.current;
      if (sequence !== requestSequence.current.value) return;
      const nextEvents = await fetchEventsForRange(start, end, { ...options, userId });
      if (sequence === requestSequence.current.value) setEvents(nextEvents);
    } finally {
      if (sequence === requestSequence.current.value) setLoading(false);
    }
  }, [start, end, userId, setEvents]);

  useLayoutEffect(() => {
    const savedEvents = userId ? readSavedEvents(userId, start, end) : undefined;
    // Keep the saved schedule available as a fallback if the range request fails.
    setEvents(savedEvents ?? []);
    setLoading(true);
    rangeSync.current = eventsVersionChanged().catch(() => {
      // The range can still load if the version check fails.
      return false;
    });
    initialRead.current = refreshEvents({ force: true }).catch(() => {
      // The saved schedule becomes visible if the network read fails.
    });
    const requests = requestSequence.current;
    return () => {
      requests.value++;
    };
  }, [start, end, userId, refreshEvents, setEvents]);

  useCalendarEventRefresh(refreshEvents, initialRead);

  return { loading, refreshEvents };
}
