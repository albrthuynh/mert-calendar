/** @jest-environment jsdom */

import { act, createElement, Suspense } from "react";
import { createRoot, type Root } from "react-dom/client";
import { EventFormModal } from "@/app/components/EventFormModal";
import { MobileDayView } from "@/app/components/MobileDayView";
import { MobileWeekAgenda } from "@/app/components/MobileWeekAgenda";
import { GoogleCalendarConnectionProvider } from "@/app/context/GoogleCalendarConnectionContext";
import { NotificationPreferencesProvider } from "@/app/context/NotificationPreferencesContext";
import type { CalendarEvent } from "@/types/calendar";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const sundayEvent: CalendarEvent = {
  id: "sunday-event",
  originalId: "sunday-event",
  title: "Sunday review",
  startTime: new Date(2026, 11, 13, 10).toISOString(),
  endTime: new Date(2026, 11, 13, 11).toISOString(),
  color: "#4285F4",
  allDay: false,
  description: null,
  link: null,
  recurrenceRule: null,
  recurrenceEndDate: null,
  reminderMinutes: null,
  reminderDisabled: false,
  isRecurringInstance: false,
};

describe("mobile calendar", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  async function changeNativeInput(input: HTMLInputElement, value: string) {
    await act(async () => {
      const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setValue.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }

  it("opens event details and editing on the first click without showing the calendar fallback", async () => {
    const eventStart = new Date();
    eventStart.setHours(10, 0, 0, 0);
    const eventEnd = new Date(eventStart);
    eventEnd.setHours(11);
    const event = {
      ...sundayEvent,
      title: "Calendar review",
      startTime: eventStart.toISOString(),
      endTime: eventEnd.toISOString(),
    };
    const originalFetch = globalThis.fetch;
    globalThis.fetch = jest.fn(async (url: string) => {
      const path = String(url);
      if (path.startsWith("/api/events?")) return { ok: true, json: async () => [event] };
      if (path === "/api/events/version") return { ok: true, json: async () => ({ version: "1" }) };
      if (path.startsWith("/api/user/") || path.startsWith("/api/google-calendar/")) {
        return { ok: true, json: async () => ({ connected: false, notificationsEnabled: false }) };
      }
      return { ok: true, json: async () => [] };
    }) as jest.Mock;

    try {
      await act(async () => root.render(createElement(Suspense, {
        fallback: createElement("p", null, "Opening calendar…"),
      }, createElement(NotificationPreferencesProvider, null,
        createElement(GoogleCalendarConnectionProvider, null, createElement(MobileDayView)),
      ))));

      const eventButton = container.querySelector<HTMLButtonElement>('button[aria-label^="Calendar review"]')!;
      act(() => eventButton.click());
      expect(container.textContent).not.toContain("Opening calendar…");
      expect(container.querySelector('[role="dialog"] h3')?.textContent).toBe(event.title);

      const editButton = container.querySelector<HTMLButtonElement>('button[title="Edit"]')!;
      act(() => editButton.click());
      expect(container.textContent).not.toContain("Opening calendar…");
      expect(container.querySelector('form input')?.getAttribute("value")).toBe(event.title);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("moves a new event's end an hour past the native start and lets the user adjust it", async () => {
    await act(async () => root.render(createElement(EventFormModal, {
      singleDay: true,
      initialStartTime: new Date(2026, 11, 12, 10),
      onClose: jest.fn(),
      onSave: jest.fn(),
    })));
    const [start, end] = container.querySelectorAll<HTMLInputElement>('input[type="time"]');

    await changeNativeInput(start, "14:30");
    expect(end.value).toBe("15:30");
    expect(start.parentElement?.textContent).toBe("2:30 PM");
    expect(end.parentElement?.textContent).toBe("3:30 PM");
    await changeNativeInput(end, "16:00");
    expect(end.value).toBe("16:00");
    expect(end.parentElement?.textContent).toBe("4 PM");
    await changeNativeInput(start, "23:30");
    expect(end.value).toBe("23:59");
  });

  it("keeps an existing event's end when the native start changes", async () => {
    await act(async () => root.render(createElement(EventFormModal, {
      singleDay: true,
      event: sundayEvent,
      onClose: jest.fn(),
      onSave: jest.fn(),
    })));
    const [start, end] = container.querySelectorAll<HTMLInputElement>('input[type="time"]');

    await changeNativeInput(start, "09:15");
    expect(end.value).toBe("11:00");
  });

  it("moves both times to the selected day and sends them when saving an edit", async () => {
    const originalFetch = globalThis.fetch;
    const request = jest.fn().mockResolvedValue({ ok: true, text: async () => JSON.stringify(sundayEvent) });
    globalThis.fetch = request;
    try {
      await act(async () => root.render(createElement(EventFormModal, {
        singleDay: true,
        event: sundayEvent,
        onClose: jest.fn(),
        onSave: jest.fn(),
      })));
      const dates = container.querySelectorAll<HTMLInputElement>('input[type="date"]');
      const [start, end] = container.querySelectorAll<HTMLInputElement>('input[type="time"]');
      expect(dates).toHaveLength(1);

      await changeNativeInput(dates[0], "2027-01-03");
      expect(start.value).toBe("10:00");
      expect(end.value).toBe("11:00");

      await act(async () => container.querySelector("form")!.requestSubmit());
      const [url, options] = request.mock.calls[0];
      expect(url).toBe("/api/events/sunday-event");
      expect(options.method).toBe("PUT");
      expect(JSON.parse(options.body)).toMatchObject({
        startTime: new Date(2027, 0, 3, 10).toISOString(),
        endTime: new Date(2027, 0, 3, 11).toISOString(),
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("shows all seven day headers and keeps the last day's event interactive", async () => {
    const weekDays = Array.from({ length: 7 }, (_, index) => new Date(2026, 11, 7 + index));
    const onEventClick = jest.fn();
    const onAddEvent = jest.fn();
    await act(async () => root.render(createElement(MobileWeekAgenda, {
      weekDays,
      selectedDay: weekDays[0],
      events: [sundayEvent],
      todos: [],
      activeTab: "events",
      hasBackground: false,
      onSelectDay: jest.fn(),
      onOpenDay: jest.fn(),
      onAddEvent,
      onEventClick,
      onAddTodo: jest.fn(),
      onTodoToggle: jest.fn(),
      onTodoDelete: jest.fn(),
      onTodoEdit: jest.fn(),
      onTodoUpdate: jest.fn(),
    })));

    const week = container.querySelector('[aria-label="Weekly event schedule"]')!;
    const dayHeaders = week.querySelectorAll("button[aria-pressed]");
    expect(dayHeaders).toHaveLength(7);
    expect(dayHeaders[0].getAttribute("aria-label")).toBe("Monday, December 7");
    expect(dayHeaders[6].getAttribute("aria-label")).toBe("Sunday, December 13");
    const hourLabels = Array.from(week.querySelectorAll("div[aria-hidden='true'] > span"), (label) => label.textContent);
    expect(hourLabels[0]).toBe("12 AM");
    expect(hourLabels[1]).toBe("1 AM");
    expect(hourLabels[12]).toBe("12 PM");
    expect(hourLabels[13]).toBe("1 PM");

    const event = week.querySelector<HTMLButtonElement>('button[aria-label^="Sunday review"]')!;
    await act(async () => event.click());
    expect(onEventClick).toHaveBeenCalledWith(sundayEvent);
    expect(onAddEvent).not.toHaveBeenCalled();
    await act(async () => event.parentElement!.parentElement!.click());
    expect(onAddEvent).toHaveBeenCalledWith(weekDays[6], new Date(2026, 11, 13));
  });
});
