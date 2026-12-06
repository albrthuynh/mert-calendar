import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Navbar } from "@/app/components/Navbar";
import { CalendarTheme } from "@/app/components/CalendarTheme";
import { CalendarCacheProvider } from "../context/CalendarCacheContext";
import { CalendarView } from "@/app/components/CalendarView";
import { CalendarPreferencesProvider } from "../context/CalendarPreferencesContext";
import { NotificationPreferencesProvider } from "../context/NotificationPreferencesContext";
import { GoogleCalendarConnectionProvider } from "../context/GoogleCalendarConnectionContext";

export default async function CalendarPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/auth/signin");

  return (
    <CalendarPreferencesProvider>
      <CalendarTheme />
      <NotificationPreferencesProvider>
        <GoogleCalendarConnectionProvider key={session.user.id}>
          <div className="flex flex-col h-screen min-w-0 overflow-hidden bg-white dark:bg-gray-900">
            <Navbar session={session} />
            <CalendarCacheProvider key={session.user.id} userId={session.user.id}>
              <CalendarView />
            </CalendarCacheProvider>
          </div>
        </GoogleCalendarConnectionProvider>
      </NotificationPreferencesProvider>
    </CalendarPreferencesProvider>
  );
}
