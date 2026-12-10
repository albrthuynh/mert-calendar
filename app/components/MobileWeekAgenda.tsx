"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import {
  addDays,
  format,
  isSameDay,
  isToday,
  startOfDay,
} from "date-fns";
import { CalendarPlus, ListPlus } from "lucide-react";
import { type CalendarEvent, type ImportantDay, type Todo } from "@/types/calendar";
import { getEventsForDay } from "@/lib/calendarEventGrouping";
import { formatCalendarClock } from "@/lib/calendarClock";
import { TodoItem } from "./TodoItem";
import { useLiveNow } from "../hooks/useLiveNow";

type MobileWeekAgendaTab = "todos" | "events";

interface MobileWeekAgendaProps {
  weekDays: Date[];
  selectedDay: Date;
  events: CalendarEvent[];
  todos: Todo[];
  importantDays?: ImportantDay[];
  activeTab: MobileWeekAgendaTab;
  hasBackground: boolean;
  onSelectDay: (day: Date) => void;
  onOpenDay: (day: Date) => void;
  onAddEvent: (day: Date, startTime?: Date) => void;
  onAddTodo: (day: Date) => void;
  onEventClick: (event: CalendarEvent) => void;
  onTodoToggle: (id: string, completed: boolean) => void;
  onTodoDelete: (id: string) => void;
  onTodoEdit: (id: string, title: string) => void;
  onTodoUpdate: (todo: Todo) => void;
}

interface PositionedEvent {
  event: CalendarEvent;
  laneIndex: number;
  laneCount: number;
}

const MOBILE_HOUR_HEIGHT = 44;
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const WEEK_COLUMNS = "grid grid-cols-[2.25rem_repeat(7,minmax(0,1fr))]";

function minutesOnClock(time: Date) {
  return time.getHours() * 60 + time.getMinutes();
}

function positionOverlappingEvents(events: CalendarEvent[]): PositionedEvent[] {
  const sortedEvents = [...events].sort(
    (firstEvent, secondEvent) =>
      new Date(firstEvent.startTime).getTime() -
      new Date(secondEvent.startTime).getTime()
  );
  const positionedEvents: PositionedEvent[] = [];
  let cluster: Array<{ event: CalendarEvent; laneIndex: number }> = [];
  let clusterEndTime = 0;

  const commitCluster = () => {
    if (cluster.length === 0) return;
    const laneCount = Math.max(...cluster.map(({ laneIndex }) => laneIndex)) + 1;
    positionedEvents.push(
      ...cluster.map(({ event, laneIndex }) => ({ event, laneIndex, laneCount }))
    );
    cluster = [];
  };

  for (const event of sortedEvents) {
    const eventStartTime = new Date(event.startTime).getTime();
    const eventEndTime = new Date(event.endTime).getTime();

    if (cluster.length > 0 && eventStartTime >= clusterEndTime) {
      commitCluster();
    }

    const occupiedLanes = new Set(
      cluster
        .filter(({ event: clusteredEvent }) =>
          new Date(clusteredEvent.endTime).getTime() > eventStartTime
        )
        .map(({ laneIndex }) => laneIndex)
    );
    let laneIndex = 0;
    while (occupiedLanes.has(laneIndex)) laneIndex += 1;

    cluster.push({ event, laneIndex });
    clusterEndTime = Math.max(clusterEndTime, eventEndTime);
  }

  commitCluster();
  return positionedEvents;
}

