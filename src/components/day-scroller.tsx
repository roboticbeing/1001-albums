"use client";

import { useState } from "react";

type DayScrollerProps = {
  dayCount: number;
};

function createDays(dayCount: number) {
  return Array.from({ length: dayCount }, (_, index) => {
  const date = new Date(2026, 8, 29 - index);
  return {
    day: `Day ${String(index + 1).padStart(3, "0")}`,
    date: date.toISOString().slice(0, 10),
    label: date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }),
    heading: date.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }),
  };
  });
}

export function DayScroller({ dayCount }: DayScrollerProps) {
  const days = createDays(Math.max(1, dayCount));
  const [selectedDay, setSelectedDay] = useState(days[0]);
  const [isOpen, setIsOpen] = useState(false);

  if (days.length === 1) {
    return <h1 className="day-heading">{selectedDay.day} <span>{selectedDay.heading}</span></h1>;
  }

  return (
    <div className={`day-picker${isOpen ? " open" : ""}`} onMouseEnter={() => setIsOpen(true)} onMouseLeave={() => setIsOpen(false)}>
      <h1 className="day-heading">
        <button className="day-trigger" type="button" onClick={() => setIsOpen((open) => !open)} aria-expanded={isOpen} aria-haspopup="listbox">
          <strong>{selectedDay.day}</strong>
          <span>{selectedDay.heading}</span>
        </button>
      </h1>
      <div className="day-menu" aria-label="Choose a day" role="listbox">
        {days.map((day) => <button key={day.date} type="button" className={day.date === selectedDay.date ? "day-option selected" : "day-option"} onClick={() => { setSelectedDay(day); setIsOpen(false); }} aria-selected={day.date === selectedDay.date} role="option">
          <strong>{day.day}</strong><span>{day.label}</span>
        </button>)}
      </div>
    </div>
  );
}
