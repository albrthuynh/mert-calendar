"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { CalendarLoadingScreen } from "./CalendarLoadingScreen";
import { MobileDayView } from "./MobileDayView";
import { type ViewMode } from "./ViewToggle";
import { useCalendarPreferences } from "../context/CalendarPreferencesContext";

const WeekView = dynamic(() => import("./WeekView").then((module) => module.WeekView), { loading: CalendarViewLoading });
const MonthView = dynamic(() => import("./MonthView").then((module) => module.MonthView), { loading: CalendarViewLoading });

const DESKTOP_QUERY = "(min-width: 768px)";

function CalendarViewLoading() {
  return <CalendarLoadingScreen className="flex-1" />;
}

function useIsDesktop() {
  const [isDesktop, setIsDesktop] = useState<boolean | null>(null);

  useEffect(() => {
    const mediaQuery = window.matchMedia(DESKTOP_QUERY);
    const handleChange = () => setIsDesktop(mediaQuery.matches);

    handleChange();
    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, []);

  return isDesktop;
}

export function CalendarView() {
  const [view, setView] = useState<ViewMode>("week");
  const { backgroundUrl, loading: loadingPreferences } = useCalendarPreferences();
  const isDesktop = useIsDesktop();

  if (isDesktop === null) {
    return <CalendarViewLoading />;
  }

  return (
    <div className="calendar-appearance flex-1 flex min-h-0 min-w-0">
      {isDesktop ? (
        view === "month" ? (
          <MonthView
            onViewChange={setView}
            backgroundUrl={backgroundUrl ?? undefined}
            loadingAppearance={loadingPreferences}
          />
        ) : (
          <WeekView
            onViewChange={setView}
            backgroundUrl={backgroundUrl ?? undefined}
            loadingAppearance={loadingPreferences}
          />
        )
      ) : (
        <MobileDayView
          backgroundUrl={backgroundUrl ?? undefined}
          loadingAppearance={loadingPreferences}
        />
      )}
    </div>
  );
}
