export function formatCalendarClock(hour: number, minute = 0): string {
  const hours = hour % 12 || 12;
  const minutes = minute === 0 ? "" : `:${String(minute).padStart(2, "0")}`;
  return `${hours}${minutes} ${hour < 12 ? "AM" : "PM"}`;
}