export function MobileWeekAgenda({
  weekDays,
  selectedDay,
  events,
  todos,
  importantDays = [],
  activeTab,
  hasBackground,
  onSelectDay,
  onOpenDay,
  onAddEvent,
  onAddTodo,
  onEventClick,
  onTodoToggle,
  onTodoDelete,
  onTodoEdit,
  onTodoUpdate,
}: MobileWeekAgendaProps) {
  const currentTime = useLiveNow();
  const weekGridScrollRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const scrollContainer = weekGridScrollRef.current;
    if (activeTab === "events" && scrollContainer) {
      scrollContainer.scrollTop = 7 * MOBILE_HOUR_HEIGHT;
    }
  }, [activeTab]);

  const eventsByDay = useMemo(
    () =>
      weekDays.map((day) => {
        const dayEvents = getEventsForDay(events, day);
        return {
          allDayEvents: dayEvents.filter((event) => event.allDay),
          timedEvents: positionOverlappingEvents(
            dayEvents.filter((event) => !event.allDay)
          ),
        };
      }),
    [events, weekDays]
  );

  if (activeTab === "todos") {
    return (
      <div className="h-full overflow-y-auto px-3 pb-6 pt-2">
        <div className="space-y-3">
          {weekDays.map((day) => {
            const dayTodos = todos.filter((todo) =>
              isSameDay(new Date(todo.taskDate), day)
            );
            const dayIsSelected = isSameDay(day, selectedDay);
            const dayIsToday = isToday(day);
            const importantLabel = importantDays.find(({ date }) => date === format(day, "yyyy-MM-dd"))?.label.trim();

            return (
              <section
                key={day.toISOString()}
                className={`overflow-hidden rounded-xl border calendar-agenda-surface bg-white/90 dark:bg-gray-900/90 ${
                  dayIsSelected
                    ? "border-blue-300 shadow-sm dark:border-blue-800"
                    : "border-gray-200 dark:border-gray-800"
                }`}
              >
                <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-3 py-2.5 dark:border-gray-800">
                  <button
                    type="button"
                    onClick={() => onSelectDay(day)}
                    className="flex min-w-0 items-center gap-2 text-left"
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums ${
                        dayIsToday
                          ? "bg-blue-500 text-white"
                          : "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-200"
                      }`}
                    >
                      {format(day, "d")}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-gray-800 dark:text-gray-100">
                        {format(day, "EEEE")}
                      </span>
                      {importantLabel && (
                        <span className="block truncate text-xs text-blue-700 dark:text-blue-300">{importantLabel}</span>
                      )}
                      <span className="block text-[11px] text-gray-400 dark:text-gray-500">
                        {dayTodos.length} task{dayTodos.length === 1 ? "" : "s"}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddTodo(day)}
                    className="rounded-lg p-2 text-blue-500 transition-colors hover:bg-blue-50 dark:hover:bg-blue-950/40"
                    aria-label={`Add task for ${format(day, "EEEE, MMMM d")}`}
                  >
                    <ListPlus className="h-4 w-4" />
                  </button>
                </div>

                <div className="space-y-2 p-2.5">
                  {dayTodos.length > 0 ? (
                    dayTodos.map((todo) => (
                      <TodoItem
                        key={todo.id}
                        todo={todo}
                        onToggle={onTodoToggle}
                        onDelete={onTodoDelete}
                        onEdit={onTodoEdit}
                        onUpdate={onTodoUpdate}
                        variant="sidebar"
                      />
                    ))
                  ) : (
                    <p className="px-1 py-2 text-xs text-gray-400 dark:text-gray-500">
                      No tasks
                    </p>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div
      key="events"
      ref={weekGridScrollRef}
      role="region"
      aria-label="Weekly event schedule"
      className={`h-full w-full overflow-x-hidden overflow-y-auto overscroll-y-contain scrollbar-thin calendar-agenda-surface ${
        hasBackground ? "bg-white/75 dark:bg-gray-900/75" : "bg-white dark:bg-gray-900"
      }`}
      style={{ paddingBottom: "calc(5rem + env(safe-area-inset-bottom))" }}
    >
      <div className="sticky top-0 z-30 border-b border-slate-200 calendar-agenda-surface bg-white dark:border-slate-700 dark:bg-gray-900">
        <div className={WEEK_COLUMNS}>
          <div aria-hidden="true" />
          {weekDays.map((day) => {
            const dayIsToday = isToday(day);
            const importantLabel = importantDays.find(({ date }) => date === format(day, "yyyy-MM-dd"))?.label.trim();
            const dayIsSelected = isSameDay(day, selectedDay);
            return (
              <button
                key={day.toISOString()}
                type="button"
                onClick={() => onSelectDay(day)}
                className={`flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 border-l border-slate-100 text-slate-600 dark:border-slate-800 dark:text-slate-300 ${
                  dayIsSelected ? "bg-blue-50 dark:bg-blue-950/60" : ""
                }`}
                aria-label={`${format(day, "EEEE, MMMM d")}${importantLabel ? `, ${importantLabel}` : ""}`}
                aria-current={dayIsToday ? "date" : undefined}
                aria-pressed={dayIsSelected}
              >
                <span className="text-[9px] font-semibold uppercase tracking-wide">
                  {format(day, "EEEEEE")}
                </span>
                <span className={`flex size-5 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${
                  dayIsToday ? "bg-blue-600 text-white" : "text-slate-900 dark:text-slate-100"
                }`}>
                  {format(day, "d")}
                </span>
                {importantLabel && (
                  <span title={importantLabel} className="w-full truncate px-0.5 text-[9px] font-medium text-blue-700 dark:text-blue-300">
                    {importantLabel}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {eventsByDay.some(({ allDayEvents }) => allDayEvents.length > 0) && (
          <div className={`${WEEK_COLUMNS} border-t border-slate-100 dark:border-slate-800`}>
            <div className="flex items-center justify-center px-0.5 text-center text-[8px] font-medium text-slate-600 dark:text-slate-300">
              All day
            </div>
            {weekDays.map((day, dayIndex) => {
              const { allDayEvents } = eventsByDay[dayIndex];
              return (
                <div key={day.toISOString()} className="min-w-0 space-y-0.5 border-l border-slate-100 p-px dark:border-slate-800">
                  {allDayEvents.slice(0, 2).map((event) => (
                    <button
                      key={event.id}
                      type="button"
                      onClick={() => onEventClick(event)}
                      className="block w-full truncate rounded-md border-l-2 bg-blue-50 px-0.5 py-1 text-left text-[9px] font-semibold text-slate-900 dark:bg-blue-950 dark:text-slate-100"
                      style={{
                        borderLeftColor: event.color,
                        backgroundColor: `color-mix(in srgb, ${event.color} 24%, var(--background))`,
                      }}
                      aria-label={`${event.title}, all day`}
                    >
                      {event.title}
                    </button>
                  ))}
                  {allDayEvents.length > 2 && (
                    <button
                      type="button"
                      onClick={() => onOpenDay(day)}
                      className="block w-full rounded text-center text-[9px] font-medium text-blue-700 dark:text-blue-300"
                      aria-label={`View all-day events for ${format(day, "EEEE, MMMM d")}`}
                    >
                      +{allDayEvents.length - 2}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div
        className={`${WEEK_COLUMNS} bg-[linear-gradient(to_bottom,var(--color-slate-100)_1px,transparent_1px)] dark:bg-[linear-gradient(to_bottom,var(--color-slate-800)_1px,transparent_1px)]`}
        style={{ height: MOBILE_HOUR_HEIGHT * HOURS.length, backgroundSize: `100% ${MOBILE_HOUR_HEIGHT}px` }}
      >
        <div className="relative" aria-hidden="true">
          {HOURS.map((hour) => (
            <span
              key={hour}
              className="absolute right-1 text-[9px] font-medium tabular-nums text-slate-600 dark:text-slate-400"
              style={{ top: hour * MOBILE_HOUR_HEIGHT + 3 }}
            >
              {formatCalendarClock(hour)}
            </span>
          ))}
        </div>

        {weekDays.map((day, dayIndex) => {
          const dayStart = startOfDay(day);
          const nextDayStart = addDays(dayStart, 1);
          return (
            <div
              key={day.toISOString()}
              className={`relative min-w-0 overflow-hidden border-l border-slate-200 dark:border-slate-800 ${
                isSameDay(day, selectedDay) ? "bg-blue-50/35 dark:bg-blue-950/20" : ""
              }`}
              onClick={(event) => {
                if ((event.target as HTMLElement).closest("button")) return;
                const columnTop = event.currentTarget.getBoundingClientRect().top;
                const clickedHalfHour = Math.floor((event.clientY - columnTop) / MOBILE_HOUR_HEIGHT * 2);
                const halfHour = Math.min(47, Math.max(0, clickedHalfHour));
                const startTime = startOfDay(day);
                startTime.setMinutes(halfHour * 30);
                onAddEvent(day, startTime);
              }}
            >
              {eventsByDay[dayIndex].timedEvents.map(({ event, laneIndex, laneCount }) => {
                const eventStart = new Date(event.startTime);
                const eventEnd = new Date(event.endTime);
                const startMinutes = eventStart < dayStart ? 0 : minutesOnClock(eventStart);
                const endMinutes = eventEnd >= nextDayStart ? 24 * 60 : minutesOnClock(eventEnd);
                const eventTop = startMinutes / 60 * MOBILE_HOUR_HEIGHT;
                const eventHeight = Math.max(18, (endMinutes - startMinutes) / 60 * MOBILE_HOUR_HEIGHT);
                const eventWidth = 100 / laneCount;

                return (
                  <div
                    key={event.id}
                    className="absolute z-10 px-px py-px"
                    style={{
                      top: eventTop,
                      height: eventHeight,
                      left: `${laneIndex * eventWidth}%`,
                      width: `${eventWidth}%`,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => onEventClick(event)}
                      className="flex h-full w-full items-start overflow-hidden rounded-md border-l-2 bg-blue-50 px-0.5 py-0.5 text-left text-[9px] font-semibold leading-[1.15] text-slate-900 active:brightness-95 dark:bg-blue-950 dark:text-slate-100"
                      style={{
                        borderLeftColor: event.color,
                        backgroundColor: `color-mix(in srgb, ${event.color} 23%, var(--background))`,
                      }}
                      aria-label={`${event.title}, ${format(eventStart, "h:mm a")} to ${format(eventEnd, "h:mm a")}`}
                    >
                      <span className="line-clamp-3 wrap-anywhere">{event.title}</span>
                    </button>
                  </div>
                );
              })}

              {currentTime && isSameDay(day, currentTime) && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
                  style={{ top: minutesOnClock(currentTime) / 60 * MOBILE_HOUR_HEIGHT }}
                >
                  <span className="size-1.5 rounded-full bg-red-500" />
                  <span className="h-px flex-1 bg-red-500" />
                </div>
              )}
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => onAddEvent(selectedDay)}
        className="absolute right-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 flex size-11 items-center justify-center rounded-xl bg-blue-600 text-white shadow-md transition active:scale-95 dark:bg-blue-500"
        aria-label={`Add event for ${format(selectedDay, "EEEE, MMMM d")}`}
      >
        <CalendarPlus className="size-5" />
      </button>
    </div>
  );
}
