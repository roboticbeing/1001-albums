"use client";

import { useState } from "react";

export type DiaryEntry = {
  collectionId: number;
  collectionName: string;
  mediaType: string;
  itemId: number;
  title: string;
  creator: string;
  day: string;
  status: "done" | "unfinished";
  reviewed: boolean;
};

function mediaTypeLabel(mediaType: string) {
  const labels: Record<string, string> = { album: "Album", song: "Song", book: "Book", movie: "Movie", tv_show: "TV show", podcast: "Podcast", game: "Game" };
  return labels[mediaType] ?? mediaType.replaceAll("_", " ");
}

export function DiaryChecklist({ initialEntries, showDates = false, editable }: { initialEntries: DiaryEntry[]; showDates?: boolean; editable: boolean }) {
  const [entries, setEntries] = useState(initialEntries);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const months: Array<{ key: string; label: string; days: Array<[string, DiaryEntry[]]> }> = [];

  if (showDates) {
    for (const entry of entries) {
      const monthKey = entry.day.slice(0, 7);
      let month = months[months.length - 1];
      if (!month || month.key !== monthKey) {
        month = {
          key: monthKey,
          label: new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${monthKey}-01T00:00:00Z`)),
          days: [],
        };
        months.push(month);
      }
      let dayGroup = month.days[month.days.length - 1];
      if (!dayGroup || dayGroup[0] !== entry.day) {
        dayGroup = [entry.day, []];
        month.days.push(dayGroup);
      }
      dayGroup[1].push(entry);
    }
  }

  async function updateStatus(entry: DiaryEntry, isDone: boolean) {
    const key = `${entry.collectionId}:${entry.day}:${entry.itemId}`;
    const previousStatus = entry.status;
    const status = isDone ? "done" : "unfinished";
    setEntries((current) => current.map((item) => item.collectionId === entry.collectionId && item.day === entry.day && item.itemId === entry.itemId ? { ...item, status } : item));
    setSavingKey(key);
    setMessage("");
    try {
      const response = await fetch("/api/diary", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ collectionId: entry.collectionId, itemId: entry.itemId, day: entry.day, status }),
      });
      const result = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) {
        setEntries((current) => current.map((item) => item.collectionId === entry.collectionId && item.day === entry.day && item.itemId === entry.itemId ? { ...item, status: previousStatus } : item));
        setMessage(result?.error ?? "Could not update your diary.");
      }
    } catch {
      setEntries((current) => current.map((item) => item.collectionId === entry.collectionId && item.day === entry.day && item.itemId === entry.itemId ? { ...item, status: previousStatus } : item));
      setMessage("Could not update your diary.");
    } finally {
      setSavingKey(null);
    }
  }

  function renderEntry(entry: DiaryEntry) {
    const key = `${entry.collectionId}:${entry.day}:${entry.itemId}`;
    return <article className={`diary-entry${entry.status === "done" ? " is-done" : ""}`} key={key}>
      <div className="diary-entry-copy">
        <span>{entry.collectionName} · {mediaTypeLabel(entry.mediaType)}</span>
        <strong>{entry.title}</strong>
        {entry.creator && <small>by {entry.creator}</small>}
      </div>
      {editable && <label className="diary-entry-check">
        <input type="checkbox" checked={entry.status === "done"} disabled={savingKey === key || !entry.reviewed} title={entry.reviewed ? undefined : "Review this item before marking it done."} onChange={(event) => void updateStatus(entry, event.currentTarget.checked)} />
        <span>{entry.status === "done" ? "Done" : entry.reviewed ? "Unfinished" : "Review to complete"}</span>
      </label>}
      {!editable && <span className={`diary-entry-status${entry.status === "done" ? " is-done" : ""}`}>{entry.status === "done" ? "Done" : "Unfinished"}</span>}
    </article>;
  }

  return <div className="diary-checklist">
    {showDates ? months.map((month) => <section className="diary-month" key={month.key}>
      <header className="diary-month-heading"><h2>{month.label}</h2><span>{month.days.reduce((total, [, dayEntries]) => total + dayEntries.length, 0)}</span></header>
      {month.days.map(([day, dayEntries]) => <div className="diary-date-row" key={day}>
        <div className="diary-date-card"><span>{new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`))}</span><strong>{Number(day.slice(8, 10))}</strong></div>
        <div className="diary-date-entries">{dayEntries.map(renderEntry)}</div>
      </div>)}
    </section>) : <div className="diary-day-entries">{entries.map(renderEntry)}</div>}
    {message && <p className="diary-message" role="alert">{message}</p>}
  </div>;
}