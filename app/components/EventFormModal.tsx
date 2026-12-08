"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Link, Trash2, X } from "lucide-react";
import { CalendarEvent } from "@/types/calendar";
import { formatCalendarClock } from "@/lib/calendarClock";
import { ColorPicker } from "./ColorPicker";
import { RecurrenceSelector } from "./RecurrenceSelector";
import { DesktopDateTimeInput } from "./DesktopDateTimeInput";
import { getRecurrenceEndDateInputValue } from "@/lib/eventRecurrenceLabel";

const MOBILE_SCHEDULE_INPUT = "block min-w-0 w-full rounded-lg border border-gray-300 bg-white px-2.5 py-2 text-base text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100";

interface EventFormModalProps {
  initialDate?: Date;
  initialStartTime?: Date;
  singleDay?: boolean;
  event?: CalendarEvent;
  onClose: () => void;
  onSave: (event: CalendarEvent) => void;
  onDeleteRecurringEvent?: (event: CalendarEvent) => void;
  deleteConfirmationOpen?: boolean;
}

function toLocalDatetimeValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function suggestSameDayEnd(start: Date): Date {
  const end = new Date(start);
  if (start.getHours() === 23) {
    end.setHours(23, 59, 0, 0);
  } else {
    end.setHours(start.getHours() + 1);
  }
  return end;
}

