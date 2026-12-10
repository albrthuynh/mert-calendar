/** @jest-environment jsdom */

import { addWeeks, endOfWeek, format, startOfWeek } from "date-fns";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { CalendarTheme } from "@/app/components/CalendarTheme";
import { CalendarView } from "@/app/components/CalendarView";
import { CalendarPreferencesProvider, useCalendarPreferences } from "@/app/context/CalendarPreferencesContext";
import { GoogleCalendarConnectionProvider } from "@/app/context/GoogleCalendarConnectionContext";
import { NotificationPreferencesProvider } from "@/app/context/NotificationPreferencesContext";
import { invalidateCalendarDataCache } from "@/lib/calendarDataCache";
import type { CalendarEvent, Todo } from "@/types/calendar";

function deferredResponse() {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>((complete) => { resolve = complete; });
  return { promise, resolve };
}

function response(body: unknown, ok = true) {
  return { ok, json: async () => body } as Response;
}

function makeTodo(title: string, day: Date): Todo {
  return {
    id: title,
    title,
    taskDate: day.toISOString(),
    description: null,
    dueDate: null,
    completed: false,
    order: 0,
  };
}

const appearance = { calendarColor: "#191919", backgroundUrl: null, topLeftUrl: null };

function SaveAppearance() {
  const { setPreferences } = useCalendarPreferences();
  return createElement("button", { onClick: () => setPreferences(appearance) }, "Save appearance");
}

