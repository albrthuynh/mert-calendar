/** @jest-environment jsdom */
import { act, createElement, useRef } from "react";
import { createRoot } from "react-dom/client";
import { useCalendarEventRefresh } from "@/app/hooks/useCalendarEventRefresh";
import { fetchEventsVersion, invalidateEventsCache } from "@/lib/calendarDataCache";

jest.mock("@/lib/calendarDataCache", () => ({
  fetchEventsVersion: jest.fn(),
  invalidateEventsCache: jest.fn(),
}));

function Calendar({ refresh, initialRead }: { refresh: () => Promise<boolean>; initialRead?: Promise<void> }) {
  useCalendarEventRefresh(refresh, useRef(initialRead ?? null));
  return null;
}

describe("calendar background refresh", () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;
  let visibility: string;
  let refresh: jest.Mock;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    visibility = "visible";
    jest.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility as DocumentVisibilityState);
    (fetchEventsVersion as jest.Mock).mockResolvedValue("1");
    refresh = jest.fn().mockResolvedValue(true);
    container = document.createElement("div");
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  async function mount(initialRead?: Promise<void>) {
    await act(async () => root.render(createElement(Calendar, { refresh, initialRead })));
  }

  it("waits for the visible range before checking for remote changes", async () => {
    let finishInitialRead!: () => void;
    const initialRead = new Promise<void>((resolve) => { finishInitialRead = resolve; });

    await mount(initialRead);
    await act(async () => window.dispatchEvent(new Event("pointerdown")));
    await act(async () => jest.advanceTimersByTime(60_000));
    expect(fetchEventsVersion).not.toHaveBeenCalled();

    await act(async () => window.dispatchEvent(new Event("mert-calendar:events-updated")));
    expect(refresh).toHaveBeenCalledTimes(1);

    await act(async () => finishInitialRead());
    expect(fetchEventsVersion).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("checks once a minute, then stops when unattended and resumes on activity", async () => {
    await mount();
    expect(fetchEventsVersion).toHaveBeenCalledTimes(1);
    await act(async () => jest.advanceTimersByTime(60_000));
    expect(fetchEventsVersion).toHaveBeenCalledTimes(2);
    await act(async () => jest.advanceTimersByTime(600_000));
    expect(fetchEventsVersion).toHaveBeenCalledTimes(2);
    await act(async () => window.dispatchEvent(new Event("pointerdown")));
    expect(fetchEventsVersion).toHaveBeenCalledTimes(3);
    await act(async () => window.dispatchEvent(new Event("keydown")));
    expect(fetchEventsVersion).toHaveBeenCalledTimes(3);
  });

  it("does not query in a hidden tab and checks when it becomes visible", async () => {
    visibility = "hidden";
    await mount();
    await act(async () => jest.advanceTimersByTime(600_000));
    expect(fetchEventsVersion).not.toHaveBeenCalled();
    visibility = "visible";
    await act(async () => document.dispatchEvent(new Event("visibilitychange")));
    expect(fetchEventsVersion).toHaveBeenCalledTimes(1);
  });

  it("refreshes changed events and handles local updates even while idle", async () => {
    await mount();
    expect(invalidateEventsCache).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalledWith({ force: true });
    await act(async () => jest.advanceTimersByTime(600_000));
    await act(async () => window.dispatchEvent(new Event("mert-calendar:events-updated")));
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("retries a revision when its refresh fails and skips revisions already applied", async () => {
    refresh.mockRejectedValueOnce(new Error("Range unavailable"));
    await mount();
    expect(refresh).toHaveBeenCalledTimes(1);

    await act(async () => jest.advanceTimersByTime(60_000));
    expect(refresh).toHaveBeenCalledTimes(2);

    await act(async () => jest.advanceTimersByTime(59_999));
    await act(async () => window.dispatchEvent(new Event("pointerdown")));
    await act(async () => jest.advanceTimersByTime(1));
    expect(refresh).toHaveBeenCalledTimes(2);

    (fetchEventsVersion as jest.Mock).mockResolvedValueOnce("2");
    await act(async () => jest.advanceTimersByTime(60_000));
    expect(refresh).toHaveBeenCalledTimes(3);
  });

  it("applies a pending revision to the new range when navigation interrupts a refresh", async () => {
    let finishOldRefresh!: (applied: boolean) => void;
    refresh.mockReturnValueOnce(new Promise<boolean>((resolve) => { finishOldRefresh = resolve; }));
    await mount();
    expect(refresh).toHaveBeenCalledTimes(1);

    const refreshNewRange = jest.fn().mockResolvedValue(true);
    await act(async () => root.render(createElement(Calendar, { refresh: refreshNewRange })));
    expect(refreshNewRange).toHaveBeenCalledWith({ force: true });
    await act(async () => finishOldRefresh(false));
  });

  it("does not overlap slow checks or refresh after unmount", async () => {
    let resolveCheck!: (version: string) => void;
    (fetchEventsVersion as jest.Mock).mockReturnValue(new Promise<string>((resolve) => { resolveCheck = resolve; }));
    await mount();
    await act(async () => jest.advanceTimersByTime(60_000));
    expect(fetchEventsVersion).toHaveBeenCalledTimes(1);
    await act(async () => root.unmount());
    root = createRoot(container);
    await act(async () => resolveCheck("1"));
    expect(refresh).not.toHaveBeenCalled();
  });
});
