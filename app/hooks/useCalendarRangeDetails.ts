"use client";

import { useLayoutEffect, type Dispatch, type SetStateAction } from "react";
import { format } from "date-fns";
import {
  fetchImportantDaysForRange,
  fetchTodosForRange,
  getCachedImportantDaysForRange,
  getCachedTodosForRange,
} from "@/lib/calendarDataCache";
import type { ImportantDay, Todo } from "@/types/calendar";

export function useCalendarRangeDetails(
  start: string,
  end: string,
  setTodos: Dispatch<SetStateAction<Todo[]>>,
  setImportantDays: Dispatch<SetStateAction<ImportantDay[]>>,
) {
  const startKey = format(new Date(start), "yyyy-MM-dd");
  const endKey = format(new Date(end), "yyyy-MM-dd");
  useCachedRange(start, end, setTodos, getCachedTodosForRange, fetchTodosForRange);
  useCachedRange(startKey, endKey, setImportantDays, getCachedImportantDaysForRange, fetchImportantDaysForRange);
}

function useCachedRange<T>(
  start: string,
  end: string,
  setItems: Dispatch<SetStateAction<T[]>>,
  getCachedItems: (start: string, end: string) => T[] | undefined,
  fetchItems: (start: string, end: string) => Promise<T[]>,
) {
  useLayoutEffect(() => {
    const cachedItems = getCachedItems(start, end);
    // Switch cached range details before paint, alongside the visible week's events.
    setItems(cachedItems ?? []);
    if (cachedItems !== undefined) return;

    let active = true;
    void fetchItems(start, end).then((items) => {
      // A write can invalidate the request while it is in flight.
      if (active && items === getCachedItems(start, end)) setItems(items);
    }).catch(() => {
      // A failed read leaves the range empty until it can be fetched again.
    });
    return () => { active = false; };
  }, [start, end, setItems, getCachedItems, fetchItems]);
}
