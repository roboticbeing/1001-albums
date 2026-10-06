"use client";

import { useState } from "react";
import Link from "next/link";

type DayScrollerProps = {
  dates: string[];
  archiveUrl: string;
};

function createDays(dates: string[]) {
  return [...dates].reverse().map((date, index) => {
  const parsedDate = new Date(`${date}T00:00:00Z`);
  return {
    day: `Day ${String(dates.length - index).padStart(3, "0")}`,
    date,
    label: new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }).format(parsedDate),
    heading: new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(parsedDate),
  };
  });
}

export function DayScroller({ dates, archiveUrl }: DayScrollerProps) {
  const days = createDays(dates);
  const currentDay = days[0];
  const [isOpen, setIsOpen] = useState(false);

  if (!currentDay) return <h1 className="day-heading">Day 001</h1>;
  if (days.length === 1) return <h1 className="day-heading"><Link className="day-trigger" href={`${archiveUrl}?day=${currentDay.date}`}><strong>{currentDay.day}</strong><span>{currentDay.heading}</span></Link></h1>;

  return (
    <div className={`day-picker${isOpen ? " open" : ""}`} onMouseEnter={() => setIsOpen(true)} onMouseLeave={() => setIsOpen(false)}>
      <h1 className="day-heading">
        <button className="day-trigger" type="button" onClick={() => setIsOpen((open) => !open)} aria-expanded={isOpen}>
          <strong>{currentDay.day}</strong>
          <span>{currentDay.heading}</span>
        </button>
      </h1>
      <nav className="day-menu" aria-label="Archive by listening day">
        {days.map((day) => <Link key={day.date} className={day.date === currentDay.date ? "day-option selected" : "day-option"} href={`${archiveUrl}?day=${day.date}`} aria-current={day.date === currentDay.date ? "date" : undefined}>
          <strong>{day.day}</strong><span>{day.label}</span>
        </Link>)}
      </nav>
    </div>
  );
}