describe("calendar opening", () => {
  let container: HTMLDivElement;
  let root: Root;
  let settings: ReturnType<typeof deferredResponse>;
  let events: ReturnType<typeof deferredResponse>;
  let fetchMock: jest.Mock;
  const originalFetch = globalThis.fetch;
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    jest.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    invalidateCalendarDataCache();
    settings = deferredResponse();
    events = deferredResponse();
    fetchMock = jest.fn((url: string) => {
      if (url === "/api/user/calendar-settings") return settings.promise;
      if (url === "/api/events/version") return Promise.resolve(response({ version: "1" }));
      if (url.startsWith("/api/events?")) return events.promise;
      return Promise.resolve(response([]));
    });
    globalThis.fetch = fetchMock;
    window.matchMedia = jest.fn();
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    globalThis.fetch = originalFetch;
    window.matchMedia = originalMatchMedia;
    jest.restoreAllMocks();
  });

  async function openCalendar(desktop = false) {
    (window.matchMedia as jest.Mock).mockReturnValue({
      matches: desktop,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    });
    await act(async () => root.render(createElement(CalendarPreferencesProvider, null,
      createElement(CalendarTheme),
      createElement(SaveAppearance),
      createElement(NotificationPreferencesProvider, null,
        createElement(GoogleCalendarConnectionProvider, null, createElement(CalendarView)),
      ),
    )));
  }

  function makeEvent(title: string, day = new Date()): CalendarEvent {
    const start = new Date(day);
    start.setHours(10, 0, 0, 0);
    const end = new Date(start);
    end.setHours(11);
    return {
      id: title,
      originalId: title,
      title,
      startTime: start.toISOString(),
      endTime: end.toISOString(),
      color: "#4285F4",
      allDay: false,
      description: null,
      link: null,
      recurrenceRule: null,
      recurrenceEndDate: null,
      reminderMinutes: null,
      reminderDisabled: true,
      isRecurringInstance: false,
    };
  }

  function finishEvents() {
    events.resolve(response([makeEvent("Calendar review"), makeEvent("Project review")]));
  }

  function expectOpening() {
    expect(container.querySelector(".calendar-opening")?.textContent).toContain("Opening calendar…");
    expect(container.querySelector(".calendar-surface")?.classList.contains("invisible")).toBe(true);
  }

  function expectRevealed() {
    expect(container.querySelector(".calendar-opening")).toBeNull();
    for (const title of ["Calendar review", "Project review"]) {
      const event = Array.from(container.querySelectorAll("button[aria-label], [data-event-trigger]"))
        .find((element) => element.getAttribute("aria-label")?.startsWith(title) || element.textContent?.includes(title));
      expect(event).toBeDefined();
      expect(event?.closest(".invisible")).toBeNull();
    }
  }

  it.each([
    ["mobile", "appearance"],
    ["mobile", "events"],
    ["desktop", "appearance"],
    ["desktop", "events"],
  ])("keeps the %s calendar loading when %s finishes first", async (device, first) => {
    await openCalendar(device === "desktop");
    expect(fetchMock).toHaveBeenCalledWith("/api/user/calendar-settings", { cache: "no-store" });
    expect(fetchMock).toHaveBeenCalledWith(expect.stringMatching(/^\/api\/events\?/));
    expectOpening();

    const finishAppearance = () => settings.resolve(response(appearance));
    await act(async () => (first === "appearance" ? finishAppearance() : finishEvents()));
    expectOpening();

    await act(async () => (first === "appearance" ? finishEvents() : finishAppearance()));
    expectRevealed();
    expect(document.documentElement.dataset.calendarTone).toBe("dark");
    expect(fetchMock.mock.calls.filter(([url, options]) => url.startsWith("/api/events?") && options?.priority !== "low")).toHaveLength(1);
  });

  it.each([
    ["mobile", "ready"],
    ["desktop", "ready"],
    ["mobile", "pending"],
    ["desktop", "pending"],
  ])("keeps %s week navigation visible with a %s prefetch", async (device, prefetchState) => {
    const desktop = device === "desktop";
    const weekStartsOn = desktop ? 0 : 1;
    const current = startOfWeek(new Date(), { weekStartsOn });
    const [previous, next, following] = [-1, 1, 2].map((offset) => addWeeks(current, offset));
    const nextWeek = deferredResponse();
    const nextWeekTodos = deferredResponse();
    const nextWeekLabels = deferredResponse();
    const fallbackFetch = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation((url: string, options?: RequestInit) => {
      const params = new URL(url, "http://localhost").searchParams;
      const start = params.get("start");
      if (url.startsWith("/api/important-days?")) {
        const startKey = params.get("startKey");
        if (startKey === format(next, "yyyy-MM-dd")) return nextWeekLabels.promise;
        const labels = startKey === format(current, "yyyy-MM-dd")
          ? [{ id: "current-label", date: startKey, label: "Current week label" }]
          : [];
        return Promise.resolve(response(labels));
      }
      if (url.startsWith("/api/todos?")) {
        if (start === next.toISOString()) return nextWeekTodos.promise;
        const todos = start === current.toISOString() ? [makeTodo("Current week task", current)] : [];
        return Promise.resolve(response(todos));
      }
      if (!url.startsWith("/api/events?")) return fallbackFetch(url, options);
      if (start === next.toISOString()) return nextWeek.promise;
      if (start === current.toISOString()) return Promise.resolve(response([makeEvent("Current week event", current)]));
      return Promise.resolve(response([]));
    });

    function requestsFor(week: Date, resource = "events") {
      return fetchMock.mock.calls.filter(([url]) => {
        const params = new URL(url, "http://localhost").searchParams;
        if (!url.startsWith(`/api/${resource}?`)) return false;
        const weekEnd = endOfWeek(week, { weekStartsOn });
        if (resource === "important-days") {
          return params.get("startKey") === format(week, "yyyy-MM-dd")
            && params.get("endKey") === format(weekEnd, "yyyy-MM-dd");
        }
        return params.get("start") === week.toISOString() && params.get("end") === weekEnd.toISOString();
      });
    }

    await openCalendar(desktop);
    await act(async () => settings.resolve(response(appearance)));
    expect(requestsFor(previous)).toEqual([[expect.any(String), { priority: "low" }]]);
    expect(requestsFor(next)).toEqual([[expect.any(String), { priority: "low" }]]);
    expect(requestsFor(following)).toHaveLength(0);
    expect(requestsFor(previous, "todos")).toEqual([[expect.any(String), { priority: "low" }]]);
    expect(requestsFor(next, "todos")).toEqual([[expect.any(String), { priority: "low" }]]);
    expect(requestsFor(following, "todos")).toHaveLength(0);
    expect(requestsFor(previous, "important-days")).toEqual([[expect.any(String), { priority: "low" }]]);
    expect(requestsFor(next, "important-days")).toEqual([[expect.any(String), { priority: "low" }]]);
    expect(requestsFor(following, "important-days")).toHaveLength(0);
    expect(container.textContent).toContain("Current week label");
    expect(container.textContent).toContain("Current week event");
    expect(container.querySelector(".calendar-opening")).toBeNull();

    const finishNextWeek = () => nextWeek.resolve(response([makeEvent("Next week event", next)]));
    const finishNextWeekTodos = () => nextWeekTodos.resolve(response([makeTodo("Next week task", next)]));
    const finishNextWeekLabels = () => nextWeekLabels.resolve(response([
      { id: "next-label", date: format(next, "yyyy-MM-dd"), label: "Next week label" },
    ]));
    if (prefetchState === "ready") {
      await act(async () => {
        finishNextWeek();
        finishNextWeekTodos();
        finishNextWeekLabels();
      });
      expect(container.textContent).toContain("Current week event");
      expect(container.textContent).not.toContain("Next week event");
    }

    await act(async () => container.querySelector<HTMLButtonElement>('button[aria-label="Next week"]')!.click());
    expect(container.querySelector(".calendar-opening")).toBeNull();
    if (prefetchState === "pending") {
      expect(container.textContent).not.toContain("Current week event");
      expect(container.textContent).toContain("Loading events…");
      expect(requestsFor(next)).toHaveLength(1);
      await act(async () => finishNextWeek());
    }
    expect(container.textContent).toContain("Next week event");
    expect(container.textContent).not.toContain("Current week event");
    expect(container.querySelector(".calendar-opening")).toBeNull();
    expect(container.textContent).not.toContain("Loading events…");
    expect(requestsFor(next)).toHaveLength(1);
    expect(requestsFor(following)).toEqual([[expect.any(String), { priority: "low" }]]);

    expect(requestsFor(following, "todos")).toEqual([[expect.any(String), { priority: "low" }]]);
    expect(requestsFor(following, "important-days")).toEqual([[expect.any(String), { priority: "low" }]]);
    expect(container.textContent).not.toContain("Current week label");
    if (prefetchState === "pending") {
      expect(container.textContent).not.toContain("Next week label");
      await act(async () => finishNextWeekLabels());
    }
    expect(container.textContent).toContain("Next week label");
    expect(requestsFor(next, "important-days")).toHaveLength(1);
    if (!desktop) {
      const todosTab = Array.from(container.querySelectorAll("button"))
        .find((button) => button.textContent === "To-Dos")!;
      await act(async () => todosTab.click());
    }
    if (prefetchState === "pending") {
      expect(container.textContent).not.toContain("Current week task");
      expect(container.textContent).not.toContain("Next week task");
      expect(requestsFor(next, "todos")).toHaveLength(1);
      await act(async () => finishNextWeekTodos());
    }
    expect(container.textContent).toContain("Next week task");
    expect(requestsFor(next, "todos")).toHaveLength(1);

    await act(async () => container.querySelector<HTMLButtonElement>('button[aria-label="Previous week"]')!.click());
    expect(container.textContent).toContain("Current week task");
    expect(container.textContent).toContain("Current week label");
    expect(container.textContent).not.toContain("Next week label");
    expect(requestsFor(current, "important-days")).toHaveLength(1);
    expect(container.textContent).not.toContain("Next week task");
    expect(requestsFor(current, "todos")).toHaveLength(1);
    expect(container.querySelector(".calendar-opening")).toBeNull();
    expect(requestsFor(current)).toHaveLength(1);
  });

  it("reveals events with the default appearance when settings fail to load", async () => {
    await openCalendar();
    await act(async () => finishEvents());
    expectOpening();

    await act(async () => settings.resolve(response(null, false)));
    expectRevealed();
    expect(document.documentElement.dataset.calendarTone).toBeUndefined();
  });

  it("keeps a saved appearance when an older settings request resolves later", async () => {
    await openCalendar();
    await act(async () => finishEvents());
    expectOpening();

    await act(async () => container.querySelector("button")!.click());
    expectRevealed();
    expect(document.documentElement.dataset.calendarTone).toBe("dark");

    await act(async () => settings.resolve(response({ ...appearance, calendarColor: "#ffffff" })));
    expectRevealed();
    expect(document.documentElement.dataset.calendarTone).toBe("dark");
  });
});