function MobileTimeInput({ id, value, onChange }: {
  id: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const [hours, minutes] = value.split(":").map(Number);

  return (
    <span className={`${MOBILE_SCHEDULE_INPUT} relative focus-within:ring-2 focus-within:ring-blue-500`}>
      <span aria-hidden="true">{value ? formatCalendarClock(hours, minutes) : "Choose time"}</span>
      <input
        id={id}
        type="time"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
        required
      />
    </span>
  );
}

export function EventFormModal({
  initialDate,
  initialStartTime,
  singleDay = false,
  event,
  onClose,
  onSave,
  onDeleteRecurringEvent,
  deleteConfirmationOpen = false,
}: EventFormModalProps) {
  const isEditing = !!event;
  const canChooseRecurringEditScope = Boolean(
    isEditing && event?.isRecurringInstance && event?.recurrenceRule
  );
  const dateInputId = useId();
  const startTimeInputId = useId();
  const endTimeInputId = useId();
  const recurrenceEndDateInputId = useId();
  const editScopeName = useId();
  const editScopeSingleId = useId();
  const editScopeSeriesId = useId();
  const titleInputRef = useRef<HTMLInputElement>(null);

  const defaultStart = initialStartTime ?? initialDate ?? new Date();
  const defaultEnd = singleDay
    ? suggestSameDayEnd(defaultStart)
    : new Date(defaultStart.getTime() + 60 * 60 * 1000);

  const [title, setTitle] = useState(event?.title ?? "");
  const [description, setDescription] = useState(event?.description ?? "");
  const [link, setLink] = useState(event?.link ?? "");
  const [startTime, setStartTime] = useState(
    toLocalDatetimeValue(event ? new Date(event.startTime) : defaultStart)
  );
  const [endTime, setEndTime] = useState(
    toLocalDatetimeValue(event ? new Date(event.endTime) : defaultEnd)
  );
  const [color, setColor] = useState(event?.color ?? "#4285F4");
  const [recurrenceRule, setRecurrenceRule] = useState(
    event?.recurrenceRule ?? ""
  );
  const initialRecurrenceEndDate = getRecurrenceEndDateInputValue(event?.recurrenceRule ?? null, event?.recurrenceEndDate ?? null);
  const [recurrenceEndDate, setRecurrenceEndDate] = useState(initialRecurrenceEndDate);
  const [editScope, setEditScope] = useState<"single" | "series" | null>(null);
  const [reminderChoice, setReminderChoice] = useState<string>(() => {
    if (event?.reminderDisabled) return "none";
    if (event?.reminderMinutes === null || event?.reminderMinutes === undefined) return "default";
    return String(event.reminderMinutes);
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [startDate, startClockTime] = startTime.split("T");
  const [, endClockTime] = endTime.split("T");

  const handleDateChange = (date: string) => {
    setStartTime(`${date}T${startClockTime}`);
    setEndTime(`${date}T${endClockTime}`);
  };

  const handleMobileStartChange = (clockTime: string) => {
    const nextStartTime = `${startDate}T${clockTime}`;
    setStartTime(nextStartTime);
    const nextStart = new Date(nextStartTime);
    if (!isEditing && Number.isFinite(nextStart.getTime())) {
      setEndTime(toLocalDatetimeValue(suggestSameDayEnd(nextStart)));
    }
  };

  const parseResponseBody = async (res: Response) => {
    const text = await res.text();
    if (!text) return { json: null as unknown, text: "" };
    try {
      return { json: JSON.parse(text) as unknown, text };
    } catch {
      return { json: null as unknown, text };
    }
  };

  // Close on Escape
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !deleteConfirmationOpen) onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [deleteConfirmationOpen, onClose]);

  useEffect(() => {
    titleInputRef.current?.focus();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Title is required.");
      return;
    }
    const eventStart = new Date(startTime);
    const eventEnd = new Date(endTime);
    if (!Number.isFinite(eventStart.getTime()) || !Number.isFinite(eventEnd.getTime())) {
      setError("Choose a valid date, start time, and end time.");
      return;
    }
    if (eventStart >= eventEnd) {
      setError("End time must be after start time.");
      return;
    }
    if (canChooseRecurringEditScope && !editScope) {
      setError("Please choose whether to edit this event or the entire series.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const reminderDisabled = reminderChoice === "none";
      let reminderMinutes: number | null = null;
      if (reminderChoice !== "default" && reminderChoice !== "none") {
        const n = Number(reminderChoice);
        if (!Number.isFinite(n) || n < 0 || n > 10080) {
          setError("Reminder must be between 0 and 10080 minutes.");
          return;
        }
        reminderMinutes = Math.trunc(n);
      }

      const recurrenceScheduleChanged = recurrenceEndDate !== initialRecurrenceEndDate || recurrenceRule !== (event?.recurrenceRule ?? "");
      if (canChooseRecurringEditScope && editScope === "single" && recurrenceScheduleChanged) {
        throw new Error("Choose the entire series to change its repeat schedule or end date.");
      }
      let savedRecurrenceRule = recurrenceRule;
      if (recurrenceScheduleChanged) {
        savedRecurrenceRule = recurrenceRule.split(";").filter(
          (part) => !part.startsWith("UNTIL=") && !part.startsWith("COUNT=")
        ).join(";");
      }
      const payload = {
        title: title.trim(),
        description: description.trim() || null,
        link: link.trim() || null,
        startTime: eventStart.toISOString(),
        endTime: eventEnd.toISOString(),
        color,
        allDay: event?.allDay ?? false,
        recurrenceRule: savedRecurrenceRule || null,
        recurrenceEndDate: !recurrenceScheduleChanged && event
          ? event.recurrenceEndDate
          : recurrenceEndDate ? new Date(recurrenceEndDate).toISOString() : null,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        reminderMinutes,
        reminderDisabled,
        ...(canChooseRecurringEditScope && editScope && {
          editScope,
          instanceStartTime: event?.instanceStartTime ?? event?.startTime,
        }),
      };

      const url = isEditing
        ? `/api/events/${event.originalId}`
        : "/api/events";
      const method = isEditing ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const { json, text } = await parseResponseBody(res);

      if (!res.ok) {
        const maybeErr =
          json && typeof json === "object" && json !== null
            ? (json as { error?: string }).error
            : undefined;
        throw new Error(
          maybeErr || (text ? text : `Failed to save event (${res.status})`)
        );
      }

      if (!json || typeof json !== "object") {
        throw new Error("Server returned an empty response while saving.");
      }

      const saved = json as Record<string, unknown>;
      onSave({
        ...saved,
        startTime: (saved.startTime ?? payload.startTime) as string,
        endTime: (saved.endTime ?? payload.endTime) as string,
        link: (saved.link ?? payload.link) as string | null,
        recurrenceEndDate: (saved.recurrenceEndDate ?? payload.recurrenceEndDate) as string | null,
        reminderMinutes: (saved.reminderMinutes ?? payload.reminderMinutes) as number | null,
        reminderDisabled: (saved.reminderDisabled ?? payload.reminderDisabled) as boolean,
        isRecurringInstance: false,
        originalId: String(saved.id),
      } as CalendarEvent);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/50"
      onPointerDown={onClose}
      inert={deleteConfirmationOpen}
      role="presentation"
    >
      <div className="min-h-full flex w-full items-center justify-center p-4">
        <div
          className="relative z-10 bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-md max-h-[min(90dvh,calc(100vh-2rem))] overflow-y-auto border border-gray-100 dark:border-gray-700"
          onPointerDown={(event) => event.stopPropagation()}
        >
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-5 pb-4">
          <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
            {isEditing ? "Edit event" : "New event"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors text-gray-500 dark:text-gray-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-6 pb-6 flex flex-col gap-4">
          {/* Title */}
          <div>
            <input
              ref={titleInputRef}
              type="text"
              placeholder="Add title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full border-b-2 border-gray-200 dark:border-gray-700 focus:border-blue-500 outline-none text-lg font-medium py-1 placeholder-gray-400 dark:placeholder-gray-600 bg-transparent text-gray-900 dark:text-gray-100 transition-colors"
            />
          </div>

          {singleDay ? (
            <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
              <label htmlFor={dateInputId} className="col-span-2 min-w-0 space-y-1">
                <span className="block text-xs font-medium text-gray-600 dark:text-gray-300">Date</span>
                <input
                  id={dateInputId}
                  type="date"
                  value={startDate}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className={MOBILE_SCHEDULE_INPUT}
                  required
                />
              </label>
              <label htmlFor={startTimeInputId} className="min-w-0 space-y-1">
                <span className="block text-xs font-medium text-gray-600 dark:text-gray-300">Start time</span>
                <MobileTimeInput
                  id={startTimeInputId}
                  value={startClockTime}
                  onChange={handleMobileStartChange}
                />
              </label>
              <label htmlFor={endTimeInputId} className="min-w-0 space-y-1">
                <span className="block text-xs font-medium text-gray-600 dark:text-gray-300">End time</span>
                <MobileTimeInput
                  id={endTimeInputId}
                  value={endClockTime}
                  onChange={(clockTime) => setEndTime(`${startDate}T${clockTime}`)}
                />
              </label>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-3">
                <label htmlFor={startTimeInputId} className="w-12 text-xs font-medium text-gray-500 dark:text-gray-400">
                  Start
                </label>
                <DesktopDateTimeInput id={startTimeInputId} value={startTime} onChange={setStartTime} />
              </div>
              <div className="flex items-center gap-3">
                <label htmlFor={endTimeInputId} className="w-12 text-xs font-medium text-gray-500 dark:text-gray-400">
                  End
                </label>
                <DesktopDateTimeInput id={endTimeInputId} value={endTime} onChange={setEndTime} />
              </div>
            </div>
          )}

          {/* Description */}
          <textarea
            placeholder="Add description (optional)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            className="w-full border border-gray-200 dark:border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-700 dark:text-gray-200 placeholder-gray-400 dark:placeholder-gray-600 bg-white dark:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
          />

          {/* Link */}
          <div className="relative">
            <Link className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400 dark:text-gray-500" />
            <input
              type="text"
              inputMode="url"
              placeholder="Meeting link (optional)"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              className="w-full border border-gray-200 dark:border-gray-700 rounded-lg py-2 pl-9 pr-3 text-sm text-gray-700 dark:text-gray-200 placeholder-gray-400 dark:placeholder-gray-600 bg-white dark:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Color */}
          <div>
            <p className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-2">Color</p>
            <ColorPicker value={color} onChange={setColor} />
          </div>

          {/* Recurrence */}
          <div>
            <p className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1.5">Repeat</p>
            <RecurrenceSelector
              value={recurrenceRule}
              onChange={setRecurrenceRule}
            />
            {recurrenceRule && (
              <div className="mt-2 flex items-center gap-2">
                <label
                  htmlFor={recurrenceEndDateInputId}
                  className="text-xs text-gray-500 dark:text-gray-400 shrink-0"
                >
                  End repeat on
                </label>
                <input
                  id={recurrenceEndDateInputId}
                  type="date"
                  value={recurrenceEndDate}
                  onChange={(e) => setRecurrenceEndDate(e.target.value)}
                  className="flex-1 border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-1.5 text-sm text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            )}
          </div>

          {/* Recurring edit scope */}
          {canChooseRecurringEditScope && (
            <div className="space-y-2">
              <fieldset className="space-y-1.5">
                <legend className="text-xs font-medium text-gray-500 dark:text-gray-400">
                  Apply changes to
                </legend>
                <label
                  htmlFor={editScopeSingleId}
                  className="w-full flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-left text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/80 cursor-pointer"
                >
                  <input
                    id={editScopeSingleId}
                    type="radio"
                    name={editScopeName}
                    checked={editScope === "single"}
                    onChange={() => {
                      setEditScope("single");
                      setError("");
                    }}
                    className="h-4 w-4 rounded-full border-2 border-gray-400 dark:border-gray-500 appearance-none checked:bg-blue-500 checked:border-blue-500"
                  />
                  <span>This event only</span>
                </label>
                <label
                  htmlFor={editScopeSeriesId}
                  className="w-full flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-left text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/80 cursor-pointer"
                >
                  <input
                    id={editScopeSeriesId}
                    type="radio"
                    name={editScopeName}
                    checked={editScope === "series"}
                    onChange={() => {
                      setEditScope("series");
                      setError("");
                    }}
                    className="h-4 w-4 rounded-full border-2 border-gray-400 dark:border-gray-500 appearance-none checked:bg-blue-500 checked:border-blue-500"
                  />
                  <span>All events in the series</span>
                </label>
              </fieldset>
            </div>
          )}

          {/* Reminder */}
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Reminder
            </p>
            <select
              value={reminderChoice}
              onChange={(e) => setReminderChoice(e.target.value)}
              className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-1.5 text-sm text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="default">Use default reminder</option>
              <option value="none">None</option>
              <option value="0">At start time</option>
              <option value="5">5 minutes before</option>
              <option value="10">10 minutes before</option>
              <option value="15">15 minutes before</option>
              <option value="30">30 minutes before</option>
              <option value="60">60 minutes before</option>
            </select>
          </div>

          {error && (
            <p className="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          {/* Actions */}
          <div className="flex flex-wrap justify-end gap-2 pt-1">
            {event && !event.readOnly && canChooseRecurringEditScope && onDeleteRecurringEvent && (
              <button
                type="button"
                onClick={() => onDeleteRecurringEvent(event)}
                disabled={saving}
                className="mr-auto inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 disabled:opacity-60 dark:text-red-400 dark:hover:bg-red-900/20"
              >
                <Trash2 className="h-4 w-4" />
                Delete…
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-500 hover:bg-blue-600 rounded-lg transition-colors disabled:opacity-60"
            >
              {saving ? "Saving…" : isEditing ? "Save changes" : "Create event"}
            </button>
          </div>
        </form>
        </div>
      </div>
    </div>
  );
}
