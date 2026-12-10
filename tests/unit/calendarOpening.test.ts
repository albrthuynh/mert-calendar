/** @jest-environment jsdom */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { CalendarTheme } from "@/app/components/CalendarTheme";
import { CalendarView } from "@/app/components/CalendarView";
import { CalendarPreferencesProvider, useCalendarPreferences } from "@/app/context/CalendarPreferencesContext";
import { GoogleCalendarConnectionProvider } from "@/app/context/GoogleCalendarConnectionContext";
import { NotificationPreferencesProvider } from "@/app/context/NotificationPreferencesContext";
import { invalidateCalendarDataCache } from "@/lib/calendarDataCache";
import type { CalendarEvent } from "@/types/calendar";

function deferredResponse() {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>((complete) => { resolve = complete; });
  return { promise, resolve };
}

function response(body: unknown, ok = true) {
  return { ok, json: async () => body } as Response;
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

  function finishEvents() {
    const start = new Date();
    start.setHours(10, 0, 0, 0);
    const end = new Date(start);
    end.setHours(11);
    const event: CalendarEvent = {
      id: "first",
      originalId: "first",
      title: "Calendar review",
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
    events.resolve(response([event, { ...event, id: "second", originalId: "second", title: "Project review" }]));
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
    expect(fetchMock.mock.calls.filter(([url]) => url.startsWith("/api/events?"))).toHaveLength(1);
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
