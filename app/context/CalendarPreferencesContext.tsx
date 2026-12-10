"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

export type CalendarPreferences = {
  calendarColor: string | null;
  backgroundUrl: string | null;
  topLeftUrl: string | null;
};

type CalendarPreferencesContextValue = CalendarPreferences & {
  setPreferences: (prefs: CalendarPreferences) => void;
  loading: boolean;
  refresh: () => Promise<void>;
};

const CalendarPreferencesContext = createContext<
  CalendarPreferencesContextValue | undefined
>(undefined);

export function CalendarPreferencesProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<CalendarPreferences>({
    calendarColor: null,
    backgroundUrl: null,
    topLeftUrl: null,
  });
  const [loading, setLoading] = useState(true);

  const requests = useRef({ version: 0 });

  const setPreferences = useCallback((preferences: CalendarPreferences) => {
    // A saved update takes precedence over any settings read already in flight.
    requests.current.version++;
    setPrefs(preferences);
    setLoading(false);
  }, []);

  const refresh = useCallback(async () => {
    const version = ++requests.current.version;
    try {
      const res = await fetch("/api/user/calendar-settings", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as CalendarPreferences;
      if (version !== requests.current.version) return;
      setPrefs({
        calendarColor: data.calendarColor ?? null,
        backgroundUrl: data.backgroundUrl ?? null,
        topLeftUrl: data.topLeftUrl ?? null,
      });
    } catch {
      // Keep the current appearance if the request fails.
    } finally {
      if (version === requests.current.version) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const currentRequests = requests.current;
    void refresh();
    return () => {
      currentRequests.version++;
    };
  }, [refresh]);

  return (
    <CalendarPreferencesContext.Provider
      value={{
        calendarColor: prefs.calendarColor,
        backgroundUrl: prefs.backgroundUrl,
        topLeftUrl: prefs.topLeftUrl,
        setPreferences,
        loading,
        refresh,
      }}
    >
      {children}
    </CalendarPreferencesContext.Provider>
  );
}

export function useCalendarPreferences() {
  const ctx = useContext(CalendarPreferencesContext);
  if (!ctx) {
    throw new Error("useCalendarPreferences must be used within CalendarPreferencesProvider");
  }
  return ctx;
}

