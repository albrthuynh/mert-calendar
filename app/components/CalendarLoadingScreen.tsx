import Image from "next/image";

export function CalendarLoadingScreen({ className }: { className: string }) {
  return (
    <div className={`calendar-opening grid place-items-center bg-background px-6 text-center text-foreground ${className}`}>
      <div className="flex flex-col items-center gap-6">
        <div className="calendar-opening-mark grid size-20 place-items-center rounded-full">
          <Image
            src="/aut_creature.webp"
            alt=""
            width={56}
            height={57}
            className="calendar-opening-logo"
            loading="eager"
            unoptimized
          />
        </div>
        <div role="status" className="calendar-opening-copy space-y-1.5">
          <p className="calendar-opening-title text-xl font-semibold tracking-tight">Mert Calendar</p>
          <p className="text-sm text-slate-600 dark:text-slate-400">Opening calendar…</p>
        </div>
      </div>
    </div>
  );
}
