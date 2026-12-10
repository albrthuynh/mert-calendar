"use client";

import { type CSSProperties } from "react";
import { format } from "date-fns";
import { Clock } from "lucide-react";
import { type CalendarEvent } from "@/types/calendar";

interface MobileEventCardProps {
  event: CalendarEvent;
  onClick: (event: CalendarEvent) => void;
}

export function MobileEventCard({
  event,
  onClick,
}: MobileEventCardProps) {
  const eventCardStyle = {
    borderLeftColor: event.color,
    "--event-color": event.color,
  } as CSSProperties;

  return (
    <button
      type="button"
      onClick={() => onClick(event)}
      className="calendar-event w-full rounded-lg border-l-4 p-3 text-left transition-shadow hover:shadow-md"
      style={eventCardStyle}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold">
            {event.title}
          </h3>
          {event.description && (
            <p className="mt-0.5 line-clamp-2 text-xs">
              {event.description}
            </p>
          )}
        </div>
        {!event.allDay && (
          <div className="flex shrink-0 items-center gap-1 text-xs">
            <Clock className="h-3.5 w-3.5" />
            <span className="font-medium">
              {format(new Date(event.startTime), "h:mm a")}
            </span>
          </div>
        )}
      </div>
      <div className="mt-2 flex items-center gap-2 text-xs">
        <span>
          {event.allDay
            ? "All day"
            : `${format(new Date(event.startTime), "h:mm a")} – ${format(
                new Date(event.endTime),
                "h:mm a"
              )}`}
        </span>
        {event.recurrenceRule && (
          <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] dark:bg-gray-700">
            Recurring
          </span>
        )}
      </div>
    </button>
  );
}
